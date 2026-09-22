"use client";

import { useRef, useState, useEffect } from "react";
import Link from "next/link";
import { ThemePreview } from "@/components/gallery/theme-preview";
import { themes } from "@/lib/themes";
import { cn } from "@/lib/utils";

/**
 * Horizontal rail with arrow controls. Native scroll-snap does the
 * movement; the arrows just nudge it, so touch, trackpad and keyboard
 * all work without a carousel library.
 */
export function DesignCarousel() {
  const rail = useRef<HTMLUListElement>(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);

  const sync = () => {
    const el = rail.current;
    if (!el) return;
    setAtStart(el.scrollLeft < 8);
    setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 8);
  };

  useEffect(() => {
    sync();
    const el = rail.current;
    if (!el) return;
    el.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", sync);
    return () => {
      el.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
    };
  }, []);

  const nudge = (dir: 1 | -1) => {
    const el = rail.current;
    if (!el) return;
    const card = el.querySelector("li");
    const step = card ? card.getBoundingClientRect().width + 20 : 320;
    el.scrollBy({ left: step * dir * 2, behavior: "smooth" });
  };

  const btn =
    "grid size-9 place-items-center rounded-full border border-hairline bg-surface text-[14px] text-dim " +
    "transition-all duration-200 hover:border-signal/50 hover:bg-signal hover:text-[#1a0f00] " +
    "disabled:pointer-events-none disabled:opacity-30 cursor-pointer";

  return (
    <section className="hairline-t section overflow-hidden">
      <div className="shell">
        <div className="reveal mb-10 flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-xl">
            <p className="eyebrow">Gallery</p>
            <h2 className="mt-4 text-[clamp(1.75rem,3.4vw,2.6rem)]">
              Twenty-four chatboxes.
              <br />
              <span className="text-dim">None of them locked.</span>
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" className={btn} onClick={() => nudge(-1)} disabled={atStart} aria-label="Previous designs">←</button>
            <button type="button" className={btn} onClick={() => nudge(1)} disabled={atEnd} aria-label="More designs">→</button>
          </div>
        </div>
      </div>

      {/* Rail breaks the shell so cards bleed off the right edge */}
      <ul
        ref={rail}
        className="flex snap-x snap-mandatory gap-5 overflow-x-auto px-[var(--space-gutter)] pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {themes.slice(0, 12).map((t) => (
          <li key={t.slug} className="w-[260px] shrink-0 snap-start">
            <Link href={`/chatbox-designs/${t.slug}`} className="group card block h-full p-4 hover:-translate-y-1">
              <ThemePreview theme={t} compact animate={false} />
              <div className="mt-4 flex items-center justify-between gap-2">
                <h3 className="text-[13.5px] font-medium transition-colors group-hover:text-signal">{t.name}</h3>
                {t.sourceOpen ? (
                  <span className="rounded-full border border-ok/30 bg-ok/10 px-2 py-0.5 text-[10px] text-ok">Copy code</span>
                ) : null}
              </div>
            </Link>
          </li>
        ))}
        <li className="w-[260px] shrink-0 snap-start">
          <Link href="/chatbox-designs" className={cn("card grid h-full place-items-center p-4 text-center hover:-translate-y-1")}>
            <span>
              <span className="mx-auto grid size-10 place-items-center rounded-full border border-hairline text-signal">→</span>
              <span className="mt-4 block text-[13.5px] text-paper">See all {themes.length}</span>
            </span>
          </Link>
        </li>
      </ul>
    </section>
  );
}
