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
    // beforeFiles: the rewrite must win over app/page.tsx, which is
    // otherwise matched first and would serve the old React homepage.
    return {
      beforeFiles: [{ source: "/", destination: "/site/index.html" }],
      afterFiles: [],
      fallback: [],
    };
  },
  reactStrictMode: true,
};

export default nextConfig;
