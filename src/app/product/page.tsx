import type { Metadata } from "next";
import { SiteNav } from "@/components/chrome/site-nav";
import { SiteFooter } from "@/components/chrome/site-footer";
import { CtaBand } from "@/components/marketing/cta-band";
import { FeatureBlock, type Feature } from "@/components/marketing/feature-block";
import { KnowledgeVisual, DesignsVisual, InsightsVisual } from "@/components/marketing/feature-visuals";
import { WidgetPreview } from "@/components/marketing/widget-preview";
import { Stats } from "@/components/marketing/stats";

export const metadata: Metadata = {
  title: "Product",
  description:
    "How ChatBrace works: paste your knowledge, pick a design, embed one script tag. Server-side history, a hard context budget, and per-message cost recorded on every answer.",
  alternates: { canonical: "/product" },
};

const features: Feature[] = [
  {
    eyebrow: "01 · Knowledge",
    title: "Paste what you already wrote.",
    body:
      "Your returns policy, your shipping table, your FAQ. No crawler to configure, no embeddings to rebuild, no vector database to run. The whole knowledge base goes into every request, which is why answers stay consistent between them.",
    bullets: [
      "Plain text, multiple named sources per bot",
      "A live character counter against your plan's budget",
      "Edit a policy, and the next answer already reflects it",
      "Ordered deterministically so responses stay cacheable",
    ],
    href: "/docs/knowledge",
    cta: "Read the guide",
    visual: <KnowledgeVisual />,
  },
  {
    eyebrow: "02 · Designs",
    title: "Pick a chatbox. Any chatbox.",
    body:
      "Twenty-four designs across four layouts, all free on all plans. Layer your brand colour, corner radius and screen position over any of them without forking anything.",
    bullets: [
      "Corner bubble, mobile sheet, docked panel, inline embed",
      "Shadow DOM isolation from the host page's CSS",
      "3.9kb gzipped — a quarter of our own 15kb budget",
      "CSS-driven motion, no animation library in the embed",
    ],
    href: "/chatbox-designs",
    cta: "Open the gallery",
    visual: <DesignsVisual />,
    flip: true,
  },
  {
    eyebrow: "03 · Install",
    title: "One script tag. About four minutes.",
    body:
      "Try it in the hosted playground first — no installation at all. When you are happy with the answers, copy one line into your site and it is live. The widget loads after your page is interactive, so it never competes with your own content.",
    bullets: [
      "Works anywhere you can paste a script tag",
      "Restrict it to your own domains with an allow-list",
      "Rotate the widget key in one click",
      "No cookies set on your visitors by default",
    ],
    href: "/docs/install",
    cta: "Installation guide",
    visual: <WidgetPreview className="max-w-[440px]" />,
  },
  {
    eyebrow: "04 · Insights",
    title: "See what it couldn't answer.",
    body:
      "Every conversation is logged and every gap is surfaced. Per-message token counts, cache hit rate, cost and latency are all recorded, so the economics of your own chatbot are never a mystery to you either.",
    bullets: [
      "Unanswered questions ranked by frequency",
      "Full transcripts, exportable and deletable",
      "Configurable retention with automatic deletion",
      "Quota and renewal date always visible",
    ],
    href: "/docs/analytics",
    cta: "What gets recorded",
    visual: <InsightsVisual />,
    flip: true,
  },
];

export default function ProductPage() {
  return (
    <>
      <SiteNav />
      <main id="main">
        <section className="noise relative overflow-hidden pt-32 pb-12 md:pt-40">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10"
            style={{ background: "radial-gradient(55% 45% at 50% -10%, rgba(255,165,36,0.1), transparent 70%)" }}
          />
          <div className="shell">
            <p className="eyebrow reveal">Product</p>
            <h1 className="reveal mt-5 max-w-3xl text-[clamp(2.15rem,4.9vw,3.85rem)]" style={{ ["--i" as string]: 1 }}>
              Four steps.
              <br />
              <span className="text-dim">None of them take a week.</span>
            </h1>
            <p className="reveal prose-body mt-6 text-[15px] text-dim" style={{ ["--i" as string]: 2 }}>
              ChatBrace is deliberately small. It reads what you wrote, answers
              from it, refuses when it can&apos;t, and tells you where the gaps
              are. Everything below is the whole product.
            </p>
          </div>
        </section>

        <Stats />
        {features.map((f, i) => (
          <FeatureBlock key={f.title} f={f} index={i} />
        ))}
        <CtaBand />
      </main>
      <SiteFooter />
    </>
  );
}
