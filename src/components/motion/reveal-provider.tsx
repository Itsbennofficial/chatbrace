"use client";

import { useEffect } from "react";

/**
 * One observer for every reveal on the page.
 *
 * There are two class conventions in play and both have to work here: the
 * React components use .reveal/.is-in, and the static template uses
 * .rv/.in. React pages that reuse the template's markup carry .rv, and
 * without this they render at opacity 0 forever — the template's own
 * main.js never loads on an App Router route.
 *
 * Adds the class once, then unobserves — reveals never replay.
 * Tier C (reduced motion) never runs: CSS already shows the end state.
 */
const KINDS = [
  { selector: ".reveal", shown: "is-in" },
  { selector: ".rv", shown: "in" },
] as const;
export function RevealProvider() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const kind = KINDS.find((k) => entry.target.matches(k.selector));
          entry.target.classList.add(kind?.shown ?? "is-in");
          io.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 }
    );

    const scan = () => {
      for (const { selector, shown } of KINDS) {
        document
          .querySelectorAll<HTMLElement>(`${selector}:not(.${shown})`)
          .forEach((el) => io.observe(el));
      }
    };

    scan();
    // Catch nodes added by client navigation or lazy sections.
    const mo = new MutationObserver(scan);
    mo.observe(document.body, { childList: true, subtree: true });

    return () => {
      io.disconnect();
      mo.disconnect();
    };
  }, []);

  return null;
}
