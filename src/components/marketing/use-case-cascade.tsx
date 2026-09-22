"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";

/**
 * Right-aligned word stack with a diagonal horizontal offset, each entry
 * lighting as it crosses the viewport centre. The offset is what makes it
 * read as a cascade rather than a list.
 */
const CASES = [
  "Ecommerce", "SaaS", "Documentation", "Agencies", "Marketplaces",
  "Education", "Healthcare", "Logistics", "Hospitality",
];

export function UseCaseCascade() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = host.current;
    if (!root) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      root.querySelectorAll(".cascade-item").forEach((n) => n.classList.add("is-lit"));
      return;
    }

    const items = [...root.querySelectorAll<HTMLElement>(".cascade-item")];
    let raf = 0;
    const update = () => {
      raf = 0;
      const mid = window.innerHeight / 2;
      let best: HTMLElement | null = null;
      let bestDist = Infinity;
      for (const it of items) {
        const r = it.getBoundingClientRect();
        const d = Math.abs(r.top + r.height / 2 - mid);
        if (d < bestDist) { bestDist = d; best = it; }
      }
      for (const it of items) it.classList.toggle("is-lit", it === best && bestDist < 260);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <section className="hairline-t section overflow-hidden" ref={host}>
      <div className="shell">
        <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
          <div className="reveal lg:sticky lg:top-1/3 lg:self-start">
            <p className="eyebrow">Who uses it</p>
            <h2 className="mt-4 text-[clamp(1.6rem,3vw,2.3rem)]">
              Whatever you sell,
              <br />
              <span className="text-dim">someone will ask about it.</span>
            </h2>
            <p className="prose-body mt-5 max-w-sm text-[14.5px] text-dim">
              The questions change. The shape of the problem does not — it is
              always something you already wrote down, that nobody can find.
            </p>
            <div className="mt-8">
              <Button href="/signup">Start free</Button>
            </div>
          </div>

          <ul className="flex flex-col items-end text-right">
            {CASES.map((c, i) => {
              // Diagonal: each row steps further from the edge, then back.
              const offset = Math.round(Math.sin((i / (CASES.length - 1)) * Math.PI) * 130);
              return (
                <li
                  key={c}
                  className="cascade-item text-[clamp(1.9rem,5.2vw,3.6rem)] leading-[1.22] font-medium tracking-[-0.03em]"
                  style={{ marginRight: `${offset}px` }}
                >
                  {c}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
