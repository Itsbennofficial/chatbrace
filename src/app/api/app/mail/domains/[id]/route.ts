import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, mailDomains } from "@/db";
import { badRequest, notFound } from "@/lib/session";
import { mailAppRoute } from "@/lib/mail/app-route";

export const dynamic = "force-dynamic";
type P = { id: string };

/** Tracking is the customer's choice, per domain, and off by default. */
export const PATCH = mailAppRoute<P>(async ({ session, req, params }) => {
  const p = z.object({ openTracking: z.boolean().optional(), clickTracking: z.boolean().optional() })
    .safeParse(await req.json().catch(() => null));
  if (!p.success || !/^[0-9a-f-]{36}$/i.test(params.id)) return badRequest("Invalid request.");
  const rows = await db.update(mailDomains).set(p.data)
    .where(and(eq(mailDomains.id, params.id), eq(mailDomains.accountId, session.accountId))).returning({ id: mailDomains.id });
  return rows.length ? Response.json({ ok: true }) : notFound();
});

export const DELETE = mailAppRoute<P>(async ({ session, params }) => {
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) return notFound();
  const rows = await db.delete(mailDomains)
    .where(and(eq(mailDomains.id, params.id), eq(mailDomains.accountId, session.accountId))).returning({ id: mailDomains.id });
  return rows.length ? Response.json({ ok: true }) : notFound();
});
