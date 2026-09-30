import { sql } from "@/db";

/**
 * Run `fn` only if no other process holds the lock for `name`.
 *
 * Session-level advisory locks belong to a CONNECTION, so the lock and the
 * unlock must happen on the same one — with a pool, "unlock" would land on a
 * different session and silently do nothing, leaving the job locked until a
 * restart. Hence a reserved connection held for the job's duration.
 *
 * This is what stops two workers from charging the same card twice.
 */
export async function withJobLock<T>(name: string, fn: () => Promise<T>): Promise<T | "locked"> {
  const conn = await sql.reserve();
  try {
    const [row] = await conn<{ ok: boolean }[]>`select pg_try_advisory_lock(hashtext(${name})) as ok`;
    if (!row?.ok) return "locked";
    try {
      return await fn();
    } finally {
      await conn`select pg_advisory_unlock(hashtext(${name}))`;
    }
  } finally {
    conn.release();
  }
}
