import Link from "next/link";
import { Logo } from "./logo";
import { FlipText } from "@/components/ui/flip-text";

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

        <div className="hairline-t mt-16 flex flex-col gap-4 pt-8 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[12.5px] text-dimmer">
            © {new Date().getFullYear()} ChatBrace. All rights reserved.
          </p>
          <p className="text-[12.5px] text-dimmer">
            Built for the open web · EU-hosted
          </p>
        </div>
      </div>
    </footer>
  );
}
