import { and, eq } from "drizzle-orm";
import { db, mailWebhooks } from "@/db";
import { notFound } from "@/lib/session";
import { mailAppRoute } from "@/lib/mail/app-route";

export const dynamic = "force-dynamic";

export const DELETE = mailAppRoute<{ id: string }>(async ({ session, params }) => {
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) return notFound();
  const rows = await db.delete(mailWebhooks)
    .where(and(eq(mailWebhooks.id, params.id), eq(mailWebhooks.accountId, session.accountId))).returning({ id: mailWebhooks.id });
  return rows.length ? Response.json({ ok: true }) : notFound();
});
