import { and, eq } from "drizzle-orm";
import { db, mailDomains } from "@/db";
import { notFound } from "@/lib/session";
import { mailAppRoute } from "@/lib/mail/app-route";
import { verifyDomain } from "@/lib/mail/domains";
import { rateLimit } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

export const POST = mailAppRoute<{ id: string }>(async ({ session, params }) => {
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) return notFound();
  const [d] = await db.select({ id: mailDomains.id }).from(mailDomains)
    .where(and(eq(mailDomains.id, params.id), eq(mailDomains.accountId, session.accountId))).limit(1);
  if (!d) return notFound();
  const limit = await rateLimit(`mailverify:${d.id}`, 6, 60);
  if (!limit.ok) return Response.json({ error: "Checked a moment ago — give DNS a minute." }, { status: 429 });
  return Response.json(await verifyDomain(d.id));
});
