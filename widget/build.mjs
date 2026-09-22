import { build } from "esbuild";
import { gzipSync, brotliCompressSync } from "node:zlib";
import { readFileSync, mkdirSync } from "node:fs";

const BUDGET_KB = 15;               // non-negotiable: this loads on customers' sites
const OUT = "public/widget.js";

mkdirSync("public", { recursive: true });

await build({
  entryPoints: ["widget/src/widget.ts"],
  bundle: true,
  minify: true,
  format: "iife",
  target: ["es2020", "safari14"],
  outfile: OUT,
  legalComments: "none",
});

const raw = readFileSync(OUT);
const gz = gzipSync(raw, { level: 9 }).length;
const br = brotliCompressSync(raw).length;
const kb = (n) => (n / 1024).toFixed(2) + " kb";

console.log(`  raw      ${kb(raw.length)}`);
console.log(`  gzip     ${kb(gz)}   (budget ${BUDGET_KB} kb)`);
console.log(`  brotli   ${kb(br)}`);

if (gz > BUDGET_KB * 1024) {
  console.error(`\n  FAIL: widget is ${kb(gz)} gzipped, over the ${BUDGET_KB} kb budget.`);
  process.exit(1);
}
console.log(`\n  OK: ${((gz / (BUDGET_KB * 1024)) * 100).toFixed(0)}% of budget used.`);
