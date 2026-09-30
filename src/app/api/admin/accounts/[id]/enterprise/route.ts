import { z } from "zod";
import { adminRoute, setEnterprisePlan } from "@/lib/admin";

export const dynamic = "force-dynamic";

const Body = z.object({
  quotaOverride: z.number().int().min(1).max(100_000_000),
  maxChatbotsOverride: z.number().int().min(-1).max(100_000).nullable(),
  months: z.number().int().min(1).max(60),
});

export const POST = adminRoute(async ({ req, params }) => {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !/^[0-9a-f-]{36}$/i.test(params.id ?? "")) {
    return Response.json({ error: "Quota, chatbot limit and months are required." }, { status: 400 });
  }
  await setEnterprisePlan(params.id!, parsed.data);
  return Response.json({ ok: true });
});
