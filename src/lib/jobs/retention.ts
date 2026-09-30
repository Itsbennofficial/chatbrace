import { and, eq, isNotNull, lt } from "drizzle-orm";
import { db, accounts, conversations } from "@/db";

const DAY = 86_400_000;

/**
 * Delete conversations older than each account's OWN retention window.
 *
 * Accounts without a window are never touched. The privacy policy says
 * conversations are "kept until you delete them, or automatically after the
 * retention window you set" — a default window applied here would delete
 * data nobody asked us to delete.
 */
export async function runRetention(now = new Date()) {
  const withWindow = await db.select({ id: accounts.id, days: accounts.retentionDays })
    .from(accounts).where(isNotNull(accounts.retentionDays));

  let deleted = 0;
  for (const a of withWindow) {
    if (!a.days || a.days < 1) continue;
    const cutoff = new Date(now.getTime() - a.days * DAY);
    const rows = await db.delete(conversations)
      .where(and(eq(conversations.accountId, a.id), lt(conversations.lastMessageAt, cutoff)))
      .returning({ id: conversations.id });
    deleted += rows.length;
  }
  // Empty shells: a conversation row whose only call failed before any
  // message was stored. There is no customer content in them to keep, so
  // this is housekeeping, not retention — and it applies to every account.
  const shells = await db.delete(conversations)
    .where(and(eq(conversations.messageCount, 0), lt(conversations.startedAt, new Date(now.getTime() - DAY))))
    .returning({ id: conversations.id });

  return { accounts: withWindow.length, deleted, emptyShells: shells.length };
}
