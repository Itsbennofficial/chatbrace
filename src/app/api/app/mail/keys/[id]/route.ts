import { notFound } from "@/lib/session";
import { mailAppRoute } from "@/lib/mail/app-route";
import { revokeApiKey } from "@/lib/mail/keys";

export const dynamic = "force-dynamic";

export const DELETE = mailAppRoute<{ id: string }>(async ({ session, params }) => {
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) return notFound();
  await revokeApiKey(session.accountId, params.id);
  return Response.json({ ok: true });
});
