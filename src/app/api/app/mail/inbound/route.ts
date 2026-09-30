import { z } from "zod";
import { db, mailInboundRoutes } from "@/db";
import { badRequest } from "@/lib/session";
import { mailAppRoute } from "@/lib/mail/app-route";
import { ensureInboundSlug, inboundAddress } from "@/lib/mail/receive";
import { newWebhookSecret, validateWebhookUrl } from "@/lib/mail/webhooks";
import { MailError } from "@/lib/mail/domains";
import { pgCode, UNIQUE_VIOLATION } from "@/lib/pg-errors";

export const dynamic = "force-dynamic";

export const POST = mailAppRoute(async ({ session, req }) => {
  const p = z.object({ localPart: z.string().regex(/^(\*|[a-z0-9._+-]{1,64})$/i), webhookUrl: z.string().max(2000) })
    .safeParse(await req.json().catch(() => null));
  if (!p.success) return badRequest("An address (letters, digits, . _ + -, or * for everything) and a webhook URL.");
  const url = validateWebhookUrl(p.data.webhookUrl);
  const slug = await ensureInboundSlug(session.accountId);
  try {
    const [r] = await db.insert(mailInboundRoutes).values({
      accountId: session.accountId, localPart: p.data.localPart.toLowerCase(), webhookUrl: url, secret: newWebhookSecret(),
    }).returning();
    return Response.json({ id: r!.id, address: inboundAddress(slug, r!.localPart), secret: r!.secret }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (pgCode(err) === UNIQUE_VIOLATION) throw new MailError("There's already a route for that address.", 409);
    throw err;
  }
});
