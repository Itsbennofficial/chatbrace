import { and, asc, desc, eq, gt, gte, inArray, isNotNull, isNull, like, lt, lte, ne, or } from "drizzle-orm";
import { db, accounts, subscriptions, quotaPeriods, payments } from "@/db";
import { PLANS, type Tier } from "@/lib/plans";
import { addMonths } from "@/lib/provision";
import { getBilling } from "@/lib/billing/paystack";
import { BillingError, type ChargeResult } from "@/lib/billing/provider";
import {
  CURRENCY, PAID_TIERS, priceCents, refs, savedCard, settle,
  overageCents, OVERAGE_MINIMUM_CENTS, MISMATCH_MESSAGE, type Interval,
} from "@/lib/billing/service";
import { sendRenewalFailedEmail, sendPastDueEmail, sendTrialEndedEmail } from "@/lib/email";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
export const MAX_OVERAGE_ATTEMPTS = 5;

type Sub = typeof subscriptions.$inferSelect;

async function billingEmail(accountId: string): Promise<string | null> {
  const [a] = await db.select({ email: accounts.billingEmail }).from(accounts)
    .where(eq(accounts.id, accountId)).limit(1);
  return a?.email ?? null;
}

/**
 * Tomorrow — but the last attempt must land on the deadline day itself, so
 * "retry daily until the end of the period" includes the final day. Past the
 * end, the expiry sweep takes over.
 */
export function nextAttemptAt(now: Date, periodEnd: Date): Date {
  const tomorrow = new Date(now.getTime() + DAY);
  const lastChance = new Date(periodEnd.getTime() - 2 * HOUR);
  if (tomorrow < lastChance) return tomorrow;
  if (lastChance.getTime() > now.getTime() + HOUR) return lastChance;
  return tomorrow;
}

/* ================================================================ renewals */

type RenewResult = "renewed" | "failed" | "pending" | "noCard";

export async function runRenewals(now = new Date()) {
  // No provider, no attempt. Without this guard a missing key would record
  // every renewal as a declined payment and email customers that their card
  // failed — when nothing was ever tried.
  if (!getBilling().configured) return { skipped: "payments not configured" };

  const due = await db.select().from(subscriptions).where(and(
    eq(subscriptions.provider, "paystack"),       // never 'manual' — Enterprise is invoiced by hand
    eq(subscriptions.status, "active"),
    eq(subscriptions.cancelAtPeriodEnd, false),
    inArray(subscriptions.tier, PAID_TIERS),
    lte(subscriptions.nextChargeAt, now),
    gt(subscriptions.billingPeriodEnd, now),
  ));

  const summary = { due: due.length, renewed: 0, failed: 0, pending: 0, noCard: 0, errors: 0 };
  for (const sub of due) {
    try {
      summary[await renewOne(sub, now)]++;
    } catch (err) {
      // Left exactly as it was: next run tries again from the same state.
      summary.errors++;
      console.error("[jobs/renewal]", sub.id, err);
    }
  }
  return summary;
}

async function schedule(sub: Sub, now: Date, attempts: number) {
  await db.update(subscriptions).set({
    chargeAttempts: attempts,
    nextChargeAt: nextAttemptAt(now, sub.billingPeriodEnd),
    updatedAt: now,
  }).where(eq(subscriptions.id, sub.id));
}

async function recordFailure(sub: Sub, now: Date, attempts: number, reason: string | null) {
  await schedule(sub, now, attempts);
  // Email on the FIRST failure of this period, while there is time to fix it.
  const failures = await db.select({ id: payments.id }).from(payments).where(and(
    eq(payments.subscriptionId, sub.id),
    eq(payments.status, "failed"),
    like(payments.reference, `${refs.renewalPrefix(sub.id, sub.billingPeriodEnd)}%`),
  ));
  if (failures.length <= 1) {
    const to = await billingEmail(sub.accountId);
    if (to) {
      await sendRenewalFailedEmail({
        to,
        planName: PLANS[(sub.scheduledTier ?? sub.tier) as Tier].name,
        periodEnd: sub.billingPeriodEnd,
        reason,
      });
    }
  }
}

async function renewOne(sub: Sub, now: Date): Promise<RenewResult> {
  // 1. Anything this job charged before and has not heard back about is
  //    resolved FIRST. Charging again while one is still pending is exactly
  //    how a customer ends up paying twice.
  const pendings = await db.select().from(payments).where(and(
    eq(payments.subscriptionId, sub.id),
    eq(payments.kind, "renewal"),
    eq(payments.status, "pending"),
    like(payments.reference, "cb-rn-%"),
  ));
  for (const p of pendings) {
    const r = await settle(p.reference);
    if (r === "applied" || r === "already") return "renewed";
    if (r === "pending" || r === "mismatch") {
      // Do not charge again. A mismatch needs a human, not a second charge.
      await schedule(sub, now, sub.chargeAttempts);
      return "pending";
    }
    // "failed" / "unknown": that attempt is closed; carry on to a new one.
  }

  const attempt = sub.chargeAttempts + 1;
  const card = savedCard(sub);
  if (!card) {
    await recordFailure(sub, now, attempt, "there's no saved card to charge");
    return "noCard";
  }

  const tier = (sub.scheduledTier ?? sub.tier) as Tier;
  const interval = (sub.scheduledInterval ?? sub.billingInterval) as Interval;
  const amountCents = priceCents(tier, interval);
  const reference = refs.renewal(sub.id, sub.billingPeriodEnd, attempt);

  // 2. Written before the call. If the row already exists, an earlier run
  //    died after writing it — the charge may be out there, so verify it and
  //    never re-send under the same reference.
  const inserted = await db.insert(payments).values({
    accountId: sub.accountId,
    subscriptionId: sub.id,
    kind: "renewal",
    reference,
    amountCents,
    currency: CURRENCY,
    tier,
    billingInterval: interval,
    customerEmail: card.email,
  }).onConflictDoNothing().returning({ id: payments.id });

  if (inserted.length === 0) {
    const r = await settle(reference);
    if (r === "applied" || r === "already") return "renewed";
    if (r === "failed") { await recordFailure(sub, now, attempt, null); return "failed"; }
    await schedule(sub, now, attempt);
    return "pending";
  }

  // 3. Charge.
  let result: ChargeResult;
  try {
    result = await getBilling().chargeSavedCard({
      card, amountCents, currency: CURRENCY, reference,
      metadata: { paymentId: inserted[0]!.id, accountId: sub.accountId, kind: "renewal" },
    });
  } catch (err) {
    if (err instanceof BillingError && !err.retryable) {
      // Refused outright (a revoked card, say): nothing was charged.
      await db.update(payments).set({ status: "failed", gatewayMessage: err.message, settledAt: now })
        .where(and(eq(payments.reference, reference), eq(payments.status, "pending")));
      await recordFailure(sub, now, attempt, err.message);
      return "failed";
    }
    // Timed out or unreachable: it MAY have gone through. The row stays
    // pending and step 1 of the next run verifies it before anything else.
    await schedule(sub, now, attempt);
    return "pending";
  }

  const outcome = await settle(reference, result);
  if (outcome === "applied" || outcome === "already") return "renewed";
  if (outcome === "failed") { await recordFailure(sub, now, attempt, result.message); return "failed"; }
  await schedule(sub, now, attempt);
  return "pending";
}

/* ================================================================== expiry */

/* ------------------------------------------------------------- reconcile */

/** Give the popup time to report success itself before we go and ask. */
const RECONCILE_MIN_AGE = 2 * 60_000;
/** An unpaid checkout still open after this gets one last look, then is closed. */
const RECONCILE_GIVE_UP = DAY;

/**
 * Payments the CUSTOMER started — first purchase (cb-co-) and "pay now"
 * (cb-rp-) — are settled when their browser comes back or when the webhook
 * arrives. Neither is guaranteed: a customer can pay and close the tab, and a
 * Paystack account has ONE webhook URL, which may belong to another site on
 * the same account (it does: 7lorence.com). Without this, that customer is
 * charged and never gets their plan. So ask Paystack directly.
 *
 * Only SUCCESS is acted on inside the window. Paystack reports "abandoned"
 * for a checkout the customer simply hasn't finished — still typing, or in a
 * 3-D Secure step — and a declined card can be retried in the same popup.
 * settle() rightly calls those failed when the customer comes BACK; a job
 * polling mid-checkout must not.
 *
 * Automatic renewals (cb-rn-) and overage (cb-ov-) need none of this: the job
 * that charges them verifies its own pending attempts before charging again.
 */
export async function runReconcile(now = new Date()) {
  const billing = getBilling();
  if (!billing.configured) return { skipped: "payments not configured" };

  const ours = and(
    eq(payments.status, "pending"),
    or(like(payments.reference, "cb-co-%"), like(payments.reference, "cb-rp-%")),
    // A mismatch waits for a human; asking again every run changes nothing.
    or(isNull(payments.gatewayMessage), ne(payments.gatewayMessage, MISMATCH_MESSAGE)),
  );
  const cols = { id: payments.id, reference: payments.reference };
  const giveUp = new Date(now.getTime() - RECONCILE_GIVE_UP);
  // Newest first: the customer who has just paid is the one waiting, and a
  // pile of abandoned checkouts must never crowd them out.
  const open = await db.select(cols).from(payments)
    .where(and(ours, lt(payments.createdAt, new Date(now.getTime() - RECONCILE_MIN_AGE)), gte(payments.createdAt, giveUp)))
    .orderBy(desc(payments.createdAt)).limit(100);
  const stale = await db.select(cols).from(payments)
    .where(and(ours, lt(payments.createdAt, giveUp)))
    .orderBy(asc(payments.createdAt)).limit(50);

  const summary = { checked: open.length + stale.length, applied: 0, failed: 0, open: 0, closed: 0, mismatch: 0, errors: 0 };
  for (const [row, isStale] of [...open.map((r) => [r, false] as const), ...stale.map((r) => [r, true] as const)]) {
    try {
      let result: ChargeResult;
      try {
        result = await billing.verify(row.reference);
      } catch (err) {
        // Paystack never saw it, so nothing can be paid: settle() closes it.
        if (err instanceof BillingError && err.notFound) {
          await settle(row.reference);
          summary.failed++;
          continue;
        }
        throw err;
      }
      if (result.outcome === "success") {
        if ((await settle(row.reference, result)) === "mismatch") summary.mismatch++;
        else summary.applied++;
      } else if (isStale) {
        // Never paid. If the money does turn up later, settle() still flips
        // failed -> success, so closing it here can't lose a payment.
        await db.update(payments).set({
          status: "failed", gatewayMessage: "Checkout was not completed.", settledAt: now,
        }).where(and(eq(payments.id, row.id), eq(payments.status, "pending")));
        summary.closed++;
      } else summary.open++;
    } catch (err) {
      console.error("[billing] reconcile", row.reference, err);
      summary.errors++;
    }
  }
  return summary;
}

export async function runExpiry(now = new Date()) {
  // Cancelled plans end quietly at period end — that is what the customer asked for.
  const cancelled = await db.update(subscriptions)
    .set({ status: "cancelled", updatedAt: now })
    .where(and(
      eq(subscriptions.provider, "paystack"),
      eq(subscriptions.status, "active"),
      eq(subscriptions.cancelAtPeriodEnd, true),
      lte(subscriptions.billingPeriodEnd, now),
    ))
    .returning({ id: subscriptions.id });

  // Unpaid at the deadline: past due. Retries stopped at the period end, as
  // the terms say, and no new quota period will open — the chatbot fails closed.
  const lapsed = await db.update(subscriptions)
    .set({ status: "past_due", pastDueAt: now, updatedAt: now })
    .where(and(
      eq(subscriptions.provider, "paystack"),
      eq(subscriptions.status, "active"),
      eq(subscriptions.cancelAtPeriodEnd, false),
      inArray(subscriptions.tier, PAID_TIERS),
      lte(subscriptions.billingPeriodEnd, now),
    ))
    .returning({ accountId: subscriptions.accountId, tier: subscriptions.tier });

  const trials = await db.update(subscriptions)
    .set({ status: "expired", updatedAt: now })
    .where(and(
      eq(subscriptions.tier, "trial"),
      eq(subscriptions.status, "trialing"),
      lte(subscriptions.billingPeriodEnd, now),
    ))
    .returning({ accountId: subscriptions.accountId });

  for (const l of lapsed) {
    const to = await billingEmail(l.accountId);
    if (to) await sendPastDueEmail({ to, planName: PLANS[l.tier as Tier].name }).catch(() => {});
  }
  for (const t of trials) {
    const to = await billingEmail(t.accountId);
    if (to) await sendTrialEndedEmail({ to }).catch(() => {});
  }

  return { cancelled: cancelled.length, pastDue: lapsed.length, trialsEnded: trials.length };
}

/* ================================================================ rollover */

/**
 * Open the monthly quota period that has come due, for every paid-up plan.
 *
 * Quota is MONTHLY even on annual billing — deriving it from the billing
 * period would hand an annual Pro customer 20,000 messages for the year.
 * Period k is [addMonths(anchor, k), addMonths(anchor, k+1)), always computed
 * from the anchor so short months never drift the dates.
 *
 * Only months already paid for are opened (k < months_paid). An unpaid
 * renewal therefore opens nothing, and the chat route answers 402.
 */
export async function runRollover(now = new Date()) {
  const subs = await db.select().from(subscriptions).where(and(
    eq(subscriptions.status, "active"),
    isNotNull(subscriptions.anchorAt),
    gt(subscriptions.monthsPaid, 0),
  ));

  let opened = 0;
  for (const sub of subs) {
    const anchor = sub.anchorAt!;
    const [latest] = await db.select({ start: quotaPeriods.periodStart }).from(quotaPeriods)
      .where(eq(quotaPeriods.accountId, sub.accountId))
      .orderBy(desc(quotaPeriods.periodStart)).limit(1);

    let k = 0;
    while (k < sub.monthsPaid && latest && addMonths(anchor, k) <= latest.start) k++;

    for (; k < sub.monthsPaid; k++) {
      const start = addMonths(anchor, k);
      if (start > now) break;
      const rows = await db.insert(quotaPeriods).values({
        accountId: sub.accountId,
        periodStart: start,
        periodEnd: addMonths(anchor, k + 1),
      }).onConflictDoNothing().returning({ id: quotaPeriods.id });
      opened += rows.length;
    }
  }
  return { checked: subs.length, opened };
}

/* ================================================================= overage */

/**
 * Bill the messages sent past quota once each period closes. Pro-rata to the
 * cent; anything under $1 is waived rather than carried. Manual (Enterprise)
 * accounts are skipped outright — not charged, not flagged — or they would
 * raise a follow-up flag every day forever.
 */
export async function runOverage(now = new Date()) {
  if (!getBilling().configured) return { skipped: "payments not configured" };

  const rows = await db.select({ p: quotaPeriods, s: subscriptions })
    .from(quotaPeriods)
    .innerJoin(subscriptions, eq(subscriptions.accountId, quotaPeriods.accountId))
    .where(and(
      lte(quotaPeriods.periodEnd, now),
      gt(quotaPeriods.overageMessages, 0),
      isNull(quotaPeriods.overageChargedAt),
      isNull(quotaPeriods.overageFlaggedAt),
    ));

  const summary = { considered: rows.length, charged: 0, waived: 0, failed: 0, flagged: 0, waiting: 0, errors: 0 };

  for (const { p, s } of rows) {
    if (s.provider === "manual") continue;
    try {
      const amountCents = overageCents(p.overageMessages);

      if (amountCents < OVERAGE_MINIMUM_CENTS) {
        await db.insert(payments).values({
          accountId: p.accountId, subscriptionId: s.id, quotaPeriodId: p.id, kind: "overage",
          reference: refs.overage(p.id, 0), amountCents, currency: CURRENCY,
          customerEmail: s.providerAuthorizationEmail ?? (await billingEmail(p.accountId)) ?? "unknown",
          status: "waived", settledAt: now,
        }).onConflictDoNothing();
        await db.update(quotaPeriods).set({ overageChargedAt: now }).where(eq(quotaPeriods.id, p.id));
        summary.waived++;
        continue;
      }

      // Resolve anything in flight first — same double-charge rule as renewals.
      const history = await db.select().from(payments)
        .where(eq(payments.quotaPeriodId, p.id)).orderBy(desc(payments.createdAt));
      let resolved: "charged" | "wait" | null = null;
      for (const pay of history.filter((h) => h.status === "pending")) {
        const r = await settle(pay.reference);
        if (r === "applied" || r === "already") { resolved = "charged"; break; }
        if (r === "pending" || r === "mismatch") { resolved = "wait"; break; }
      }
      if (resolved === "charged") { summary.charged++; continue; }
      if (resolved === "wait") { summary.waiting++; continue; }

      // At most one attempt a day.
      if (history[0] && now.getTime() - history[0].createdAt.getTime() < 23 * HOUR) {
        summary.waiting++;
        continue;
      }

      const attempt = p.overageAttempts + 1;
      const card = savedCard(s);
      if (!card || attempt > MAX_OVERAGE_ATTEMPTS) {
        // Never silently: a person follows up from /admin.
        await db.update(quotaPeriods).set({ overageFlaggedAt: now }).where(eq(quotaPeriods.id, p.id));
        summary.flagged++;
        continue;
      }

      const reference = refs.overage(p.id, attempt);
      const inserted = await db.insert(payments).values({
        accountId: p.accountId, subscriptionId: s.id, quotaPeriodId: p.id, kind: "overage",
        reference, amountCents, currency: CURRENCY, customerEmail: card.email,
      }).onConflictDoNothing().returning({ id: payments.id });
      await db.update(quotaPeriods).set({ overageAttempts: attempt }).where(eq(quotaPeriods.id, p.id));
      if (inserted.length === 0) { summary.waiting++; continue; }

      let result: ChargeResult;
      try {
        result = await getBilling().chargeSavedCard({
          card, amountCents, currency: CURRENCY, reference,
          metadata: { paymentId: inserted[0]!.id, accountId: p.accountId, kind: "overage" },
        });
      } catch (err) {
        if (err instanceof BillingError && !err.retryable) {
          await db.update(payments).set({ status: "failed", gatewayMessage: err.message, settledAt: now })
            .where(and(eq(payments.reference, reference), eq(payments.status, "pending")));
          summary.failed++;
        } else {
          summary.waiting++;
        }
        continue;
      }
      const outcome = await settle(reference, result);
      if (outcome === "applied" || outcome === "already") summary.charged++;
      else if (outcome === "failed") summary.failed++;
      else summary.waiting++;
    } catch (err) {
      summary.errors++;
      console.error("[jobs/overage]", p.id, err);
    }
  }
  return summary;
}
