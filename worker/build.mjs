import { build } from "esbuild";

/**
 * One self-contained ESM file per entry. The tsconfig "@/*" path alias is
 * honoured by esbuild directly. Nothing is left external: production gets
 * the bundle and node, no node_modules to keep in step.
 */
const shared = {
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  sourcemap: true,
  legalComments: "none",
  // Some CommonJS dependencies call require() at runtime; ESM has no
  // require, so give the bundle one.
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  logLevel: "warning",
};

await build({ ...shared, entryPoints: ["worker/index.ts"], outfile: "dist/worker.mjs" });
await build({ ...shared, entryPoints: ["worker/migrate.ts"], outfile: "dist/migrate.mjs" });
await build({ ...shared, entryPoints: ["worker/mail-events.ts"], outfile: "dist/mail-events.mjs" });
await build({ ...shared, entryPoints: ["worker/mail-system-domain.ts"], outfile: "dist/mail-system-domain.mjs" });
await build({ ...shared, entryPoints: ["worker/site-bot.ts"], outfile: "dist/site-bot.mjs" });
console.log("worker, migrate, mail-events, mail-system-domain and site-bot bundled");
