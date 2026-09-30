import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, mailDomains } from "@/db";
import { mailApiRoute } from "@/lib/mail/api";
import { createDomain, domainView } from "@/lib/mail/domains";

export const dynamic = "force-dynamic";

export const GET = mailApiRoute(async ({ auth }) => {
  const rows = await db.select().from(mailDomains)
    .where(eq(mailDomains.accountId, auth.accountId)).orderBy(desc(mailDomains.createdAt));
  return Response.json({ data: rows.map(domainView) });
}, { needs: "full" });

export const POST = mailApiRoute(async ({ auth, req }) => {
  const parsed = z.object({ name: z.string().min(3).max(253) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: { status: 422, message: "Send { name: \"example.com\" }." } }, { status: 422 });
  const d = await createDomain(auth.accountId, parsed.data.name);
  return Response.json(domainView(d), { status: 201 });
}, { needs: "full" });
