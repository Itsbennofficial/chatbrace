import { mailAppRoute } from "@/lib/mail/app-route";
import { sendBroadcast } from "@/lib/mail/broadcasts";

export const dynamic = "force-dynamic";

export const POST = mailAppRoute<{ id: string }>(async ({ session, params }) => {
  const b = await sendBroadcast(session.accountId, params.id, null);
  return Response.json({ status: b.status });
});
