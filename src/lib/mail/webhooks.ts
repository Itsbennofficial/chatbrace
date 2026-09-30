import { createHmac, randomBytes } from "node:crypto";
import { request as httpsRequest } from "node:https";
import { request as httpRequest } from "node:http";
import { and, eq, inArray, lte, sql } from "drizzle-orm";
import { db, mailWebhooks, mailWebhookDeliveries, mailInboundRoutes } from "@/db";
import { assertSafeUrlShape, guardedLookup, UnsafeUrlError } from "./ssrf";
import { MailError } from "./domains";
import { WEBHOOK_EVENTS } from "./events";

/** Svix-format secret: "whsec_" + base64 of 24 random bytes. */
export const newWebhookSecret = () => `whsec_${randomBytes(24).toString("base64")}`;

/**
 * The Svix signing scheme (also Resend's), so customers can verify with the
 * standard libraries: base64 HMAC-SHA256, keyed by the secret's decoded
 * bytes, over "<id>.<timestamp>.<body>", sent as "v1,<signature>".
 */
export function signPayload(secret: string, id: string, timestamp: number, body: string): string {
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  return `v1,${createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest("base64")}`;
}

export function validateWebhookUrl(url: string): string {
  try {
    return assertSafeUrlShape(url).toString();
  } catch (err) {
    if (err instanceof UnsafeUrlError) throw new MailError(err.message);
    throw err;
  }
}

export async function createWebhook(accountId: string, url: string, events: string[]) {
  const clean = validateWebhookUrl(url);
  const allowed = new Set<string>([...WEBHOOK_EVENTS, "*"]);
  const list = [...new Set(events)];
  if (!list.length || list.some((e) => !allowed.has(e))) {
    throw new MailError(`Events must be from: ${WEBHOOK_EVENTS.join(", ")} (or *).`);
  }
  const [row] = await db.insert(mailWebhooks).values({ accountId, url: clean, secret: newWebhookSecret(), events: list }).returning();
  return row!;
}

/** ~28 hours in all, like Svix: quick retries for blips, spaced ones for outages. */
const RETRY_AFTER_SEC = [5, 300, 1800, 7200, 18000, 36000, 36000];
export const MAX_DELIVERY_ATTEMPTS = RETRY_AFTER_SEC.length + 1;

type Target = { url: string; secret: string };

/**
 * One POST. Pinned to the vetted address, 10-second timeout, redirects NOT
 * followed (a redirect to 127.0.0.1 is the oldest SSRF trick there is), and
 * at most 64 KB of the response read.
 */
export function postSigned(target: Target, deliveryId: string, body: string, opts: { unsafeAllowPrivate?: boolean } = {}) {
  return new Promise<{ status: number | null; error: string | null }>((resolve) => {
    let url: URL;
    try {
      // The flag exists for tests only (a local receiver); nothing sets it in production.
      url = assertSafeUrlShape(target.url, { allowHttp: !!opts.unsafeAllowPrivate, allowPrivate: !!opts.unsafeAllowPrivate });
    } catch (err) {
      return resolve({ status: null, error: (err as Error).message });
    }
    const ts = Math.floor(Date.now() / 1000);
    const req = (url.protocol === "https:" ? httpsRequest : httpRequest)(url, {
      method: "POST",
      lookup: guardedLookup(opts),
      timeout: 10_000,
      headers: {
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(body),
        "User-Agent": "ChatBrace-Webhooks/1.0",
        "webhook-id": deliveryId,
        "webhook-timestamp": String(ts),
        "webhook-signature": signPayload(target.secret, deliveryId, ts, body),
      },
    }, (res) => {
      let read = 0;
      res.on("data", (c: Buffer) => { read += c.length; if (read > 65_536) res.destroy(); });
      res.on("end", () => resolve({ status: res.statusCode ?? null, error: null }));
      res.on("error", () => resolve({ status: res.statusCode ?? null, error: null }));
    });
    req.on("timeout", () => req.destroy(new Error("timed out after 10s")));
    req.on("error", (err) => resolve({ status: null, error: err.message.slice(0, 300) }));
    req.end(body);
  });
}

/** Deliver what's due. Batches run in parallel so one slow endpoint can't stall the rest. */
export async function deliverDue(opts: { batch?: number; unsafeAllowPrivate?: boolean } = {}) {
  const now = new Date();
  const due = await db.transaction(async (tx) => {
    const ids = await tx.select({ id: mailWebhookDeliveries.id }).from(mailWebhookDeliveries)
      .where(and(eq(mailWebhookDeliveries.status, "pending"), lte(mailWebhookDeliveries.nextAttemptAt, now)))
      .orderBy(mailWebhookDeliveries.nextAttemptAt)
      .limit(opts.batch ?? 20)
      .for("update", { skipLocked: true });
    if (!ids.length) return [];
    // Claim by pushing next_attempt_at out, so a parallel worker skips them.
    return tx.update(mailWebhookDeliveries)
      .set({ nextAttemptAt: new Date(now.getTime() + 60_000), attempts: sql`${mailWebhookDeliveries.attempts} + 1` })
      .where(inArray(mailWebhookDeliveries.id, ids.map((i) => i.id)))
      .returning();
  });

  const results = await Promise.all(due.map(async (d) => {
    const target = await targetOf(d);
    if (!target) {
      await db.update(mailWebhookDeliveries).set({ status: "failed", lastError: "Endpoint removed or disabled." })
        .where(eq(mailWebhookDeliveries.id, d.id));
      return "dropped";
    }
    const r = await postSigned(target, d.id, d.payload, opts);
    if (r.status !== null && r.status >= 200 && r.status < 300) {
      await db.update(mailWebhookDeliveries).set({ status: "delivered", deliveredAt: new Date(), lastStatusCode: r.status, lastError: null })
        .where(eq(mailWebhookDeliveries.id, d.id));
      return "delivered";
    }
    const giveUp = d.attempts >= MAX_DELIVERY_ATTEMPTS;
    const wait = RETRY_AFTER_SEC[Math.min(d.attempts - 1, RETRY_AFTER_SEC.length - 1)]!;
    await db.update(mailWebhookDeliveries).set({
      status: giveUp ? "failed" : "pending",
      nextAttemptAt: new Date(Date.now() + wait * 1000),
      lastStatusCode: r.status,
      lastError: r.error ?? (r.status ? `HTTP ${r.status}` : "no response"),
    }).where(eq(mailWebhookDeliveries.id, d.id));
    return giveUp ? "failed" : "retrying";
  }));

  return {
    claimed: due.length,
    delivered: results.filter((r) => r === "delivered").length,
    retrying: results.filter((r) => r === "retrying").length,
    failed: results.filter((r) => r === "failed" || r === "dropped").length,
  };
}

async function targetOf(d: typeof mailWebhookDeliveries.$inferSelect): Promise<Target | null> {
  if (d.webhookId) {
    const [w] = await db.select().from(mailWebhooks).where(eq(mailWebhooks.id, d.webhookId)).limit(1);
    return w && w.enabled ? { url: w.url, secret: w.secret } : null;
  }
  if (d.inboundRouteId) {
    const [r] = await db.select().from(mailInboundRoutes).where(eq(mailInboundRoutes.id, d.inboundRouteId)).limit(1);
    return r && r.enabled ? { url: r.webhookUrl, secret: r.secret } : null;
  }
  return null;
}
