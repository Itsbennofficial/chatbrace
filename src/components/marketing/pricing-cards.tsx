"use client";

import { useState } from "react";
import Link from "next/link";
import { PLANS, SELF_SERVE, usd, yearlySavingMonths } from "@/lib/plans";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function PricingCards() {
  const [yearly, setYearly] = useState(false);

  return (
    <>
      {/* billing toggle */}
      <div className="reveal mb-12 flex items-center justify-center gap-4">
        <span className={cn("text-[13.5px] transition-colors", !yearly ? "text-paper" : "text-dimmer")}>
          Monthly
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={yearly}
          aria-label="Bill yearly"
          onClick={() => setYearly((v) => !v)}
          className={cn(
            "relative h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors duration-200",
            yearly ? "border-signal bg-signal-dim" : "border-hairline bg-surface-2"
          )}
        >
          <span
            className={cn(
              "absolute top-1/2 size-4 -translate-y-1/2 rounded-full transition-[left] duration-250 ease-[var(--ease-out-expo)]",
              yearly ? "left-[22px] bg-signal" : "left-[3px] bg-dim"
            )}
          />
        </button>
        <span className={cn("text-[13.5px] transition-colors", yearly ? "text-paper" : "text-dimmer")}>
          Yearly
        </span>
        <span className="rounded-full border border-ok/30 bg-ok/10 px-2.5 py-1 text-[11.5px] text-ok">
          {yearlySavingMonths} months free
        </span>
      </div>

      <ul className="grid gap-5 lg:grid-cols-4">
        {SELF_SERVE.map((tier, i) => {
          const p = PLANS[tier];
          const cents = yearly ? p.yearly : p.monthly;
          const isFree = cents === 0;

          return (
            <li
              key={tier}
              className={cn(
                "reveal card relative flex flex-col p-6",
                p.highlight && "border-signal/45 bg-surface-2"
              )}
              style={{ ["--i" as string]: i }}
            >
              {p.highlight ? (
                <span className="absolute -top-2.5 left-6 rounded-full bg-signal px-2.5 py-0.5 text-[11px] font-medium text-[#1a0f00]">
                  Most chosen
                </span>
              ) : null}

              <h3 className="text-[15px] font-medium">{p.name}</h3>
              <p className="mt-2 min-h-[42px] text-[12.5px] leading-relaxed text-dim">
                {p.blurb}
              </p>

              <p className="mt-5 flex items-baseline gap-1.5">
                <span className="text-[2.4rem] leading-none font-medium tracking-[-0.03em]">
                  {isFree ? "$0" : usd(cents!)}
                </span>
                <span className="text-[12.5px] text-dimmer">
                  {isFree ? "forever" : yearly ? "/year" : "/month"}
                </span>
              </p>

              <div className="mt-6">
                <Button
                  href={p.ctaHref}
                  variant={p.highlight ? "signal" : "outline"}
                  className="w-full"
                >
                  {p.cta}
                </Button>
              </div>

              <ul className="mt-7 flex flex-col gap-2.5 border-t border-hairline pt-6">
                {p.features.map((f) => (
                  <li key={f} className="flex items-start gap-2.5 text-[13px]">
                    <svg viewBox="0 0 14 14" className="mt-[3px] size-3 shrink-0 text-signal" aria-hidden="true">
                      <path d="M2.5 7.5l3 3 6-7" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    <span className="text-dim">{f}</span>
                  </li>
                ))}
              </ul>

              {tier !== "trial" ? (
                <p className="mt-6 border-t border-hairline pt-4 text-[11.5px] text-dimmer">
                  Over your quota? $4 per extra 1,000 messages. We email you at
                  80% first, and never cut you off mid-period.
                </p>
              ) : (
                <p className="mt-6 border-t border-hairline pt-4 text-[11.5px] text-dimmer">
                  Stops at 100 messages. No card on file, so nothing to bill.
                </p>
              )}
            </li>
          );
        })}
      </ul>

      <p className="reveal mt-8 text-center text-[12.5px] text-dimmer">
        Prices in USD.{" "}
        <Link href="/legal/terms" className="underline-offset-4 hover:text-dim hover:underline">
          EU customers: VAT handled at checkout
        </Link>
        .
      </p>
    </>
  );
}
