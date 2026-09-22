import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Same image runs locally and on the VPS; deploy becomes "run it elsewhere".
  output: "standalone",
  // Pin the workspace root — a stray package-lock.json in $HOME otherwise
  // makes Turbopack infer the wrong root and warn on every build.
  turbopack: { root: __dirname },
  poweredByHeader: false,
  reactStrictMode: true,
};

export default nextConfig;
