"use client";

import { useEffect, useRef, useState } from "react";
import { themes } from "@/lib/themes";
import { cn } from "@/lib/utils";

/**
 * Decorative field framing the centred hero. Everything here is
 * ChatBrace's own product surface — themed widget cards, answer pills,
 * design swatches — never stock photography.
 *
 * Each item is absolutely positioned in percentages so the composition
 * holds at any width. Hidden entirely below lg: on a phone this is noise,
 * and the centred column is the whole message.
 */

type Item = {
  top: string; left?: string; right?: string;
  rotate: number; delay: number; depth: number; // depth drives parallax
  el: React.ReactNode;
};

function OrbButton({ dir }: { dir: "ne" | "e" | "sw" | "se" }) {
  const glyph = { ne: "↗", e: "→", sw: "↙", se: "↘" }[dir];
  return (
    <span className="grid size-[72px] place-items-center rounded-full border border-white/10 bg-gradient-to-br from-white/[0.09] to-white/[0.02] text-[19px] text-paper backdrop-blur-sm">
      {glyph}
    </span>
  );
}

function StatPill({ value, label, tone }: { value: string; label: string; tone: string }) {
  return (
    <span
      className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[11.5px] font-medium whitespace-nowrap"
      style={{ background: tone, color: "#0c0c0e" }}
    >
      <b className="font-semibold">{value}</b>
      <span className="opacity-70">{label}</span>
    </span>
  );
}

/** A themed mini-widget, cycling through three answers on a timer. */
function MiniCard({ slug, lines }: { slug: string; lines: string[] }) {
  const theme = themes.find((t) => t.slug === slug) ?? themes[0]!;
  const t = theme.tokens;
  const [i, setI] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => setI((v) => (v + 1) % lines.length), 3200);
    return () => clearInterval(id);
  }, [lines.length]);

  return (
    <div
      className="w-[196px] overflow-hidden rounded-xl border"
      style={{
        background: t.bg === "transparent" ? "#111" : t.bg,
        borderColor: t.border,
        borderRadius: t.radius,
        boxShadow: "0 24px 48px -16px rgba(0,0,0,.7)",
      }}
    >
      <div className="flex items-center gap-2 px-2.5 py-2" style={{ background: t.surface, borderBottom: `1px solid ${t.border}` }}>
        <span className="grid size-4 place-items-center rounded-full text-[8px] font-semibold"
          style={{ background: t.accent, color: t.onAccent }}>N</span>
        <span className="text-[9.5px]" style={{ color: t.muted }}>AI assistant</span>
      </div>
      <div className="flex flex-col gap-1.5 p-2.5">
        <span className="self-end rounded px-2 py-1 text-[9.5px]"
          style={{ background: t.accent, color: t.onAccent, borderRadius: t.bubbleRadius }}>
          {lines[i]}
        </span>
        <span className="self-start rounded px-2 py-1 text-[9.5px]"
          style={{ background: t.botBg, color: t.botText, borderRadius: t.bubbleRadius,
                   border: t.botBg === "transparent" ? `1px solid ${t.border}` : "none" }}>
          Answered in 1.2s
        </span>
      </div>
    </div>
  );
}

function SwatchCard({ name, bg, accent }: { name: string; bg: string; accent: string }) {
  return (
    <div className="w-[128px] overflow-hidden rounded-lg border border-white/10" style={{ background: bg }}>
      <div className="flex flex-col gap-1.5 p-2.5">
        <span className="ml-auto block h-2.5 w-[62%] rounded-full" style={{ background: accent }} />
        <span className="block h-2.5 w-[80%] rounded-full opacity-25" style={{ background: accent }} />
        <span className="block h-2.5 w-[45%] rounded-full opacity-25" style={{ background: accent }} />
      </div>
      <div className="border-t border-white/10 px-2.5 py-1.5 text-[9.5px] text-white/45">{name}</div>
    </div>
  );
}

const items: Item[] = [
  { top: "4%",  left: "2.5%",   rotate: -7, delay: 0.05, depth: 0.5,
    el: <MiniCard slug="ember" lines={["Do you ship to Berlin?", "What's your return window?", "Is there a student rate?"]} /> },
  { top: "34%", left: "1%",  rotate: 4,  delay: 0.25, depth: 1.2,
    el: <SwatchCard name="Terminal" bg="#0a0e0c" accent="#4ade80" /> },
  { top: "62%", left: "4%",   rotate: -3, delay: 0.4,  depth: 0.8,
    el: <StatPill value="1,284" label="answered" tone="#ffa524" /> },
  { top: "78%", left: "2%",   rotate: 6,  delay: 0.5,  depth: 1.5,
    el: <SwatchCard name="Cobalt" bg="#0e1424" accent="#60a5fa" /> },
  { top: "14%", left: "15%",  rotate: 0,  delay: 0.15, depth: 1.8,
    el: <OrbButton dir="ne" /> },
  { top: "70%", left: "17%",  rotate: 0,  delay: 0.55, depth: 1.1,
    el: <OrbButton dir="e" /> },

  { top: "6%",  right: "3%",  rotate: 6,  delay: 0.1,  depth: 0.6,
    el: <MiniCard slug="paper" lines={["Where's my order?", "Can I change my address?", "Do you offer invoices?"]} /> },
  { top: "40%", right: "1.5%",  rotate: -5, delay: 0.3,  depth: 1.3,
    el: <SwatchCard name="Plum" bg="#17121f" accent="#c4a5f0" /> },
  { top: "60%", right: "6%",  rotate: 3,  delay: 0.45, depth: 0.9,
    el: <StatPill value="97%" label="from your docs" tone="#4ade80" /> },
  { top: "80%", right: "3%",  rotate: -6, delay: 0.6,  depth: 1.6,
    el: <SwatchCard name="Mint" bg="#0f1a17" accent="#4ade80" /> },
  { top: "18%", right: "17%", rotate: 0,  delay: 0.2,  depth: 1.7,
    el: <OrbButton dir="sw" /> },
  { top: "74%", right: "19%", rotate: 0,  delay: 0.5,  depth: 1.0,
    el: <StatPill value="3.9kb" label="gzipped" tone="#7dd3fc" /> },
];

export function HeroConstellation() {
  const ref = useRef<HTMLDivElement>(null);

  /**
   * One rAF loop drives three things per item:
   *   - pointer parallax, lerped so it glides rather than snapping
   *   - scroll parallax by depth
   *   - scroll exit: items drift outward from centre and fade
   * All on transform/opacity only, so it stays on the compositor.
   */
  useEffect(() => {
    const host = ref.current;
    if (!host) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!window.matchMedia("(min-width: 1024px)").matches) return;

    const nodes = [...host.querySelectorAll<HTMLElement>("[data-depth]")];
    const target = { x: 0, y: 0 };
    const eased = { x: 0, y: 0 };
    let raf = 0;
    let running = true;

    const onPointer = (e: PointerEvent) => {
      // -1..1 from viewport centre. Read only; the write happens on tick.
      target.x = (e.clientX / window.innerWidth - 0.5) * 2;
      target.y = (e.clientY / window.innerHeight - 0.5) * 2;
    };

    const tick = () => {
      if (!running) return;
      // Lerp toward the pointer — this is what makes it feel smooth.
      eased.x += (target.x - eased.x) * 0.06;
      eased.y += (target.y - eased.y) * 0.06;

      const y = window.scrollY;
      const vh = window.innerHeight;
      // 0 → 1 across the first screen.
      const exit = Math.min(1, Math.max(0, y / (vh * 0.85)));
      const ease = exit * exit;

      for (const n of nodes) {
        const d = Number(n.dataset.depth ?? 1);
        const side = Number(n.dataset.side ?? 1);

        const px = eased.x * d * 26;
        const py = eased.y * d * 20;
        const scrollY = -y * d * 0.06;
        // Drift outward to its own side as the hero leaves.
        const outX = side * ease * 340 * (0.6 + d * 0.3);
        const outY = ease * -60 * d;

        n.style.transform =
          `translate3d(${(px + outX).toFixed(1)}px, ${(py + scrollY + outY).toFixed(1)}px, 0)`;
        n.style.opacity = String(Math.max(0, 1 - ease * 1.35));
      }
      raf = requestAnimationFrame(tick);
    };

    window.addEventListener("pointermove", onPointer, { passive: true });
    raf = requestAnimationFrame(tick);
    return () => {
      running = false;
      window.removeEventListener("pointermove", onPointer);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 hidden select-none lg:block"
    >
      {items.map((it, i) => (
        <div
          key={i}
          data-depth={it.depth}
          data-side={it.left !== undefined ? -1 : 1}
          className="absolute will-change-transform"
          style={{ top: it.top, left: it.left, right: it.right }}
        >
          <div
            className={cn("cb-float")}
            style={{
              ["--rot" as string]: `${it.rotate}deg`,
              animationDelay: `${it.delay}s`,
            }}
          >
            {it.el}
          </div>
        </div>
      ))}
    </div>
  );
}
