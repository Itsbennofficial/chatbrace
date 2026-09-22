import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

describe("no middleware.ts anywhere", () => {
  test("a stray middleware.ts would be silently ignored at build time", () => {
    // Next 16 replaced it with proxy.ts and drops it without a warning,
    // taking whatever logic it held with it. Auth lives in route handlers.
    const hits = [];
    (function walk(dir) {
      for (const entry of readdirSync(dir)) {
        if (entry === "node_modules" || entry === ".next" || entry === ".git") continue;
        const full = join(dir, entry);
        if (statSync(full).isDirectory()) walk(full);
        else if (entry === "middleware.ts" || entry === "middleware.js") hits.push(full);
      }
    })(".");
    assert.deepEqual(hits, []);
  });
});
