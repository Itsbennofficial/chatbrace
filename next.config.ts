import type { NextConfig } from "next";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * The static pages served from public/site, in ONE list shared with the
 * sitemap — so a page can't be routed but missing from search, or listed in
 * search but 404ing. Generated pages come from deploy/build_pages.py.
 */
const STATIC_PAGES: string[] = JSON.parse(
  readFileSync(join(__dirname, "src/lib/static-pages.json"), "utf8")
);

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
      beforeFiles: STATIC_PAGES.map((path) => ({
        source: path,
        destination: path === "/" ? "/site/index.html" : `/site${path}.html`,
      })),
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
