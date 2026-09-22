import type { Metadata } from "next";
import Link from "next/link";
import { SiteNav } from "@/components/chrome/site-nav";
import { SiteFooter } from "@/components/chrome/site-footer";
import { CtaBand } from "@/components/marketing/cta-band";
import { ThemePreview } from "@/components/gallery/theme-preview";
import { themes, layouts, layoutMeta } from "@/lib/themes";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Chatbox designs — 24 chat widget UI designs",
  description:
    "Twenty-four chat widget designs across four layouts: corner bubble, mobile sheet, docked panel and inline embed. Every design works on every plan, including the free trial. Six ship with copyable source.",
  alternates: { canonical: "/chatbox-designs" },
};

export default function GalleryIndex() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Chatbox designs",
    description: metadata.description,
    url: `${site.url}/chatbox-designs`,
    hasPart: themes.map((t) => ({
      "@type": "CreativeWork",
      name: `${t.name} chat widget design`,
      url: `${site.url}/chatbox-designs/${t.slug}`,
      abstract: t.tagline,
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SiteNav />
      <main id="main">
        <section className="noise relative overflow-hidden pt-32 pb-16 md:pt-40">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10"
            style={{
              background:
                "radial-gradient(55% 45% at 50% -10%, rgba(255,165,36,0.11), transparent 70%)",
            }}
          />
          <div className="shell">
            <p className="eyebrow reveal">Gallery · {themes.length} designs</p>
            <h1 className="reveal mt-5 max-w-4xl text-[clamp(2.15rem,4.9vw,3.85rem)]" style={{ ["--i" as string]: 1 }}>
              Every design.
              <br />
              <span className="text-dim">Every plan. No exceptions.</span>
            </h1>
            <p className="reveal prose-body mt-6 text-[15px] text-dim" style={{ ["--i" as string]: 2 }}>
              Pick any chatbox below and put it on your site — free trial
              included. Rendering a design costs us nothing, so gating it would
              be theatre. The paid feature is copying the{" "}
              <em className="not-italic text-paper">source code</em> to use
              outside ChatBrace, open on six designs and on paid plans for the
              rest.
            </p>

            <nav className="reveal mt-10 flex flex-wrap gap-2" style={{ ["--i" as string]: 3 }} aria-label="Filter by layout">
              <span className="rounded-full border border-signal/40 bg-signal-dim px-3.5 py-1.5 text-[12.5px] text-signal-lit">
                All {themes.length}
              </span>
              {layouts.map((l) => (
                <a
                  key={l}
                  href={`#${l}`}
                  className="rounded-full border border-hairline px-3.5 py-1.5 text-[12.5px] text-dim transition-colors duration-200 hover:border-hairline-lit hover:text-paper"
                >
                  {layoutMeta[l].name} · {themes.filter((t) => t.layout === l).length}
                </a>
              ))}
            </nav>
          </div>
        </section>

        {layouts.map((layout) => {
          const group = themes.filter((t) => t.layout === layout);
          return (
            <section key={layout} id={layout} className="hairline-t scroll-mt-20 py-16">
              <div className="shell">
                <div className="reveal mb-10 max-w-2xl">
                  <h2 className="text-[clamp(1.4rem,2.6vw,2rem)]">
                    {layoutMeta[layout].name}
                  </h2>
                  <p className="prose-body mt-3 text-[14px] text-dim">
                    {layoutMeta[layout].blurb}
                  </p>
                </div>

                <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {group.map((t, i) => (
                    <li key={t.slug} className="reveal" style={{ ["--i" as string]: i % 3 }}>
                      <Link
                        href={`/chatbox-designs/${t.slug}`}
                        className="group card block h-full overflow-hidden p-5 hover:-translate-y-1"
                      >
                        <ThemePreview theme={t} compact animate={false} />
                        <div className="mt-5 flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="text-[14.5px] font-medium transition-colors duration-200 group-hover:text-signal">
                              {t.name}
                            </h3>
                            <p className="mt-1 text-[12.5px] leading-relaxed text-dim">
                              {t.tagline}
                            </p>
                          </div>
                          {t.sourceOpen ? (
                            <span className="shrink-0 rounded-full border border-ok/30 bg-ok/10 px-2 py-0.5 text-[10.5px] whitespace-nowrap text-ok">
                              Copy code
                            </span>
                          ) : null}
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          );
        })}

        <CtaBand />
      </main>
      <SiteFooter />
    </>
  );
}
