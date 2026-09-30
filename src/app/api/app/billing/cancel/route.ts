import { z } from "zod";
import { appRoute, badRequest } from "@/lib/session";
import { setCancelAtPeriodEnd } from "@/lib/billing/service";
import { BillingError } from "@/lib/billing/provider";

export const dynamic = "force-dynamic";

const Body = z.object({ cancel: z.boolean() });

/** Cancel runs to the end of the paid period, as the terms promise. Reversible until then. */
export const POST = appRoute(async ({ session, req }) => {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid request.");
  try {
    const end = await setCancelAtPeriodEnd(session.accountId, parsed.data.cancel);
    return Response.json({ cancelAtPeriodEnd: parsed.data.cancel, periodEnd: end });
  } catch (err) {
    if (err instanceof BillingError) return badRequest(err.message);
    throw err;
  }
});
