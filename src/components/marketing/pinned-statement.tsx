"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";

/**
 * Pinned scroll set-piece, scrubbed end to end:
 *
 *   1. the first line dims away
 *   2. the second line's words push out to the edges
 *   3. a panel between them grows from a sliver to full-bleed
 *   4. a mosaic resolves around it, the hero image becoming one tile
 *
 * The one place GSAP earns its weight. Everything else on the site is
 * CSS transitions and an IntersectionObserver.
 */

const HERO = { src: "/img/hero.jpg", alt: "A support team at work" };

// Ring of tiles that resolve around the hero as it reaches full size.
const MOSAIC = [
  { src: "/img/storefront.jpg", alt: "A shopfront", col: "1 / 2", row: "1 / 2" },
  { src: "/img/workspace.jpg",  alt: "A workspace", col: "2 / 3", row: "1 / 2" },
  { src: "/img/team.jpg",       alt: "A team meeting", col: "4 / 5", row: "1 / 2" },
  { src: "/img/laptop.jpg",     alt: "A laptop on a desk", col: "5 / 6", row: "1 / 2" },
  { src: "/img/retail.jpg",     alt: "A retail counter", col: "1 / 2", row: "2 / 4" },
  { src: "/img/cafe.jpg",       alt: "A cafe counter", col: "5 / 6", row: "2 / 4" },
  { src: "/img/warehouse.jpg",  alt: "A warehouse aisle", col: "1 / 2", row: "4 / 5" },
  { src: "/img/studio.jpg",     alt: "A studio desk", col: "2 / 3", row: "4 / 5" },
  { src: "/img/laptop.jpg",     alt: "A second desk", col: "4 / 5", row: "4 / 5" },
  { src: "/img/workspace.jpg",  alt: "A second workspace", col: "5 / 6", row: "4 / 5" },
];

export function PinnedStatement() {
  const section = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = section.current;
    if (!host) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const wide = window.matchMedia("(min-width: 1024px)");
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
            end: "+=420%",      // long scrub: the expansion needs room
            pin: true,
            scrub: 0.9,
            anticipatePin: 1,
          },
        });

        // 1 — first line dims out
        tl.to("[data-line-a]", { opacity: 0, y: -40, duration: 0.8 }, 0);

        // 2 — words push to the edges, outer pair travelling furthest
        const words = gsap.utils.toArray<HTMLElement>("[data-word-b]");
        const mid = (words.length - 1) / 2;
        words.forEach((w, i) => {
          const dir = Math.sign(i - mid) || 1;
          tl.to(w, { x: dir * 900, duration: 2.2, ease: "power1.in" }, 0.2);
        });

        // 3 — the panel grows from a sliver to full-bleed
        tl.fromTo("[data-hero-frame]",
          { width: "150px", height: "86px", borderRadius: "10px" },
          { width: "100vw", height: "100vh", borderRadius: "0px", duration: 2.6, ease: "power2.inOut" },
          0.15
        );
        // Counter-scale the image so it never distorts as the frame grows.
        tl.fromTo("[data-hero-img]",
          { scale: 1.9 }, { scale: 1, duration: 2.6, ease: "power2.inOut" }, 0.15
        );

        // 4 — hero shrinks back into its cell while the mosaic resolves
        tl.to("[data-hero-frame]",
          { width: "46vw", height: "54vh", borderRadius: "12px", duration: 1.5, ease: "power2.inOut" },
          2.9
        );
        tl.fromTo("[data-mosaic]",
          { opacity: 0 }, { opacity: 1, duration: 1.2 }, 3.0
        );
        tl.fromTo("[data-tile]",
          { opacity: 0, scale: 0.86, y: 40 },
          { opacity: 1, scale: 1, y: 0, duration: 1.2, stagger: { amount: 0.7, from: "center" }, ease: "power2.out" },
          3.05
        );
        tl.fromTo("[data-mosaic-caption]",
          { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.9 }, 3.7
        );
      }, host);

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
      className="relative flex min-h-screen items-center justify-center overflow-hidden bg-ink"
    >
      {/* mosaic ring — hidden until the hero reaches full size */}
      <div
        data-mosaic
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 grid gap-3 p-3 opacity-0 lg:grid-cols-5 lg:grid-rows-4"
      >
        {MOSAIC.map((m, i) => (
          <div
            key={`${m.src}-${i}`}
            data-tile
            className="relative overflow-hidden rounded-xl border border-hairline"
            style={{ gridColumn: m.col, gridRow: m.row }}
          >
            <Image src={m.src} alt="" fill sizes="20vw" className="object-cover" />
            <span className="absolute inset-0 bg-ink/35" />
          </div>
        ))}
      </div>

      {/* the growing panel, centred between the split words */}
      <div
        data-hero-frame
        className="relative z-10 overflow-hidden border border-hairline"
        style={{ width: 150, height: 86, borderRadius: 10 }}
      >
        <Image
          data-hero-img
          src={HERO.src}
          alt={HERO.alt}
          fill
          priority
          sizes="100vw"
          className="object-cover"
        />
        <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/70 via-transparent to-transparent" />
      </div>

      {/* the statement */}
      <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center">
        <h2 className="w-full text-center text-[clamp(2.2rem,7vw,5.5rem)] leading-[1.03]">
          <span data-line-a className="block text-dim">Every answer</span>
          <span className="mt-1 flex w-full items-center justify-center">
            <span data-word-b className="split-word mx-[0.14em]">from your</span>
            {/* spacer matching the panel's starting width */}
            <span aria-hidden="true" className="inline-block w-[150px] shrink-0" />
            <span data-word-b className="split-word mx-[0.14em]">own words</span>
          </span>
        </h2>
      </div>

      {/* caption that lands once the mosaic resolves */}
      <div
        data-mosaic-caption
        className="pointer-events-none absolute inset-x-0 bottom-12 z-30 px-6 text-center opacity-0"
      >
        <p className="eyebrow">Wherever your customers are</p>
        <p className="prose-body mx-auto mt-3 max-w-lg text-[15px] text-paper">
          A shopfront, a warehouse, a studio, a support desk. The questions
          are already answered somewhere in your own writing.
        </p>
      </div>
    </section>
  );
}
