import { and, eq } from "drizzle-orm";
import { db, mailInboundRoutes } from "@/db";
import { notFound } from "@/lib/session";
import { mailAppRoute } from "@/lib/mail/app-route";

export const dynamic = "force-dynamic";

export const DELETE = mailAppRoute<{ id: string }>(async ({ session, params }) => {
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) return notFound();
  const rows = await db.delete(mailInboundRoutes)
    .where(and(eq(mailInboundRoutes.id, params.id), eq(mailInboundRoutes.accountId, session.accountId))).returning({ id: mailInboundRoutes.id });
  return rows.length ? Response.json({ ok: true }) : notFound();
});
