import { and, eq, isNull } from "drizzle-orm";
import { db, accounts, quotaPeriods } from "@/db";
import { sendQuotaWarningEmail } from "@/lib/email";

/**
 * Email once at 80% and once at 100% of the period's quota.
 *
 * Each level is CLAIMED with a conditional UPDATE before anything is sent,
 * so it goes out exactly once — even when a failed upstream call releases a
 * reservation and the counter walks back over the threshold.
 */
export async function maybeWarnQuota(opts: {
  accountId: string;
  periodStart: Date;
  used: number;
  limit: number;
  paid: boolean;
}) {
  const { accountId, periodStart, used, limit, paid } = opts;
  if (limit <= 0) return;

  const level: 80 | 100 | null =
    used >= limit ? 100 : used >= Math.ceil(limit * 0.8) ? 80 : null;
  if (!level) return;

  const scope = and(eq(quotaPeriods.accountId, accountId), eq(quotaPeriods.periodStart, periodStart));
  const claimed = await db.update(quotaPeriods)
    .set(level === 100 ? { warned100At: new Date() } : { warned80At: new Date() })
    .where(and(scope, isNull(level === 100 ? quotaPeriods.warned100At : quotaPeriods.warned80At)))
    .returning({ id: quotaPeriods.id });
  if (claimed.length === 0) return;

  // Jumping straight past 80% must not send an 80% email AFTER the 100% one.
  if (level === 100) {
    await db.update(quotaPeriods).set({ warned80At: new Date() })
      .where(and(scope, isNull(quotaPeriods.warned80At)));
  }

  const [account] = await db.select({ email: accounts.billingEmail }).from(accounts)
    .where(eq(accounts.id, accountId)).limit(1);
  if (!account) return;
  await sendQuotaWarningEmail({ to: account.email, pct: level, used, limit, paid });
}
