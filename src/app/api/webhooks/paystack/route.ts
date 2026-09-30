import { eq } from "drizzle-orm";
import { db, webhookEvents } from "@/db";
import { getBilling } from "@/lib/billing/paystack";
import { settle } from "@/lib/billing/service";

export const dynamic = "force-dynamic";

/**
 * Paystack retries anything that is not a 200 for 72 hours. So: 401 for a bad
 * signature (never processed, never retried into success), 500 when OUR side
 * failed (so it comes back), 200 for everything handled or deliberately
 * ignored.
 */
export async function POST(req: Request) {
  const raw = Buffer.from(await req.arrayBuffer());
  const billing = getBilling();

  if (!billing.verifyWebhook(raw, req.headers.get("x-paystack-signature"))) {
    return new Response("invalid signature", { status: 401 });
  }

  let event: { event?: string; data?: { id?: number | string; reference?: string } };
  try {
    event = JSON.parse(raw.toString("utf8"));
  } catch {
    return new Response("bad json", { status: 400 });
  }

  const type = event.event ?? "unknown";
  const reference = event.data?.reference;
  // Paystack events carry no event id of their own; type + transaction id is
  // stable across its retries.
  const dedupeKey = `paystack:${type}:${event.data?.id ?? reference ?? "?"}`;

  const seen = await db.select({ id: webhookEvents.id }).from(webhookEvents)
    .where(eq(webhookEvents.providerEventId, dedupeKey)).limit(1);
  if (seen.length > 0) return new Response("ok (duplicate)", { status: 200 });

  try {
    if (type === "charge.success" && reference) {
      // settle() re-verifies with Paystack itself; the webhook body is a
      // prompt to look, never the evidence.
      await settle(reference);
    }
    // Recorded AFTER processing: recording first would make a failed attempt
    // look handled, and Paystack's retry would then be thrown away.
    await db.insert(webhookEvents).values({ providerEventId: dedupeKey, type })
      .onConflictDoNothing();
    return new Response("ok", { status: 200 });
  } catch (err) {
    console.error("[webhooks/paystack]", type, reference, err);
    return new Response("error", { status: 500 });
  }
}
