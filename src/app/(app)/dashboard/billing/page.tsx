import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import { db, subscriptions, payments } from "@/db";
import { requireSession } from "@/lib/session";
import { PLANS, type Tier } from "@/lib/plans";
import { getBilling } from "@/lib/billing/paystack";
import { PAID_TIERS } from "@/lib/billing/service";
import { PlanPicker, CancelToggle, PayNow } from "@/components/dash/billing-actions";

export const metadata: Metadata = { title: "Billing", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const date = (d: Date) =>
  d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const money = (cents: number, cur: string) =>
  `${cur === "USD" ? "$" : `${cur} `}${(cents / 100).toFixed(2)}`;

const PAYMENT_BANNER: Record<string, { tone: "ok" | "warn"; text: string }> = {
  applied: { tone: "ok", text: "Payment received — your plan is active." },
  pending: { tone: "warn", text: "Your payment is still being confirmed. This page updates once it clears; nothing needs doing." },
  failed: { tone: "warn", text: "That payment didn't go through, and you weren't charged. Try again or use a different card." },
  mismatch: { tone: "warn", text: "We couldn't match that payment to your order, so nothing was changed. We've been alerted and will sort it out." },
  unknown: { tone: "warn", text: "We couldn't find that payment. If you were charged, it will still be applied automatically." },
  error: { tone: "warn", text: "Something went wrong confirming your payment. If you were charged, it will still be applied automatically." },
};

const STATUS_LABEL: Record<string, string> = {
  trialing: "Your chatbots are answering",
  active: "Active",
  past_due: "Payment overdue — chatbots paused",
  cancelled: "Cancelled — chatbots paused",
  expired: "Trial ended — chatbots paused",
};

export default async function BillingPage({
  searchParams,
}: { searchParams: Promise<{ payment?: string }> }) {
  const session = await requireSession();
  const { payment } = await searchParams;

  const [sub] = await db.select().from(subscriptions)
    .where(eq(subscriptions.accountId, session.accountId)).limit(1);
  const history = await db.select().from(payments)
    .where(eq(payments.accountId, session.accountId))
    .orderBy(desc(payments.createdAt)).limit(24);

  const paymentsOn = getBilling().configured;
  const paid = sub && sub.status === "active" && PAID_TIERS.includes(sub.tier as Tier);
  const manual = sub?.provider === "manual";
  const plans = PAID_TIERS.map((t) => ({
    tier: t as "starter" | "growth" | "pro",
    name: PLANS[t].name,
    monthly: PLANS[t].monthly!,
    yearly: PLANS[t].yearly!,
    quota: PLANS[t].messageQuota,
  }));
  const banner = payment ? PAYMENT_BANNER[payment] : undefined;

  return (
    <>
      <div className="dash__head">
        <div>
          <p className="d-card__l">{session.accountName}</p>
          <h1>Billing</h1>
        </div>
      </div>

      {banner && (
        <div className={banner.tone === "ok" ? "d-ok" : "d-warn"} role="status" style={{ marginBottom: "1rem" }}>
          {banner.text}
        </div>
      )}

      <div className="d-grid d-grid--2">
        <div className="d-card">
          <p className="d-card__l">Current plan</p>
          <p className="d-card__n">{session.plan.name}</p>
          <p className="d-card__s">
            {paid && sub.cancelAtPeriodEnd
              ? `Cancelled — keeps working until ${date(sub.billingPeriodEnd)}`
              : (STATUS_LABEL[sub?.status ?? ""] ?? sub?.status)}
          </p>

          <dl className="d-dl">
            {sub?.status === "trialing" && (
              <><dt>Trial ends</dt><dd>{date(sub.billingPeriodEnd)}</dd></>
            )}
            {paid && (
              <>
                <dt>Billed</dt><dd>{sub.billingInterval === "yearly" ? "Yearly" : "Monthly"}</dd>
                <dt>{sub.cancelAtPeriodEnd ? "Ends" : "Renews"}</dt><dd>{date(sub.billingPeriodEnd)}</dd>
                <dt>Card</dt>
                <dd>{sub.cardLast4 ? `${(sub.cardBrand ?? "Card").toUpperCase()} •••• ${sub.cardLast4}` : "None saved"}</dd>
              </>
            )}
            {manual && (<><dt>Billing</dt><dd>Invoiced — contact us to change</dd></>)}
          </dl>

          {paid && sub.scheduledTier && !sub.cancelAtPeriodEnd && (
            <p className="d-note" style={{ marginTop: "1rem" }}>
              Switching to <strong>{PLANS[sub.scheduledTier as Tier].name}</strong>{" "}
              ({sub.scheduledInterval}) on {date(sub.billingPeriodEnd)}.
            </p>
          )}
          {paid && sub.chargeAttempts > 0 && !sub.cancelAtPeriodEnd && (
            <div className="d-warn" style={{ marginTop: "1rem" }}>
              <p>
                We couldn&apos;t take the renewal payment. We&apos;ll keep trying daily until{" "}
                {date(sub.billingPeriodEnd)} — or pay now with another card.
              </p>
              <div style={{ marginTop: ".75rem" }}><PayNow /></div>
            </div>
          )}
          {paid && !manual && (
            <div style={{ marginTop: "1.25rem" }}>
              <CancelToggle cancelling={sub.cancelAtPeriodEnd} periodEnd={date(sub.billingPeriodEnd)} />
            </div>
          )}
        </div>

        <div className="d-card">
          {manual ? (
            <p className="d-note">Your plan is invoiced. Talk to us to change it.</p>
          ) : paid ? (
            <>
              <h2>Change plan</h2>
              <p className="d-note" style={{ margin: ".5rem 0 1rem" }}>
                Changes take effect at your next renewal, so there&apos;s never a partial
                charge to work out.
                {sub.cancelAtPeriodEnd && " Choosing a plan here also keeps your subscription going."}
              </p>
              <PlanPicker plans={plans} mode="change" paymentsOn={paymentsOn}
                current={{ tier: sub.scheduledTier ?? sub.tier, interval: sub.scheduledInterval ?? sub.billingInterval }} />
            </>
          ) : (
            <>
              <h2>{sub?.status === "trialing" ? "Pick a plan" : "Switch your chatbots back on"}</h2>
              <p className="d-note" style={{ margin: ".5rem 0 1rem" }}>
                Every design stays available on every plan. Paid plans never cut off
                mid-period — extra messages bill at $4 per 1,000.
              </p>
              <PlanPicker plans={plans} mode="buy" paymentsOn={paymentsOn}
                current={session.pendingTier ? { tier: session.pendingTier, interval: "monthly" } : undefined} />
            </>
          )}
        </div>
      </div>

      <div className="d-card" style={{ marginTop: "1rem" }}>
        <h2>Payments</h2>
        {history.length === 0 ? (
          <p className="d-empty">No payments yet.</p>
        ) : (
          <div className="d-tablewrap">
            <table className="d-table">
              <thead>
                <tr><th>Date</th><th>For</th><th>Amount</th><th>Status</th></tr>
              </thead>
              <tbody>
                {history.map((p) => (
                  <tr key={p.id}>
                    <td>{date(p.createdAt)}</td>
                    <td>
                      {p.kind === "overage"
                        ? "Extra messages"
                        : `${p.tier ? PLANS[p.tier as Tier]?.name : ""} ${p.kind === "renewal" ? "renewal" : ""}`.trim()}
                    </td>
                    <td>{money(p.amountCents, p.currency)}</td>
                    <td>
                      {p.status === "success" ? "Paid" : p.status === "waived" ? "Waived (under $1)" : p.status === "failed" ? "Declined" : "Processing"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
