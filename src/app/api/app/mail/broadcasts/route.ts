import { z } from "zod";
import { badRequest } from "@/lib/session";
import { mailAppRoute } from "@/lib/mail/app-route";
import { createBroadcast } from "@/lib/mail/broadcasts";

export const dynamic = "force-dynamic";

export const POST = mailAppRoute(async ({ session, req }) => {
  const p = z.object({
    name: z.string().min(1).max(120), audienceId: z.string().uuid(), from: z.string().max(320),
    replyTo: z.string().max(320).nullish(), subject: z.string().min(1).max(998),
    html: z.string().nullish(), text: z.string().nullish(),
  }).safeParse(await req.json().catch(() => null));
  if (!p.success) return badRequest("Name, audience, from, subject and a body are needed.");
  return Response.json({ broadcast: await createBroadcast(session.accountId, p.data) }, { status: 201 });
});
