"use client";

import { useEffect, useRef, useState } from "react";
import type { Theme } from "@/lib/themes";
import { cn } from "@/lib/utils";

const fontStack = {
  mono: 'ui-monospace, "SF Mono", Menlo, monospace',
  sans: 'ui-sans-serif, system-ui, -apple-system, sans-serif',
  serif: 'ui-serif, Georgia, "Times New Roman", serif',
} as const;

const shadowFor = (s: Theme["tokens"]["shadow"], accent: string) =>
  ({
    none: "none",
    soft: "0 8px 24px -8px rgba(0,0,0,.35), 0 2px 6px -2px rgba(0,0,0,.2)",
    hard: "0 24px 48px -12px rgba(0,0,0,.55)",
    glow: `0 8px 24px -8px rgba(0,0,0,.4), 0 0 32px -12px ${accent}66`,
  })[s];

const easeFor = (m: Theme["tokens"]["motion"]) =>
  ({
    calm: "cubic-bezier(.16,1,.3,1)",
    snappy: "cubic-bezier(.25,1,.5,1)",
    spring: "cubic-bezier(.34,1.56,.64,1)",
  })[m];

const convo = [
  { role: "user", text: "Do you ship to Germany?" },
  {
    role: "bot",
    text: "Yes — 3–5 working days, and free over €60.",
  },
];

/**
 * Renders a real widget from a theme's tokens. Same token set the live
 * embed receives from /api/widget/config, so what you see in the gallery
 * is what deploys — no canned screenshots to drift out of date.
 */
export function ThemePreview({
  theme,
  animate = true,
  className,
  compact = false,
}: {
  theme: Theme;
  animate?: boolean;
  className?: string;
  compact?: boolean;
}) {
  const t = theme.tokens;
  const [step, setStep] = useState(animate ? 0 : convo.length);
  const [typing, setTyping] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!animate) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setStep(convo.length);
      return;
    }
    let alive = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const wait = (ms: number) =>
      new Promise<void>((r) => timers.push(setTimeout(r, ms)));

    const loop = async () => {
      while (alive) {
        setStep(0);
        setTyping(false);
        await wait(600);
        if (!alive) return;
        setStep(1);
        await wait(700);
        if (!alive) return;
        setTyping(true);
        await wait(1000);
        if (!alive) return;
        setTyping(false);
        setStep(2);
        await wait(3400);
      }
    };

    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting && alive) {
          io.disconnect();
          loop();
        }
      },
      { threshold: 0.25 }
    );
    if (ref.current) io.observe(ref.current);

    return () => {
      alive = false;
      io.disconnect();
      timers.forEach(clearTimeout);
    };
  }, [animate]);

  const isLight = theme.tokens.bg !== "transparent" && isLightColor(t.bg);

  return (
    <div
      ref={ref}
      className={cn("w-full", className)}
      style={{ fontFamily: fontStack[t.font] }}
    >
      <div
        style={{
          background: t.bg === "transparent" ? (isLight ? "#fff" : "#0c0c0e") : t.bg,
          border: `1px solid ${t.border}`,
          borderRadius: t.radius,
          boxShadow: shadowFor(t.shadow, t.accent),
          overflow: "hidden",
        }}
      >
        {/* header — carries the AI disclosure in every design */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: compact ? "9px 12px" : "11px 14px",
            borderBottom: `1px solid ${t.border}`,
            background: t.surface === "transparent" ? "transparent" : t.surface,
          }}
        >
          <span
            style={{
              width: 24, height: 24, flexShrink: 0,
              borderRadius: t.bubbleRadius > 14 ? 999 : 6,
              background: t.accent, color: t.onAccent,
              display: "grid", placeItems: "center",
              fontSize: 11, fontWeight: 600,
            }}
          >
            N
          </span>
          <span style={{ minWidth: 0, flex: 1 }}>
            <span
              style={{
                display: "block", fontSize: 12.5, fontWeight: 600,
                color: t.text, lineHeight: 1.2,
              }}
            >
              Northwind Supply
            </span>
            <span style={{ display: "block", fontSize: 10.5, color: t.muted }}>
              AI assistant
            </span>
          </span>
        </div>

        {/* transcript */}
        <div
          style={{
            display: "flex", flexDirection: "column", gap: 7,
            padding: compact ? 12 : 14,
            height: compact ? 132 : 168,
            justifyContent: "flex-end",
          }}
        >
          {convo.slice(0, step).map((m, i) => (
            <span
              key={i}
              style={{
                alignSelf: m.role === "user" ? "flex-end" : "flex-start",
                maxWidth: "88%",
                padding: "7px 10px",
                fontSize: compact ? 11.5 : 12.5,
                lineHeight: 1.45,
                borderRadius: t.bubbleRadius,
                background: m.role === "user" ? t.accent : t.botBg,
                color: m.role === "user" ? t.onAccent : t.botText,
                border:
                  m.role === "bot" && t.botBg === "transparent"
                    ? `1px solid ${t.border}`
                    : "none",
                animation: `cbIn 320ms ${easeFor(t.motion)} both`,
              }}
            >
              {m.text}
            </span>
          ))}
          {typing ? (
            <span
              style={{
                alignSelf: "flex-start",
                display: "flex", gap: 3, padding: "9px 10px",
                borderRadius: t.bubbleRadius, background: t.botBg,
                border: t.botBg === "transparent" ? `1px solid ${t.border}` : "none",
              }}
            >
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className="dot"
                  style={{
                    width: 5, height: 5, borderRadius: 999,
                    background: t.muted, animationDelay: `${i * 0.16}s`,
                  }}
                />
              ))}
            </span>
          ) : null}
        </div>

        {/* composer */}
        <div
          style={{
            display: "flex", alignItems: "center", gap: 8,
            padding: compact ? "9px 12px" : "10px 14px",
            borderTop: `1px solid ${t.border}`,
            background: t.surface === "transparent" ? "transparent" : t.surface,
          }}
        >
          <span style={{ flex: 1, fontSize: 12, color: t.muted }}>
            Ask a question
          </span>
          <span
            style={{
              width: 24, height: 24,
              borderRadius: t.bubbleRadius > 14 ? 999 : 6,
              background: t.accent, color: t.onAccent,
              display: "grid", placeItems: "center", fontSize: 12,
            }}
          >
            ↑
          </span>
        </div>
      </div>

      <style>{`@keyframes cbIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion: reduce){@keyframes cbIn{from{opacity:1;transform:none}to{opacity:1;transform:none}}}`}</style>
    </div>
  );
}

function isLightColor(hex: string) {
  const h = hex.replace("#", "");
  if (h.length !== 6) return false;
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.5;
}
