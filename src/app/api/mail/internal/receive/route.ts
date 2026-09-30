import { internalCallAllowed } from "@/lib/mail/internal";
import { handleIncoming, MAX_INBOUND_BYTES } from "@/lib/mail/receive";

export const dynamic = "force-dynamic";

/**
 * Postfix's pipe transport hands every message for our domains here: bounces,
 * complaints, unsubscribe-by-mail, and customers' inbound mail. The envelope
 * recipient comes from Postfix, never from the message.
 *
 * 5xx makes the pipe script exit EX_TEMPFAIL, so Postfix keeps the message
 * and retries — nothing is lost if the app is restarting.
 */
export async function POST(req: Request) {
  if (!internalCallAllowed(req)) return new Response("Not found", { status: 404 });

  const envelopeTo = req.headers.get("x-envelope-to") ?? "";
  if (!/^[^\s@]+@[^\s@]+$/.test(envelopeTo)) return new Response("bad envelope", { status: 400 });

  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > MAX_INBOUND_BYTES) return new Response("too large", { status: 413 });
  const raw = Buffer.from(await req.arrayBuffer());
  if (raw.length > MAX_INBOUND_BYTES) return new Response("too large", { status: 413 });

  try {
    return Response.json(await handleIncoming(envelopeTo, raw));
  } catch (err) {
    console.error("[mail/receive]", err);
    return new Response("temporary failure", { status: 503 });
  }
}
