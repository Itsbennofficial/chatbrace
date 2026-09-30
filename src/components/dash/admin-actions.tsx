"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

async function post(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}

export function MailAccessToggle({ accountId, enabled }: { accountId: string; enabled: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button" className={enabled ? "btn" : "btn btn--ghost"} disabled={busy}
      onClick={async () => {
        setBusy(true);
        await post(`/api/admin/accounts/${accountId}/mail-access`, { enabled: !enabled });
        setBusy(false);
        router.refresh();
      }}
    >
      {enabled ? "Mail: on" : "Mail: off"}
    </button>
  );
}

export function EnterpriseForm({ accountId }: { accountId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [quota, setQuota] = useState("50000");
  const [bots, setBots] = useState("-1");
  const [months, setMonths] = useState("12");
  const [msg, setMsg] = useState<string | null>(null);

  if (!open) return <button type="button" className="btn btn--ghost" onClick={() => setOpen(true)}>Enterprise…</button>;
  return (
    <form
      className="d-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const { ok, data } = await post(`/api/admin/accounts/${accountId}/enterprise`, {
          quotaOverride: Number(quota), maxChatbotsOverride: bots === "" ? null : Number(bots), months: Number(months),
        });
        setMsg(ok ? "Done." : data.error ?? "Failed.");
        if (ok) router.refresh();
      }}
    >
      <label className="field"><span className="field__l">Messages / month</span>
        <input className="field__i" inputMode="numeric" value={quota} onChange={(e) => setQuota(e.target.value)} /></label>
      <label className="field"><span className="field__l">Chatbots (-1 = unlimited)</span>
        <input className="field__i" inputMode="numeric" value={bots} onChange={(e) => setBots(e.target.value)} /></label>
      <label className="field"><span className="field__l">Months invoiced</span>
        <input className="field__i" inputMode="numeric" value={months} onChange={(e) => setMonths(e.target.value)} /></label>
      <div style={{ display: "flex", gap: ".5rem" }}>
        <button className="btn" type="submit">Set Enterprise</button>
        <button className="btn btn--ghost" type="button" onClick={() => setOpen(false)}>Cancel</button>
      </div>
      {msg && <p className="d-note">{msg}</p>}
    </form>
  );
}

export function ResolveOverage({ periodId }: { periodId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const go = async (how: "collected" | "waived") => {
    setBusy(true);
    await post(`/api/admin/overage/${periodId}/resolve`, { how });
    setBusy(false);
    router.refresh();
  };
  return (
    <span style={{ display: "inline-flex", gap: ".4rem" }}>
      <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => go("collected")}>Collected</button>
      <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => go("waived")}>Write off</button>
    </span>
  );
}

export function RunJob({ job, label }: { job: "billing" | "retention"; label: string }) {
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<string | null>(null);
  return (
    <div>
      <button type="button" className="btn btn--ghost" disabled={busy}
        onClick={async () => {
          setBusy(true);
          const { data } = await post("/api/admin/jobs", { job });
          setOut(JSON.stringify(data.result ?? data, null, 1));
          setBusy(false);
        }}>
        {busy ? "Running…" : label}
      </button>
      {out && <pre className="d-snip" style={{ marginTop: ".5rem", maxHeight: "14rem" }}>{out}</pre>}
    </div>
  );
}

export function WarmupControl({ started }: { started: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const go = async (action: "start" | "stop") => {
    if (action === "start" && !window.confirm("Start warm-up? Only after preflight.sh and relay-test.mjs both pass.")) return;
    setBusy(true);
    await post("/api/admin/mail/warmup", { action });
    setBusy(false);
    router.refresh();
  };
  return started
    ? <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => go("stop")}>Pause sending</button>
    : <button type="button" className="btn" disabled={busy} onClick={() => go("start")}>Start warm-up</button>;
}
