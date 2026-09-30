import { z } from "zod";
import { badRequest } from "@/lib/session";
import { mailAppRoute } from "@/lib/mail/app-route";
import { createAudience } from "@/lib/mail/audiences";

export const dynamic = "force-dynamic";

export const POST = mailAppRoute(async ({ session, req }) => {
  const p = z.object({ name: z.string().min(1).max(120) }).safeParse(await req.json().catch(() => null));
  if (!p.success) return badRequest("Name the audience.");
  return Response.json({ audience: await createAudience(session.accountId, p.data.name) }, { status: 201 });
});
