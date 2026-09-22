"use client";

import { useEffect, useRef, useState, useId } from "react";
import type { Theme } from "@/lib/themes";
import { cn } from "@/lib/utils";

const FONT = {
  mono: 'ui-monospace,"SF Mono",Menlo,monospace',
  sans: "ui-sans-serif,system-ui,-apple-system,sans-serif",
  serif: 'ui-serif,Georgia,"Times New Roman",serif',
} as const;

const EASE = {
  calm: "cubic-bezier(.16,1,.3,1)",
  snappy: "cubic-bezier(.25,1,.5,1)",
  spring: "cubic-bezier(.34,1.56,.64,1)",
} as const;

const SHADOW = (s: Theme["tokens"]["shadow"], a: string) =>
  s === "none" ? "none"
  : s === "soft" ? "0 8px 24px -8px rgba(0,0,0,.35)"
  : s === "hard" ? "0 24px 48px -12px rgba(0,0,0,.55)"
  : `0 8px 24px -8px rgba(0,0,0,.4),0 0 32px -12px ${a}66`;

const PAD = { airy: 18, normal: 14, compact: 10 } as const;
const GAP = { airy: 12, normal: 8, compact: 5 } as const;

/** Canned answers so the preview responds to real input. */
const REPLIES: [RegExp, string][] = [
  [/ship|deliver|germany|post/i, "Yes — standard delivery is 3–5 working days, and free over €60."],
  [/return|refund|money back/i, "Thirty days from delivery, unworn with tags attached. Refunds land 3–5 days after it reaches us."],
  [/size|sizing|fit/i, "It runs true to size. There's a full measurement chart on each product page."],
  [/price|cost|how much/i, "Plans start at $10 a month for 1,000 messages. The trial is free."],
  [/hour|open|when/i, "Support is staffed 9–6 on weekdays, but the assistant answers around the clock."],
];
const FALLBACK = "I don't have that in my notes — I'll pass it to a person.";
const answerFor = (q: string) => REPLIES.find(([re]) => re.test(q))?.[1] ?? FALLBACK;

const CHIPS = ["Do you ship to Germany?", "What's your return window?", "Does it run true to size?"];

type Msg = { role: "user" | "bot"; text: string; at: string };
const now = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

const SEED: Msg[] = [
  { role: "user", text: "Do you ship to Germany?", at: "09:41" },
  { role: "bot", text: "Yes — standard delivery is 3–5 working days, and free over €60.", at: "09:41" },
];

export function ThemePreview({
  theme, animate = true, className, compact = false, interactive = false,
}: {
  theme: Theme; animate?: boolean; className?: string; compact?: boolean; interactive?: boolean;
}) {
  const t = theme.tokens;
  const st = theme.style;
  const id = useId();
  const [msgs, setMsgs] = useState<Msg[]>(SEED);
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight, behavior: "smooth" });
  }, [msgs, typing]);

  function send(text: string) {
    const q = text.trim();
    if (!q || typing) return;
    setDraft("");
    setMsgs((m) => [...m, { role: "user", text: q, at: now() }]);
    setTyping(true);
    timers.current.push(setTimeout(() => {
      setTyping(false);
      setMsgs((m) => [...m, { role: "bot", text: answerFor(q), at: now() }]);
    }, 900));
  }

  const pad = PAD[st.density];
  const gap = GAP[st.density];
  const fs = compact ? 11.5 : 13;
  const ease = EASE[t.motion];
  const showAvatarIn = st.avatar !== "none";
  const avatarRadius = st.avatar === "circle" ? 999 : st.avatar === "square" ? 3 : st.avatar === "squircle" ? 9 : 999;
  const avatarSize = st.avatar === "dot" ? 8 : 26;

  /* ---------------- message shape ---------------- */
  function bubbleStyle(role: Msg["role"]): React.CSSProperties {
    const mine = role === "user";
    const base: React.CSSProperties = {
      fontSize: fs, lineHeight: 1.5, maxWidth: st.align === "left" ? "100%" : "86%",
      alignSelf: st.align === "left" ? "flex-start" : mine ? "flex-end" : "flex-start",
      animation: `cb-${st.entry}-${id.replace(/:/g, "")} .32s ${ease} both`,
      wordBreak: "break-word",
    };
    const fill = mine ? t.accent : t.botBg;
    const ink = mine ? t.onAccent : t.botText;

    switch (st.bubble) {
      case "plain":
        return { ...base, background: "none", color: mine ? t.accent : t.text, padding: 0,
                 fontWeight: mine ? 500 : 400 };
      case "underline":
        return { ...base, background: "none", color: mine ? t.text : t.botText, padding: "2px 0 8px",
                 borderBottom: `1px solid ${t.border}`, width: "100%", maxWidth: "100%" };
      case "block":
        return { ...base, background: fill, color: ink, padding: "7px 10px", borderRadius: 2,
                 borderLeft: mine ? "none" : `2px solid ${t.accent}` };
      case "card":
        return { ...base, background: fill, color: ink, padding: "9px 12px",
                 borderRadius: t.bubbleRadius, border: `1px solid ${mine ? "transparent" : t.border}`,
                 boxShadow: "0 1px 2px rgba(0,0,0,.18)" };
      case "pill":
        return { ...base, background: fill, color: ink, padding: "8px 14px", borderRadius: 999 };
      case "tail":
        return { ...base, background: fill, color: ink, padding: "8px 11px",
                 borderRadius: t.bubbleRadius,
                 [mine ? "borderBottomRightRadius" : "borderBottomLeftRadius"]: 3 };
      default:
        return { ...base, background: fill, color: ink, padding: "8px 11px", borderRadius: t.bubbleRadius };
    }
  }

  /* ---------------- chrome ---------------- */
  const Avatar = () =>
    !showAvatarIn ? null : (
      <span style={{
        width: avatarSize, height: avatarSize, flex: "0 0 auto",
        borderRadius: avatarRadius, background: t.accent, color: t.onAccent,
        display: "grid", placeItems: "center", fontSize: 11, fontWeight: 600,
      }}>
        {st.avatar === "dot" ? "" : "N"}
      </span>
    );

  const header = (() => {
    if (st.chrome === "none") return null;
    const common: React.CSSProperties = {
      display: "flex", alignItems: "center", gap: 9,
      padding: `${Math.max(8, pad - 3)}px ${pad}px`,
    };
    if (st.chrome === "handle")
      return (
        <div style={{ ...common, flexDirection: "column", gap: 8, paddingTop: 8 }}>
          <span style={{ width: 34, height: 4, borderRadius: 999, background: t.border }} />
          <span style={{ fontSize: fs - 0.5, fontWeight: 600, color: t.text }}>Northwind Supply</span>
          <span style={{ fontSize: 10, color: t.muted, marginTop: -6 }}>AI assistant</span>
        </div>
      );
    if (st.chrome === "minimal")
      return (
        <div style={{ ...common, borderBottom: `1px solid ${t.border}` }}>
          <Avatar />
          <span style={{ fontSize: 10.5, letterSpacing: ".08em", textTransform: "uppercase", color: t.muted }}>
            AI assistant
          </span>
        </div>
      );
    if (st.chrome === "floating")
      return (
        <div style={{ ...common, position: "absolute", top: 0, left: 0, right: 0, zIndex: 2,
                      background: `linear-gradient(${t.bg}, ${t.bg}00)` }}>
          <Avatar />
          <span style={{ fontSize: fs - 0.5, fontWeight: 600, color: t.text }}>Northwind Supply</span>
          <span style={{ fontSize: 10, color: t.muted, marginLeft: "auto" }}>AI assistant</span>
        </div>
      );
    const grad = st.chrome === "gradient";
    return (
      <div style={{
        ...common,
        background: grad ? `linear-gradient(105deg, ${t.accent}, ${t.accent}bb)` : t.surface,
        borderBottom: `1px solid ${grad ? "transparent" : t.border}`,
      }}>
        <Avatar />
        <span style={{ minWidth: 0, flex: 1 }}>
          <span style={{ display: "block", fontSize: fs - 0.5, fontWeight: 600,
                         color: grad ? t.onAccent : t.text, lineHeight: 1.2 }}>
            Northwind Supply
          </span>
          <span style={{ display: "block", fontSize: 10, color: grad ? t.onAccent : t.muted, opacity: grad ? .8 : 1 }}>
            AI assistant
          </span>
        </span>
        {st.extras.includes("status") && (
          <span style={{ width: 6, height: 6, borderRadius: 999, background: "#4ade80" }} />
        )}
      </div>
    );
  })();

  /* ---------------- typing ---------------- */
  const typingEl = (() => {
    const box: React.CSSProperties = {
      alignSelf: "flex-start", display: "inline-flex", alignItems: "center", gap: 4,
      padding: st.bubble === "plain" || st.bubble === "underline" ? 0 : "9px 11px",
      borderRadius: st.bubble === "pill" ? 999 : t.bubbleRadius,
      background: st.bubble === "plain" || st.bubble === "underline" ? "none" : t.botBg,
    };
    if (st.typing === "caret")
      return <span style={{ ...box, color: t.muted, fontSize: fs }}>▍</span>;
    if (st.typing === "bar")
      return (
        <span style={box}>
          <span style={{ width: 42, height: 3, borderRadius: 999, background: t.border, overflow: "hidden" }}>
            <span className="cb-bar" style={{ display: "block", width: "40%", height: "100%", background: t.accent }} />
          </span>
        </span>
      );
    if (st.typing === "pulse")
      return <span style={{ ...box, width: 10, height: 10, borderRadius: 999, background: t.accent, padding: 0 }} className="cb-pulse" />;
    return (
      <span style={box}>
        {[0, 1, 2].map((i) => (
          <span key={i} className="dot" style={{ width: 5, height: 5, borderRadius: 999, background: t.muted, animationDelay: `${i * .16}s` }} />
        ))}
      </span>
    );
  })();

  /* ---------------- composer ---------------- */
  const composerBox: React.CSSProperties = {
    display: "flex", alignItems: "center", gap: 8,
    padding: `${Math.max(8, pad - 4)}px ${pad}px`,
    borderTop: st.composer === "bare" ? "none" : `1px solid ${t.border}`,
    background: st.composer === "bare" ? "none" : t.surface === "transparent" ? "none" : t.surface,
  };
  const inputBox: React.CSSProperties =
    st.composer === "boxed"
      ? { flex: 1, minWidth: 0, padding: "7px 10px", borderRadius: 6, border: `1px solid ${t.border}`, background: t.bg }
      : st.composer === "pill"
      ? { flex: 1, minWidth: 0, padding: "7px 12px", borderRadius: 999, border: `1px solid ${t.border}`, background: t.bg }
      : { flex: 1, minWidth: 0 };

  const sendBtn = (
    <button
      type="submit"
      aria-label="Send"
      style={{
        width: 26, height: 26, flex: "0 0 auto", display: "grid", placeItems: "center",
        borderRadius: st.bubble === "pill" || st.bubble === "round" ? 999 : 5,
        background: t.accent, color: t.onAccent, fontSize: 13, border: "none",
        cursor: interactive ? "pointer" : "default",
      }}
    >↑</button>
  );

  return (
    <div className={cn("w-full", className)} style={{ fontFamily: FONT[t.font] }}>
      <div style={{
        position: "relative",
        background: t.bg === "transparent" ? "#0c0c0e" : t.bg,
        border: `1px solid ${t.border}`,
        borderRadius: t.radius,
        boxShadow: SHADOW(t.shadow, t.accent),
        overflow: "hidden",
      }}>
        {header}

        <div
          ref={log}
          style={{
            display: "flex", flexDirection: "column", gap,
            padding: pad, paddingTop: st.chrome === "floating" ? pad + 34 : pad,
            height: compact ? 138 : 210, overflowY: "auto",
            justifyContent: msgs.length < 3 ? "flex-end" : "flex-start",
          }}
        >
          {msgs.map((m, i) => (
            <div key={i} style={{ display: "flex", flexDirection: "column",
                                  alignItems: st.align === "left" ? "flex-start" : m.role === "user" ? "flex-end" : "flex-start",
                                  gap: 3, width: "100%" }}>
              <span style={bubbleStyle(m.role)}>
                {st.extras.includes("prefix") && (
                  <span style={{ color: t.accent, marginRight: 6 }}>{m.role === "user" ? "›" : "·"}</span>
                )}
                {m.text}
              </span>
              {st.extras.includes("timestamp") && (
                <span style={{ fontSize: 9.5, color: t.muted }}>
                  {m.at}{st.extras.includes("receipt") && m.role === "user" ? " · Read" : ""}
                </span>
              )}
              {st.extras.includes("sources") && m.role === "bot" && (
                <span style={{ fontSize: 9.5, color: t.muted, display: "inline-flex", gap: 4, alignItems: "center" }}>
                  <span style={{ width: 4, height: 4, borderRadius: 999, background: t.accent }} />
                  Shipping policy
                </span>
              )}
              {st.extras.includes("divider") && i < msgs.length - 1 && (
                <span style={{ width: "100%", height: 1, background: t.border, opacity: .5, margin: "4px 0" }} />
              )}
            </div>
          ))}
          {typing && typingEl}
        </div>

        {st.extras.includes("chips") && (
          <div style={{ display: "flex", gap: 6, padding: `0 ${pad}px ${Math.max(6, pad - 6)}px`, flexWrap: "wrap" }}>
            {CHIPS.slice(0, compact ? 1 : 2).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => interactive && send(c)}
                style={{
                  fontSize: 10.5, padding: "4px 9px", borderRadius: 999,
                  border: `1px solid ${t.border}`, background: "none", color: t.muted,
                  cursor: interactive ? "pointer" : "default", fontFamily: "inherit",
                }}
              >{c}</button>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => { e.preventDefault(); send(draft); }}
          style={composerBox}
        >
          <span style={inputBox}>
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Ask a question"
              readOnly={!interactive}
              aria-label="Your message"
              style={{
                width: "100%", background: "none", border: "none", outline: "none",
                color: t.text, font: "inherit", fontSize: fs - 0.5,
              }}
            />
          </span>
          {sendBtn}
        </form>
      </div>

      <style>{`
        @keyframes cb-fade-${id.replace(/:/g, "")}{from{opacity:0}to{opacity:1}}
        @keyframes cb-slide-${id.replace(/:/g, "")}{from{opacity:0;transform:translateX(-8px)}to{opacity:1;transform:none}}
        @keyframes cb-pop-${id.replace(/:/g, "")}{from{opacity:0;transform:scale(.9)}to{opacity:1;transform:scale(1)}}
        @keyframes cb-type-${id.replace(/:/g, "")}{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
        .cb-bar{animation:cbBar 1.1s ease-in-out infinite}
        @keyframes cbBar{0%{transform:translateX(-100%)}100%{transform:translateX(250%)}}
        .cb-pulse{animation:cbPulse 1.2s ease-in-out infinite}
        @keyframes cbPulse{0%,100%{opacity:.3;transform:scale(.85)}50%{opacity:1;transform:scale(1)}}
        @media (prefers-reduced-motion:reduce){
          .cb-bar,.cb-pulse,.dot{animation:none}
          [style*="cb-"]{animation:none!important}
        }
      `}</style>
    </div>
  );
}
