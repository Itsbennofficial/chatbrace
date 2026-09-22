"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

/**
 * Full-bleed rounded panel with a centred CTA. A scroll-scrubbed gradient
 * wash stands in for the video plate a media product would use here —
 * ours is a live terminal transcript, which is more honest for a support
 * tool and costs nothing to load.
 */
const STEPS = [
  { t: "POST /api/widget/chat", d: "visitor asks a question" },
  { t: "knowledge prefix  →  cached", d: "8,412 tokens, 99.8% hit" },
  { t: "model  →  qwen3.7-flash", d: "1,204 ms" },
  { t: "200 OK", d: "$0.00006 · grounded in 2 sources" },
];

export function ShowcasePanel() {
  const ref = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(-1);

  useEffect(() => {
    const host = ref.current;
    if (!host) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setStep(STEPS.length - 1);
      return;
    }
    let timers: ReturnType<typeof setTimeout>[] = [];
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      STEPS.forEach((_, i) => {
        timers.push(setTimeout(() => setStep(i), 500 + i * 750));
      });
    }, { threshold: 0.35 });
    io.observe(host);
    return () => { io.disconnect(); timers.forEach(clearTimeout); };
  }, []);

  return (
    <section className="section">
      <div className="shell">
        <div
          ref={ref}
          className="noise relative overflow-hidden rounded-[28px] border border-hairline"
          style={{
            background:
              "linear-gradient(168deg, #1b1a18 0%, #121214 42%, #0a0a0c 100%)",
          }}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{ background: "radial-gradient(70% 60% at 50% 0%, rgba(255,165,36,0.13), transparent 70%)" }}
          />

          <div className="relative grid gap-10 px-6 py-16 md:px-14 md:py-24 lg:grid-cols-[1fr_1fr] lg:items-center">
            <div className="max-w-md">
              <p className="eyebrow">Under the hood</p>
              <h2 className="mt-4 text-[clamp(1.7rem,3.2vw,2.5rem)]">
                One request.
                <br />
                <span className="text-dim">Fully accounted for.</span>
              </h2>
              <p className="prose-body mt-5 text-[14.5px] text-dim">
                Every message records its tokens, cache hit rate, latency and
                exact cost. You can see what your chatbot costs to run, per
                answer, because we can too.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Button href="/docs">Read the docs</Button>
                <Button href="/product/analytics" variant="outline">What gets recorded</Button>
              </div>
            </div>

            <div className="rounded-xl border border-hairline bg-[#08080a]/80 p-5 font-mono backdrop-blur-sm">
              {STEPS.map((s, i) => (
                <div
                  key={s.t}
                  className="flex items-baseline gap-3 py-2 transition-all duration-500 ease-[var(--ease-out-expo)]"
                  style={{
                    opacity: i <= step ? 1 : 0.16,
                    transform: i <= step ? "none" : "translateY(6px)",
                  }}
                >
                  <span className="text-[11px] text-dimmer">{String(i + 1).padStart(2, "0")}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12.5px] text-paper">{s.t}</span>
                    <span className="block text-[11.5px] text-dim">{s.d}</span>
                  </span>
                  <span
                    className="size-1.5 shrink-0 rounded-full transition-colors duration-500"
                    style={{ background: i <= step ? "var(--color-ok)" : "var(--color-hairline)" }}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
