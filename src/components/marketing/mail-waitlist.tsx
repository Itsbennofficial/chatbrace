"use client";

import { useState } from "react";

/** "Get notified" for ChatBrace Mail. Same endpoint and honeypot as the static page's form. */
export function MailWaitlist({ source }: { source: string }) {
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  if (state === "done") {
    return <p className="prose-body mt-8 text-[14.5px]">You&apos;re on the list. We&apos;ll email you when Mail opens to you.</p>;
  }

  return (
    <form
      className="mt-8 flex flex-wrap items-end gap-3"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) { setError("Enter a valid email address."); return; }
        setState("busy"); setError(null);
        const res = await fetch("/api/mail/waitlist", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.trim(), website, source }),
        }).catch(() => null);
        if (res?.ok) { setState("done"); return; }
        setError((await res?.json().catch(() => null))?.error ?? "That didn't work. Try again.");
        setState("idle");
      }}
    >
      <label className="field min-w-[15rem] flex-1">
        <span className="field__l">Work email</span>
        <input className="field__i" type="email" autoComplete="email" placeholder="ada@company.com"
          value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      {/* Honeypot: invisible to people, filled in by bots, then ignored. */}
      <input className="hp" type="text" tabIndex={-1} autoComplete="off" aria-hidden="true"
        value={website} onChange={(e) => setWebsite(e.target.value)} />
      <button className="btn btn--lg" type="submit" disabled={state === "busy"}>
        {state === "busy" ? "…" : "Get notified"}
      </button>
      {error && <p className="basis-full text-[13px] text-dim" role="status">{error}</p>}
    </form>
  );
}
