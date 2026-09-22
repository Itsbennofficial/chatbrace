import type { Metadata } from "next";
import { SiteNav } from "@/components/chrome/site-nav";
import { SiteFooter } from "@/components/chrome/site-footer";
import { ContactForm } from "@/components/marketing/contact-form";
import { PLANS } from "@/lib/plans";

export const metadata: Metadata = {
  title: "Talk to us",
  description:
    "Enterprise volume, white-label for agencies, DPAs and security review. Tell us what you are trying to do and a real person will reply within a working day.",
  alternates: { canonical: "/contact" },
};

export default function ContactPage() {
  return (
    <>
      <SiteNav />
      <main id="main">
        <section className="noise relative overflow-hidden pt-32 pb-20 md:pt-40">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10"
            style={{ background: "radial-gradient(55% 45% at 50% -10%, rgba(255,165,36,0.1), transparent 70%)" }}
          />
          <div className="shell">
            <div className="grid gap-14 lg:grid-cols-[0.85fr_1.15fr] lg:gap-20">
              <div className="reveal">
                <p className="eyebrow">Enterprise</p>
                <h1 className="mt-5 text-[clamp(2rem,4.4vw,3.4rem)]">
                  Talk to us.
                </h1>
                <p className="prose-body mt-6 text-[15px] text-dim">
                  For negotiated volume, white-label for agencies, or anything
                  your legal and security teams need before you can sign.
                </p>

                <ul className="mt-9 flex flex-col gap-3 border-t border-hairline pt-8">
                  {PLANS.enterprise.features.map((f) => (
                    <li key={f} className="flex items-start gap-2.5 text-[13.5px]">
                      <span className="mt-[7px] size-1 shrink-0 rounded-full bg-signal" />
                      <span className="text-dim">{f}</span>
                    </li>
                  ))}
                </ul>

                <p className="prose-body mt-9 border-t border-hairline pt-8 text-[13px] text-dimmer">
                  On a self-serve plan and just need help? Email support from
                  inside your dashboard — it gets to the same people, faster.
                </p>
              </div>

              <div className="reveal relative" style={{ ["--i" as string]: 1 }}>
                <ContactForm />
              </div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
