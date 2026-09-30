import { adminOverview, mailOverview } from "@/lib/admin";
import { PLANS, type Tier } from "@/lib/plans";
import { MailAccessToggle, EnterpriseForm, ResolveOverage, RunJob, WarmupControl } from "@/components/dash/admin-actions";

export const dynamic = "force-dynamic";

// Model costs are often fractions of a cent; two decimals would show $0.00.
const usd = (n: number) => (n > 0 && n < 1 ? `$${n.toFixed(4)}` : `$${n.toFixed(2)}`);
const cents = (c: number | null) => (c === null ? "invoiced" : `$${(c / 100).toFixed(2)}`);
const pct = (x: number | null) => (x === null ? "—" : `${(x * 100).toFixed(1)}%`);
const day = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export default async function AdminPage() {
  const o = await adminOverview();
  const m = await mailOverview();

  return (
    <>
      <div className="dash__head"><div><p className="d-card__l">Founder only</p><h1>Admin</h1></div></div>

      <div className="d-grid d-grid--3">
        <div className="d-card"><p className="d-card__l">MRR</p><p className="d-card__n">{cents(o.totals.mrrCents)}</p>
          <p className="d-card__s">{o.totals.paying} paying of {o.totals.accounts} accounts</p></div>
        <div className="d-card"><p className="d-card__l">Model cost, 30 days</p><p className="d-card__n">{usd(o.totals.costUsd30d)}</p>
          <p className="d-card__s">Recorded per message, not estimated</p></div>
        <div className="d-card"><p className="d-card__l">Cache hit rate, 30 days</p><p className="d-card__n">{pct(o.totals.cacheHitRate)}</p>
          <p className="d-card__s">Cached input tokens ÷ all input tokens</p></div>
      </div>

      {(o.flaggedOverage.length > 0 || o.stuckPayments.length > 0 || o.pastDue.length > 0) && (
        <div className="d-card" style={{ marginTop: "1rem", borderColor: "var(--accent)" }}>
          <h2>Needs a person</h2>
          {o.flaggedOverage.map((f) => (
            <div className="d-row" key={f.periodId}>
              <div><p className="d-row__n">{f.name} — overage not collected</p>
                <p className="d-row__m">{f.overage.toLocaleString()} msgs, period ended {day(f.periodEnd)}, {f.attempts} attempts</p></div>
              <div className="d-row__a"><ResolveOverage periodId={f.periodId} /></div>
            </div>
          ))}
          {o.stuckPayments.map((p) => (
            <div className="d-row" key={p.id}>
              <div><p className="d-row__n">Payment pending over 2h — {p.kind}</p>
                <p className="d-row__m">{p.reference} · {cents(p.amountCents)} · {p.gatewayMessage ?? "no message"}</p></div>
            </div>
          ))}
          {o.pastDue.map((a) => (
            <div className="d-row" key={a.accountId}>
              <div><p className="d-row__n">{a.name} — past due</p><p className="d-row__m">{a.email}</p></div>
            </div>
          ))}
        </div>
      )}

      <div className="d-card" style={{ marginTop: "1rem" }}>
        <h2>Margin by tier, last 30 days</h2>
        <p className="d-note">Monthly-equivalent revenue against recorded model cost. Before card fees.</p>
        <div className="d-tablewrap">
          <table className="d-table">
            <thead><tr><th>Tier</th><th>Accounts</th><th>Revenue / mo</th><th>Model cost</th><th>Gross margin</th></tr></thead>
            <tbody>
              {o.byTier.map((t) => (
                <tr key={t.tier}>
                  <td>{PLANS[t.tier as Tier]?.name ?? t.tier}</td><td>{t.accounts}</td>
                  <td>{cents(t.revenueCents)}</td><td>{usd(t.costUsd)}</td><td>{pct(t.marginPct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="d-card" style={{ marginTop: "1rem" }}>
        <h2>Accounts</h2>
        <div className="d-tablewrap">
          <table className="d-table">
            <thead><tr><th>Account</th><th>Plan</th><th>Bots</th><th>Answers 30d</th><th>Cost 30d</th><th>Cache</th><th>Revenue</th><th>Margin</th><th></th></tr></thead>
            <tbody>
              {o.accounts.map((a) => (
                <tr key={a.accountId}>
                  <td><strong>{a.name}</strong><br /><span className="d-row__m">{a.email}</span></td>
                  <td>{a.tier ? (PLANS[a.tier as Tier]?.name ?? a.tier) : "—"}<br /><span className="d-row__m">{a.status}{a.provider === "manual" ? " · invoiced" : ""}</span></td>
                  <td>{a.chatbots}</td>
                  <td>{a.answers30d.toLocaleString()}</td>
                  <td>{usd(a.costUsd30d)}</td>
                  <td>{pct(a.cacheHitRate)}</td>
                  <td>{cents(a.revenueCents)}</td>
                  <td>{pct(a.marginPct)}</td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <MailAccessToggle accountId={a.accountId} enabled={a.mailAccess} />{" "}
                    <EnterpriseForm accountId={a.accountId} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="d-card" style={{ marginTop: "1rem" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
          <h2>Mail</h2>
          <span className="d-tag">{m.warmupStartedAt ? `warm-up since ${day(new Date(m.warmupStartedAt))}` : "not sending"}</span>
          <span style={{ marginLeft: "auto" }}><WarmupControl started={!!m.warmupStartedAt} /></span>
        </div>
        <dl className="d-dl">
          <dt>Today&apos;s ceiling</dt><dd>{m.ceilingToday.toLocaleString()} recipients ({m.sentToday.toLocaleString()} sent)</dd>
          <dt>Per account</dt><dd>{m.perAccountCap.toLocaleString()} a day during early access</dd>
          <dt>Queued</dt><dd>{m.queueDepth.toLocaleString()}</dd>
          <dt>Failed, 24h</dt><dd>{m.failed24h}</dd>
          <dt>Early access</dt><dd>{m.earlyAccess} accounts</dd>
          <dt>Waitlist</dt><dd>{m.waitlist}</dd>
        </dl>
        {m.recentWaitlist.length > 0 && (
          <div className="d-tablewrap"><table className="d-table">
            <thead><tr><th>Waitlist</th><th>From</th><th>Joined</th></tr></thead>
            <tbody>{m.recentWaitlist.map((w) => (
              <tr key={w.id}><td>{w.email}</td><td>{w.source ?? "—"}</td><td>{day(w.createdAt)}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </div>

      <div className="d-card" style={{ marginTop: "1rem" }}>
        <h2>Jobs</h2>
        <p className="d-note">The worker runs these on a schedule. Pressing twice is safe — they hold a lock.</p>
        <div className="d-grid d-grid--2" style={{ marginTop: "1rem" }}>
          <RunJob job="billing" label="Run billing now" />
          <RunJob job="retention" label="Run retention now" />
        </div>
      </div>
    </>
  );
}
