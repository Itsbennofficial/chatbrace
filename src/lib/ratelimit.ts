import Redis from "ioredis";

/**
 * Fixed-window counter. Redis when REDIS_URL is set, in-process otherwise
 * so local dev and CI need no container. The in-process fallback is NOT
 * safe across multiple instances — production must set REDIS_URL.
 */
let redis: Redis | null = null;
let redisDown = false;

function client(): Redis | null {
  if (redisDown || !process.env.REDIS_URL) return null;
  if (!redis) {
    redis = new Redis(process.env.REDIS_URL, {
      maxRetriesPerRequest: 1,
      lazyConnect: true,
      retryStrategy: () => null,
    });
    redis.on("error", () => {
      redisDown = true;
    });
  }
  return redis;
}

/** true = reachable, false = configured but down, null = not configured (in-memory mode). */
export async function pingRedis(): Promise<boolean | null> {
  if (!process.env.REDIS_URL) return null;
  const r = client();
  if (!r) return false;
  try {
    return (await Promise.race([
      r.ping(),
      new Promise((_, no) => setTimeout(() => no(new Error("timeout")), 1500)),
    ])) === "PONG";
  } catch {
    return false;
  }
}

/** For graceful shutdown (the worker) and for tests, which otherwise hang on the open socket. */
export async function closeRedis() {
  if (redis) {
    await redis.quit().catch(() => redis?.disconnect());
    redis = null;
  }
}

const memory = new Map<string, { count: number; resetAt: number }>();

export type RateResult = { ok: boolean; remaining: number; resetAt: number };

export async function rateLimit(
  key: string,
  limit: number,
  windowSeconds: number
): Promise<RateResult> {
  const now = Date.now();
  const resetAt = now + windowSeconds * 1000;
  const r = client();

  if (r) {
    try {
      const k = `rl:${key}`;
      const count = await r.incr(k);
      if (count === 1) await r.expire(k, windowSeconds);
      const ttl = await r.ttl(k);
      return {
        ok: count <= limit,
        remaining: Math.max(0, limit - count),
        resetAt: now + Math.max(0, ttl) * 1000,
      };
    } catch {
      redisDown = true; // fall through to memory
    }
  }

  const hit = memory.get(key);
  if (!hit || hit.resetAt < now) {
    memory.set(key, { count: 1, resetAt });
    if (memory.size > 10_000) {
      for (const [k, v] of memory) if (v.resetAt < now) memory.delete(k);
    }
    return { ok: true, remaining: limit - 1, resetAt };
  }
  hit.count += 1;
  return {
    ok: hit.count <= limit,
    remaining: Math.max(0, limit - hit.count),
    resetAt: hit.resetAt,
  };
}

/**
 * Last-seen timestamp per key, used to decide whether a prompt cache is
 * likely warm. Same tolerant client as the limiter: no Redis means an
 * in-process map, which is wrong across instances but only ever costs
 * money, never correctness.
 */
export async function touchAndGetLast(key: string, ttlSeconds: number): Promise<number | null> {
  const now = Date.now();
  const r = client();
  if (r) {
    try {
      const k = `seen:${key}`;
      const prev = await r.get(k);
      await r.set(k, String(now), "EX", ttlSeconds);
      return prev ? Number(prev) : null;
    } catch {
      redisDown = true;
    }
  }
  const prev = seen.get(key);
  seen.set(key, now);
  if (seen.size > 10_000) {
    for (const [k, v] of seen) if (now - v > ttlSeconds * 1000) seen.delete(k);
  }
  return prev ?? null;
}

const seen = new Map<string, number>();

/** Never store a raw IP — pseudonymise it. */
export function hashIp(ip: string): string {
  let h = 5381;
  const salted = `${ip}:${process.env.IP_HASH_SALT || "chatbrace-dev"}`;
  for (let i = 0; i < salted.length; i++) h = ((h << 5) + h + salted.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]!.trim();
  return req.headers.get("x-real-ip") ?? "0.0.0.0";
}
