import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteNav } from "@/components/chrome/site-nav";
import { SiteFooter } from "@/components/chrome/site-footer";
import { LEGAL_DOCS, legalBySlug } from "@/lib/legal";

export function generateStaticParams() {
  return LEGAL_DOCS.map((d) => ({ doc: d.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ doc: string }>;
}): Promise<Metadata> {
  const { doc } = await params;
  const d = legalBySlug(doc);
  if (!d) return {};
  return {
    title: d.title,
    description: d.summary,
    alternates: { canonical: `/legal/${d.slug}` },
    robots: { index: true, follow: true },
  };
}

export default async function LegalPage({
  params,
}: {
  params: Promise<{ doc: string }>;
}) {
  const { doc } = await params;
  const d = legalBySlug(doc);
  if (!d) notFound();

  return (
    <>
      <SiteNav />
      <main id="main">
        <section className="pt-32 pb-16 md:pt-40">
          <div className="shell max-w-3xl">
            <p className="eyebrow">Legal</p>
            <h1 className="mt-5 text-[clamp(1.9rem,4vw,3rem)]">{d.title}</h1>
            <p className="prose-body mt-5 text-[15px] text-dim">{d.summary}</p>
            <p className="mt-6 text-[12.5px] text-dimmer">
              Last updated {d.updated} · This is a plain-language draft and not
              yet reviewed by a lawyer. It will be before launch.
            </p>
          </div>
        </section>

        <section className="hairline-t section">
          <div className="shell max-w-3xl">
            {d.sections.map((s) => (
              <article key={s.heading} className="mb-12">
                <h2 className="text-[clamp(1.2rem,2.2vw,1.55rem)]">{s.heading}</h2>
                {s.paragraphs.map((p, i) => (
                  <p key={i} className="prose-body mt-4 text-[15px] text-dim">
                    {p}
                  </p>
                ))}
                {s.bullets ? (
                  <ul className="mt-5 flex flex-col gap-2.5">
                    {s.bullets.map((b) => (
                      <li key={b} className="flex items-start gap-3 text-[14.5px]">
                        <span className="mt-[8px] size-1 shrink-0 rounded-full bg-signal" />
                        <span className="prose-body text-dim">{b}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </article>
            ))}
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
