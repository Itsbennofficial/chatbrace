import { and, eq } from "drizzle-orm";
import { db, mailDomains } from "@/db";
import { mailApiRoute } from "@/lib/mail/api";
import { domainView } from "@/lib/mail/domains";

export const dynamic = "force-dynamic";

const notFound = () => Response.json({ error: { status: 404, message: "No such domain." } }, { status: 404 });

export const GET = mailApiRoute<{ id: string }>(async ({ auth, params }) => {
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) return notFound();
  const [d] = await db.select().from(mailDomains)
    .where(and(eq(mailDomains.id, params.id), eq(mailDomains.accountId, auth.accountId))).limit(1);
  return d ? Response.json(domainView(d)) : notFound();
}, { needs: "full" });

export const DELETE = mailApiRoute<{ id: string }>(async ({ auth, params }) => {
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) return notFound();
  const rows = await db.delete(mailDomains)
    .where(and(eq(mailDomains.id, params.id), eq(mailDomains.accountId, auth.accountId)))
    .returning({ id: mailDomains.id });
  return rows.length ? Response.json({ id: params.id, deleted: true }) : notFound();
}, { needs: "full" });
