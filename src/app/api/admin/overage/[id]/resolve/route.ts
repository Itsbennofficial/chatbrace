import { z } from "zod";
import { adminRoute, resolveOverage } from "@/lib/admin";

export const dynamic = "force-dynamic";

export const POST = adminRoute(async ({ session, req, params }) => {
  const parsed = z.object({ how: z.enum(["collected", "waived"]) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success || !/^[0-9a-f-]{36}$/i.test(params.id ?? "")) {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  const ok = await resolveOverage(params.id!, parsed.data.how, session.email);
  return ok ? Response.json({ ok: true }) : Response.json({ error: "Already resolved or not found." }, { status: 409 });
});
