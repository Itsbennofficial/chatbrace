"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Logo } from "./logo";
import { Button } from "@/components/ui/button";
import { FlipText } from "@/components/ui/flip-text";
import { cn } from "@/lib/utils";

const links = [
  { href: "/product", label: "Product" },
  { href: "/chatbox-designs", label: "Designs" },
  { href: "/pricing", label: "Pricing" },
  { href: "/docs", label: "Docs" },
];

export function Nav() {
  const [lifted, setLifted] = useState(false);
  const [condensed, setCondensed] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setLifted(y > 12);
      // Past the first screen the links fold away, leaving logo + CTA.
      setCondensed(y > window.innerHeight * 0.75);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Lock the page behind the mobile sheet.
  useEffect(() => {
    document.documentElement.style.overflow = open ? "hidden" : "";
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, [open]);

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 transition-[background-color,border-color,backdrop-filter] duration-300 ease-[var(--ease-out-quart)]",
        lifted || open
          ? "glass border-b border-hairline bg-ink/72 backdrop-blur-xl"
          : "border-b border-transparent bg-transparent"
      )}
      style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
    >
      <nav className={cn("shell flex items-center justify-between gap-6 transition-[height] duration-300 ease-[var(--ease-out-quart)]", condensed ? "h-14" : "h-16")}>
        <Link
          href="/"
          className="shrink-0 transition-opacity duration-200 hover:opacity-80"
          aria-label="ChatBrace home"
        >
          <Logo />
        </Link>

        <ul className={cn("hidden items-center overflow-hidden md:flex transition-[max-width,opacity,gap] duration-400 ease-[var(--ease-out-expo)]", condensed ? "max-w-0 gap-0 opacity-0" : "max-w-xl gap-8 opacity-100")}>
          {links.map((l) => (
            <li key={l.href}>
              <Link
                href={l.href}
                className="group text-[13.5px] text-dim transition-colors duration-200 hover:text-paper"
              >
                <FlipText>{l.label}</FlipText>
              </Link>
            </li>
          ))}
        </ul>

        <div className="hidden items-center gap-2 md:flex">
          <Button href="/login" variant="ghost" size="sm">
            Log in
          </Button>
          <Button href="/signup" variant="signal" size="sm">
            Start free
          </Button>
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label={open ? "Close menu" : "Open menu"}
          className="-mr-1 flex size-9 cursor-pointer items-center justify-center rounded-md text-paper md:hidden"
        >
          <span className="relative block h-3 w-4">
            <span
              className={cn(
                "absolute left-0 block h-px w-4 bg-current transition-transform duration-300 ease-[var(--ease-out-expo)]",
                open ? "top-1.5 rotate-45" : "top-0"
              )}
            />
            <span
              className={cn(
                "absolute left-0 block h-px w-4 bg-current transition-transform duration-300 ease-[var(--ease-out-expo)]",
                open ? "top-1.5 -rotate-45" : "top-3"
              )}
            />
          </span>
        </button>
      </nav>

      {/* Mobile sheet */}
      <div
        className={cn(
          "overflow-hidden border-t border-hairline bg-ink md:hidden",
          "transition-[height,opacity] duration-300 ease-[var(--ease-out-expo)]",
          open ? "h-[calc(100dvh-4rem)] opacity-100" : "h-0 opacity-0"
        )}
      >
        <div className="shell flex flex-col gap-1 py-6">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              className="border-b border-hairline py-4 text-lg text-paper"
            >
              {l.label}
            </Link>
          ))}
          <div className="mt-6 flex flex-col gap-3">
            <Button href="/signup" size="lg">
              Start free
            </Button>
            <Button href="/login" variant="outline" size="lg">
              Log in
            </Button>
          </div>
        </div>
      </div>
    </header>
  );
}
