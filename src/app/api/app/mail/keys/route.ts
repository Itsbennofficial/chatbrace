import { z } from "zod";
import { badRequest } from "@/lib/session";
import { mailAppRoute } from "@/lib/mail/app-route";
import { createApiKey } from "@/lib/mail/keys";

export const dynamic = "force-dynamic";

/** The token is in this response and nowhere else, ever. */
export const POST = mailAppRoute(async ({ session, req }) => {
  const p = z.object({
    name: z.string().trim().min(1).max(80),
    permission: z.enum(["sending", "full"]),
    domainId: z.string().uuid().nullish(),
  }).safeParse(await req.json().catch(() => null));
  if (!p.success) return badRequest("Name the key and pick its access.");
  const { key, token } = await createApiKey(session.accountId, p.data);
  return Response.json({ id: key.id, token }, { status: 201, headers: { "Cache-Control": "no-store" } });
});
