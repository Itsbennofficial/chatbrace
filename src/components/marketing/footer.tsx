import Link from "next/link";
import { Logo } from "./logo";
import { FlipText } from "@/components/ui/flip-text";


const SOCIAL = [
  { label: "X", href: "https://x.com", d: "M2 2l8 8.5L2.5 18h2l6.3-6.6L16 18h6l-8.4-9L21.5 2h-2l-6.6 6.9L8 2H2zm3 1.5h2.2l11.8 13h-2.2z" },
  { label: "LinkedIn", href: "https://linkedin.com", d: "M4.5 3a1.6 1.6 0 110 3.2 1.6 1.6 0 010-3.2zM3.2 8h2.6v12H3.2zM9 8h2.5v1.7h.05c.35-.66 1.2-1.36 2.47-1.36 2.64 0 3.13 1.74 3.13 4V20h-2.6v-5.2c0-1.24-.02-2.84-1.73-2.84-1.73 0-2 1.35-2 2.75V20H9z" },
  { label: "GitHub", href: "https://github.com", d: "M12 2a10 10 0 00-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.9 1.53 2.34 1.09 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.56-1.11-4.56-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.64 0 0 .84-.27 2.75 1.02a9.6 9.6 0 015 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.37.2 2.39.1 2.64.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.85v2.74c0 .27.18.58.69.48A10 10 0 0012 2z" },
];

const columns = [
  {
    title: "Product",
    links: [
      { href: "/product", label: "Overview" },
      { href: "/product/knowledge", label: "Knowledge base" },
      { href: "/product/widget", label: "Widget" },
      { href: "/product/analytics", label: "Analytics" },
      { href: "/pricing", label: "Pricing" },
    ],
  },
  {
    title: "Designs",
    links: [
      { href: "/chatbox-designs", label: "All designs" },
      { href: "/chatbox-designs?layout=bubble", label: "Corner bubble" },
      { href: "/chatbox-designs?layout=sheet", label: "Mobile sheet" },
      { href: "/chatbox-designs?layout=panel", label: "Sidebar panel" },
      { href: "/chatbox-designs?layout=inline", label: "Inline embed" },
    ],
  },
  {
    title: "Resources",
    links: [
      { href: "/docs", label: "Documentation" },
      { href: "/docs/install", label: "Install guide" },
      { href: "/blog", label: "Blog" },
      { href: "/changelog", label: "Changelog" },
      { href: "/status", label: "Status" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/about", label: "About" },
      { href: "/contact", label: "Talk to us" },
      { href: "/legal/privacy", label: "Privacy" },
      { href: "/legal/terms", label: "Terms" },
      { href: "/legal/dpa", label: "DPA" },
    ],
  },
];

export function Footer() {
  return (
    <footer className="hairline-t relative mt-px bg-ink">
      <div className="shell py-20">
        <div className="grid gap-12 md:grid-cols-[1.4fr_repeat(4,1fr)] md:gap-8">
          <div className="max-w-xs">
            <Logo />
            <p className="prose-body mt-4 text-[13.5px] leading-relaxed text-dim">
              Answers from your own documentation, on every page you ship.
            </p>
            <div className="mt-6 flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-ok" />
              <span className="text-[12px] text-dimmer">
                All systems operational
              </span>
            </div>
          </div>

          {columns.map((col) => (
            <div key={col.title}>
              <h3 className="eyebrow mb-4">{col.title}</h3>
              <ul className="flex flex-col gap-2.5">
                {col.links.map((l) => (
                  <li key={l.href + l.label}>
                    <Link
                      href={l.href}
                      className="group text-[13.5px] text-dim transition-colors duration-200 hover:text-paper"
                    >
                      <FlipText>{l.label}</FlipText>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="hairline-t mt-16 flex flex-col gap-6 pt-8 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            {SOCIAL.map((s) => (
              <a
                key={s.label}
                href={s.href}
                target="_blank"
                rel="noreferrer"
                aria-label={s.label}
                className="grid size-9 place-items-center rounded-full border border-hairline text-dim transition-all duration-200 hover:border-signal/50 hover:text-signal"
              >
                <svg viewBox="0 0 24 24" className="size-[15px]" fill="currentColor" aria-hidden="true">
                  <path d={s.d} />
                </svg>
              </a>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <Link href="/legal/privacy" className="text-[12.5px] text-dimmer transition-colors hover:text-dim">Privacy</Link>
            <Link href="/legal/terms" className="text-[12.5px] text-dimmer transition-colors hover:text-dim">Terms</Link>
            <Link href="/legal/dpa" className="text-[12.5px] text-dimmer transition-colors hover:text-dim">DPA</Link>
            <p className="text-[12.5px] text-dimmer">
              © {new Date().getFullYear()} ChatBrace · EU-hosted
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
