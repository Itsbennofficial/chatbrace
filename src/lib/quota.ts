import { sql as raw } from "@/db";
import { PLANS, type Tier } from "@/lib/plans";

/**
 * The driver this app uses returns timestamptz as STRINGS and will not
 * serialise a JS Date as a bind parameter — it throws "Received an
 * instance of Date". Drizzle hands us real Dates, so every raw-SQL call
 * has to convert, with an explicit cast so the comparison is unambiguous.
 * Getting this wrong throws on every single message.
 */
const ts = (d: Date) => d.toISOString();

export type QuotaDecision = {
  allowed: boolean;
  isOverage: boolean;
  used: number;
  limit: number;
  reason?: "trial_exhausted" | "no_period";
};

/**
 * Check and increment in ONE atomic statement. Two statements race, and
 * at the boundary that means either double-billing or free messages.
 *
 * The limit is always `quota_override ?? PLANS[tier].messageQuota` —
 * reading the tier constant directly makes every Enterprise account
 * silently inherit a Pro ceiling.
 */
export async function consumeQuota(
  accountId: string,
  tier: Tier,
  quotaOverride: number | null,
  periodStart: Date
): Promise<QuotaDecision> {
  const limit = quotaOverride ?? PLANS[tier].messageQuota;

  const rows = await raw<{ messages_used: number }[]>`
    UPDATE quota_periods
       SET messages_used = messages_used + 1
     WHERE account_id = ${accountId}
       AND period_start = ${ts(periodStart)}::timestamptz
    RETURNING messages_used
  `;

  if (rows.length === 0) {
    return { allowed: false, isOverage: false, used: 0, limit, reason: "no_period" };
  }

  const used = rows[0]!.messages_used;

  // Free trial hard-stops: there is no card to bill an overage against.
  if (tier === "trial" && used > limit) {
    await releaseQuota(accountId, periodStart);
    return { allowed: false, isOverage: false, used: used - 1, limit, reason: "trial_exhausted" };
  }

  // Paid tiers are never cut off mid-period. A chatbot that goes silent
  // during a customer's busiest week costs them more than an overage line.
  const isOverage = used > limit;
  if (isOverage) {
    await raw`
      UPDATE quota_periods
         SET overage_messages = overage_messages + 1
       WHERE account_id = ${accountId} AND period_start = ${ts(periodStart)}::timestamptz
    `;
  }

  return { allowed: true, isOverage, used, limit };
}

/** Give the reservation back when the upstream call failed. Never bill
 *  for a message the customer did not receive. */
export async function releaseQuota(accountId: string, periodStart: Date) {
  await raw`
    UPDATE quota_periods
       SET messages_used = GREATEST(0, messages_used - 1)
     WHERE account_id = ${accountId} AND period_start = ${ts(periodStart)}::timestamptz
  `;
}
