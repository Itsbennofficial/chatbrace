"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import chrome from "@/lib/chrome.json";

/**
 * Same markup and classes as the static homepage header, driven by the
 * same chrome.json. Behaviour mirrors the static main.js: `.is-compact`
 * past 60px, `.is-open` plus `body.menu-open` for the full-screen menu.
 */
export function SiteNav() {
  const [compact, setCompact] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setCompact(window.scrollY > 60);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.body.classList.toggle("menu-open", open);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.classList.remove("menu-open");
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
      <header className={`nav${compact || open ? " is-compact" : ""}`} id="nav">
        <Link className="logo nav__logo" href="/" aria-label="ChatBrace home">
          <svg aria-hidden="true"><use href="#mark" /></svg>ChatBrace
        </Link>

        <nav aria-label="Primary">
          <ul className="nav__links">
            {chrome.nav.map((g) => (
              <li key={g.label}>
                <Link className="nav__link" href={g.href}>
                  <span className="roll" data-roll>{g.label}</span>
                </Link>
                {g.items.length > 0 && (
                  <div className="dropdown">
                    {g.items.map((i) => (
                      <Link key={i.href + i.title} href={i.href}>
                        <span className="dd-ico"><svg><use href={`#${i.icon}`} /></svg></span>
                        <strong>{i.title}{"soon" in i && i.soon && <em className="soon">Soon</em>}</strong>
                        <span className="small">{i.blurb}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </nav>

        <div className="nav__right">
          <Link className="btn btn--ghost nav__demo" href="/signup">
            <span className="roll" data-roll>Start free</span>
          </Link>
          <Link className="btn" href="/login">
            <span className="roll" data-roll>Log in</span>
          </Link>
          <button
            className="nav__menu" type="button" aria-controls="menu"
            aria-expanded={open} aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((v) => !v)}
          >
            <svg className="i-menu" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M2 4.5h12M2 8h12M2 11.5h12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
            <svg className="i-close" aria-hidden="true"><use href="#close" /></svg>
          </button>
        </div>
      </header>

      <div className={`menu${open ? " is-open" : ""}`} id="menu" inert={!open || undefined}>
        <div className="wrap">
          <div className="menu__grid">
            {chrome.nav.map((g) => (
              <div className="menu__group" key={g.label}>
                <h3>{g.label}</h3>
                <ul>
                  {(g.items.length ? g.items : [{ href: g.href, title: g.label }]).map((i) => (
                    <li key={i.href + i.title}>
                      <Link href={i.href} onClick={() => setOpen(false)}>
                        {i.title}{"soon" in i && i.soon && <em className="soon">Soon</em>}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="menu__foot">
            <Link className="btn btn--lg" href="/signup" onClick={() => setOpen(false)}>Start free</Link>
            <Link className="btn btn--ghost btn--lg" href="/login" onClick={() => setOpen(false)}>Log in</Link>
          </div>
        </div>
      </div>
    </>
  );
}
