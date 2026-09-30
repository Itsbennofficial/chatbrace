import { z } from "zod";
import { badRequest } from "@/lib/session";
import { mailAppRoute } from "@/lib/mail/app-route";
import { createTemplate } from "@/lib/mail/templates";

export const dynamic = "force-dynamic";

export const POST = mailAppRoute(async ({ session, req }) => {
  const p = z.object({ name: z.string().max(120), subject: z.string().max(998), html: z.string().nullish(), text: z.string().nullish() })
    .safeParse(await req.json().catch(() => null));
  if (!p.success) return badRequest("Name, subject and a body are needed.");
  return Response.json({ template: await createTemplate(session.accountId, p.data) }, { status: 201 });
});
