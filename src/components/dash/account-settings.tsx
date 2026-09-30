"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const WINDOWS: { label: string; days: number | null }[] = [
  { label: "Keep until I delete them", days: null },
  { label: "30 days", days: 30 },
  { label: "90 days", days: 90 },
  { label: "180 days", days: 180 },
  { label: "1 year", days: 365 },
];

export function AccountForm({ name, billingEmail, retentionDays }: {
  name: string; billingEmail: string; retentionDays: number | null;
}) {
  const router = useRouter();
  const [n, setN] = useState(name);
  const [e, setE] = useState(billingEmail);
  const [r, setR] = useState<number | null>(retentionDays);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <form
      className="d-card d-form"
      onSubmit={async (ev) => {
        ev.preventDefault();
        setBusy(true); setMsg(null);
        const res = await fetch("/api/app/account", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: n, billingEmail: e, retentionDays: r }),
        });
        const data = await res.json().catch(() => ({}));
        setBusy(false);
        setMsg(res.ok ? "Saved." : (data.error ?? "Couldn't save."));
        if (res.ok) router.refresh();
      }}
    >
      <h2>Account</h2>
      <label className="field">
        <span className="field__l">Account name</span>
        <input className="field__i" value={n} maxLength={120} required onChange={(ev) => setN(ev.target.value)} />
      </label>
      <label className="field">
        <span className="field__l">Billing email</span>
        <input className="field__i" type="email" value={e} maxLength={254} required onChange={(ev) => setE(ev.target.value)} />
      </label>
      <p className="d-note">Where receipts, renewal notices and quota warnings go.</p>

      <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="field__l">Delete conversations automatically</legend>
        <div className="d-seg" style={{ marginTop: ".4rem" }}>
          {WINDOWS.map((w) => (
            <label key={w.label} className="d-seg__i">
              <input type="radio" name="retention" checked={r === w.days} onChange={() => setR(w.days)} />
              <span>{w.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className="d-note">
        Conversations older than this are deleted every night, permanently.
        Visitors can type anything into a chat box, so a shorter window is
        kinder to them.
      </p>

      <div style={{ display: "flex", gap: ".5rem", alignItems: "center" }}>
        <button className="btn" type="submit" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
        {msg && <span className="d-count" role="status">{msg}</span>}
      </div>
    </form>
  );
}

export function DeleteAccount({ name }: { name: string }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  return (
    <div className="d-card">
      <h2>Close account</h2>
      <p className="d-note" style={{ marginTop: ".5rem" }}>
        Deletes your chatbots, knowledge and every conversation, and stops all
        billing. Export your conversations first — they can&apos;t be recovered.
        Payment records are kept as long as tax law requires.
      </p>
      {!open ? (
        <button className="btn btn--ghost" type="button" style={{ marginTop: "1rem" }} onClick={() => setOpen(true)}>
          Close my account
        </button>
      ) : (
        <form
          className="d-form" style={{ marginTop: "1rem" }}
          onSubmit={async (ev) => {
            ev.preventDefault();
            setBusy(true); setErr(null);
            const res = await fetch("/api/app/account", {
              method: "DELETE",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ confirm: typed }),
            });
            if (res.ok) { window.location.href = "/"; return; }
            const data = await res.json().catch(() => ({}));
            setErr(data.error ?? "Couldn't close the account.");
            setBusy(false);
          }}
        >
          <label className="field">
            <span className="field__l">Type “{name}” to confirm</span>
            <input className="field__i" value={typed} onChange={(ev) => setTyped(ev.target.value)} autoComplete="off" />
          </label>
          {err && <p className="d-err">{err}</p>}
          <div style={{ display: "flex", gap: ".5rem", flexWrap: "wrap" }}>
            <button className="btn" type="submit" disabled={busy || typed.trim() !== name.trim()}>
              {busy ? "Closing…" : "Close account permanently"}
            </button>
            <button className="btn btn--ghost" type="button" onClick={() => { setOpen(false); setTyped(""); }}>Cancel</button>
          </div>
        </form>
      )}
    </div>
  );
}
