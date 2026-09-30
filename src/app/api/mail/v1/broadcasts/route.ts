import { z } from "zod";
import { mailApiRoute } from "@/lib/mail/api";
import { createBroadcast } from "@/lib/mail/broadcasts";
import { invalid } from "@/lib/mail/api-errors";

export const dynamic = "force-dynamic";

export const POST = mailApiRoute(async ({ auth, req }) => {
  const p = z.object({
    name: z.string().min(1).max(120),
    audience_id: z.string().uuid(),
    from: z.string().max(320),
    reply_to: z.string().max(320).nullish(),
    subject: z.string().min(1).max(998),
    html: z.string().nullish(),
    text: z.string().nullish(),
  }).safeParse(await req.json().catch(() => null));
  if (!p.success) return invalid(p.error);
  const b = await createBroadcast(auth.accountId, {
    name: p.data.name, audienceId: p.data.audience_id, from: p.data.from, replyTo: p.data.reply_to,
    subject: p.data.subject, html: p.data.html, text: p.data.text,
  });
  return Response.json({ id: b.id, status: b.status }, { status: 201 });
}, { needs: "full" });
