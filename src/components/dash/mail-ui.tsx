"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

async function call(method: string, url: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}

/**
 * Email HTML — customers' own, and inbound mail from anyone on the internet —
 * is shown ONLY here. sandbox="" removes scripts, forms, navigation and our
 * origin; the CSP inside blocks every remote load, so a tracking pixel in an
 * inbound message can't tell its sender that you opened it.
 */
export function SafeHtmlPreview({ html, height = 420 }: { html: string; height?: number }) {
  const doc = `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:">
<base target="_blank"></head><body style="margin:16px;font-family:system-ui,sans-serif">${html}</body></html>`;
  return (
    <iframe
      title="Email preview"
      sandbox=""
      srcDoc={doc}
      referrerPolicy="no-referrer"
      style={{ width: "100%", height, border: "1px solid var(--medium-gray)", borderRadius: "var(--r-sm)", background: "#fff" }}
    />
  );
}

export function JoinEarlyAccess({ joined }: { joined: boolean }) {
  const [done, setDone] = useState(joined);
  const [busy, setBusy] = useState(false);
  if (done) return <p className="d-ok">You&apos;re on the early-access list. We&apos;ll email you when your account is switched on.</p>;
  return (
    <button className="btn" type="button" disabled={busy} onClick={async () => {
      setBusy(true);
      const r = await call("POST", "/api/mail/waitlist", { source: "dashboard" });
      setBusy(false);
      if (r.ok) setDone(true);
    }}>
      {busy ? "Adding you…" : "Join early access"}
    </button>
  );
}

/** Generic "one field, one button" create form used across the tabs. */
export function CreateForm({
  endpoint, fields, submit, onDone, reveal,
}: {
  endpoint: string;
  fields: { name: string; label: string; placeholder?: string; type?: "text" | "select" | "textarea" | "checkboxes"; options?: { value: string; label: string }[] }[];
  submit: string;
  onDone?: "refresh";
  /** Fields in the response to show ONCE (tokens, secrets). */
  reveal?: string[];
}) {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, string | string[]>>(() =>
    Object.fromEntries(fields.map((f) => [f.name, f.type === "checkboxes" ? [] : (f.options?.[0]?.value ?? "")])));
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState<Record<string, string> | null>(null);
  const [busy, setBusy] = useState(false);

  if (shown) {
    return (
      <div className="d-warn">
        <p><strong>Copy this now.</strong> It won&apos;t be shown again — only a fingerprint of it is stored.</p>
        {Object.entries(shown).map(([k, v]) => (
          <div key={k} style={{ marginTop: ".75rem" }}>
            <p className="d-card__l">{k}</p>
            <pre className="d-snip" style={{ whiteSpace: "pre-wrap", wordBreak: "break-all" }}>{v}</pre>
          </div>
        ))}
        <button className="btn btn--ghost" type="button" style={{ marginTop: ".75rem" }}
          onClick={() => { setShown(null); router.refresh(); }}>I&apos;ve saved it</button>
      </div>
    );
  }

  return (
    <form className="d-form" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true); setError(null);
      const r = await call("POST", endpoint, values);
      setBusy(false);
      if (!r.ok) { setError(r.data.error ?? "That didn't work."); return; }
      if (reveal?.some((k) => r.data[k])) {
        setShown(Object.fromEntries(reveal.filter((k) => r.data[k]).map((k) => [k, String(r.data[k])])));
        return;
      }
      if (onDone === "refresh") router.refresh();
    }}>
      {fields.map((f) => (
        <label className="field" key={f.name}>
          <span className="field__l">{f.label}</span>
          {f.type === "select" ? (
            <select className="field__i" value={values[f.name] as string} onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}>
              {f.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          ) : f.type === "textarea" ? (
            <textarea className="d-ta" placeholder={f.placeholder} value={values[f.name] as string}
              onChange={(e) => setValues({ ...values, [f.name]: e.target.value })} />
          ) : f.type === "checkboxes" ? (
            <span style={{ display: "flex", flexWrap: "wrap", gap: ".5rem .9rem", marginTop: ".3rem" }}>
              {f.options!.map((o) => (
                <label key={o.value} style={{ display: "inline-flex", gap: ".35rem", alignItems: "center", fontSize: "var(--fs-small)" }}>
                  <input type="checkbox" checked={(values[f.name] as string[]).includes(o.value)} onChange={(e) => {
                    const cur = values[f.name] as string[];
                    setValues({ ...values, [f.name]: e.target.checked ? [...cur, o.value] : cur.filter((x) => x !== o.value) });
                  }} />
                  {o.label}
                </label>
              ))}
            </span>
          ) : (
            <input className="field__i" placeholder={f.placeholder} value={values[f.name] as string}
              onChange={(e) => setValues({ ...values, [f.name]: e.target.value })} />
          )}
        </label>
      ))}
      {error && <p className="d-err">{error}</p>}
      <div><button className="btn" type="submit" disabled={busy}>{busy ? "…" : submit}</button></div>
    </form>
  );
}

export function RowAction({ method = "DELETE", url, label, confirm, body }: {
  method?: string; url: string; label: string; confirm?: string; body?: unknown;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <span>
      <button type="button" className="btn btn--ghost" disabled={busy} onClick={async () => {
        if (confirm && !window.confirm(confirm)) return;
        setBusy(true);
        const r = await call(method, url, body);
        setBusy(false);
        if (!r.ok) { setMsg(r.data.error ?? "Failed"); return; }
        if (r.data.verified === false) setMsg(`DKIM: ${r.data.dkim}`);
        router.refresh();
      }}>{busy ? "…" : label}</button>
      {msg && <span className="d-count" style={{ marginLeft: ".5rem" }}>{msg}</span>}
    </span>
  );
}

export function Toggle({ url, field, on, label }: { url: string; field: string; on: boolean; label: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <label style={{ display: "inline-flex", gap: ".35rem", alignItems: "center", fontSize: "var(--fs-micro)" }}>
      <input type="checkbox" checked={on} disabled={busy} onChange={async (e) => {
        setBusy(true);
        await call("PATCH", url, { [field]: e.target.checked });
        setBusy(false);
        router.refresh();
      }} />
      {label}
    </label>
  );
}

export function CopyText({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button type="button" className="btn btn--ghost" onClick={async () => {
      await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500);
    }}>{copied ? "Copied" : "Copy"}</button>
  );
}
