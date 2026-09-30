import { mailApiRoute } from "@/lib/mail/api";
import { cancelScheduled } from "@/lib/mail/send";

export const dynamic = "force-dynamic";

export const POST = mailApiRoute<{ id: string }>(async ({ auth, params }) => {
  await cancelScheduled(auth.accountId, params.id);
  return Response.json({ id: params.id, status: "cancelled" });
}, { needs: "full" });
