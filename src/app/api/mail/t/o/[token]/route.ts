import { parseOpenToken } from "@/lib/mail/tracking";
import { recordEvent } from "@/lib/mail/events";

export const dynamic = "force-dynamic";

// 1×1 transparent GIF.
const GIF = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");

/**
 * Always answers with the pixel — valid token or not — so the endpoint
 * reveals nothing about which messages exist. No IP is stored.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const messageId = parseOpenToken(token);
  if (messageId) {
    await recordEvent({ messageId, type: "opened" }).catch((err) => console.error("[mail/open]", err));
  }
  return new Response(new Uint8Array(GIF), {
    headers: { "Content-Type": "image/gif", "Cache-Control": "no-store, max-age=0", "Content-Length": String(GIF.length) },
  });
}
