import { randomUUID } from "node:crypto";
import { and, eq, gt, inArray } from "drizzle-orm";
import { db, accounts, subscriptions, quotaPeriods, payments } from "@/db";
import { PLANS, OVERAGE_PER_1K_CENTS, type Tier } from "@/lib/plans";
import { addMonths } from "@/lib/provision";
import { site } from "@/lib/site";
import { getBilling } from "./paystack";
import { BillingError, type ChargeResult, type CheckoutStart, type SavedCard } from "./provider";

export const CURRENCY = (process.env.BILLING_CURRENCY || "USD").toUpperCase();
/** Renewal is attempted this many days before the period ends. */
export const RENEW_LEAD_DAYS = 3;

export type Interval = "monthly" | "yearly";
export const PAID_TIERS: Tier[] = ["starter", "growth", "pro"];

export const intervalMonths = (i: Interval) => (i === "yearly" ? 12 : 1);

export function priceCents(tier: Tier, interval: Interval): number {
  const plan = PLANS[tier];
  const cents = interval === "yearly" ? plan.yearly : plan.monthly;
  if (!PAID_TIERS.includes(tier) || cents === null || cents <= 0) {
    throw new BillingError(`${plan.name} can't be bought online.`, false);
  }
  return cents;
}

const DAY = 86_400_000;
export const renewalDueAt = (periodEnd: Date) => new Date(periodEnd.getTime() - RENEW_LEAD_DAYS * DAY);

/** Paystack allows only - . = and alphanumerics. UUIDs are hex and hyphens. */
const ymd = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");
/** Left on a still-pending payment whose provider record didn't match. Needs a human. */
export const MISMATCH_MESSAGE = "Amount, currency or payment id did not match.";

export const refs = {
  checkout: () => `cb-co-${randomUUID()}`,
  /** Every automatic renewal attempt for one period shares this prefix. */
  renewalPrefix: (subId: string, periodEnd: Date) => `cb-rn-${subId}-${ymd(periodEnd)}-`,
  renewal: (subId: string, periodEnd: Date, attempt: number) =>
    `${refs.renewalPrefix(subId, periodEnd)}${attempt}`,
  overage: (periodId: string, attempt: number) => `cb-ov-${periodId}-${attempt}`,
};

type Sub = typeof subscriptions.$inferSelect;

export function savedCard(sub: Sub): Pick<SavedCard, "code" | "email"> | null {
  return sub.providerAuthorizationRef && sub.providerAuthorizationEmail
    ? { code: sub.providerAuthorizationRef, email: sub.providerAuthorizationEmail }
    : null;
}

const cardColumns = (card: SavedCard | null) =>
  card
    ? {
        providerAuthorizationRef: card.code,
        providerAuthorizationEmail: card.email,
        cardBrand: card.brand,
        cardLast4: card.last4,
        cardExp: card.exp,
      }
    : {};

/* ---------------------------------------------------------------- checkout */

/**
 * First purchase, or restarting a lapsed plan. Writes the pending payment row
 * BEFORE the customer sees checkout, so whichever of the callback or the
 * webhook arrives first has something to settle against.
 */
export async function startCheckout(opts: {
  accountId: string;
  email: string;
  tier: Tier;
  interval: Interval;
}): Promise<CheckoutStart> {
  const billing = getBilling();
  if (!billing.configured) throw new BillingError("Payments aren't switched on yet.", false);

  const amountCents = priceCents(opts.tier, opts.interval);
  const [sub] = await db.select().from(subscriptions)
    .where(eq(subscriptions.accountId, opts.accountId)).limit(1);

  // An active paid plan changes at renewal instead — see schedulePlanChange.
  if (sub && sub.status === "active" && PAID_TIERS.includes(sub.tier as Tier)) {
    throw new BillingError("You already have a paid plan. Change it from the billing page.", false);
  }

  const reference = refs.checkout();
  const [payment] = await db.insert(payments).values({
    accountId: opts.accountId,
    subscriptionId: sub?.id ?? null,
    kind: "checkout",
    reference,
    amountCents,
    currency: CURRENCY,
    tier: opts.tier,
    billingInterval: opts.interval,
    customerEmail: opts.email,
  }).returning();

  return initializeOrFail(payment!.id, () => billing.startCheckout({
    email: opts.email,
    amountCents,
    currency: CURRENCY,
    reference,
    callbackUrl: `${site.url}/api/billing/callback`,
    metadata: { paymentId: payment!.id, accountId: opts.accountId, kind: "checkout" },
  }));
}

/** If the provider refuses to open a checkout, close the row we just wrote. */
async function initializeOrFail(
  paymentId: string,
  open: () => Promise<CheckoutStart>
): Promise<CheckoutStart> {
  try {
    return await open();
  } catch (err) {
    await db.update(payments).set({
      status: "failed",
      gatewayMessage: "Checkout could not be started.",
      settledAt: new Date(),
    }).where(and(eq(payments.id, paymentId), eq(payments.status, "pending")));
    throw err;
  }
}

/* ------------------------------------------------------------------ settle */

export type SettleOutcome = "applied" | "already" | "pending" | "failed" | "unknown" | "mismatch";

/**
 * The one place money becomes a plan. Idempotent, and safe to call from the
 * browser callback, the webhook and the renewal job concurrently: the
 * pending -> success flip is a conditional UPDATE inside the same
 * transaction as its effect, so exactly one caller applies it.
 *
 * `known` lets a caller that already verified pass the result in, rather
 * than asking the provider twice.
 */
export async function settle(reference: string, known?: ChargeResult): Promise<SettleOutcome> {
  const [payment] = await db.select().from(payments)
    .where(eq(payments.reference, reference)).limit(1);
  // Not ours. A webhook for a transaction we never created is ignored.
  if (!payment) return "unknown";
  if (payment.status === "success" || payment.status === "waived") return "already";

  let result = known;
  if (!result) {
    try {
      result = await getBilling().verify(reference);
    } catch (err) {
      if (err instanceof BillingError && err.notFound) {
        // The provider has never seen this reference, so nothing was charged:
        // typically a charge request that timed out before it arrived. Closing
        // it is what lets the next attempt go ahead instead of waiting forever.
        await db.update(payments).set({
          status: "failed",
          gatewayMessage: "The payment provider has no record of this charge.",
          settledAt: new Date(),
        }).where(and(eq(payments.id, payment.id), eq(payments.status, "pending")));
        return "failed";
      }
      throw err;
    }
  }

  // Integrity: the provider must agree on exactly what was paid. The amount
  // is set server-side at initialize, but trusting it here without checking
  // is how a tampered or mis-routed transaction buys a plan it didn't pay for.
  const metaPaymentId = result.metadata.paymentId;
  if (
    result.amountCents !== payment.amountCents ||
    result.currency !== payment.currency ||
    (metaPaymentId !== undefined && metaPaymentId !== payment.id)
  ) {
    console.error("[billing] MISMATCH", {
      reference, expected: [payment.amountCents, payment.currency, payment.id],
      got: [result.amountCents, result.currency, metaPaymentId],
    });
    await db.update(payments).set({ gatewayMessage: MISMATCH_MESSAGE })
      .where(and(eq(payments.id, payment.id), eq(payments.status, "pending")));
    return "mismatch";
  }

  if (result.outcome === "pending") return "pending";

  if (result.outcome === "failed") {
    await db.update(payments).set({
      status: "failed",
      gatewayMessage: result.message,
      settledAt: new Date(),
    }).where(and(eq(payments.id, payment.id), eq(payments.status, "pending")));
    return "failed";
  }

  return db.transaction(async (tx) => {
    // From 'failed' too: if the provider now says success, the money arrived
    // and must be applied — skipping it would keep a payment and deliver
    // nothing. Only success/waived are final (returned "already" above).
    const flipped = await tx.update(payments).set({
      status: "success", settledAt: new Date(), gatewayMessage: null,
    })
      .where(and(eq(payments.id, payment.id), inArray(payments.status, ["pending", "failed"])))
      .returning({ id: payments.id });
    if (flipped.length === 0) return "already" as const;

    const now = new Date();

    if (payment.kind === "checkout") {
      if (!payment.accountId) return "applied" as const;
      const interval = payment.billingInterval as Interval;
      const months = intervalMonths(interval);
      const end = addMonths(now, months);

      await tx.update(subscriptions).set({
        tier: payment.tier!,
        billingInterval: interval,
        provider: "paystack",
        status: "active",
        anchorAt: now,
        monthsPaid: months,
        billingPeriodStart: now,
        billingPeriodEnd: end,
        nextChargeAt: renewalDueAt(end),
        chargeAttempts: 0,
        pastDueAt: null,
        cancelAtPeriodEnd: false,
        scheduledTier: null,
        scheduledInterval: null,
        providerSubscriptionRef: result.customerRef,
        ...cardColumns(result.card),
        updatedAt: now,
      }).where(eq(subscriptions.accountId, payment.accountId));

      // Close whatever period covers "now" at exactly now, then open the paid
      // one at now. Two periods both covering now would make the chat route
      // pick the old trial row and keep enforcing the trial's 100.
      await tx.update(quotaPeriods).set({ periodEnd: now })
        .where(and(eq(quotaPeriods.accountId, payment.accountId), gt(quotaPeriods.periodEnd, now)));
      await tx.insert(quotaPeriods).values({
        accountId: payment.accountId,
        periodStart: now,
        periodEnd: addMonths(now, 1),
      }).onConflictDoNothing();

      await tx.update(accounts).set({ pendingTier: null })
        .where(eq(accounts.id, payment.accountId));
    }

    if (payment.kind === "renewal" && payment.subscriptionId) {
      const [sub] = await tx.select().from(subscriptions)
        .where(eq(subscriptions.id, payment.subscriptionId)).limit(1);
      if (sub?.anchorAt) {
        const interval = payment.billingInterval as Interval;
        const monthsPaid = sub.monthsPaid + intervalMonths(interval);
        const end = addMonths(sub.anchorAt, monthsPaid);
        await tx.update(subscriptions).set({
          tier: payment.tier!,
          billingInterval: interval,
          status: "active",
          monthsPaid,
          billingPeriodStart: sub.billingPeriodEnd,
          billingPeriodEnd: end,
          nextChargeAt: renewalDueAt(end),
          chargeAttempts: 0,
          pastDueAt: null,
          scheduledTier: null,
          scheduledInterval: null,
          ...cardColumns(result.card),
          updatedAt: now,
        }).where(eq(subscriptions.id, sub.id));
      }
    }

    if (payment.kind === "overage" && payment.quotaPeriodId) {
      await tx.update(quotaPeriods).set({ overageChargedAt: now, overageFlaggedAt: null })
        .where(eq(quotaPeriods.id, payment.quotaPeriodId));
    }

    return "applied" as const;
  });
}

/**
 * Pay the upcoming renewal by hand — for when the saved card was declined, or
 * there is no reusable card. On success settle() extends the period exactly
 * as an automatic renewal would, and stores the new card for next time.
 *
 * Its reference prefix is `cb-rp-`, distinct from the job's `cb-rn-`, so an
 * abandoned manual checkout never blocks the automatic retries.
 */
export async function startRenewalCheckout(accountId: string, email: string): Promise<CheckoutStart> {
  const billing = getBilling();
  if (!billing.configured) throw new BillingError("Payments aren't switched on yet.", false);

  const [sub] = await db.select().from(subscriptions)
    .where(eq(subscriptions.accountId, accountId)).limit(1);
  if (!sub || sub.status !== "active" || !PAID_TIERS.includes(sub.tier as Tier)) {
    throw new BillingError("There's no active paid plan to renew.", false);
  }
  const tier = (sub.scheduledTier ?? sub.tier) as Tier;
  const interval = (sub.scheduledInterval ?? sub.billingInterval) as Interval;
  const amountCents = priceCents(tier, interval);
  const reference = `cb-rp-${randomUUID()}`;

  const [payment] = await db.insert(payments).values({
    accountId, subscriptionId: sub.id, kind: "renewal", reference, amountCents,
    currency: CURRENCY, tier, billingInterval: interval, customerEmail: email,
  }).returning();

  return initializeOrFail(payment!.id, () => billing.startCheckout({
    email, amountCents, currency: CURRENCY, reference,
    callbackUrl: `${site.url}/api/billing/callback`,
    metadata: { paymentId: payment!.id, accountId, kind: "renewal" },
  }));
}

/* ------------------------------------------------------- plan management */

/** Between paid tiers, changes land at the next renewal. No proration. */
export async function schedulePlanChange(accountId: string, tier: Tier, interval: Interval) {
  priceCents(tier, interval); // throws for tiers that can't be bought
  const [sub] = await db.select().from(subscriptions)
    .where(eq(subscriptions.accountId, accountId)).limit(1);
  if (!sub || sub.status !== "active" || !PAID_TIERS.includes(sub.tier as Tier)) {
    throw new BillingError("There's no active paid plan to change.", false);
  }
  const same = sub.tier === tier && sub.billingInterval === interval;
  await db.update(subscriptions).set({
    scheduledTier: same ? null : tier,
    scheduledInterval: same ? null : interval,
    // Changing plan is a decision to stay: it cancels a pending cancellation.
    cancelAtPeriodEnd: false,
    updatedAt: new Date(),
  }).where(eq(subscriptions.id, sub.id));
  return sub.billingPeriodEnd;
}

export async function setCancelAtPeriodEnd(accountId: string, cancel: boolean) {
  const rows = await db.update(subscriptions).set({ cancelAtPeriodEnd: cancel, updatedAt: new Date() })
    .where(and(
      eq(subscriptions.accountId, accountId),
      eq(subscriptions.status, "active"),
      eq(subscriptions.provider, "paystack"),
    ))
    .returning({ end: subscriptions.billingPeriodEnd });
  if (rows.length === 0) throw new BillingError("There's no active paid plan to change.", false);
  return rows[0]!.end;
}

/** Overage is pro-rata to the cent. Under a dollar is waived, not carried. */
export function overageCents(overageMessages: number, perThousandCents = OVERAGE_PER_1K_CENTS): number {
  return Math.ceil((overageMessages * perThousandCents) / 1000);
}
export const OVERAGE_MINIMUM_CENTS = 100;

