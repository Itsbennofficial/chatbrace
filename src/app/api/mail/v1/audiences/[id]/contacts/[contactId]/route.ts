import { mailApiRoute } from "@/lib/mail/api";
import { deleteContact, ownedAudience } from "@/lib/mail/audiences";
import { notFoundBody } from "@/lib/mail/api-errors";

export const dynamic = "force-dynamic";

export const DELETE = mailApiRoute<{ id: string; contactId: string }>(async ({ auth, params }) => {
  if (!(await ownedAudience(auth.accountId, params.id))) return notFoundBody("audience");
  if (!/^[0-9a-f-]{36}$/i.test(params.contactId)) return notFoundBody("contact");
  await deleteContact(auth.accountId, params.contactId);
  return Response.json({ id: params.contactId, deleted: true });
}, { needs: "full" });
