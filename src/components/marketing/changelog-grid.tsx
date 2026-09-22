import Link from "next/link";

/**
 * Three-column article grid. Real entries only — a fabricated press row
 * is the kind of thing a buyer checks in one click.
 */
const ENTRIES = [
  {
    tag: "Engineering",
    title: "Why the knowledge base has a hard character cap",
    blurb:
      "The cap and prompt caching are the same decision. Chunking would vary the prefix on every message and cost us the cache — which is worth more than retrieval at these sizes.",
    href: "/blog/knowledge-cap",
    date: "18 Sep 2026",
  },
  {
    tag: "Product",
    title: "Every design is now free on every plan",
    blurb:
      "Rendering a design costs nothing, so charging for it was theatre. The paid feature is copying the source — which is the thing that is actually irreversible.",
    href: "/blog/designs-free",
    date: "11 Sep 2026",
  },
  {
    tag: "Compliance",
    title: "AI disclosure is now built into all 24 designs",
    blurb:
      "Article 50 of the EU AI Act took effect on 2 August. People must be told they are talking to an AI before the conversation starts, so it is no longer configurable.",
    href: "/blog/ai-disclosure",
    date: "4 Sep 2026",
  },
];

export function ChangelogGrid() {
  return (
    <section className="hairline-t section">
      <div className="shell">
        <div className="reveal mb-10 flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-xl">
            <p className="eyebrow">Writing</p>
            <h2 className="mt-4 text-[clamp(1.75rem,3.4vw,2.6rem)]">
              What we have been
              <br />
              <span className="text-dim">working out in public.</span>
            </h2>
          </div>
          <Link
            href="/blog"
            className="group inline-flex items-center gap-2 text-[13.5px] text-dim transition-colors hover:text-signal"
          >
            All posts
            <span className="transition-transform duration-200 group-hover:translate-x-1">→</span>
          </Link>
        </div>

        <ul className="grid gap-5 md:grid-cols-3">
          {ENTRIES.map((e, i) => (
            <li key={e.href} className="reveal" style={{ ["--i" as string]: i }}>
              <Link href={e.href} className="group card flex h-full flex-col p-6 hover:-translate-y-1">
                <div className="flex items-center gap-2">
                  <span className="rounded-full border border-hairline px-2.5 py-0.5 text-[10.5px] tracking-[0.08em] text-dim uppercase">
                    {e.tag}
                  </span>
                  <span className="text-[11.5px] text-dimmer">{e.date}</span>
                </div>
                <h3 className="mt-5 text-[15.5px] leading-snug font-medium transition-colors duration-200 group-hover:text-signal">
                  {e.title}
                </h3>
                <p className="prose-body mt-3 flex-1 text-[13px] text-dim">{e.blurb}</p>
                <span className="mt-6 inline-flex items-center gap-1.5 text-[12.5px] text-dimmer transition-colors group-hover:text-signal">
                  Read
                  <span className="transition-transform duration-200 group-hover:translate-x-1">→</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
