import { and, arrayContains, eq, or, sql } from "drizzle-orm";
import { db, mailEvents, mailMessages, mailSuppressions, mailWebhooks, mailWebhookDeliveries } from "@/db";
import { canonical } from "./addresses";

export type MailEventType =
  | "queued" | "scheduled" | "sent" | "delivered" | "delivery_delayed" | "bounced"
  | "complained" | "opened" | "clicked" | "unsubscribed" | "failed" | "suppressed" | "cancelled";

/** Events customers can subscribe a webhook to. */
export const WEBHOOK_EVENTS = [
  "sent", "delivered", "delivery_delayed", "bounced", "complained",
  "opened", "clicked", "unsubscribed", "failed", "suppressed",
] as const;

/** What a status change means for the message row. Later events never regress it. */
const STATUS_FOR: Partial<Record<MailEventType, string>> = {
  delivered: "delivered",
  delivery_delayed: "delivery_delayed",
  bounced: "bounced",
  complained: "complained",
  failed: "failed",
};
const RANK: Record<string, number> = {
  queued: 0, scheduled: 0, sending: 1, sent: 2, delivery_delayed: 3,
  delivered: 4, bounced: 5, complained: 6, failed: 5, suppressed: 5, cancelled: 5,
};

type Snapshot = { id: string; accountId: string; fromAddress: string; to: string[]; subject: string; tags: unknown };

/**
 * The single door every delivery event comes through:
 *  1. the event row,
 *  2. the message's status (never moving backwards),
 *  3. suppression, for hard bounces and complaints — per account,
 *  4. one webhook delivery per subscribed endpoint, with the payload frozen
 *     now so every retry is byte-identical and its signature verifiable.
 */
export async function recordEvent(e: {
  messageId: string;
  type: MailEventType;
  recipient?: string | null;
  data?: Record<string, unknown>;
  message?: Snapshot;
}) {
  const message = e.message ?? (await db.select({
    id: mailMessages.id, accountId: mailMessages.accountId, fromAddress: mailMessages.fromAddress,
    to: mailMessages.to, subject: mailMessages.subject, tags: mailMessages.tags,
  }).from(mailMessages).where(eq(mailMessages.id, e.messageId)).limit(1))[0];
  if (!message) return null;

  const now = new Date();
  const recipient = e.recipient ? canonical(e.recipient) : null;

  const [event] = await db.insert(mailEvents).values({
    messageId: message.id,
    accountId: message.accountId,
    type: e.type,
    recipient,
    data: e.data ?? {},
    createdAt: now,
  }).onConflictDoNothing().returning();
  // Already recorded (mail_events_once_idx): the first one did the status,
  // suppression and webhooks. Doing them again would double-notify.
  if (!event) return null;

  const next = STATUS_FOR[e.type];
  if (next) {
    const [cur] = await db.select({ status: mailMessages.status }).from(mailMessages)
      .where(eq(mailMessages.id, message.id)).limit(1);
    if (cur && (RANK[next] ?? 0) >= (RANK[cur.status] ?? 0)) {
      await db.update(mailMessages).set({ status: next, updatedAt: now })
        .where(eq(mailMessages.id, message.id));
    }
  }
  if (e.type === "opened") {
    await db.update(mailMessages).set({ openCount: sql`${mailMessages.openCount} + 1` })
      .where(eq(mailMessages.id, message.id));
  }
  if (e.type === "clicked") {
    await db.update(mailMessages).set({ clickCount: sql`${mailMessages.clickCount} + 1` })
      .where(eq(mailMessages.id, message.id));
  }

  // Suppression blocks ALL mail from this account to the address, so only
  // signals that the address must never be mailed again belong here: a hard
  // bounce (it doesn't exist) or a complaint (they called it spam).
  // Unsubscribing is NOT one of them — someone leaving a newsletter must
  // still get that company's receipts and password resets. Unsubscribes are
  // recorded on the contacts instead (see lib/mail/unsubscribe.ts).
  const hardBounce = e.type === "bounced" && (e.data?.bounceType === "hard");
  if (recipient && (hardBounce || e.type === "complained")) {
    await db.insert(mailSuppressions).values({
      accountId: message.accountId,
      email: recipient,
      reason: hardBounce ? "hard_bounce" : "complaint",
      sourceMessageId: message.id,
    }).onConflictDoNothing();
  }

  if ((WEBHOOK_EVENTS as readonly string[]).includes(e.type)) {
    const hooks = await db.select().from(mailWebhooks).where(and(
      eq(mailWebhooks.accountId, message.accountId),
      eq(mailWebhooks.enabled, true),
      or(arrayContains(mailWebhooks.events, [e.type]), arrayContains(mailWebhooks.events, ["*"])),
    ));
    if (hooks.length) {
      const payload = JSON.stringify({
        type: `email.${e.type}`,
        created_at: now.toISOString(),
        data: {
          email_id: message.id,
          from: message.fromAddress,
          to: message.to,
          subject: message.subject,
          tags: message.tags,
          ...(recipient ? { recipient } : {}),
          ...(e.data ?? {}),
        },
      });
      await db.insert(mailWebhookDeliveries).values(hooks.map((h) => ({
        webhookId: h.id, accountId: message.accountId, payload, eventType: e.type,
      })));
    }
  }
  return event;
}

