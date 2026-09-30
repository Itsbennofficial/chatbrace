import { parseClickToken } from "@/lib/mail/tracking";
import { recordEvent } from "@/lib/mail/events";

export const dynamic = "force-dynamic";

/**
 * Redirect only to a destination carrying a valid signature for this
 * message. Anything else is a 404 — never a redirect — so this can't be an
 * open redirect for phishing mail to hide behind.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const parsed = parseClickToken(token);
  if (!parsed) return new Response("Not found", { status: 404 });
  await recordEvent({ messageId: parsed.messageId, type: "clicked", data: { link: parsed.destination } })
    .catch((err) => console.error("[mail/click]", err));
  return new Response(null, { status: 302, headers: { Location: parsed.destination, "Cache-Control": "no-store" } });
}
