import type { Metadata, Viewport } from "next";
import { RevealProvider } from "@/components/motion/reveal-provider";
import { SmoothScroll } from "@/components/motion/smooth-scroll";
import { site } from "@/lib/site";
import { Sprite } from "@/components/chrome/sprite";
import "./globals.css";

export const metadata: Metadata = {
  // Absent metadataBase is the single most common Next.js SEO defect:
  // every relative OG/canonical URL silently resolves to localhost.
  metadataBase: new URL(site.url),
  title: {
    default: `${site.name} — ${site.tagline}`,
    template: `%s — ${site.name}`,
  },
  description: site.description,
  applicationName: site.name,
  openGraph: {
    type: "website",
    siteName: site.name,
    title: `${site.name} — ${site.tagline}`,
    description: site.description,
    url: site.url,
  },
  twitter: {
    card: "summary_large_image",
    title: `${site.name} — ${site.tagline}`,
    description: site.description,
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#050506",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
    >
      <head>
        <link rel="stylesheet" href="/site/assets/css/style.css" />
        <link rel="stylesheet" href="/site/assets/css/pages.css" />
      </head>
      <body>
        <Sprite />
        <SmoothScroll />
        <RevealProvider />
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-md focus:bg-signal focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-[#1a0f00]"
        >
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
