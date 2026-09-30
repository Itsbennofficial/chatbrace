import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, desc, eq, gte, sql } from "drizzle-orm";
import {
  db, accounts, mailDomains, mailApiKeys, mailMessages, mailEvents, mailWebhooks, mailWebhookDeliveries,
  mailTemplates, mailBroadcasts, mailInboundRoutes, mailInboundMessages, mailSuppressions, mailWaitlist,
} from "@/db";
import { requireSession } from "@/lib/session";
import { hasMailAccess } from "@/lib/mail/app-route";
import { dnsRecords } from "@/lib/mail/domains";
import { listAudiences } from "@/lib/mail/audiences";
import { WEBHOOK_EVENTS } from "@/lib/mail/events";
import { capsFor, sentToday } from "@/lib/mail/warmup";
import { inboundAddress } from "@/lib/mail/receive";
import { mailConfig } from "@/lib/mail/config";
import {
  JoinEarlyAccess, CreateForm, RowAction, Toggle, CopyText, SafeHtmlPreview,
} from "@/components/dash/mail-ui";

export const metadata: Metadata = { title: "Mail", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const TABS = [
  ["overview", "Overview"], ["emails", "Emails"], ["domains", "Domains"], ["keys", "API keys"],
  ["webhooks", "Webhooks"], ["audiences", "Audiences"], ["broadcasts", "Broadcasts"],
  ["templates", "Templates"], ["inbound", "Inbound"], ["suppressions", "Suppressions"],
] as const;

const when = (d: Date | null) =>
  d ? d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC" : "—";

export default async function MailPage({ searchParams }: { searchParams: Promise<{ tab?: string; email?: string; inbound?: string }> }) {
  const session = await requireSession();
  const sp = await searchParams;

  if (!(await hasMailAccess(session.accountId))) {
    const [joined] = await db.select({ id: mailWaitlist.id }).from(mailWaitlist).where(eq(mailWaitlist.email, session.email.toLowerCase())).limit(1);
    return (
      <>
        <div className="dash__head"><div><p className="d-card__l">{session.accountName}</p><h1>Mail <span className="d-tag">Coming soon</span></h1></div></div>
        <div className="d-card">
          <h2>Email from your own domain, built into ChatBrace</h2>
          <p className="d-note" style={{ margin: ".75rem 0 1.25rem", maxWidth: "46rem" }}>
            Send transactional email through an API, run broadcasts to your audiences, and
            receive inbound mail as webhooks — with suppression lists, analytics and webhooks
            kept separate per account. We&apos;re opening it to a few accounts at a time while
            our sending reputation builds.
          </p>
          <ul className="d-note" style={{ margin: "0 0 1.25rem 1.1rem", lineHeight: 1.9 }}>
            <li>Email API with idempotent sends, scheduling, attachments and templates</li>
            <li>Your domain, one DNS record — DKIM signing handled for you</li>
            <li>Broadcasts, audiences and one-click unsubscribe</li>
            <li>Inbound email to your webhook</li>
            <li>Delivery, bounce, complaint, open and click events, as signed webhooks</li>
          </ul>
          <JoinEarlyAccess joined={!!joined} />
        </div>
      </>
    );
  }

  const tab = (TABS.find(([t]) => t === sp.tab)?.[0] ?? "overview") as (typeof TABS)[number][0];
  const acct = session.accountId;
  const domains = await db.select().from(mailDomains).where(eq(mailDomains.accountId, acct)).orderBy(asc(mailDomains.createdAt));
  const verified = domains.filter((d) => d.status === "verified");

  return (
    <>
      <div className="dash__head">
        <div><p className="d-card__l">{session.accountName} · early access</p><h1>Mail</h1></div>
      </div>
      <nav className="d-tabs" aria-label="Mail sections">
        {TABS.map(([t, label]) => (
          <Link key={t} href={`/dashboard/mail?tab=${t}`} aria-current={tab === t ? "page" : undefined}>{label}</Link>
        ))}
      </nav>

      {tab === "overview" && await (async () => {
        const since = new Date(Date.now() - 30 * 86_400_000);
        const [stats] = await db.select({
          sent: sql<number>`count(*) filter (where ${mailEvents.type} = 'sent')::int`,
          delivered: sql<number>`count(*) filter (where ${mailEvents.type} = 'delivered')::int`,
          bounced: sql<number>`count(*) filter (where ${mailEvents.type} = 'bounced')::int`,
          complained: sql<number>`count(*) filter (where ${mailEvents.type} = 'complained')::int`,
          opened: sql<number>`count(distinct ${mailEvents.messageId}) filter (where ${mailEvents.type} = 'opened')::int`,
        }).from(mailEvents).where(and(eq(mailEvents.accountId, acct), gte(mailEvents.createdAt, since)));
        const caps = await capsFor(new Date());
        const today = await sentToday(new Date(), acct);
        const pct = (n: number) => (stats!.sent ? `${((n / stats!.sent) * 100).toFixed(1)}%` : "—");
        return (
          <>
            <div className="d-grid d-grid--3">
              <div className="d-card"><p className="d-card__l">Sent, 30 days</p><p className="d-card__n">{stats!.sent}</p>
                <p className="d-card__s">{stats!.delivered} delivered</p></div>
              <div className="d-card"><p className="d-card__l">Bounce rate</p><p className="d-card__n">{pct(stats!.bounced)}</p>
                <p className="d-card__s">Keep under 2%. Hard bounces are suppressed automatically.</p></div>
              <div className="d-card"><p className="d-card__l">Complaint rate</p><p className="d-card__n">{pct(stats!.complained)}</p>
                <p className="d-card__s">Gmail and Yahoo want under 0.1%; 0.3% is their hard limit.</p></div>
            </div>
            <div className="d-card" style={{ marginTop: "1rem" }}>
              <h2>Sending limits</h2>
              <p className="d-note" style={{ marginTop: ".5rem" }}>
                {caps.global === 0
                  ? "Sending hasn't opened yet: mail you send is queued and goes out once the platform's warm-up starts."
                  : `Today: ${today} of this account's ${caps.perAccount} early-access recipients. Anything over waits until tomorrow — it isn't dropped.`}
              </p>
            </div>
            {verified.length > 0 && (
              <div className="d-card" style={{ marginTop: "1rem" }}>
                <h2>Send a test</h2>
                <p className="d-note" style={{ margin: ".5rem 0 1rem" }}>To {session.email}, from a verified domain.</p>
                <CreateForm endpoint="/api/app/mail/test-send" submit="Send test" onDone="refresh" fields={[
                  { name: "from", label: "From", type: "select", options: verified.map((d) => ({ value: `hello@${d.name}`, label: `hello@${d.name}` })) },
                ]} />
              </div>
            )}
          </>
        );
      })()}

      {tab === "emails" && await (async () => {
        if (sp.email && /^[0-9a-f-]{36}$/i.test(sp.email)) {
          const [m] = await db.select().from(mailMessages).where(and(eq(mailMessages.id, sp.email), eq(mailMessages.accountId, acct))).limit(1);
          if (!m) return <p className="d-empty">Not found.</p>;
          const ev = await db.select().from(mailEvents).where(eq(mailEvents.messageId, m.id)).orderBy(asc(mailEvents.createdAt));
          return (
            <div className="d-grid d-grid--2">
              <div className="d-card">
                <p className="d-card__l"><Link href="/dashboard/mail?tab=emails">Emails</Link> / {m.id}</p>
                <h2 style={{ marginTop: ".5rem" }}>{m.subject}</h2>
                <dl className="d-dl">
                  <dt>From</dt><dd>{m.fromAddress}</dd>
                  <dt>To</dt><dd>{[...m.to, ...m.cc].join(", ")}</dd>
                  <dt>Status</dt><dd>{m.status}</dd>
                  {m.lastError && <><dt>Last error</dt><dd>{m.lastError}</dd></>}
                </dl>
                <h3 style={{ marginTop: "1.25rem" }}>Timeline</h3>
                <div className="d-tablewrap"><table className="d-table"><tbody>
                  {ev.map((e) => <tr key={e.id}><td style={{ whiteSpace: "nowrap" }}>{when(e.createdAt)}</td><td>{e.type}</td><td>{e.recipient ?? ""}</td></tr>)}
                </tbody></table></div>
              </div>
              <div className="d-card">
                <h3>Preview</h3>
                {m.html ? <SafeHtmlPreview html={m.html} /> : <pre className="d-snip" style={{ whiteSpace: "pre-wrap" }}>{m.text}</pre>}
              </div>
            </div>
          );
        }
        const rows = await db.select().from(mailMessages).where(eq(mailMessages.accountId, acct)).orderBy(desc(mailMessages.createdAt)).limit(100);
        return (
          <div className="d-card">
            {rows.length === 0 ? <p className="d-empty">No emails yet. Send one from the API or the Overview tab.</p> : (
              <div className="d-tablewrap"><table className="d-table">
                <thead><tr><th>Created</th><th>To</th><th>Subject</th><th>Status</th></tr></thead>
                <tbody>{rows.map((m) => (
                  <tr key={m.id}>
                    <td style={{ whiteSpace: "nowrap" }}><Link href={`/dashboard/mail?tab=emails&email=${m.id}`}>{when(m.createdAt)}</Link></td>
                    <td>{m.to.join(", ")}</td><td>{m.subject}</td><td><span className="d-tag">{m.status}</span></td>
                  </tr>
                ))}</tbody>
              </table></div>
            )}
          </div>
        );
      })()}

      {tab === "domains" && (
        <div className="d-grid">
          <div className="d-card">
            <h2>Add a domain</h2>
            <p className="d-note" style={{ margin: ".5rem 0 1rem" }}>You&apos;ll publish one DNS record. We sign every message with it.</p>
            <CreateForm endpoint="/api/app/mail/domains" submit="Add domain" onDone="refresh" fields={[{ name: "name", label: "Domain", placeholder: "example.com" }]} />
          </div>
          {domains.map((d) => (
            <div className="d-card" key={d.id}>
              <div style={{ display: "flex", gap: ".75rem", alignItems: "center", flexWrap: "wrap" }}>
                <h2>{d.name}</h2><span className="d-tag">{d.status}</span>
                <span style={{ marginLeft: "auto", display: "flex", gap: ".5rem", flexWrap: "wrap" }}>
                  <RowAction method="POST" url={`/api/app/mail/domains/${d.id}/verify`} label="Check DNS" />
                  <RowAction url={`/api/app/mail/domains/${d.id}`} label="Remove" confirm={`Remove ${d.name}? Mail from it will stop.`} />
                </span>
              </div>
              <div className="d-tablewrap"><table className="d-table">
                <thead><tr><th>Type</th><th>Name</th><th>Value</th><th></th></tr></thead>
                <tbody>{dnsRecords(d).map((r) => (
                  <tr key={r.name}>
                    <td>{r.type}{r.required ? "" : " (recommended)"}</td>
                    <td style={{ wordBreak: "break-all" }}><code>{r.name}</code></td>
                    <td style={{ wordBreak: "break-all", maxWidth: "28rem" }}><code>{r.value}</code></td>
                    <td><CopyText text={r.value} /></td>
                  </tr>
                ))}</tbody>
              </table></div>
              <p className="d-note" style={{ marginTop: ".75rem" }}>
                {d.checkResult ? `Last check: DKIM ${String((d.checkResult as { dkim?: string }).dkim)}, DMARC ${String((d.checkResult as { dmarc?: string }).dmarc)} — ${when(d.lastCheckedAt)}.` : "Not checked yet. DNS changes can take a few minutes to appear."}
              </p>
              <div style={{ display: "flex", gap: "1rem", marginTop: ".5rem" }}>
                <Toggle url={`/api/app/mail/domains/${d.id}`} field="openTracking" on={d.openTracking} label="Track opens" />
                <Toggle url={`/api/app/mail/domains/${d.id}`} field="clickTracking" on={d.clickTracking} label="Track clicks" />
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "keys" && await (async () => {
        const keys = await db.select().from(mailApiKeys).where(eq(mailApiKeys.accountId, acct)).orderBy(desc(mailApiKeys.createdAt));
        return (
          <div className="d-grid d-grid--2">
            <div className="d-card">
              <h2>New API key</h2>
              <CreateForm endpoint="/api/app/mail/keys" submit="Create key" reveal={["token"]} fields={[
                { name: "name", label: "Name", placeholder: "Production server" },
                { name: "permission", label: "Access", type: "select", options: [{ value: "sending", label: "Sending only" }, { value: "full", label: "Full access" }] },
              ]} />
              <pre className="d-snip" style={{ marginTop: "1rem", whiteSpace: "pre-wrap" }}>{`curl -X POST ${mailConfig.appUrl}/api/mail/v1/emails \\
  -H "Authorization: Bearer cbm_..." \\
  -H "Content-Type: application/json" \\
  -d '{"from":"hello@yourdomain.com","to":"someone@example.com","subject":"Hi","html":"<p>Hi</p>"}'`}</pre>
            </div>
            <div className="d-card">
              <h2>Keys</h2>
              {keys.length === 0 ? <p className="d-empty">None yet.</p> : keys.map((k) => (
                <div className="d-row" key={k.id}>
                  <div><p className="d-row__n">{k.name}</p>
                    <p className="d-row__m">{k.prefix}… · {k.permission} · {k.revokedAt ? "revoked" : `last used ${when(k.lastUsedAt)}`}</p></div>
                  {!k.revokedAt && <div className="d-row__a"><RowAction url={`/api/app/mail/keys/${k.id}`} label="Revoke" confirm="Revoke this key? Anything using it stops working." /></div>}
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {tab === "webhooks" && await (async () => {
        const hooks = await db.select().from(mailWebhooks).where(eq(mailWebhooks.accountId, acct));
        const recent = await db.select().from(mailWebhookDeliveries).where(eq(mailWebhookDeliveries.accountId, acct)).orderBy(desc(mailWebhookDeliveries.createdAt)).limit(25);
        return (
          <div className="d-grid d-grid--2">
            <div className="d-card">
              <h2>New webhook</h2>
              <p className="d-note" style={{ margin: ".5rem 0 1rem" }}>Signed like Svix, so the standard libraries verify it. HTTPS only.</p>
              <CreateForm endpoint="/api/app/mail/webhooks" submit="Add webhook" reveal={["secret"]} fields={[
                { name: "url", label: "Endpoint URL", placeholder: "https://example.com/hooks/chatbrace" },
                { name: "events", label: "Events", type: "checkboxes", options: WEBHOOK_EVENTS.map((e) => ({ value: e, label: e })) },
              ]} />
            </div>
            <div className="d-card">
              <h2>Endpoints</h2>
              {hooks.map((h) => (
                <div className="d-row" key={h.id}>
                  <div><p className="d-row__n" style={{ wordBreak: "break-all" }}>{h.url}</p><p className="d-row__m">{h.events.join(", ")}</p></div>
                  <div className="d-row__a"><RowAction url={`/api/app/mail/webhooks/${h.id}`} label="Remove" /></div>
                </div>
              ))}
              <h3 style={{ marginTop: "1.25rem" }}>Recent deliveries</h3>
              <div className="d-tablewrap"><table className="d-table"><tbody>
                {recent.map((d) => <tr key={d.id}><td>{when(d.createdAt)}</td><td>{d.eventType}</td><td>{d.status}</td><td>{d.lastStatusCode ?? d.lastError ?? ""}</td></tr>)}
              </tbody></table></div>
            </div>
          </div>
        );
      })()}

      {tab === "audiences" && await (async () => {
        const list = await listAudiences(acct);
        return (
          <div className="d-grid d-grid--2">
            <div className="d-card"><h2>New audience</h2>
              <CreateForm endpoint="/api/app/mail/audiences" submit="Create" onDone="refresh" fields={[{ name: "name", label: "Name", placeholder: "Newsletter" }]} /></div>
            <div className="d-card"><h2>Audiences</h2>
              {list.map((a) => (
                <div key={a.id} style={{ borderTop: "1px solid var(--medium-gray)", paddingTop: "1rem", marginTop: "1rem" }}>
                  <p className="d-row__n">{a.name}</p>
                  <p className="d-row__m">{a.subscribed} subscribed of {a.contacts}</p>
                  <details style={{ marginTop: ".5rem" }}><summary className="d-note" style={{ cursor: "pointer" }}>Import contacts</summary>
                    <CreateForm endpoint={`/api/app/mail/audiences/${a.id}/import`} submit="Import" onDone="refresh" fields={[
                      { name: "csv", label: "One per line: email,first,last", type: "textarea", placeholder: "ada@example.com,Ada,Lovelace" },
                    ]} />
                  </details>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {tab === "broadcasts" && await (async () => {
        const list = await listAudiences(acct);
        const rows = await db.select().from(mailBroadcasts).where(eq(mailBroadcasts.accountId, acct)).orderBy(desc(mailBroadcasts.createdAt));
        return (
          <div className="d-grid d-grid--2">
            <div className="d-card"><h2>New broadcast</h2>
              {verified.length === 0 || list.length === 0 ? <p className="d-note">Verify a domain and create an audience first.</p> : (
                <CreateForm endpoint="/api/app/mail/broadcasts" submit="Save draft" onDone="refresh" fields={[
                  { name: "name", label: "Name", placeholder: "October update" },
                  { name: "audienceId", label: "Audience", type: "select", options: list.map((a) => ({ value: a.id, label: `${a.name} (${a.subscribed})` })) },
                  { name: "from", label: "From", type: "select", options: verified.map((d) => ({ value: `news@${d.name}`, label: `news@${d.name}` })) },
                  { name: "subject", label: "Subject", placeholder: "What's new, {{first_name}}" },
                  { name: "html", label: "HTML ({{first_name}}, {{unsubscribe_url}} available)", type: "textarea" },
                ]} />
              )}
              <p className="d-note" style={{ marginTop: ".75rem" }}>An unsubscribe link is added if you don&apos;t place one. Include your postal address — marketing law requires it.</p>
            </div>
            <div className="d-card"><h2>Broadcasts</h2>
              {rows.map((b) => (
                <div className="d-row" key={b.id}>
                  <div><p className="d-row__n">{b.name}</p><p className="d-row__m">{b.status}{b.recipients ? ` · ${b.recipients} recipients` : ""}</p></div>
                  {b.status === "draft" && <div className="d-row__a"><RowAction method="POST" url={`/api/app/mail/broadcasts/${b.id}/send`} label="Send" confirm="Send this broadcast to everyone subscribed?" /></div>}
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {tab === "templates" && await (async () => {
        const rows = await db.select().from(mailTemplates).where(eq(mailTemplates.accountId, acct)).orderBy(desc(mailTemplates.updatedAt));
        return (
          <div className="d-grid d-grid--2">
            <div className="d-card"><h2>New template</h2>
              <CreateForm endpoint="/api/app/mail/templates" submit="Save" onDone="refresh" fields={[
                { name: "name", label: "Name", placeholder: "Receipt" },
                { name: "subject", label: "Subject", placeholder: "Your receipt #{{number}}" },
                { name: "html", label: "HTML", type: "textarea", placeholder: "<p>Thanks, {{name}}</p>" },
              ]} />
              <p className="d-note" style={{ marginTop: ".75rem" }}>Send with <code>template_id</code> and <code>variables</code>. Values are HTML-escaped.</p>
            </div>
            <div className="d-card"><h2>Templates</h2>
              {rows.map((t) => (
                <div className="d-row" key={t.id}>
                  <div><p className="d-row__n">{t.name}</p><p className="d-row__m">{t.id}</p></div>
                  <div className="d-row__a"><RowAction url={`/api/app/mail/templates/${t.id}`} label="Delete" /></div>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {tab === "inbound" && await (async () => {
        const [a] = await db.select({ slug: accounts.mailInboundSlug }).from(accounts).where(eq(accounts.id, acct)).limit(1);
        const routes = await db.select().from(mailInboundRoutes).where(eq(mailInboundRoutes.accountId, acct));
        if (sp.inbound && /^[0-9a-f-]{36}$/i.test(sp.inbound)) {
          const [m] = await db.select().from(mailInboundMessages).where(and(eq(mailInboundMessages.id, sp.inbound), eq(mailInboundMessages.accountId, acct))).limit(1);
          if (m) return (
            <div className="d-card">
              <p className="d-card__l"><Link href="/dashboard/mail?tab=inbound">Inbound</Link></p>
              <h2>{m.subject ?? "(no subject)"}</h2>
              <p className="d-note">From {m.fromAddress} · {when(m.receivedAt)}</p>
              <div style={{ marginTop: "1rem" }}>{m.html ? <SafeHtmlPreview html={m.html} /> : <pre className="d-snip" style={{ whiteSpace: "pre-wrap" }}>{m.text}</pre>}</div>
            </div>
          );
        }
        const recent = await db.select().from(mailInboundMessages).where(eq(mailInboundMessages.accountId, acct)).orderBy(desc(mailInboundMessages.receivedAt)).limit(50);
        return (
          <div className="d-grid d-grid--2">
            <div className="d-card"><h2>New route</h2>
              <p className="d-note" style={{ margin: ".5rem 0 1rem" }}>Mail to the address is POSTed to your URL as JSON, signed. Use * to catch everything.</p>
              <CreateForm endpoint="/api/app/mail/inbound" submit="Add route" reveal={["address", "secret"]} fields={[
                { name: "localPart", label: "Address", placeholder: "support" },
                { name: "webhookUrl", label: "Webhook URL", placeholder: "https://example.com/hooks/inbound" },
              ]} />
            </div>
            <div className="d-card"><h2>Routes</h2>
              {routes.map((r) => (
                <div className="d-row" key={r.id}>
                  <div><p className="d-row__n">{a?.slug ? inboundAddress(a.slug, r.localPart) : r.localPart}</p><p className="d-row__m" style={{ wordBreak: "break-all" }}>{r.webhookUrl}</p></div>
                  <div className="d-row__a"><RowAction url={`/api/app/mail/inbound/${r.id}`} label="Remove" /></div>
                </div>
              ))}
              <h3 style={{ marginTop: "1.25rem" }}>Received</h3>
              <div className="d-tablewrap"><table className="d-table"><tbody>
                {recent.map((m) => <tr key={m.id}><td><Link href={`/dashboard/mail?tab=inbound&inbound=${m.id}`}>{when(m.receivedAt)}</Link></td><td>{m.fromAddress}</td><td>{m.subject}</td></tr>)}
              </tbody></table></div>
            </div>
          </div>
        );
      })()}

      {tab === "suppressions" && await (async () => {
        const rows = await db.select().from(mailSuppressions).where(eq(mailSuppressions.accountId, acct)).orderBy(desc(mailSuppressions.createdAt)).limit(200);
        return (
          <div className="d-card">
            <h2>Suppressed addresses</h2>
            <p className="d-note" style={{ margin: ".5rem 0 1rem" }}>
              Addresses that hard-bounced or marked your mail as spam. Nothing from this account is sent
              to them. This list is yours alone — another ChatBrace customer&apos;s bounces never land here.
            </p>
            {rows.length === 0 ? <p className="d-empty">None.</p> : (
              <div className="d-tablewrap"><table className="d-table">
                <thead><tr><th>Address</th><th>Why</th><th>Since</th><th></th></tr></thead>
                <tbody>{rows.map((r) => (
                  <tr key={r.id}><td>{r.email}</td><td>{r.reason.replace("_", " ")}</td><td>{when(r.createdAt)}</td>
                    <td><RowAction url={`/api/app/mail/suppressions/${r.id}`} label="Remove" confirm="Only remove an address you know is fixed — a complaint means they asked you to stop." /></td></tr>
                ))}</tbody>
              </table></div>
            )}
          </div>
        );
      })()}
    </>
  );
}
