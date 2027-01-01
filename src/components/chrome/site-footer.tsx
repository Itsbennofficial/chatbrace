import Link from "next/link";
import chrome from "@/lib/chrome.json";
import { SiteAssistant } from "./site-assistant";

const SOCIALS = [
  { label: "X", href: "https://x.com", d: "M17.8 3h3.1l-6.8 7.8L22 21h-6.2l-4.9-6.4L5.3 21H2.2l7.3-8.3L2 3h6.4l4.4 5.8L17.8 3Zm-1.1 16.2h1.7L7.4 4.7H5.6l11.1 14.5Z" },
  { label: "LinkedIn", href: "https://linkedin.com", d: "M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM3 9.75h4v11H3v-11Zm6.5 0h3.8v1.5h.1c.53-1 1.83-2.05 3.77-2.05 4.03 0 4.78 2.65 4.78 6.1v5.45h-4v-4.83c0-1.15-.02-2.63-1.6-2.63-1.6 0-1.85 1.25-1.85 2.55v4.9h-4v-11Z" },
  { label: "GitHub", href: "https://github.com", d: "M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.9 1.53 2.34 1.09 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.56-1.11-4.56-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.64 0 0 .84-.27 2.75 1.02a9.6 9.6 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.37.2 2.39.1 2.64.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.85v2.74c0 .27.18.58.69.48A10 10 0 0 0 12 2Z" },
];

export function SiteFooter() {
  return (
    <footer className="footer" id="contact">
      <SiteAssistant />
      <div className="wrap">
        <div className="footer__cols">
          {chrome.footer.map((c) => (
            <div key={c.title}>
              <h3>{c.title}</h3>
              <ul>
                {c.links.map((l) => (
                  <li key={l.href + l.label}>
                    <Link href={l.href}>{l.label}{"soon" in l && l.soon && <em className="soon">Soon</em>}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="footer__mid">
          <Link className="logo footer__mark" href="/" aria-label="ChatBrace home">
            <svg aria-hidden="true"><use href="#mark" /></svg>ChatBrace
          </Link>
          <div className="socials">
            {SOCIALS.map((s) => (
              <a key={s.label} href={s.href} aria-label={`ChatBrace on ${s.label}`} rel="noreferrer" target="_blank">
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={s.d} /></svg>
              </a>
            ))}
          </div>
        </div>

        <div className="footer__legal">
          {chrome.legal.map((l) => (
            <Link key={l.href} href={l.href}>{l.label}</Link>
          ))}
          <span>© {new Date().getFullYear()} ChatBrace · EU-hosted</span>
        </div>
      </div>
    </footer>
  );
}
