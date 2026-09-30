import { z } from "zod";
import { badRequest } from "@/lib/session";
import { mailAppRoute } from "@/lib/mail/app-route";
import { createWebhook } from "@/lib/mail/webhooks";

export const dynamic = "force-dynamic";

export const POST = mailAppRoute(async ({ session, req }) => {
  const p = z.object({ url: z.string().max(2000), events: z.array(z.string()).min(1).max(20) }).safeParse(await req.json().catch(() => null));
  if (!p.success) return badRequest("A URL and at least one event, please.");
  const w = await createWebhook(session.accountId, p.data.url, p.data.events);
  return Response.json({ id: w.id, secret: w.secret }, { status: 201, headers: { "Cache-Control": "no-store" } });
});
