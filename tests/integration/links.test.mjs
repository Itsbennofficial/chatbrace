import { test } from "node:test";
import assert from "node:assert/strict";

const BASE = process.env.TEST_BASE_URL ?? "http://localhost:3000";

/**
 * Crawl every internal link reachable from the homepage and fail on any
 * 4xx/5xx. Static pages and React pages share one nav, so a link that works
 * on one half and 404s on the other is exactly what this catches.
 */
test("no broken internal links anywhere reachable from /", async () => {
  const seen = new Set(["/"]);
  const queue = ["/"];
  const broken = [];

  while (queue.length) {
    const path = queue.shift();
    const res = await fetch(BASE + path, { redirect: "manual" });
    if (res.status >= 400) { broken.push(`${res.status} ${path}`); continue; }
    if (!(res.headers.get("content-type") ?? "").includes("text/html")) continue;
    const html = await res.text();
    for (const m of html.matchAll(/href="(\/[^"#?]*)"/g)) {
      const href = m[1].replace(/\/$/, "") || "/";
      if (href.startsWith("/site/") || href.startsWith("/api/") || href.startsWith("/_next/")) continue;
      if (!seen.has(href)) { seen.add(href); queue.push(href); }
    }
  }

  assert.ok(seen.size > 40, `only ${seen.size} pages found — the crawl itself is broken`);
  assert.deepEqual(broken, [], `broken links:\n${broken.join("\n")}`);
});
