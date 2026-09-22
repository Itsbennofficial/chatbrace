import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteNav } from "@/components/chrome/site-nav";
import { SiteFooter } from "@/components/chrome/site-footer";
import { CtaBand } from "@/components/marketing/cta-band";
import { ThemePreview } from "@/components/gallery/theme-preview";
import { SourcePanel } from "@/components/gallery/source-panel";
import { Button } from "@/components/ui/button";
import { themes, themeBySlug, layoutMeta } from "@/lib/themes";
import { site } from "@/lib/site";

// Registry is code, so all 24 pages prerender at build time as real
// static HTML — crawlers get the content without executing anything.
export function generateStaticParams() {
  return themes.map((t) => ({ slug: t.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const t = themeBySlug(slug);
  if (!t) return {};
  const title = `${t.name} — ${layoutMeta[t.layout].name.toLowerCase()} chat widget design`;
  return {
    title,
    description: `${t.tagline} ${t.rationale.slice(0, 110)}…`,
    alternates: { canonical: `/chatbox-designs/${t.slug}` },
    openGraph: { title, description: t.tagline, type: "article" },
  };
}

export default async function ThemeDetail({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const theme = themeBySlug(slug);
  if (!theme) notFound();

  const related = themes
    .filter((t) => t.layout === theme.layout && t.slug !== theme.slug)
    .slice(0, 3);

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Chatbox designs", item: `${site.url}/chatbox-designs` },
          { "@type": "ListItem", position: 2, name: theme.name, item: `${site.url}/chatbox-designs/${theme.slug}` },
        ],
      },
      {
        "@type": "CreativeWork",
        name: `${theme.name} chat widget design`,
        abstract: theme.tagline,
        url: `${site.url}/chatbox-designs/${theme.slug}`,
        isAccessibleForFree: true,
        license: theme.sourceOpen ? "https://opensource.org/licenses/MIT" : undefined,
      },
    ],
  };

  const specs: [string, string][] = [
    ["Layout", layoutMeta[theme.layout].name],
    ["Corner radius", `${theme.tokens.radius}px panel · ${theme.tokens.bubbleRadius}px bubble`],
    ["Typeface", { mono: "Monospace", sans: "Sans-serif", serif: "Serif" }[theme.tokens.font]],
    ["Elevation", { none: "Flat — borders only", soft: "Soft ambient", hard: "Hard drop", glow: "Accent glow" }[theme.tokens.shadow]],
    ["Motion", { calm: "Calm ease-out", snappy: "Snappy", spring: "Spring with overshoot" }[theme.tokens.motion]],
    ["Source", theme.sourceOpen ? "Copyable by anyone (MIT)" : "Paid plans"],
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <SiteNav />
      <main id="main">
        <section className="noise relative overflow-hidden pt-28 pb-16 md:pt-36">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10"
            style={{ background: "radial-gradient(50% 40% at 50% -10%, rgba(255,165,36,0.09), transparent 70%)" }}
          />
          <div className="shell">
            <nav className="mb-8 flex items-center gap-2 text-[12.5px] text-dimmer" aria-label="Breadcrumb">
              <Link href="/chatbox-designs" className="transition-colors hover:text-paper">
                Chatbox designs
              </Link>
              <span aria-hidden="true">/</span>
              <span className="text-dim">{theme.name}</span>
            </nav>

            <div className="grid gap-12 lg:grid-cols-[1fr_440px] lg:gap-16">
              <div className="max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-hairline px-2.5 py-1 text-[11.5px] text-dim">
                    {layoutMeta[theme.layout].name}
                  </span>
                  {theme.sourceOpen ? (
                    <span className="rounded-full border border-ok/30 bg-ok/10 px-2.5 py-1 text-[11.5px] text-ok">
                      Source included
                    </span>
                  ) : null}
                </div>

                <h1 className="mt-5 text-[clamp(2rem,4.4vw,3.4rem)]">{theme.name}</h1>
                <p className="prose-body mt-4 text-[16px] text-paper">{theme.tagline}</p>

                <div className="mt-8 flex flex-wrap gap-3">
                  <Button href="/signup">Use this design</Button>
                  <Button href="/chatbox-designs" variant="outline">
                    Back to gallery
                  </Button>
                </div>
              </div>

              <div className="lg:sticky lg:top-24 lg:self-start">
                <ThemePreview theme={theme} interactive />
                <p className="mt-3 text-center text-[11.5px] text-dimmer">
                  Live preview · real tokens, not a screenshot
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="hairline-t section">
          <div className="shell grid gap-12 lg:grid-cols-[1fr_440px] lg:gap-16">
            <div className="max-w-2xl">
              <h2 className="text-[clamp(1.3rem,2.4vw,1.75rem)]">When to pick it</h2>
              <p className="prose-body mt-4 text-[15px] text-dim">{theme.rationale}</p>

              <h2 className="mt-12 text-[clamp(1.3rem,2.4vw,1.75rem)]">How it is built</h2>
              <p className="prose-body mt-4 text-[15px] text-dim">{theme.technique}</p>

              <h2 className="mt-12 text-[clamp(1.3rem,2.4vw,1.75rem)]">Accessibility</h2>
              <p className="prose-body mt-4 text-[15px] text-dim">{theme.a11y}</p>
              <p className="prose-body mt-4 text-[14px] text-dimmer">
                Every design in this gallery states that it is an AI assistant
                at the start of the conversation and honours{" "}
                <code className="rounded bg-surface-2 px-1.5 py-0.5 text-[12.5px] text-dim">
                  prefers-reduced-motion
                </code>
                . Neither is configurable, because both are obligations rather
                than preferences.
              </p>

              <h2 className="mt-12 text-[clamp(1.3rem,2.4vw,1.75rem)]">Good fit for</h2>
              <ul className="mt-4 flex flex-wrap gap-2">
                {theme.bestFor.map((b) => (
                  <li key={b} className="rounded-full border border-hairline px-3 py-1.5 text-[13px] text-dim">
                    {b}
                  </li>
                ))}
              </ul>
            </div>

            <aside>
              <div className="card p-5">
                <h2 className="eyebrow mb-4">Specification</h2>
                <dl className="flex flex-col divide-y divide-[var(--color-hairline)]">
                  {specs.map(([k, v]) => (
                    <div key={k} className="flex items-baseline justify-between gap-4 py-2.5">
                      <dt className="text-[12.5px] text-dimmer">{k}</dt>
                      <dd className="text-right text-[12.5px] text-paper">{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>

              <div className="card mt-5 p-5">
                <h2 className="eyebrow mb-4">Palette</h2>
                <ul className="grid grid-cols-2 gap-2.5">
                  {([
                    ["Ground", theme.tokens.bg],
                    ["Surface", theme.tokens.surface],
                    ["Accent", theme.tokens.accent],
                    ["Text", theme.tokens.text],
                  ] as const).map(([label, hex]) => (
                    <li key={label} className="flex items-center gap-2.5">
                      <span
                        className="size-7 shrink-0 rounded-md border border-hairline"
                        style={{ background: hex === "transparent" ? "repeating-conic-gradient(#333 0% 25%, #222 0% 50%) 50%/8px 8px" : hex }}
                      />
                      <span className="min-w-0">
                        <span className="block text-[11.5px] text-dim">{label}</span>
                        <span className="block font-mono text-[11px] text-dimmer">{hex}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </aside>
          </div>
        </section>

        <SourcePanel theme={theme} />

        <section className="hairline-t section">
          <div className="shell">
            <h2 className="text-[clamp(1.3rem,2.4vw,1.75rem)]">
              Other {layoutMeta[theme.layout].name.toLowerCase()} designs
            </h2>
            <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((t) => (
                <li key={t.slug}>
                  <Link href={`/chatbox-designs/${t.slug}`} className="group card block p-5 hover:-translate-y-1">
                    <ThemePreview theme={t} compact animate={false} />
                    <h3 className="mt-5 text-[14.5px] font-medium transition-colors group-hover:text-signal">
                      {t.name}
                    </h3>
                    <p className="mt-1 text-[12.5px] text-dim">{t.tagline}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <CtaBand />
      </main>
      <SiteFooter />
    </>
  );
}
