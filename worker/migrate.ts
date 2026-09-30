/**
 * Apply committed migrations in production — `generate + migrate`, never
 * `push`. Uses drizzle-orm's own migrator so the VPS needs no drizzle-kit.
 * Run by the deploy script BEFORE the new app starts, so new code never
 * meets an old schema.
 */
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}

// Server NOTICEs ("schema already exists, skipping") are expected on every
// re-run and would bury the one line that matters in a deploy log.
const sql = postgres(url, { max: 1, onnotice: () => {} });
try {
  await migrate(drizzle(sql), { migrationsFolder: process.argv[2] ?? "./drizzle" });
  console.log("migrations applied");
} catch (err) {
  console.error("migration failed:", err);
  process.exitCode = 1;
} finally {
  await sql.end();
}
