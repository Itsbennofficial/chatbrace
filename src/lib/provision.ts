import { eq } from "drizzle-orm";
import { db, accounts, users, subscriptions, quotaPeriods } from "@/db";
import type { Tier } from "@/lib/plans";

/**
 * Add one calendar month, clamping to the end of a short month so the 31st
 * does not silently roll into the 1st and give someone a free day of quota.
 */
export function addMonths(from: Date, n: number): Date {
  const d = new Date(from);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d;
}

/**
 * Give a brand-new user a billing account, a trial subscription and the
 * first quota period.
 *
 * Better Auth inserts the `users` row itself and knows nothing about any of
 * this, which is why `users.account_id` is nullable. This runs in the
 * create hook AND lazily from requireSession(), so a hook that fails once
 * does not leave a permanently unusable account. It is idempotent: if the
 * user already has an account_id it does nothing.
 */
export async function provisionAccount(opts: {
  userId: string;
  email: string;
  name?: string | null;
  company?: string | null;
  pendingTier?: Tier | null;
}): Promise<string> {
  const existing = await db.select({ accountId: users.accountId })
    .from(users).where(eq(users.id, opts.userId)).limit(1);
  const already = existing[0]?.accountId;
  if (already) return already;

  const displayName =
    opts.company?.trim() ||
    opts.name?.trim() ||
    opts.email.split("@")[1] ||
    opts.email;

  return db.transaction(async (tx) => {
    const [account] = await tx.insert(accounts).values({
      name: displayName,
      billingEmail: opts.email,
      // Recorded, never honoured here — a paid tier needs checkout, which
      // does not exist yet. The dashboard surfaces it as unfinished setup.
      pendingTier: opts.pendingTier && opts.pendingTier !== "trial" ? opts.pendingTier : null,
    }).returning();

    await tx.update(users)
      .set({ accountId: account!.id })
      .where(eq(users.id, opts.userId));

    const now = new Date();
    const end = addMonths(now, 1);

    await tx.insert(subscriptions).values({
      accountId: account!.id,
      tier: "trial",
      billingInterval: "monthly",
      provider: "paystack",
      status: "trialing",
      billingPeriodStart: now,
      billingPeriodEnd: end,
    });

    // Quota rolls on the MONTHLY anniversary regardless of billing cadence.
    // For a trial the two happen to coincide; for an annual plan they must not.
    await tx.insert(quotaPeriods).values({
      accountId: account!.id,
      periodStart: now,
      periodEnd: end,
    });

    return account!.id;
  });
}
