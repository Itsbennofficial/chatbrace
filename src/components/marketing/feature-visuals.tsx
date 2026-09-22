import { cn } from "@/lib/utils";

const frame =
  "noise relative w-full max-w-[520px] overflow-hidden rounded-xl border border-hairline bg-surface depth";

/** 1 — knowledge editor with a live character budget. */
export function KnowledgeVisual() {
  return (
    <div className={frame}>
      <div className="hairline-b flex items-center justify-between bg-surface-2 px-4 py-2.5">
        <p className="text-[12.5px] text-dim">Knowledge · Returns policy</p>
        <p className="text-[11.5px] text-dimmer">8,412 / 50,000</p>
      </div>
      <div className="p-5">
        <div className="flex flex-col gap-2 font-mono text-[12.5px] leading-relaxed text-dim">
          <p>
            <span className="text-signal">#</span> Returns
          </p>
          <p>Customers have 30 days from delivery to start a return.</p>
          <p>Items must be unworn with tags attached.</p>
          <p>
            Refunds land 3–5 working days after we receive the parcel.
            <span className="caret ml-px inline-block text-signal">|</span>
          </p>
        </div>
        <div className="mt-6 h-1 w-full overflow-hidden rounded-full bg-surface-3">
          <div className="h-full w-[17%] rounded-full bg-signal" />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {["Returns policy", "Shipping", "Sizing guide", "+4 sources"].map(
            (t, i) => (
              <span
                key={t}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-[11.5px]",
                  i === 0
                    ? "border-signal/40 bg-signal-dim text-signal-lit"
                    : "border-hairline text-dimmer"
                )}
              >
                {t}
              </span>
            )
          )}
        </div>
      </div>
    </div>
  );
}

/** 2 — the design gallery, shown as swatch cards. */
export function DesignsVisual() {
  const themes = [
    { name: "Graphite", bg: "#16181c", accent: "#e8eaed", radius: "12px" },
    { name: "Ember", bg: "#1b1310", accent: "#ff8a4c", radius: "18px" },
    { name: "Mint", bg: "#0f1a17", accent: "#4ade80", radius: "6px" },
    { name: "Paper", bg: "#f4f2ee", accent: "#1c1b18", radius: "14px" },
    { name: "Cobalt", bg: "#0e1424", accent: "#60a5fa", radius: "20px" },
    { name: "Signal", bg: "#1a1206", accent: "#ffa524", radius: "10px" },
  ];

  return (
    <div className={cn(frame, "p-4")}>
      <div className="grid grid-cols-3 gap-3">
        {themes.map((t) => (
          <div
            key={t.name}
            className="group/swatch cursor-pointer overflow-hidden rounded-lg border border-hairline transition-transform duration-300 ease-[var(--ease-out-quart)] hover:-translate-y-1"
            style={{ background: t.bg }}
          >
            <div className="flex h-[92px] flex-col justify-end gap-1.5 p-2.5">
              <span
                className="ml-auto block h-4 w-[62%] rounded"
                style={{ background: t.accent, borderRadius: t.radius }}
              />
              <span
                className="block h-4 w-[78%] rounded opacity-30"
                style={{ background: t.accent, borderRadius: t.radius }}
              />
              <span
                className="block h-4 w-[45%] rounded opacity-30"
                style={{ background: t.accent, borderRadius: t.radius }}
              />
            </div>
            <div className="hairline-t bg-ink/40 px-2.5 py-1.5">
              <p className="text-[11px] text-dim">{t.name}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** 3 — the answer log, including the honest failure case. */
export function InsightsVisual() {
  const rows = [
    { q: "Do you ship to Germany?", n: 214, ok: true },
    { q: "How long do refunds take?", n: 167, ok: true },
    { q: "Is there a student discount?", n: 41, ok: false },
    { q: "Can I change my delivery slot?", n: 38, ok: false },
    { q: "What sizes does the jacket run?", n: 29, ok: true },
  ];

  return (
    <div className={frame}>
      <div className="hairline-b flex items-center justify-between bg-surface-2 px-4 py-2.5">
        <p className="text-[12.5px] text-dim">Top questions · last 30 days</p>
        <p className="text-[11.5px] text-dimmer">1,284 total</p>
      </div>
      <ul className="divide-y divide-[var(--color-hairline)]">
        {rows.map((r) => (
          <li
            key={r.q}
            className="flex items-center gap-3 px-4 py-3 transition-colors duration-200 hover:bg-surface-2"
          >
            <span
              className={cn(
                "size-1.5 shrink-0 rounded-full",
                r.ok ? "bg-ok" : "bg-warn"
              )}
            />
            <span className="min-w-0 flex-1 truncate text-[13px] text-paper">
              {r.q}
            </span>
            <span className="shrink-0 text-[12px] tabular-nums text-dimmer">
              {r.n}
            </span>
          </li>
        ))}
      </ul>
      <div className="hairline-t bg-surface-2 px-4 py-2.5">
        <p className="text-[11.5px] text-dimmer">
          <span className="text-warn">2 unanswered</span> · add a source to fix
        </p>
      </div>
    </div>
  );
}
