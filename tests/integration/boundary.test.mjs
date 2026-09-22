import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const BASE = process.env.TEST_BASE_URL ?? "http://localhost:3000";

/** Every route.ts under src/app/api/app, as a request path. */
function appRoutes(dir = "src/app/api/app", prefix = "/api/app") {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      // [id] -> a syntactically valid uuid that belongs to nobody.
      const seg = entry.startsWith("[")
        ? "00000000-0000-0000-0000-000000000000"
        : entry;
      out.push(...appRoutes(full, `${prefix}/${seg}`));
    } else if (entry === "route.ts") {
      out.push(prefix);
    }
  }
  return out;
}

describe("the auth boundary, guarded in both directions", () => {
  const routes = appRoutes();

  test("there is at least one /api/app route to guard", () => {
    assert.ok(routes.length >= 8, `found only ${routes.length}`);
  });

  for (const path of routes) {
    for (const method of ["GET", "POST", "PATCH", "DELETE"]) {
      test(`${method} ${path} without a session is refused`, async () => {
        const res = await fetch(BASE + path, {
          method,
          headers: { "Content-Type": "application/json" },
          ...(method === "GET" ? {} : { body: "{}" }),
        });
        // 405 is fine — the route simply does not implement that verb.
        // 200 is not: it means a handler skipped requireSession().
        assert.ok(
          res.status === 401 || res.status === 405,
          `${method} ${path} returned ${res.status}, expected 401 or 405`
        );
      });
    }
  }

  test("POST /api/widget/chat works WITHOUT a session", async () => {
    // This breaking is worse than the other direction: anonymous visitors
    // on customers' sites have no account and never will, so a 401 here
    // silently kills the product on someone else's website.
    const res = await fetch(`${BASE}/api/widget/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ widgetKey: "definitely-not-a-key", message: "hello" }),
    });
    assert.notEqual(res.status, 401, "widget endpoint must never require a session");
    assert.equal(res.status, 404, "an unknown key should read as unknown, not unauthorised");
  });
});
