"use client";

import { useEffect } from "react";
import Lenis from "lenis";

/**
 * Tier A only. Lenis is the single largest contributor to the feel,
 * and the only motion dependency in the build.
 *
 * Off entirely for coarse pointers, narrow viewports and reduced motion —
 * touch devices already have good native momentum scrolling, and
 * hijacking it there makes the page feel worse, not better.
 */
export function SmoothScroll() {
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const fine = window.matchMedia("(pointer: fine)");
    const wide = window.matchMedia("(min-width: 1024px)");

    let lenis: Lenis | null = null;
    let raf = 0;

    const start = () => {
      if (lenis) return;
      lenis = new Lenis({
        lerp: 0.1,
        wheelMultiplier: 1,
        smoothWheel: true,
        // Never smooth touch — it fights the platform.
        syncTouch: false,
      });
      const loop = (time: number) => {
        lenis?.raf(time);
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    };

    const stop = () => {
      cancelAnimationFrame(raf);
      lenis?.destroy();
      lenis = null;
    };

    const sync = () => {
      if (!reduced.matches && fine.matches && wide.matches) start();
      else stop();
    };

    sync();
    reduced.addEventListener("change", sync);
    fine.addEventListener("change", sync);
    wide.addEventListener("change", sync);

    return () => {
      reduced.removeEventListener("change", sync);
      fine.removeEventListener("change", sync);
      wide.removeEventListener("change", sync);
      stop();
    };
  }, []);

  return null;
}
