import { randomBytes } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { pgCode, UNIQUE_VIOLATION } from "@/lib/pg-errors";
import { simpleParser } from "mailparser";
import {
  db, accounts, mailMessages, mailInboundRoutes, mailInboundMessages, mailWebhookDeliveries,
} from "@/db";
import { mailConfig } from "./config";
import { parseBounceAddress, parseUnsubscribeAddress } from "./verp";
import { unsubscribeContact } from "./unsubscribe";
import { recordEvent } from "./events";
import { parseDeliveryStatus, parseFeedbackReport, headerOf, reportParts, partOf } from "./reports";
import { bounceType } from "./postfix-log";
import { recipientsOf } from "./delivery";
import { canonical } from "./addresses";

export const MAX_INBOUND_BYTES = 10 * 1024 * 1024;

/**
 * Everything the MTA hands us, routed by the ENVELOPE recipient Postfix
 * reports — never by anything in the message, which the sender controls.
 */
export async function handleIncoming(envelopeTo: string, raw: Buffer) {
  const to = envelopeTo.trim().toLowerCase();

  const bouncedMessage = parseBounceAddress(to);
  if (bouncedMessage) return handleBounce(bouncedMessage, raw);

  const unsubContact = parseUnsubscribeAddress(to);
  if (unsubContact) {
    await unsubscribeContact(unsubContact, null);
    return { handled: "unsubscribe" };
  }

  if (to === mailConfig.complaintsAddress) return handleComplaint(raw);

  if (to.endsWith(`.${mailConfig.inboundDomain}`)) return handleInbound(to, raw);

  // Postfix only routes our own domains here; anything else is dropped quietly.
  return { handled: "dropped" };
}

async function message(id: string) {
  const [m] = await db.select().from(mailMessages).where(eq(mailMessages.id, id)).limit(1);
  return m ?? null;
}

/* ------------------------------------------------------------ bounces */

async function handleBounce(messageId: string, raw: Buffer) {
  const m = await message(messageId);
  if (!m) return { handled: "bounce-unknown-message" };
  const parts = reportParts(raw.toString("utf8"));
  const status = partOf(parts, ["message/delivery-status", "message/global-delivery-status"]);
  const allowed = recipientsOf(m);

  if (!status) {
    // Not a standard DSN (some servers still send free text). Recorded, but
    // soft and without a recipient: never enough to suppress anyone.
    await recordEvent({ messageId: m.id, type: "bounced", data: { bounceType: "soft", reason: "unparsed bounce" } });
    return { handled: "bounce-unparsed" };
  }

  let applied = 0;
  for (const r of parseDeliveryStatus(status)) {
    // Only an actual recipient of this message. Otherwise a crafted bounce
    // naming any address could get that address suppressed.
    if (!allowed.has(r.recipient)) continue;
    if (r.action === "failed") {
      await recordEvent({ messageId: m.id, type: "bounced", recipient: r.recipient,
        data: { bounceType: bounceType(r.status), dsn: r.status, response: r.diagnostic } });
      applied++;
    } else if (r.action === "delayed") {
      await recordEvent({ messageId: m.id, type: "delivery_delayed", recipient: r.recipient,
        data: { dsn: r.status, response: r.diagnostic } });
      applied++;
    }
  }
  return { handled: "bounce", applied };
}

/* ------------------------------------------------------------ complaints */

async function handleComplaint(raw: Buffer) {
  const parts = reportParts(raw.toString("utf8"));
  const report = partOf(parts, ["message/feedback-report"]);
  const original = partOf(parts, ["message/rfc822", "text/rfc822-headers", "message/rfc822-headers"]);
  if (!original) return { handled: "complaint-without-original" };

  // Case-insensitive: nodemailer writes the header as X-Chatbrace-Message-Id.
  const id = headerOf(original, "X-ChatBrace-Message-Id")?.trim().toLowerCase();
  if (!id || !/^[0-9a-f-]{36}$/.test(id)) return { handled: "complaint-not-ours" };
  const m = await message(id);
  if (!m) return { handled: "complaint-unknown-message" };

  const fb = report ? parseFeedbackReport(report) : { feedbackType: null, originalRecipient: null };
  const allowed = recipientsOf(m);
  // Microsoft's loop redacts the recipient. A one-recipient message still
  // tells us who complained; otherwise record it without suppressing anyone.
  const recipient =
    fb.originalRecipient && allowed.has(fb.originalRecipient) ? fb.originalRecipient
      : allowed.size === 1 ? [...allowed][0]!
      : null;

  await recordEvent({ messageId: m.id, type: "complained", recipient, data: { feedbackType: fb.feedbackType } });
  if (m.contactId) await unsubscribeContact(m.contactId, null);
  return { handled: "complaint", recipient };
}

/* ------------------------------------------------------------ inbound */

/** Random, so customers' inbound addresses can't be enumerated for spam. */
export async function ensureInboundSlug(accountId: string): Promise<string> {
  const [a] = await db.select({ slug: accounts.mailInboundSlug }).from(accounts).where(eq(accounts.id, accountId)).limit(1);
  if (a?.slug) return a.slug;
  for (let i = 0; i < 5; i++) {
    const slug = randomBytes(8).toString("hex").slice(0, 10);
    try {
      // Only if still unset: a concurrent call may have just assigned one, and
      // replacing it would break addresses already handed out.
      const rows = await db.update(accounts).set({ mailInboundSlug: slug })
        .where(and(eq(accounts.id, accountId), isNull(accounts.mailInboundSlug)))
        .returning({ slug: accounts.mailInboundSlug });
      if (rows.length) return rows[0]!.slug!;
      const [now] = await db.select({ slug: accounts.mailInboundSlug }).from(accounts).where(eq(accounts.id, accountId)).limit(1);
      if (now?.slug) return now.slug;
    } catch (err) {
      // Another account holds this slug (unique index): draw again.
      if (pgCode(err) !== UNIQUE_VIOLATION) throw err;
    }
  }
  throw new Error("could not allocate an inbound address");
}

export const inboundAddress = (slug: string, localPart: string) =>
  `${localPart}@${slug}.${mailConfig.inboundDomain}`;

/** Headers worth passing on; the rest stay out of payloads and storage. */
const KEEP_HEADERS = ["message-id", "in-reply-to", "references", "date", "reply-to", "list-id", "auto-submitted"];

async function handleInbound(to: string, raw: Buffer) {
  const [localPart, host] = to.split("@") as [string, string];
  const slug = host.slice(0, -(`.${mailConfig.inboundDomain}`.length));
  if (!/^[a-z0-9]{10}$/.test(slug)) return { handled: "inbound-bad-address" };

  const [account] = await db.select().from(accounts).where(eq(accounts.mailInboundSlug, slug)).limit(1);
  if (!account || !account.mailAccess) return { handled: "inbound-no-account" };

  const routes = await db.select().from(mailInboundRoutes)
    .where(and(eq(mailInboundRoutes.accountId, account.id), eq(mailInboundRoutes.enabled, true)));
  const route = routes.find((r) => r.localPart === localPart) ?? routes.find((r) => r.localPart === "*");
  if (!route) return { handled: "inbound-no-route" };

  const parsed = await simpleParser(raw);
  const headers: Record<string, string> = {};
  for (const k of KEEP_HEADERS) {
    const v = parsed.headers.get(k);
    if (typeof v === "string") headers[k] = v.slice(0, 2000);
  }
  const from = parsed.from?.value?.[0]?.address ? canonical(parsed.from.value[0].address) : null;
  const toAddrs = (Array.isArray(parsed.to) ? parsed.to : parsed.to ? [parsed.to] : [])
    .flatMap((t) => t.value.map((v) => v.address).filter((x): x is string => !!x));
  const attachments = parsed.attachments.map((a) => ({
    filename: a.filename ?? "attachment", contentType: a.contentType, size: a.size,
  }));

  const [stored] = await db.insert(mailInboundMessages).values({
    accountId: account.id,
    routeId: route.id,
    envelopeTo: to,
    fromAddress: from,
    toAddresses: toAddrs,
    subject: parsed.subject?.slice(0, 998) ?? null,
    text: parsed.text ?? null,
    // Untrusted HTML from the internet: stored as-is, shown only in a
    // sandboxed iframe, never rendered into our own pages.
    html: typeof parsed.html === "string" ? parsed.html : null,
    headers,
    attachments,
    size: raw.length,
  }).returning();

  // Attachment bytes travel in the webhook only when they are small enough
  // to be sensible in one POST; otherwise metadata, and a flag saying so.
  const totalAttach = parsed.attachments.reduce((n, a) => n + a.size, 0);
  const withContent = totalAttach <= 5 * 1024 * 1024;
  const payload = JSON.stringify({
    type: "email.received",
    created_at: stored!.receivedAt.toISOString(),
    data: {
      id: stored!.id,
      to,
      from,
      to_addresses: toAddrs,
      subject: stored!.subject,
      text: stored!.text,
      html: stored!.html,
      headers,
      attachments: parsed.attachments.map((a) => ({
        filename: a.filename ?? "attachment", content_type: a.contentType, size: a.size,
        ...(withContent ? { content: a.content.toString("base64") } : {}),
      })),
      ...(withContent ? {} : { attachments_omitted: true }),
    },
  });
  await db.insert(mailWebhookDeliveries).values({
    inboundRouteId: route.id, accountId: account.id, payload, eventType: "received",
  });
  return { handled: "inbound", id: stored!.id };
}
