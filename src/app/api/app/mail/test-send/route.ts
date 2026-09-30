import { z } from "zod";
import { badRequest } from "@/lib/session";
import { mailAppRoute } from "@/lib/mail/app-route";
import { queueEmail } from "@/lib/mail/send";
import { rateLimit } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

/** A test email from the dashboard — to the signed-in user's own address only. */
export const POST = mailAppRoute(async ({ session, req }) => {
  const p = z.object({ from: z.string().max(320) }).safeParse(await req.json().catch(() => null));
  if (!p.success) return badRequest("Pick a verified domain to send from.");
  const limit = await rateLimit(`mailtest:${session.accountId}`, 10, 3600);
  if (!limit.ok) return Response.json({ error: "That's enough test emails for this hour." }, { status: 429 });
  const { id } = await queueEmail({
    accountId: session.accountId,
    input: {
      from: p.data.from,
      to: session.email,
      subject: "Your ChatBrace Mail test",
      text: "If you're reading this, your domain is signing and sending correctly.",
      html: "<p>If you're reading this, your domain is signing and sending correctly.</p>",
    },
  });
  return Response.json({ id, to: session.email });
});
