import type { Metadata } from "next";
import Link from "next/link";
import { SiteNav } from "@/components/chrome/site-nav";
import { SiteFooter } from "@/components/chrome/site-footer";
import { CtaBand } from "@/components/marketing/cta-band";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Documentation",
  description:
    "Install ChatBrace with one script tag, restrict it to your domains, layer your brand tokens over any design, and understand exactly what gets recorded.",
  alternates: { canonical: "/docs" },
};

const snippet = `<script
  src="https://chatbrace.com/widget.js"
  data-key="cb_live_YOUR_WIDGET_KEY"
  defer
></script>`;

const sections = [
  {
    id: "install",
    title: "Install",
    body: "Paste one line before your closing </body> tag. The defer attribute means it never blocks your page render, and the widget mounts after your content is interactive.",
    code: snippet,
  },
  {
    id: "origins",
    title: "Lock it to your domains",
    body: "The widget key is public by design — it is visible in your page source and always will be. It is a scope, not a secret. Add your domains to the allow-list in the dashboard and requests from anywhere else are refused. An empty list means any origin, so you are never locked out of your own widget by a typo.",
    code: `https://yourdomain.com
https://*.yourdomain.com
http://localhost:3000`,
  },
  {
    id: "branding",
    title: "Override the design tokens",
    body: "Pick any of the 24 designs, then layer your own brand colour, corner radius and screen position over it. You are changing tokens, not forking a design, so the design keeps getting improvements.",
    code: `{
  "accent": "#0f7b6c",
  "onAccent": "#ffffff",
  "radius": 16,
  "position": "left"
}`,
  },
  {
    id: "api",
    title: "Call the API directly",
    body: "If you would rather build your own interface, the endpoint the widget uses is the endpoint you use. Never send conversation history from the client — the server owns it, and anything you send is ignored.",
    code: `POST /api/widget/chat
Content-Type: application/json

{
  "widgetKey": "cb_live_YOUR_WIDGET_KEY",
  "conversationId": null,
  "message": "Do you ship to Germany?"
}`,
  },
];

export default function DocsPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "TechArticle",
    headline: "ChatBrace documentation",
    description: metadata.description,
    url: `${site.url}/docs`,
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <SiteNav />
      <main id="main">
        <section className="noise relative overflow-hidden pt-32 pb-12 md:pt-40">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10"
            style={{ background: "radial-gradient(55% 45% at 50% -10%, rgba(255,165,36,0.1), transparent 70%)" }}
          />
          <div className="shell">
            <p className="eyebrow reveal">Documentation</p>
            <h1 className="reveal mt-5 max-w-3xl text-[clamp(2.15rem,4.9vw,3.85rem)]" style={{ ["--i" as string]: 1 }}>
              One script tag.
            </h1>
            <p className="reveal prose-body mt-6 text-[15px] text-dim" style={{ ["--i" as string]: 2 }}>
              There is not much to learn. Everything below fits on one page
              deliberately.
            </p>
          </div>
        </section>

        <section className="hairline-t section">
          <div className="shell grid gap-12 lg:grid-cols-[200px_1fr] lg:gap-16">
            <nav aria-label="On this page" className="lg:sticky lg:top-24 lg:self-start">
              <p className="eyebrow mb-4">On this page</p>
              <ul className="flex flex-col gap-2.5">
                {sections.map((s) => (
                  <li key={s.id}>
                    <a href={`#${s.id}`} className="text-[13px] text-dim transition-colors hover:text-signal">
                      {s.title}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>

            <div className="min-w-0 max-w-2xl">
              {sections.map((s) => (
                <article key={s.id} id={s.id} className="reveal mb-16 scroll-mt-24">
                  <h2 className="text-[clamp(1.3rem,2.4vw,1.75rem)]">{s.title}</h2>
                  <p className="prose-body mt-4 text-[15px] text-dim">{s.body}</p>
                  <div className="mt-6 overflow-hidden rounded-xl border border-hairline bg-[#0a0a0c]">
                    <pre className="overflow-x-auto p-4 text-[12.5px] leading-relaxed">
                      <code className="font-mono text-dim">{s.code}</code>
                    </pre>
                  </div>
                </article>
              ))}

              <article className="reveal rounded-xl border border-hairline bg-surface p-6">
                <h2 className="text-[16px] font-medium">A note on AI disclosure</h2>
                <p className="prose-body mt-3 text-[14px] text-dim">
                  Every design states &ldquo;AI assistant&rdquo; at the start of
                  the conversation, and this is not configurable. Under the EU AI
                  Act, people must be told they are interacting with an AI before
                  the conversation begins — so it is an obligation rather than a
                  preference, and we would rather carry it for you than let you
                  switch it off by accident.{" "}
                  <Link href="/legal/terms" className="text-signal underline-offset-4 hover:underline">
                    More in the terms
                  </Link>
                  .
                </p>
              </article>
            </div>
          </div>
        </section>

        <CtaBand />
      </main>
      <SiteFooter />
    </>
  );
}
