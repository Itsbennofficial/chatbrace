import type { Metadata } from "next";
import { Nav } from "@/components/marketing/nav";
import { Footer } from "@/components/marketing/footer";
import { Hero } from "@/components/marketing/hero";
import { PlatformMarquee } from "@/components/marketing/platform-marquee";
import { Stats } from "@/components/marketing/stats";
import { FeatureBlock, type Feature } from "@/components/marketing/feature-block";
import {
  KnowledgeVisual,
  DesignsVisual,
  InsightsVisual,
} from "@/components/marketing/feature-visuals";
import { Faq } from "@/components/marketing/faq";
import { PinnedStatement } from "@/components/marketing/pinned-statement";
import { UseCaseCascade } from "@/components/marketing/use-case-cascade";
import { BentoGrid } from "@/components/marketing/bento-grid";
import { DesignCarousel } from "@/components/marketing/design-carousel";
import { ShowcasePanel } from "@/components/marketing/showcase-panel";
import { ChangelogGrid } from "@/components/marketing/changelog-grid";
import { faqData } from "@/lib/faq";
import { CtaBand } from "@/components/marketing/cta-band";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

const features: Feature[] = [
  {
    eyebrow: "Knowledge",
    title: "It only knows what you tell it.",
    body:
      "No crawling, no training run, no vector database to babysit. Paste the text you already have and it is live on the next message. When you change a policy, you change one paragraph.",
    bullets: [
      "Plain text in, grounded answers out",
      "Multiple sources per bot, versioned as you edit",
      "A hard character budget per plan, shown as you type",
      "Refuses rather than guesses when a source is missing",
    ],
    href: "/product/knowledge",
    cta: "How knowledge works",
    visual: <KnowledgeVisual />,
  },
  {
    eyebrow: "Designs",
    title: "Twenty-plus chatboxes. None of them locked.",
    body:
      "Pick any design in the gallery and ship it, on any plan, including the free trial. Rendering a design costs us nothing, so charging for it would be theatre. What you pay for is the source code, if you want to take it elsewhere.",
    bullets: [
      "Four layouts — corner bubble, mobile sheet, sidebar panel, inline",
      "Your brand colour, radius and position layered on any of them",
      "Shadow DOM, so host-page CSS can't reach in and nothing leaks out",
      "Every design respects reduced motion and states that it is AI",
    ],
    href: "/chatbox-designs",
    cta: "Open the gallery",
    visual: <DesignsVisual />,
    flip: true,
  },
  {
    eyebrow: "Insights",
    title: "The questions you couldn't answer are the product.",
    body:
      "Every conversation is logged, and the ones where the bot came up short are surfaced first. That list is the most honest documentation backlog you will ever be handed.",
    bullets: [
      "Unanswered questions ranked by how often they're asked",
      "Full transcripts, exportable and deletable on your schedule",
      "Per-message cost and latency, so nothing is a mystery",
      "Quota and renewal date visible without opening a ticket",
    ],
    href: "/product/analytics",
    cta: "See what you get",
    visual: <InsightsVisual />,
  },
];

export default function HomePage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${site.url}/#org`,
        name: site.name,
        url: site.url,
        description: site.description,
      },
      {
        "@type": "SoftwareApplication",
        name: site.name,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        url: site.url,
        description: site.description,
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "USD",
          description: "Free trial, 100 messages",
        },
      },
      {
        "@type": "FAQPage",
        mainEntity: faqData.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Nav />
      <main id="main">
        <Hero />
        <PlatformMarquee />
        <Stats />
        <PinnedStatement />
        {features.slice(0, 1).map((f, i) => (
          <FeatureBlock key={f.title} f={f} index={i} />
        ))}
        <BentoGrid />
        <DesignCarousel />
        {features.slice(1).map((f, i) => (
          <FeatureBlock key={f.title} f={f} index={i + 1} />
        ))}
        <UseCaseCascade />
        <ShowcasePanel />
        <ChangelogGrid />
        <Faq />
        <CtaBand />
      </main>
      <Footer />
    </>
  );
}
