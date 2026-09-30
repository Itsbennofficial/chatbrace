import { z } from "zod";
import { mailApiRoute } from "@/lib/mail/api";
import { listContacts, ownedAudience, upsertContact } from "@/lib/mail/audiences";
import { invalid, notFoundBody } from "@/lib/mail/api-errors";

export const dynamic = "force-dynamic";

const view = (c: Awaited<ReturnType<typeof upsertContact>>) => ({
  id: c.id, email: c.email, first_name: c.firstName, last_name: c.lastName,
  unsubscribed: c.unsubscribed, created_at: c.createdAt,
});

export const GET = mailApiRoute<{ id: string }>(async ({ auth, params, req }) => {
  if (!(await ownedAudience(auth.accountId, params.id))) return notFoundBody("audience");
  const after = new URL(req.url).searchParams.get("after") ?? undefined;
  const rows = await listContacts(auth.accountId, params.id, after);
  return Response.json({ data: rows.map(view), next: rows.length === 100 ? rows.at(-1)!.email : null });
}, { needs: "full" });

export const POST = mailApiRoute<{ id: string }>(async ({ auth, params, req }) => {
  if (!(await ownedAudience(auth.accountId, params.id))) return notFoundBody("audience");
  const p = z.object({
    email: z.string().max(320),
    first_name: z.string().max(120).nullish(),
    last_name: z.string().max(120).nullish(),
    unsubscribed: z.boolean().optional(),
  }).safeParse(await req.json().catch(() => null));
  if (!p.success) return invalid(p.error);
  return Response.json(view(await upsertContact(auth.accountId, params.id, p.data)), { status: 201 });
}, { needs: "full" });
