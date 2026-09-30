/**
 * On the VPS, /etc/chatbrace.env is written by deploy/vps/install.sh with
 * unset keys left EMPTY (a placeholder like CHANGE_ME is truthy and fails at
 * the provider instead). `process.env.X ?? "default"` does not fall through
 * on "" — an empty DEFAULT_MODEL sent every chat with model "", and an empty
 * MAIL_PLATFORM_DOMAIN made the bounce domain "bounce.". Empty means unset:
 * fall back with ||.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* files(p);
    else if (/\.(ts|tsx|mjs)$/.test(name)) yield p;
  }
}

test("no env fallback with ?? unless the fallback is itself empty", () => {
  const offenders = [];
  for (const root of ["src", "worker"]) {
    for (const f of files(root)) {
      readFileSync(f, "utf8").split("\n").forEach((line, i) => {
        if (/process\.env\.[A-Z0-9_]+\s*\?\?(?!\s*"")/.test(line)) offenders.push(`${f}:${i + 1}: ${line.trim()}`);
      });
    }
  }
  assert.deepEqual(offenders, [], "use || so an empty value falls back:\n" + offenders.join("\n"));
});
