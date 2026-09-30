import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Same image runs locally and on the VPS; deploy becomes "run it elsewhere".
  output: "standalone",
  // Pin the workspace root — a stray package-lock.json in $HOME otherwise
  // makes Turbopack infer the wrong root and warn on every build.
  turbopack: { root: __dirname },
  poweredByHeader: false,
  // The marketing homepage is the static template in public/site.
  // Everything else (gallery, pricing, docs, legal, API) stays on the
  // App Router, so there is still one deployable app.
  async rewrites() {
    // beforeFiles: these must win over the App Router, which would
    // otherwise 404 (or serve a superseded React page) first.
    return {
      // /login and /signup are deliberately absent: they are React routes
      // now. A rewrite here would win over the App Router and serve the
      // old static form instead.
      beforeFiles: [
        { source: "/", destination: "/site/index.html" },
        { source: "/about", destination: "/site/about.html" },
        { source: "/blog/ai-disclosure", destination: "/site/blog/ai-disclosure.html" },
        { source: "/blog/cold-cache", destination: "/site/blog/cold-cache.html" },
        { source: "/blog/designs-free", destination: "/site/blog/designs-free.html" },
        { source: "/blog/knowledge-cap", destination: "/site/blog/knowledge-cap.html" },
        { source: "/blog/refusal-rate", destination: "/site/blog/refusal-rate.html" },
        { source: "/blog/widget-budget", destination: "/site/blog/widget-budget.html" },
        { source: "/blog", destination: "/site/blog.html" },
        { source: "/changelog", destination: "/site/changelog.html" },
        { source: "/customers", destination: "/site/customers.html" },
        { source: "/docs/analytics", destination: "/site/docs/analytics.html" },
        { source: "/docs/install", destination: "/site/docs/install.html" },
        { source: "/docs/knowledge", destination: "/site/docs/knowledge.html" },
        { source: "/product/analytics", destination: "/site/product/analytics.html" },
        { source: "/product/knowledge", destination: "/site/product/knowledge.html" },
        { source: "/product/widget", destination: "/site/product/widget.html" },
        { source: "/solutions/docs", destination: "/site/solutions/docs.html" },
        { source: "/solutions/ecommerce", destination: "/site/solutions/ecommerce.html" },
        { source: "/solutions/saas", destination: "/site/solutions/saas.html" },
        { source: "/solutions", destination: "/site/solutions.html" },
        { source: "/status", destination: "/site/status.html" },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  reactStrictMode: true,

  /**
   * Safe on every route. A full script CSP is deliberately NOT here: the
   * static template runs inline scripts and a wrong policy fails silently in
   * the visitor's browser. frame-ancestors covers the clickjacking half now.
   * None of this touches the embed — widget.js is loaded as a <script> on
   * customers' pages, which framing rules do not govern.
   */
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), interest-cohort=()" },
          // Browsers ignore this over plain http, so localhost is unaffected.
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
        ],
      },
    ];
  },
};

export default nextConfig;
