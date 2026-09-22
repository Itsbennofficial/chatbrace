import assert from "node:assert/strict";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { readFileSync, existsSync } from "node:fs";

test("widget stays under 15kb gzipped", () => {
  assert.ok(existsSync("public/widget.js"), "run `npm run build:widget` first");
  const gz = gzipSync(readFileSync("public/widget.js"), { level: 9 }).length;
  assert.ok(gz <= 15 * 1024,
    `widget is ${(gz / 1024).toFixed(2)}kb gzipped, over the 15kb budget`);
});
