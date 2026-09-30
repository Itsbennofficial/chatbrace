import { z } from "zod";
import { badRequest, notFound } from "@/lib/session";
import { mailAppRoute } from "@/lib/mail/app-route";
import { importContacts, ownedAudience } from "@/lib/mail/audiences";

export const dynamic = "force-dynamic";

export const POST = mailAppRoute<{ id: string }>(async ({ session, req, params }) => {
  if (!(await ownedAudience(session.accountId, params.id))) return notFound();
  const p = z.object({ csv: z.string().max(2_000_000) }).safeParse(await req.json().catch(() => null));
  if (!p.success) return badRequest("Paste one contact per line: email,first,last.");
  return Response.json(await importContacts(session.accountId, params.id, p.data.csv));
});
