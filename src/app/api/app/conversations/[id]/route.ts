import { and, eq } from "drizzle-orm";
import { db, conversations } from "@/db";
import { appRoute, notFound } from "@/lib/session";
import { getConversation } from "@/lib/app/conversations";

export const dynamic = "force-dynamic";

type P = { id: string };

export const GET = appRoute<P>(async ({ session, params }) => {
  const conv = await getConversation(session.accountId, params.id);
  return conv ? Response.json({ conversation: conv }) : notFound();
});

/**
 * A visitor asked for their conversation to be deleted. The privacy policy
 * says the customer can do this themselves, without contacting us.
 */
export const DELETE = appRoute<P>(async ({ session, params }) => {
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) return notFound();
  const rows = await db.delete(conversations)
    .where(and(eq(conversations.id, params.id), eq(conversations.accountId, session.accountId)))
    .returning({ id: conversations.id });
  return rows.length ? Response.json({ ok: true }) : notFound();
});
