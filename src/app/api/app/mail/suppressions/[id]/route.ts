import { and, eq } from "drizzle-orm";
import { db, mailSuppressions } from "@/db";
import { notFound } from "@/lib/session";
import { mailAppRoute } from "@/lib/mail/app-route";

export const dynamic = "force-dynamic";

/**
 * Remove an address from this account's suppression list — e.g. a mailbox
 * that was full and has been fixed. The customer's call, on their own list.
 */
export const DELETE = mailAppRoute<{ id: string }>(async ({ session, params }) => {
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) return notFound();
  const rows = await db.delete(mailSuppressions)
    .where(and(eq(mailSuppressions.id, params.id), eq(mailSuppressions.accountId, session.accountId))).returning({ id: mailSuppressions.id });
  return rows.length ? Response.json({ ok: true }) : notFound();
});
