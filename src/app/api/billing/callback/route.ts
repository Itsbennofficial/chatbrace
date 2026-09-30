import { settle } from "@/lib/billing/service";
import { BillingError } from "@/lib/billing/provider";
import { site } from "@/lib/site";

export const dynamic = "force-dynamic";

/**
 * Where Paystack sends the customer's browser after checkout.
 *
 * Deliberately needs no session: settlement is idempotent and decided by the
 * payment row plus a server-side verify, never by who is calling. If the
 * customer's cookie expired mid-checkout the payment still lands — and the
 * webhook would settle it anyway. The redirect target is fixed, so this can
 * never be used as an open redirect.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const reference = url.searchParams.get("reference") ?? url.searchParams.get("trxref") ?? "";
  const dest = new URL("/dashboard/billing", site.url);

  if (!/^cb-[a-z]{2}-[0-9a-f-]{36}(-\d{8}-\d+)?$/.test(reference)) {
    dest.searchParams.set("payment", "unknown");
    return Response.redirect(dest, 303);
  }

  let outcome: string;
  try {
    outcome = await settle(reference);
  } catch (err) {
    console.error("[billing/callback]", err);
    // Not lost: the payment row is pending and the webhook will settle it.
    outcome = err instanceof BillingError && err.retryable ? "pending" : "error";
  }
  dest.searchParams.set("payment", outcome === "already" ? "applied" : outcome);
  return Response.redirect(dest, 303);
}
