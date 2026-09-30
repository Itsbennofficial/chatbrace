import { z } from "zod";
import { appRoute, badRequest } from "@/lib/session";
import { startCheckout, startRenewalCheckout } from "@/lib/billing/service";
import { BillingError } from "@/lib/billing/provider";
import { rateLimit } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

const Body = z.union([
  z.object({
    tier: z.enum(["starter", "growth", "pro"]),
    interval: z.enum(["monthly", "yearly"]),
  }),
  // Pay the upcoming renewal by hand, e.g. after the saved card was declined.
  z.object({ renew: z.literal(true) }),
]);

export const POST = appRoute(async ({ session, req }) => {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest("Pick a plan and a billing interval.");

  const limit = await rateLimit(`checkout:${session.accountId}`, 10, 600);
  if (!limit.ok) return Response.json({ error: "Too many attempts. Try again in a few minutes." }, { status: 429 });

  try {
    const checkout = "renew" in parsed.data
      ? await startRenewalCheckout(session.accountId, session.email)
      : await startCheckout({
          accountId: session.accountId,
          email: session.email,
          tier: parsed.data.tier,
          interval: parsed.data.interval,
        });
    return Response.json({
      url: checkout.authorizationUrl,
      accessCode: checkout.accessCode,
      reference: checkout.reference,
    });
  } catch (err) {
    if (err instanceof BillingError) {
      return Response.json({ error: err.message }, { status: err.retryable ? 503 : 400 });
    }
    throw err;
  }
});
