import type { MetadataRoute } from "next";
import { themes } from "@/lib/themes";
import { site } from "@/lib/site";
import staticPages from "@/lib/static-pages.json";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  const staticRoutes = [
    { path: "", priority: 1.0, freq: "weekly" as const },
    { path: "/chatbox-designs", priority: 0.9, freq: "weekly" as const },
    { path: "/pricing", priority: 0.9, freq: "monthly" as const },
    { path: "/product", priority: 0.8, freq: "monthly" as const },
    { path: "/docs", priority: 0.7, freq: "weekly" as const },
    { path: "/contact", priority: 0.6, freq: "yearly" as const },
    { path: "/legal/privacy", priority: 0.3, freq: "yearly" as const },
    { path: "/legal/terms", priority: 0.3, freq: "yearly" as const },
    { path: "/legal/dpa", priority: 0.3, freq: "yearly" as const },
    { path: "/legal/sub-processors", priority: 0.3, freq: "monthly" as const },
  ];

  return [
    ...staticRoutes.map((r) => ({
      url: `${site.url}${r.path}`,
      lastModified: now,
      changeFrequency: r.freq,
      priority: r.priority,
    })),
    // The static marketing pages, from the same list the router uses.
    ...staticPages
      .filter((p) => p !== "/" && !staticRoutes.some((r) => r.path === p))
      .map((p) => ({
        url: `${site.url}${p}`,
        lastModified: now,
        changeFrequency: "monthly" as const,
        priority: p.startsWith("/product") || p.startsWith("/solutions") ? 0.7 : 0.5,
      })),
    // Generated from the registry, so a new design is in the sitemap
    // the moment it is in the code. No list to remember to update.
    ...themes.map((t) => ({
      url: `${site.url}/chatbox-designs/${t.slug}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
  ];
}
