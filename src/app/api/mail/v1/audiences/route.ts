import { z } from "zod";
import { mailApiRoute } from "@/lib/mail/api";
import { createAudience, listAudiences } from "@/lib/mail/audiences";
import { invalid } from "@/lib/mail/api-errors";

export const dynamic = "force-dynamic";

export const GET = mailApiRoute(async ({ auth }) =>
  Response.json({ data: await listAudiences(auth.accountId) }), { needs: "full" });

export const POST = mailApiRoute(async ({ auth, req }) => {
  const p = z.object({ name: z.string().min(1).max(120) }).safeParse(await req.json().catch(() => null));
  if (!p.success) return invalid(p.error);
  return Response.json(await createAudience(auth.accountId, p.data.name), { status: 201 });
}, { needs: "full" });
