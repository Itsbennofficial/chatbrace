"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { faqData as faqs } from "@/lib/faq";


export function Faq() {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <section className="section hairline-t" id="faq">
      <div className="shell">
        <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
          <div className="reveal">
            <p className="eyebrow">FAQ</p>
            <h2 className="mt-4 text-[clamp(1.75rem,3.4vw,2.6rem)]">
              Questions we get
              <br />
              <span className="text-dim">before the demo.</span>
            </h2>
          </div>

          <div className="reveal" style={{ ["--i" as string]: 1 }}>
            <ul className="border-t border-hairline">
              {faqs.map((f, i) => {
                const isOpen = open === i;
                return (
                  <li key={f.q} className="border-b border-hairline">
                    <h3>
                      <button
                        type="button"
                        onClick={() => setOpen(isOpen ? null : i)}
                        aria-expanded={isOpen}
                        aria-controls={`faq-panel-${i}`}
                        className="group flex w-full cursor-pointer items-start justify-between gap-6 py-5 text-left"
                      >
                        <span
                          className={cn(
                            "text-[15px] font-medium transition-colors duration-200",
                            isOpen ? "text-signal" : "text-paper group-hover:text-signal-lit"
                          )}
                        >
                          {f.q}
                        </span>
                        <span
                          aria-hidden="true"
                          className={cn(
                            "relative mt-1.5 block size-3 shrink-0 transition-transform duration-300 ease-[var(--ease-out-expo)]",
                            isOpen && "rotate-45"
                          )}
                        >
                          <span className="absolute top-1/2 left-0 block h-px w-3 -translate-y-1/2 bg-current" />
                          <span className="absolute top-0 left-1/2 block h-3 w-px -translate-x-1/2 bg-current" />
                        </span>
                      </button>
                    </h3>
                    <div
                      id={`faq-panel-${i}`}
                      className={cn(
                        "grid transition-[grid-template-rows,opacity] duration-400 ease-[var(--ease-out-expo)]",
                        isOpen
                          ? "grid-rows-[1fr] opacity-100"
                          : "grid-rows-[0fr] opacity-0"
                      )}
                    >
                      <div className="overflow-hidden">
                        <p className="prose-body pb-6 text-[14px] text-dim">
                          {f.a}
                        </p>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
