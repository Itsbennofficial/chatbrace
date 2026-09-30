"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Tier = "starter" | "growth" | "pro";
type Interval = "monthly" | "yearly";
type PlanOption = { tier: Tier; name: string; monthly: number; yearly: number; quota: number };

const money = (cents: number) =>
  cents % 100 === 0 ? `$${cents / 100}` : `$${(cents / 100).toFixed(2)}`;

type Checkout = { url: string; accessCode: string; reference: string };
type PaystackPopup = {
  resumeTransaction(accessCode: string, callbacks: {
    onSuccess?: () => void;
    onCancel?: () => void;
    onError?: (error: unknown) => void;
  }): void;
};
declare global {
  interface Window { PaystackPop?: new () => PaystackPopup }
}

const PAYSTACK_INLINE = "https://js.paystack.co/v2/inline.js";

/** Paystack's popup script, loaded on the first click only. Null if it can't load. */
function loadPaystack(): Promise<(new () => PaystackPopup) | null> {
  if (window.PaystackPop) return Promise.resolve(window.PaystackPop);
  return new Promise((resolve) => {
    const el = document.createElement("script");
    el.src = PAYSTACK_INLINE;
    el.async = true;
    const timer = setTimeout(() => resolve(null), 10_000);
    el.onload = () => { clearTimeout(timer); resolve(window.PaystackPop ?? null); };
    el.onerror = () => { clearTimeout(timer); resolve(null); };
    document.head.appendChild(el);
  });
}

/**
 * Card entry happens in Paystack's own popup, over this page — we never see
 * or touch card details. The server already opened the transaction, so the
 * amount can't be changed from the browser. Success goes through the same
 * server-side verify as the hosted page's redirect (the webhook settles it
 * too, whichever lands first). If the popup script is blocked or slow, the
 * hosted page is the fallback, so checkout never simply fails.
 */
async function openCheckout(c: Checkout, onClosed: (msg: string | null) => void) {
  const Popup = await loadPaystack();
  if (!Popup || !c.accessCode) {
    window.location.href = c.url;
    return;
  }
  new Popup().resumeTransaction(c.accessCode, {
    onSuccess: () => {
      window.location.href = `/api/billing/callback?reference=${encodeURIComponent(c.reference)}`;
    },
    onCancel: () => onClosed(null),
    onError: () => onClosed("Checkout couldn't open. Please try again."),
  });
}

async function post(url: string, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}

/** Plan + interval picker. `mode` decides whether it buys now or schedules. */
export function PlanPicker({
  plans, mode, current, paymentsOn,
}: {
  plans: PlanOption[];
  mode: "buy" | "change";
  current?: { tier: string; interval: string };
  paymentsOn: boolean;
}) {
  const router = useRouter();
  const [interval, setInterval] = useState<Interval>((current?.interval as Interval) ?? "monthly");
  const [tier, setTier] = useState<Tier>((current?.tier as Tier) ?? "growth");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const unchanged = mode === "change" && current?.tier === tier && current?.interval === interval;

  async function go() {
    setBusy(true);
    setMsg(null);
    if (mode === "buy") {
      const { ok, data } = await post("/api/app/billing/checkout", { tier, interval });
      if (ok && data.url) {
        await openCheckout(data, (m) => { setMsg(m); setBusy(false); });
        return;
      }
      setMsg(data.error ?? "Couldn't start checkout.");
    } else {
      const { ok, data } = await post("/api/app/billing/change", { tier, interval });
      setMsg(ok ? "Done — the new plan starts at your next renewal." : (data.error ?? "Couldn't change plan."));
      if (ok) router.refresh();
    }
    setBusy(false);
  }

  return (
    <div className="d-form">
      <div className="d-seg" role="radiogroup" aria-label="Billing interval">
        {(["monthly", "yearly"] as const).map((i) => (
          <label key={i} className="d-seg__i">
            <input type="radio" name="interval" checked={interval === i} onChange={() => setInterval(i)} />
            <span>{i === "monthly" ? "Monthly" : "Yearly — 2 months free"}</span>
          </label>
        ))}
      </div>

      <fieldset className="plans">
        <legend className="field__l">Plan</legend>
        {plans.map((p) => (
          <label className="plan" key={p.tier}>
            <input type="radio" name="tier" checked={tier === p.tier} onChange={() => setTier(p.tier)} />
            <span className="plan__box">
              <span className="plan__n">{p.name}</span>
              <span className="plan__q">{p.quota.toLocaleString("en-US")} messages / mo</span>
              <span className="plan__p">
                {interval === "monthly" ? `${money(p.monthly)}/mo` : `${money(p.yearly)}/yr`}
              </span>
            </span>
          </label>
        ))}
      </fieldset>

      {!paymentsOn ? (
        <p className="d-note">
          Card payments aren&apos;t switched on yet. Your choice is kept on your
          account and nothing is charged until they are.
        </p>
      ) : (
        <div>
          <button className="btn" type="button" onClick={go} disabled={busy || unchanged}>
            {busy ? "One moment…" : mode === "buy" ? "Continue to payment" : "Change at next renewal"}
          </button>
        </div>
      )}
      {mode === "buy" && paymentsOn && (
        <p className="d-note">
          You&apos;ll pay on Paystack&apos;s secure page. Your card is saved there for
          renewals — we never see the number.
        </p>
      )}
      {msg && <p className="d-note" role="status">{msg}</p>}
    </div>
  );
}

export function CancelToggle({ cancelling, periodEnd }: { cancelling: boolean; periodEnd: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);

  async function set(cancel: boolean) {
    setBusy(true);
    await post("/api/app/billing/cancel", { cancel });
    setBusy(false);
    setConfirm(false);
    router.refresh();
  }

  if (cancelling) {
    return (
      <button className="btn" type="button" disabled={busy} onClick={() => set(false)}>
        {busy ? "…" : "Keep my plan"}
      </button>
    );
  }
  if (!confirm) {
    return (
      <button className="btn btn--ghost" type="button" onClick={() => setConfirm(true)}>
        Cancel plan
      </button>
    );
  }
  return (
    <div className="d-warn">
      <p>
        Your plan runs until {periodEnd}, then your chatbots stop answering.
        Nothing is deleted — you can pick a plan again any time.
      </p>
      <div style={{ display: "flex", gap: ".5rem", marginTop: ".75rem", flexWrap: "wrap" }}>
        <button className="btn" type="button" disabled={busy} onClick={() => set(true)}>
          {busy ? "…" : "Cancel at period end"}
        </button>
        <button className="btn btn--ghost" type="button" onClick={() => setConfirm(false)}>
          Never mind
        </button>
      </div>
    </div>
  );
}

export function PayNow() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div>
      <button
        className="btn" type="button" disabled={busy}
        onClick={async () => {
          setBusy(true);
          const { ok, data } = await post("/api/app/billing/checkout", { renew: true });
          if (ok && data.url) {
            await openCheckout(data, (m) => { setMsg(m); setBusy(false); });
            return;
          }
          setMsg(data.error ?? "Couldn't start checkout.");
          setBusy(false);
        }}
      >
        {busy ? "One moment…" : "Pay now with a different card"}
      </button>
      {msg && <p className="d-note" role="status">{msg}</p>}
    </div>
  );
}
