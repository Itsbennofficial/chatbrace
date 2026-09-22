/** Single source of truth for site chrome, shared by the React nav/footer
 *  and mirrored into the static homepage by deploy/sync_chrome.py. */

export type DropItem = { href: string; icon: string; title: string; blurb: string };

export const NAV_GROUPS: { label: string; href: string; items: DropItem[] }[] = [
  {
    label: "Products", href: "/product",
    items: [
      { href: "/product/knowledge", icon: "mark", title: "ChatBrace Knowledge",
        blurb: "Paste your docs and policies; answers come straight from them" },
      { href: "/chatbox-designs", icon: "arrow-ur", title: "ChatBrace Designs",
        blurb: "Twenty-four chatbox designs, free on every plan" },
      { href: "/product/analytics", icon: "plus", title: "ChatBrace Insights",
        blurb: "Every unanswered question, ranked by how often it is asked" },
    ],
  },
  {
    label: "Solutions", href: "/solutions",
    items: [
      { href: "/solutions/ecommerce", icon: "arrow-r", title: "Ecommerce",
        blurb: "Shipping, returns and sizing, answered before the ticket" },
      { href: "/solutions/saas", icon: "arrow-r", title: "SaaS & apps",
        blurb: "Deflect the repeat questions your docs already answer" },
      { href: "/solutions/docs", icon: "arrow-r", title: "Docs & help centres",
        blurb: "A search box that answers instead of listing links" },
    ],
  },
  {
    label: "Resources", href: "/docs",
    items: [
      { href: "/docs/install", icon: "arrow-r", title: "Documentation",
        blurb: "Install, knowledge, data and privacy" },
      { href: "/blog", icon: "arrow-r", title: "Blog",
        blurb: "Engineering notes and product decisions" },
      { href: "/changelog", icon: "arrow-r", title: "Changelog",
        blurb: "What shipped, changed and got removed" },
    ],
  },
];

export const FOOTER_COLS: { title: string; links: { href: string; label: string }[] }[] = [
  { title: "Product", links: [
    { href: "/product", label: "Overview" },
    { href: "/product/knowledge", label: "Knowledge" },
    { href: "/product/widget", label: "Widget" },
    { href: "/product/analytics", label: "Insights" },
    { href: "/pricing", label: "Pricing" },
  ]},
  { title: "Solutions", links: [
    { href: "/solutions", label: "All solutions" },
    { href: "/solutions/ecommerce", label: "Ecommerce" },
    { href: "/solutions/saas", label: "SaaS & apps" },
    { href: "/solutions/docs", label: "Docs & help centres" },
    { href: "/chatbox-designs", label: "Design gallery" },
  ]},
  { title: "Resources", links: [
    { href: "/docs", label: "Documentation" },
    { href: "/docs/install", label: "Install guide" },
    { href: "/blog", label: "Blog" },
    { href: "/changelog", label: "Changelog" },
    { href: "/status", label: "Status" },
  ]},
  { title: "Company", links: [
    { href: "/about", label: "About" },
    { href: "/customers", label: "Customers" },
    { href: "/contact", label: "Talk to us" },
    { href: "/legal/dpa", label: "DPA" },
    { href: "/legal/licence", label: "Design licence" },
  ]},
];

export const SOCIALS = [
  { label: "X", href: "https://x.com", d: "M17.8 3h3.1l-6.8 7.8L22 21h-6.2l-4.9-6.4L5.3 21H2.2l7.3-8.3L2 3h6.4l4.4 5.8L17.8 3Zm-1.1 16.2h1.7L7.4 4.7H5.6l11.1 14.5Z" },
  { label: "LinkedIn", href: "https://linkedin.com", d: "M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM3 9.75h4v11H3v-11Zm6.5 0h3.8v1.5h.1c.53-1 1.83-2.05 3.77-2.05 4.03 0 4.78 2.65 4.78 6.1v5.45h-4v-4.83c0-1.15-.02-2.63-1.6-2.63-1.6 0-1.85 1.25-1.85 2.55v4.9h-4v-11Z" },
  { label: "GitHub", href: "https://github.com", d: "M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.9 1.53 2.34 1.09 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.56-1.11-4.56-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.64 0 0 .84-.27 2.75 1.02a9.6 9.6 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.37.2 2.39.1 2.64.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.85v2.74c0 .27.18.58.69.48A10 10 0 0 0 12 2Z" },
];
