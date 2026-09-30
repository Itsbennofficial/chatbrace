import { and, eq } from "drizzle-orm";
import { db, mailDomains } from "@/db";
import { mailApiRoute } from "@/lib/mail/api";
import { verifyDomain } from "@/lib/mail/domains";
import { rateLimit } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

export const POST = mailApiRoute<{ id: string }>(async ({ auth, params }) => {
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) return Response.json({ error: { status: 404, message: "No such domain." } }, { status: 404 });
  const [d] = await db.select({ id: mailDomains.id }).from(mailDomains)
    .where(and(eq(mailDomains.id, params.id), eq(mailDomains.accountId, auth.accountId))).limit(1);
  if (!d) return Response.json({ error: { status: 404, message: "No such domain." } }, { status: 404 });
  // DNS lookups go to public resolvers: don't let one key hammer them.
  const limit = await rateLimit(`mailverify:${d.id}`, 6, 60);
  if (!limit.ok) return Response.json({ error: { status: 429, message: "Checked recently — try again in a minute." } }, { status: 429 });
  return Response.json(await verifyDomain(d.id));
}, { needs: "full" });
