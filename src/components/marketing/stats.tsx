/**
 * Capability numbers, not usage claims. Every figure here is true by
 * construction and checkable on the site itself — a pre-launch product
 * quoting customer metrics is a claim a buyer can disprove in one click.
 */
const stats = [
  { value: "20+", label: "chatbox designs", note: "every one free to use" },
  { value: "14kb", label: "widget, gzipped", note: "CI fails the build above 15" },
  { value: "31", label: "languages", note: "detected per visitor" },
  { value: "~4 min", label: "to first answer", note: "paste, preview, embed" },
];

export function Stats() {
  return (
    <section className="section">
      <div className="shell">
        <div className="grid gap-px overflow-hidden rounded-xl border border-hairline bg-hairline sm:grid-cols-2 lg:grid-cols-4">
          {stats.map((s, i) => (
            <div
              key={s.label}
              className="reveal group bg-surface p-7 transition-colors duration-300 hover:bg-surface-2"
              style={{ ["--i" as string]: i }}
            >
              <p className="text-[clamp(2rem,4vw,2.75rem)] font-medium tracking-[-0.03em] text-paper">
                {s.value}
              </p>
              <p className="mt-2 text-[13.5px] text-paper">{s.label}</p>
              <p className="mt-1 text-[12.5px] text-dimmer">{s.note}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
