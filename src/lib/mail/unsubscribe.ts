import { and, eq } from "drizzle-orm";
import { db, mailContacts } from "@/db";
import { mailConfig } from "./config";
import { sign, verifySigned } from "./crypto";
import { recordEvent } from "./events";

/** Per message and contact, so the unsubscribe is also an event on that email. */
export const unsubscribeToken = (contactId: string, messageId: string) =>
  `${contactId}.${messageId}.${sign(`u:${contactId}:${messageId}`)}`;

export const unsubscribeUrlFor = (contactId: string, messageId: string) =>
  `${mailConfig.appUrl}/api/mail/u/${unsubscribeToken(contactId, messageId)}`;

export function parseUnsubscribeToken(token: string): { contactId: string; messageId: string } | null {
  const m = /^([0-9a-f-]{36})\.([0-9a-f-]{36})\.([A-Za-z0-9_-]{16})$/.exec(token);
  if (!m || !verifySigned(`u:${m[1]}:${m[2]}`, m[3]!)) return null;
  return { contactId: m[1]!, messageId: m[2]! };
}

/**
 * Unsubscribe this address from ALL of the sender's audiences — the person
 * said they don't want this sender's marketing, not one list of it. It does
 * NOT touch transactional mail (receipts, resets): that is what suppression
 * is for, and it's reserved for bounces and complaints.
 */
export async function unsubscribeContact(contactId: string, messageId: string | null) {
  const [c] = await db.select().from(mailContacts).where(eq(mailContacts.id, contactId)).limit(1);
  if (!c) return null;
  const now = new Date();
  const changed = await db.update(mailContacts).set({ unsubscribed: true, unsubscribedAt: now })
    .where(and(eq(mailContacts.accountId, c.accountId), eq(mailContacts.email, c.email), eq(mailContacts.unsubscribed, false)))
    .returning({ id: mailContacts.id });
  if (changed.length && messageId) {
    await recordEvent({ messageId, type: "unsubscribed", recipient: c.email });
  }
  return { email: c.email, accountId: c.accountId, changed: changed.length };
}
