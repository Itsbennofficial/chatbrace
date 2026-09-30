import { sql } from "@/db";
import { pingRedis } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

/**
 * For uptime monitoring. Says whether the app can serve, and nothing else —
 * no versions, hostnames or error text for a stranger to read.
 *
 * 503 only when Postgres is down: without it nothing works. Redis down is
 * reported but not fatal — rate limiting falls back to memory.
 */
export async function GET() {
  const started = Date.now();
  let db = false;
  try {
    await Promise.race([
      sql`select 1`,
      new Promise((_, no) => setTimeout(() => no(new Error("timeout")), 2000)),
    ]);
    db = true;
  } catch {
    db = false;
  }
  const redis = await pingRedis();
  return Response.json(
    { ok: db, db, redis, ms: Date.now() - started },
    { status: db ? 200 : 503, headers: { "Cache-Control": "no-store" } }
  );
}
