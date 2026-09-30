import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db, chatbots, quotaPeriods } from "@/db";
import { and, gt, lte } from "drizzle-orm";
import { requireSession } from "@/lib/session";
import { NewBotButton } from "@/components/dash/new-bot";
import { PLANS } from "@/lib/plans";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await requireSession();
  const now = new Date();

  const [bots, periods] = await Promise.all([
    db.select().from(chatbots)
      .where(eq(chatbots.accountId, session.accountId))
      .orderBy(desc(chatbots.createdAt)),
    db.select().from(quotaPeriods).where(and(
      eq(quotaPeriods.accountId, session.accountId),
      lte(quotaPeriods.periodStart, now),
      gt(quotaPeriods.periodEnd, now),
    )).limit(1),
  ]);

  const period = periods[0];
  const used = period?.messagesUsed ?? 0;
  const overage = period?.overageMessages ?? 0;
  const quota = session.messageQuota;
  const pct = quota > 0 ? Math.min(100, Math.round((used / quota) * 100)) : 0;

  const atLimit = session.maxChatbots >= 0 && bots.length >= session.maxChatbots;

  return (
    <>
      <div className="dash__head">
        <div>
          <p className="d-card__l">{session.accountName}</p>
          <h1>Overview</h1>
        </div>
        <NewBotButton
          atLimit={atLimit}
          limitNote={`The ${session.plan.name} plan covers ${session.maxChatbots} chatbot${session.maxChatbots === 1 ? "" : "s"}.`}
        />
      </div>

      {!session.live && (
        <div className="d-warn" style={{ marginBottom: "1.5rem" }}>
          {session.subscriptionStatus === "past_due"
            ? "We couldn't collect payment before your period ended, so your chatbots have stopped answering. "
            : session.subscriptionStatus === "cancelled"
              ? "Your plan has ended, so your chatbots have stopped answering. "
              : "Your free trial has ended, so your chatbots have stopped answering. "}
          Everything you set up is still here.{" "}
          <Link href="/dashboard/billing" style={{ color: "var(--accent-soft)", textDecoration: "underline" }}>
            Pick a plan
          </Link>{" "}
          to switch them back on.
        </div>
      )}

      {session.live && session.pendingTier && (
        <div className="d-warn" style={{ marginBottom: "1.5rem" }}>
          You picked <strong>{PLANS[session.pendingTier].name}</strong> at signup and
          you&apos;re on the free trial until you finish setting it up.{" "}
          <Link href="/dashboard/billing" style={{ color: "var(--accent-soft)", textDecoration: "underline" }}>
            Finish on the billing page
          </Link>
          . Nothing has been charged.
        </div>
      )}

      <div className="d-grid d-grid--3">
        <div className="d-card">
          <p className="d-card__l">Messages this period</p>
          <p className="d-card__n">
            {used.toLocaleString()}
            <span style={{ fontSize: "var(--fs-small)", color: "var(--muted)" }}>
              {" "}/ {quota.toLocaleString()}
            </span>
          </p>
          <div className={`d-meter${overage > 0 ? " d-meter--over" : ""}`}>
            <i style={{ width: `${pct}%` }} />
          </div>
          <p className="d-card__s">
            {overage > 0
              ? `${overage.toLocaleString()} over — billed at $4 per 1,000. You're never cut off mid-period.`
              : session.tier === "trial"
                ? "The trial stops at the limit, because there's no card to bill against."
                : `Resets ${period ? period.periodEnd.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "—"}.`}
          </p>
        </div>

        <div className="d-card">
          <p className="d-card__l">Plan</p>
          <p className="d-card__n">{session.plan.name}</p>
          <p className="d-card__s">
            {session.subscriptionStatus === "trialing"
              ? "Trial ends "
              : session.subscriptionStatus === "active"
                ? "Renews "
                : "Ended "}
            {session.billingPeriodEnd.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}.
            {" "}<Link href="/dashboard/billing" style={{ color: "var(--accent)" }}>Billing</Link>
          </p>
        </div>

        <div className="d-card">
          <p className="d-card__l">Chatbots</p>
          <p className="d-card__n">
            {bots.length}
            {session.maxChatbots >= 0 && (
              <span style={{ fontSize: "var(--fs-small)", color: "var(--muted)" }}>
                {" "}/ {session.maxChatbots}
              </span>
            )}
          </p>
          <p className="d-card__s">
            {session.maxChatbots < 0 ? "Unlimited on this plan." : "Each one has its own knowledge and design."}
          </p>
        </div>
      </div>

      <div className="d-card" style={{ marginTop: "1rem" }}>
        <h2>Your chatbots</h2>
        {bots.length === 0 ? (
          <p className="d-empty">
            Nothing here yet. Create one, paste what your customers keep asking
            about, and try it in the playground before you touch your own markup.
          </p>
        ) : (
          <div style={{ marginTop: "1rem" }}>
            {bots.map((b) => (
              <div className="d-row" key={b.id}>
                <span className={`d-dot${b.isActive ? "" : " d-dot--off"}`} aria-hidden="true" />
                <div>
                  <p className="d-row__n">{b.name}</p>
                  <p className="d-row__m">{b.themeSlug} · {b.widgetKey.slice(0, 12)}…</p>
                </div>
                <div className="d-row__a">
                  <Link className="btn btn--ghost" href={`/dashboard/bots/${b.id}`}>Open</Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
