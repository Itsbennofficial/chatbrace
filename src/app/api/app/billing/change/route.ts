import { z } from "zod";
import { appRoute, badRequest } from "@/lib/session";
import { schedulePlanChange } from "@/lib/billing/service";
import { BillingError } from "@/lib/billing/provider";

export const dynamic = "force-dynamic";

const Body = z.object({
  tier: z.enum(["starter", "growth", "pro"]),
  interval: z.enum(["monthly", "yearly"]),
});

/** Paid -> paid changes take effect at the next renewal. */
export const POST = appRoute(async ({ session, req }) => {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest("Pick a plan and a billing interval.");
  try {
    const effective = await schedulePlanChange(session.accountId, parsed.data.tier, parsed.data.interval);
    return Response.json({ effective });
  } catch (err) {
    if (err instanceof BillingError) return badRequest(err.message);
    throw err;
  }
});
