"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const script = [
  { role: "user", text: "Do you ship to Germany?" },
  {
    role: "bot",
    text: "Yes — standard delivery to Germany is 3–5 working days, and it's free over €60. Anything below that is €4.95.",
  },
  { role: "user", text: "What if I need to return something?" },
  {
    role: "bot",
    text: "You have 30 days from delivery. Start it from your account page and we'll email a prepaid label.",
  },
];

type Msg = { role: string; text: string };

/**
 * Product truth, not stock photography: a real-looking widget answering
 * real-looking questions. Loops on a timer, pauses off-screen, and
 * renders the finished conversation statically under reduced motion.
 */
export function WidgetPreview({ className }: { className?: string }) {
  const [shown, setShown] = useState<Msg[]>([]);
  const [typing, setTyping] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduced.matches) {
      setShown(script);
      return;
    }

    let i = 0;
    let alive = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const wait = (ms: number) =>
      new Promise<void>((r) => timers.push(setTimeout(r, ms)));

    const run = async () => {
      while (alive) {
        setShown([]);
        setTyping(false);
        await wait(700);
        for (i = 0; i < script.length; i++) {
          if (!alive) return;
          const msg = script[i];
          if (msg.role === "bot") {
            setTyping(true);
            await wait(1100);
            if (!alive) return;
            setTyping(false);
          }
          setShown((s) => [...s, msg]);
          await wait(msg.role === "bot" ? 2600 : 900);
        }
        await wait(2600);
      }
    };

    // Only animate while visible — an off-screen loop is wasted work.
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting && alive && shown.length === 0) run();
      },
      { threshold: 0.3 }
    );
    if (ref.current) io.observe(ref.current);

    return () => {
      alive = false;
      io.disconnect();
      timers.forEach(clearTimeout);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    scroller.current?.scrollTo({
      top: scroller.current.scrollHeight,
      behavior: "smooth",
    });
  }, [shown, typing]);

  return (
    <div
      ref={ref}
      className={cn(
        "noise relative w-full max-w-[380px] overflow-hidden rounded-xl border border-hairline bg-surface depth",
        className
      )}
    >
      {/* header */}
      <div className="hairline-b flex items-center gap-3 bg-surface-2 px-4 py-3">
        <span className="flex size-7 items-center justify-center rounded-full bg-signal text-[13px] font-medium text-[#1a0f00]">
          N
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-medium">Northwind Supply</p>
          {/* AI Act Article 50: disclosure at the start of the conversation,
              visible in every design, never hidden behind an interaction. */}
          <p className="truncate text-[11px] text-dim">AI assistant</p>
        </div>
        <span className="size-1.5 rounded-full bg-ok" />
      </div>

      {/* transcript */}
      <div
        ref={scroller}
        className="flex h-[272px] flex-col gap-2.5 overflow-y-auto p-4"
      >
        {shown.map((m, idx) => (
          <div
            key={idx}
            className={cn(
              "max-w-[86%] rounded-lg px-3 py-2 text-[13px] leading-relaxed",
              m.role === "user"
                ? "self-end bg-signal text-[#1a0f00]"
                : "self-start border border-hairline bg-surface-2 text-paper"
            )}
          >
            {m.text}
          </div>
        ))}

        {typing ? (
          <div className="flex items-center gap-1 self-start rounded-lg border border-hairline bg-surface-2 px-3 py-2.5">
            <span className="dot size-1.5 rounded-full bg-dim" />
            <span className="dot size-1.5 rounded-full bg-dim" />
            <span className="dot size-1.5 rounded-full bg-dim" />
          </div>
        ) : null}
      </div>

      {/* composer */}
      <div className="hairline-t flex items-center gap-2 bg-surface-2 px-4 py-3">
        <div className="flex-1 truncate text-[13px] text-dimmer">
          Ask a question
          <span className="caret ml-px inline-block">|</span>
        </div>
        <span className="flex size-7 items-center justify-center rounded-full bg-signal text-[#1a0f00]">
          <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true">
            <path
              d="M8 13V3M8 3L3.5 7.5M8 3l4.5 4.5"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </svg>
        </span>
      </div>
    </div>
  );
}
