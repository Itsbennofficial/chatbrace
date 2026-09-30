import { z } from "zod";
import { badRequest } from "@/lib/session";
import { mailAppRoute } from "@/lib/mail/app-route";
import { createDomain, domainView } from "@/lib/mail/domains";

export const dynamic = "force-dynamic";

export const POST = mailAppRoute(async ({ session, req }) => {
  const p = z.object({ name: z.string().min(3).max(253) }).safeParse(await req.json().catch(() => null));
  if (!p.success) return badRequest("Enter a domain, like example.com.");
  return Response.json({ domain: domainView(await createDomain(session.accountId, p.data.name)) }, { status: 201 });
});
