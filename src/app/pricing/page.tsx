import type { Metadata } from "next";
import { SiteNav } from "@/components/chrome/site-nav";
import { SiteFooter } from "@/components/chrome/site-footer";
import { Faq } from "@/components/marketing/faq";
import { PricingCards } from "@/components/marketing/pricing-cards";
import { Button } from "@/components/ui/button";
import { MailWaitlist } from "@/components/marketing/mail-waitlist";
import { PLANS, SELF_SERVE } from "@/lib/plans";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Free trial with 100 messages, then $10, $29 or $79 a month. Every chatbox design is free on every plan. Overage is $4 per extra 1,000 messages and you are never cut off mid-period.",
  alternates: { canonical: "/pricing" },
};

export default function PricingPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: `${site.name} subscription`,
    description: metadata.description,
    brand: { "@type": "Brand", name: site.name },
    // Enterprise is deliberately absent from offers: it has no public
    // price, and inventing one for structured data is a lie to a crawler.
    offers: SELF_SERVE.filter((t) => PLANS[t].monthly !== null).map((t) => ({
      "@type": "Offer",
      name: PLANS[t].name,
      price: (PLANS[t].monthly! / 100).toFixed(2),
      priceCurrency: "USD",
      url: `${site.url}/pricing`,
      availability: "https://schema.org/InStock",
    })),
  };

  const ent = PLANS.enterprise;

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <SiteNav />
      <main id="main">
        <section className="noise relative overflow-hidden pt-32 pb-12 md:pt-40">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10"
            style={{ background: "radial-gradient(55% 45% at 50% -10%, rgba(255,165,36,0.11), transparent 70%)" }}
          />
          <div className="shell text-center">
            <p className="eyebrow reveal">Pricing</p>
            <h1 className="reveal mx-auto mt-5 max-w-3xl text-[clamp(2.15rem,4.9vw,3.85rem)]" style={{ ["--i" as string]: 1 }}>
              You pay for messages.
              <br />
              <span className="text-dim">Not for designs.</span>
            </h1>
            <p className="reveal prose-body mx-auto mt-6 max-w-xl text-[15px] text-dim" style={{ ["--i" as string]: 2 }}>
              Messages are the only thing that actually costs us money, so
              they are the only thing we charge for. Every one of the 24
              chatbox designs works on every plan, free trial included.
            </p>
          </div>
        </section>

        <section className="pb-20">
          <div className="shell">
            <PricingCards />
          </div>
        </section>

        {/* Enterprise as a full-width band, never a fifth column —
            five columns cram at every breakpoint. */}
        <section className="section hairline-t">
          <div className="shell">
            <div className="reveal card noise relative overflow-hidden p-8 md:p-12">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 -z-10"
                style={{ background: "radial-gradient(70% 140% at 15% 0%, rgba(255,165,36,0.08), transparent 65%)" }}
              />
              <div className="grid gap-10 lg:grid-cols-[1fr_1.1fr] lg:gap-16">
                <div>
                  <p className="eyebrow">{ent.name}</p>
                  <h2 className="mt-4 text-[clamp(1.6rem,3vw,2.3rem)]">
                    Volume, paperwork
                    <br />
                    <span className="text-dim">and a person to call.</span>
                  </h2>
                  <p className="prose-body mt-5 text-[14.5px] text-dim">{ent.blurb}</p>
                  <div className="mt-8 flex flex-wrap gap-3">
                    <Button href={ent.ctaHref}>{ent.cta}</Button>
                    <Button href="/legal/dpa" variant="outline">
                      Read the DPA
                    </Button>
                  </div>
                  <p className="mt-5 text-[12px] text-dimmer">
                    Agencies and resellers: ask about white-label.
                  </p>
                </div>

                <ul className="grid gap-x-8 gap-y-3.5 sm:grid-cols-2">
                  {ent.features.map((f) => (
                    <li key={f} className="flex items-start gap-2.5 text-[13.5px]">
                      <svg viewBox="0 0 14 14" className="mt-[4px] size-3 shrink-0 text-signal" aria-hidden="true">
                        <path d="M2.5 7.5l3 3 6-7" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                      <span className="text-dim">{f}</span>
                    </li>
                  ))}
                  <li className="flex items-start gap-2.5 text-[13.5px] opacity-60">
                    <span className="mt-[4px] size-3 shrink-0 text-center text-[10px] text-dimmer">○</span>
                    <span className="text-dimmer">SSO / SAML — on the roadmap, no date promised</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* ChatBrace Mail: announced, not sold. No price and — deliberately —
            no entry in the Product JSON-LD above: an offer with no price is a
            claim to search engines this page can't back. */}
        <section className="section hairline-t">
          <div className="shell">
            <div className="reveal card relative overflow-hidden p-8 md:p-12">
              <div className="grid gap-10 lg:grid-cols-[1fr_1.1fr] lg:gap-16">
                <div>
                  <p className="eyebrow">ChatBrace Mail <em className="soon">Coming soon</em></p>
                  <h2 className="mt-4 text-[clamp(1.6rem,3vw,2.3rem)]">
                    Email from your own domain.{" "}
                    <span className="text-dim">In the same account.</span>
                  </h2>
                  <p className="prose-body mt-5 text-[14.5px] text-dim">
                    An email API, broadcasts and inbound mail, opening a few accounts at a
                    time while our sending reputation builds. Pricing is announced at launch —
                    nothing on this page will change because of it.
                  </p>
                  <MailWaitlist source="pricing" />
                  <p className="mt-5 text-[12px] text-dimmer">
                    <a href="/product/mail" className="underline-offset-4 hover:underline">What&apos;s coming, in detail</a>
                  </p>
                </div>
                <ul className="grid content-start gap-x-8 gap-y-3.5 sm:grid-cols-2">
                  {[
                    "Email API: idempotent sends, scheduling, attachments, templates",
                    "Your domain, one DNS record — DKIM signing handled",
                    "Broadcasts and audiences, one-click unsubscribe",
                    "Inbound email to your webhook",
                    "Signed webhooks for every delivery event",
                    "Suppression lists and analytics kept per account",
                  ].map((f) => (
                    <li key={f} className="flex items-start gap-2.5 text-[13.5px] opacity-90">
                      <span className="mt-[4px] size-3 shrink-0 text-center text-[10px] text-dimmer">○</span>
                      <span className="text-dim">{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        <Faq />
      </main>
      <SiteFooter />
    </>
  );
}
