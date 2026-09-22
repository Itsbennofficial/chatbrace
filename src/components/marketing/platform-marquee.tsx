const platforms = [
  "Next.js",
  "WordPress",
  "Shopify",
  "Webflow",
  "Squarespace",
  "Framer",
  "Astro",
  "Wix",
  "Ghost",
  "Laravel",
  "Rails",
  "Plain HTML",
];

/**
 * Honest trust bar. A pre-launch product has no customer logos to show,
 * and inventing them would be a lie a buyer can check. Platform
 * compatibility is true, useful, and fills the same visual slot.
 */
export function PlatformMarquee() {
  const row = [...platforms, ...platforms];

  return (
    <section className="hairline-t hairline-b overflow-hidden bg-ink py-10">
      <div className="shell mb-7">
        <p className="eyebrow text-center">
          Drops into any site that lets you paste a script tag
        </p>
      </div>
      <div className="marquee-mask marquee-pause">
        <div className="marquee gap-14 px-7" style={{ ["--marquee-dur" as string]: "48s" }}>
          {row.map((p, i) => (
            <span
              key={`${p}-${i}`}
              className="shrink-0 text-[15px] tracking-[-0.01em] text-dimmer transition-colors duration-300 hover:text-paper"
              aria-hidden={i >= platforms.length ? "true" : undefined}
            >
              {p}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
