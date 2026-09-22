"use client";

import { useState } from "react";

/**
 * The entitled path for a gated design.
 *
 * The source is NOT in this component's props and never reaches the page's
 * HTML. It is fetched on click from /api/app/themes/[slug]/source, which
 * checks the session and the plan. Rendering it server-side and hiding it
 * behind a class would ship the paid feature to everyone with a keyboard
 * shortcut, and a test greps every gallery page to prove it hasn't.
 */
export function UnlockedSource({ slug, name }: { slug: string; name: string }) {
  const [source, setSource] = useState<string | null>(null);
  const [error, setError] = useState<React.ReactNode | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  async function load() {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/app/themes/${slug}/source`);
    const data = await res.json().catch(() => ({}));
    setBusy(false);

    // The button is always offered, and the answer arrives at the moment
    // someone actually wants the code — which is when the paid feature is
    // worth advertising, and the only moment it is not just noise.
    if (res.status === 401) {
      setError(
        <>
          <a href={`/login?next=/chatbox-designs/${slug}`} className="text-signal underline-offset-4 hover:underline">Log in</a>
          {" "}to copy this one, or{" "}
          <a href="/signup" className="text-signal underline-offset-4 hover:underline">start free</a>.
        </>
      );
      return;
    }
    if (res.status === 403) {
      setError(
        <>
          Copying source is part of the paid plans.{" "}
          <a href="/pricing" className="text-signal underline-offset-4 hover:underline">See plans</a>.
        </>
      );
      return;
    }
    if (!res.ok) { setError("Couldn't load the source. Try again."); return; }
    setSource(data.source);
  }

  if (!source) {
    return (
      <div className="mt-8 flex flex-wrap items-center gap-3">
        <button type="button" className="btn" onClick={load} disabled={busy}>
          {busy ? "Loading…" : "Copy code"}
        </button>
        {error && <p className="text-[13px] text-dim">{error}</p>}
      </div>
    );
  }

  return (
    <div className="mt-8">
      <div className="overflow-hidden rounded-xl border border-hairline bg-[#0a0a0c]">
        <div className="hairline-b flex items-center justify-between bg-surface px-4 py-2.5">
          <span className="font-mono text-[12px] text-dim">{slug}-chatbox.html</span>
          <button
            type="button"
            className="text-[11.5px] text-signal underline-offset-4 hover:underline"
            onClick={async () => {
              await navigator.clipboard.writeText(source);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
          >
            {copied ? "Copied" : `Copy ${name}`}
          </button>
        </div>
        <pre className="max-h-[520px] overflow-auto p-5 text-[12px] leading-relaxed">
          <code className="font-mono text-dim">{source}</code>
        </pre>
      </div>
    </div>
  );
}
