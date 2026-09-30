import nodemailer, { type Transporter } from "nodemailer";
import addressparser from "nodemailer/lib/addressparser";
import { and, asc, eq, inArray, isNull, lt, lte, or, sql } from "drizzle-orm";
import { db, mailMessages, mailDomains, mailAttachments, mailSuppressions } from "@/db";
import { mailConfig, MAIL_LIMITS } from "./config";
import { decryptSecret } from "./crypto";
import { unsubscribeUrlFor } from "./unsubscribe";
import { UNSUB_SENTINEL } from "./broadcasts";
import { bounceAddress, unsubscribeAddress } from "./verp";
import { addOpenPixel, trackLinks } from "./tracking";
import { canonical } from "./addresses";
import { recordEvent } from "./events";
import { capsFor, sentToday, startOfNextUtcDay } from "./warmup";

type Msg = typeof mailMessages.$inferSelect;

let transport: Transporter | null = null;
/**
 * To the local MTA over loopback. File and URL access are OFF: nodemailer can
 * otherwise turn an attachment `path` or an `href` into a read of this
 * server's disk or a fetch from inside its network.
 */
export function getTransport(): Transporter {
  transport ??= nodemailer.createTransport({
    host: mailConfig.smtpHost,
    port: mailConfig.smtpPort,
    secure: false,
    ignoreTLS: true,                // loopback only
    pool: true,
    maxConnections: 2,
    name: mailConfig.mtaHostname,   // our EHLO name
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  return transport;
}
export function closeTransport() {
  transport?.close();
  transport = null;
}

/** Minutes to wait before attempt n+1 after a temporary failure. */
const BACKOFF_MIN = [1, 5, 15, 60, 180];

const addressesOf = (list: string[]) =>
  list.flatMap((v) => (addressparser(v, { flatten: true }) as { address: string }[]).map((a) => a.address));

/**
 * Claim up to `limit` due messages. FOR UPDATE SKIP LOCKED in one
 * transaction: two workers can never claim the same message.
 */
async function claim(limit: number, now: Date): Promise<Msg[]> {
  return db.transaction(async (tx) => {
    const due = await tx.select({ id: mailMessages.id }).from(mailMessages)
      .where(or(
        and(eq(mailMessages.status, "queued"), or(isNull(mailMessages.scheduledAt), lte(mailMessages.scheduledAt, now))),
        and(eq(mailMessages.status, "scheduled"), lte(mailMessages.scheduledAt, now)),
      ))
      .orderBy(asc(sql`coalesce(${mailMessages.scheduledAt}, ${mailMessages.createdAt})`))
      .limit(limit)
      .for("update", { skipLocked: true });
    if (!due.length) return [];
    return tx.update(mailMessages)
      .set({ status: "sending", attempts: sql`${mailMessages.attempts} + 1`, updatedAt: now })
      .where(inArray(mailMessages.id, due.map((d) => d.id)))
      .returning();
  });
}

/** A worker that died mid-send leaves rows in 'sending'. Put them right. */
export async function recoverStuck(now = new Date()) {
  const cutoff = new Date(now.getTime() - 10 * 60_000);
  // Already handed to the MTA (we have its queue id): it was sent.
  const sent = await db.update(mailMessages).set({ status: "sent", updatedAt: now })
    .where(and(eq(mailMessages.status, "sending"), lt(mailMessages.updatedAt, cutoff), sql`${mailMessages.mtaQueueId} is not null`))
    .returning({ id: mailMessages.id });
  // Never reached the MTA: send again.
  const requeued = await db.update(mailMessages).set({ status: "queued", updatedAt: now })
    .where(and(eq(mailMessages.status, "sending"), lt(mailMessages.updatedAt, cutoff), isNull(mailMessages.mtaQueueId)))
    .returning({ id: mailMessages.id });
  return { sent: sent.length, requeued: requeued.length };
}

async function deferUntil(m: Msg, when: Date, reason: string) {
  // Not an attempt: hand the count back.
  await db.update(mailMessages).set({
    status: "queued", scheduledAt: when, attempts: sql`${mailMessages.attempts} - 1`,
    lastError: reason, updatedAt: new Date(),
  }).where(eq(mailMessages.id, m.id));
}

export type SendSummary = { claimed: number; sent: number; deferred: number; retried: number; failed: number; suppressed: number; ceiling: number };

/**
 * One pass of the queue. The warm-up ceiling is enforced HERE, in the only
 * code that hands mail to the MTA — not in the API, which could be bypassed
 * by a scheduled message or a broadcast.
 */
export async function sendDue(now = new Date(), batch = 25): Promise<SendSummary> {
  const summary: SendSummary = { claimed: 0, sent: 0, deferred: 0, retried: 0, failed: 0, suppressed: 0, ceiling: 0 };
  const caps = await capsFor(now);
  summary.ceiling = caps.global;
  let globalLeft = caps.global - (await sentToday(now));
  if (globalLeft <= 0) return summary;          // nothing claimed, nothing touched

  const messages = await claim(batch, now);
  summary.claimed = messages.length;
  const accountLeft = new Map<string, number>();
  const tomorrow = startOfNextUtcDay(now);

  for (const m of messages) {
    const count = m.to.length + m.cc.length + m.bcc.length;
    if (!accountLeft.has(m.accountId)) {
      accountLeft.set(m.accountId, caps.perAccount - (await sentToday(now, m.accountId)));
    }
    if (count > globalLeft) {
      await deferUntil(m, tomorrow, "Daily sending limit reached during IP warm-up; sends tomorrow.");
      summary.deferred++;
      continue;
    }
    if (count > accountLeft.get(m.accountId)!) {
      await deferUntil(m, tomorrow, "This account's daily early-access limit is reached; sends tomorrow.");
      summary.deferred++;
      continue;
    }
    const outcome = await sendOne(m);
    summary[outcome]++;
    if (outcome === "sent") {
      globalLeft -= count;
      accountLeft.set(m.accountId, accountLeft.get(m.accountId)! - count);
    }
  }
  return summary;
}

export async function sendOne(m: Msg): Promise<"sent" | "retried" | "failed" | "suppressed"> {
  const now = new Date();
  try {
    const [domain] = m.domainId
      ? await db.select().from(mailDomains).where(eq(mailDomains.id, m.domainId)).limit(1)
      : [];
    // The domain was removed or lost verification after queueing: don't sign as it.
    if (!domain || domain.status !== "verified") {
      await failPermanently(m, "The sending domain is no longer verified.");
      return "failed";
    }

    // Suppression is checked at SEND time too: an unsubscribe or bounce that
    // arrived after this was queued must still win.
    const everyone = addressesOf([...m.to, ...m.cc, ...m.bcc]).map(canonical);
    const suppressedRows = everyone.length
      ? await db.select({ email: mailSuppressions.email }).from(mailSuppressions)
          .where(and(eq(mailSuppressions.accountId, m.accountId), inArray(mailSuppressions.email, everyone)))
      : [];
    const suppressed = new Set(suppressedRows.map((r) => r.email));
    const keep = (list: string[]) =>
      list.filter((v) => (addressparser(v, { flatten: true }) as { address: string }[])
        .every((a) => !suppressed.has(canonical(a.address))));
    const to = keep(m.to), cc = keep(m.cc), bcc = keep(m.bcc);

    for (const email of suppressed) {
      await recordEvent({ messageId: m.id, type: "suppressed", recipient: email, data: { reason: "on this account's suppression list" } });
    }
    if (to.length + cc.length + bcc.length === 0) {
      await db.update(mailMessages).set({ status: "suppressed", updatedAt: now }).where(eq(mailMessages.id, m.id));
      await db.delete(mailAttachments).where(eq(mailAttachments.messageId, m.id));
      return "suppressed";
    }

    // Each broadcast recipient's own signed unsubscribe link, now that the
    // message exists. Done before click tracking, which skips these links.
    const unsub = m.contactId ? unsubscribeUrlFor(m.contactId, m.id) : "";
    let html = m.html?.split(UNSUB_SENTINEL).join(unsub) ?? undefined;
    const text = m.text?.split(UNSUB_SENTINEL).join(unsub) ?? undefined;
    if (html) {
      const isUnsub = (url: string) => url.startsWith(`${mailConfig.appUrl}/api/mail/u/`);
      if (domain.clickTracking) html = trackLinks(html, m.id, isUnsub);
      if (domain.openTracking) html = addOpenPixel(html, m.id);
    }

    const headers: Record<string, string> = {
      ...(m.headers ?? {}),
      "X-ChatBrace-Message-Id": m.id,
      // Gmail's Feedback Loop groups complaints by these fields.
      "Feedback-ID": `${m.broadcastId ? "bcast" : "tx"}:${m.accountId.slice(0, 8)}:chatbrace`,
    };
    if (m.contactId) {
      // RFC 8058: a POST to the URL unsubscribes in one click; the mailto: is the fallback.
      headers["List-Unsubscribe"] = `<${unsubscribeUrlFor(m.contactId, m.id)}>, <mailto:${unsubscribeAddress(m.contactId)}>`;
      headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click";
    }

    const attachments = await db.select().from(mailAttachments).where(eq(mailAttachments.messageId, m.id));

    const info = await getTransport().sendMail({
      from: m.fromAddress,
      to, cc, bcc,
      replyTo: m.replyTo.length ? m.replyTo : undefined,
      subject: m.subject,
      html,
      text,
      headers,
      messageId: `<${m.id}@${mailConfig.platform}>`,
      attachments: attachments.map((a) => ({
        filename: a.filename,
        content: Buffer.from(a.contentBase64, "base64"),
        contentType: a.contentType ?? undefined,
      })),
      envelope: { from: bounceAddress(m.id), to: addressesOf([...to, ...cc, ...bcc]) },
      dkim: {
        domainName: domain.name,
        keySelector: domain.dkimSelector,
        privateKey: decryptSecret(domain.dkimPrivateKeyEnc),
      },
    });

    const queueId = /queued as ([A-Za-z0-9]+)/i.exec(info.response ?? "")?.[1] ?? null;
    await db.update(mailMessages).set({
      status: "sent", sentAt: now, mtaQueueId: queueId, lastError: null, updatedAt: now,
    }).where(eq(mailMessages.id, m.id));
    // Held only until hand-off; the MTA has its own copy now.
    await db.delete(mailAttachments).where(eq(mailAttachments.messageId, m.id));
    await recordEvent({ messageId: m.id, type: "sent", data: { mtaQueueId: queueId } });
    return "sent";
  } catch (err) {
    const code = (err as { responseCode?: number }).responseCode;
    const message = err instanceof Error ? err.message : String(err);
    // 5xx from our own MTA is permanent (e.g. too large); anything else — a
    // refused connection, a 4xx — is worth another try.
    if ((code && code >= 500) || m.attempts >= MAIL_LIMITS.sendAttempts) {
      await failPermanently(m, message);
      return "failed";
    }
    const wait = BACKOFF_MIN[Math.min(m.attempts - 1, BACKOFF_MIN.length - 1)]!;
    await db.update(mailMessages).set({
      status: "queued",
      scheduledAt: new Date(Date.now() + wait * 60_000),
      lastError: message.slice(0, 500),
      updatedAt: new Date(),
    }).where(eq(mailMessages.id, m.id));
    return "retried";
  }
}

async function failPermanently(m: Msg, reason: string) {
  await db.update(mailMessages).set({ status: "failed", lastError: reason.slice(0, 500), updatedAt: new Date() })
    .where(eq(mailMessages.id, m.id));
  await db.delete(mailAttachments).where(eq(mailAttachments.messageId, m.id));
  await recordEvent({ messageId: m.id, type: "failed", data: { reason: reason.slice(0, 500) } });
}
