"use client";

import { useEffect, useRef } from "react";

/**
 * Pinned scroll set-piece. The statement holds in place while the scrub
 * runs: the first line dims out, then the second line's words separate
 * and fly past the edges of the viewport.
 *
 * The ONE place GSAP earns its weight — pinning plus a scrubbed timeline
 * is genuinely awkward without ScrollTrigger. Everything else on the site
 * is CSS transitions and an IntersectionObserver.
 */

const LINE_A = ["Every", "answer"];
const LINE_B = ["from", "your", "own", "words"];

export function PinnedStatement() {
  const section = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = section.current;
    if (!host) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const wide = window.matchMedia("(min-width: 1024px)");
    // Tier B/C get the static end state — no pin, no scrub, no hijack.
    if (reduced.matches || !wide.matches) return;

    let ctx: { revert: () => void } | null = null;
    let cancelled = false;

    (async () => {
      const [{ default: gsap }, { ScrollTrigger }] = await Promise.all([
        import("gsap"),
        import("gsap/ScrollTrigger"),
      ]);
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger);

      ctx = gsap.context(() => {
        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: host,
            start: "top top",
            end: "+=220%",
            pin: true,
            scrub: 0.8,
            anticipatePin: 1,
          },
        });

        tl.to("[data-line-a]", { opacity: 0.18, y: -30, duration: 1 }, 0);

        // Words fan outward, the outer pair travelling furthest.
        const words = gsap.utils.toArray<HTMLElement>("[data-word-b]");
        const mid = (words.length - 1) / 2;
        words.forEach((w, i) => {
          const offset = i - mid;
          tl.to(w, {
            x: offset * 62 + Math.sign(offset) * 480,
            opacity: 0,
            duration: 1,
            ease: "power2.in",
          }, 0.35);
        });

        tl.fromTo("[data-reveal-card]",
          { opacity: 0, y: 40, scale: 0.96 },
          { opacity: 1, y: 0, scale: 1, duration: 1 }, 0.75);
      }, host);

      // Pins measure wrong if fonts or images land after setup.
      ScrollTrigger.refresh();
    })();

    return () => {
      cancelled = true;
      ctx?.revert();
    };
  }, []);

  return (
    <section
      ref={section}
      className="noise relative flex min-h-screen items-center overflow-hidden"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{ background: "radial-gradient(50% 50% at 50% 50%, rgba(255,165,36,0.07), transparent 70%)" }}
      />
      <div className="shell w-full text-center">
        <h2 className="text-[clamp(2.2rem,7vw,5.5rem)] leading-[1.03]">
          <span data-line-a className="block text-dim">
            {LINE_A.join(" ")}
          </span>
          <span className="mt-1 block">
            {LINE_B.map((w, i) => (
              <span key={w} data-word-b className="split-word mx-[0.14em]">
                {w}
              </span>
            ))}
          </span>
        </h2>

        <div
          data-reveal-card
          className="card mx-auto mt-14 max-w-lg p-6 text-left opacity-100 lg:opacity-0"
        >
          <p className="eyebrow">What it will not do</p>
          <p className="prose-body mt-3 text-[14.5px] text-dim">
            Invent a policy. Guess a price. Paraphrase a competitor. If the
            answer is not in the text you gave it, it says so and logs the
            gap for you — which is the most useful thing a support bot can
            do on the day it does not know something.
          </p>
        </div>
      </div>
    </section>
  );
}
