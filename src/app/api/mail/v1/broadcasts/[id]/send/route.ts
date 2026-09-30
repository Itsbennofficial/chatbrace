import { z } from "zod";
import { mailApiRoute } from "@/lib/mail/api";
import { sendBroadcast } from "@/lib/mail/broadcasts";
import { invalid } from "@/lib/mail/api-errors";

export const dynamic = "force-dynamic";

export const POST = mailApiRoute<{ id: string }>(async ({ auth, req, params }) => {
  const p = z.object({ scheduled_at: z.string().datetime({ offset: true }).optional() })
    .safeParse((await req.json().catch(() => ({}))) ?? {});
  if (!p.success) return invalid(p.error);
  const b = await sendBroadcast(auth.accountId, params.id, p.data.scheduled_at ? new Date(p.data.scheduled_at) : null);
  return Response.json({ id: b.id, status: b.status, scheduled_at: b.scheduledAt });
}, { needs: "full" });
