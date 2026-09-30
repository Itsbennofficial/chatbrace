/**
 * Per-model cache behaviour. Getting this wrong silently halves margin,
 * and it is NOT uniform across providers:
 *
 *   automatic  — OpenAI, Grok, Groq, DeepSeek, Moonshot, Gemini (implicit)
 *   explicit   — Anthropic, Alibaba Qwen, Gemini (explicit)
 *
 * The default model is a Qwen, which means it needs explicit cache_control
 * breakpoints. Swap to an OpenAI model without updating this table and
 * caching silently stops — or starts costing more than it saves.
 *
 * Prices are USD per token and MUST be re-verified at build time against
 * /api/v1/models rather than trusted here. Verified 2026-09-22.
 */
export type CacheStrategy = "automatic" | "explicit" | "none";

export type ModelSpec = {
  id: string;
  cache: CacheStrategy;
  /** Seconds the cache survives. Below this, a warm hit is plausible. */
  cacheTtlSeconds: number;
  pricing: {
    in: number;
    out: number;
    cacheRead: number;
    /** null = no write premium (OpenAI). */
    cacheWrite: number | null;
  };
  contextLength: number;
  /** Provider minimum before anything is cacheable at all. */
  minCacheTokens: number;
};

export const MODELS: Record<string, ModelSpec> = {
  "qwen/qwen3.7-flash": {
    id: "qwen/qwen3.7-flash",
    cache: "explicit",
    cacheTtlSeconds: 300, // 5 minutes — quiet bots will miss constantly
    pricing: { in: 0.00000003, out: 0.00000013, cacheRead: 0.000000006, cacheWrite: 0.000000038 },
    contextLength: 1_000_000,
    minCacheTokens: 1024,
  },
  "openai/gpt-5-nano": {
    id: "openai/gpt-5-nano",
    cache: "automatic",
    cacheTtlSeconds: 1800, // 30 min, and no write premium — better cold
    pricing: { in: 0.00000005, out: 0.0000004, cacheRead: 0.000000005, cacheWrite: null },
    contextLength: 400_000,
    minCacheTokens: 1024,
  },
};

export const FALLBACK_MODEL = "qwen/qwen3.7-flash";

/** Free (":free") models: no charge, and no cache breakpoints to pay for. */
const FREE_SPEC: ModelSpec = {
  ...MODELS[FALLBACK_MODEL]!,
  cache: "none",
  pricing: { in: 0, out: 0, cacheRead: 0, cacheWrite: null },
};

export function specFor(model: string): ModelSpec {
  if (model.endsWith(":free")) return FREE_SPEC;
  return MODELS[model] ?? MODELS[FALLBACK_MODEL]!;
}

/**
 * Should this request carry a cache breakpoint?
 *
 * A cold cache_control costs the 1.27x write premium and returns nothing,
 * so on a low-traffic bot always-on caching is WORSE than none. Gate on
 * whether the same chatbot was called inside the provider's TTL window.
 */
export function shouldCache(
  spec: ModelSpec,
  prefixTokens: number,
  msSinceLastRequest: number | null
): boolean {
  if (spec.cache === "none") return false;
  if (prefixTokens < spec.minCacheTokens) return false;
  // Automatic providers cache whether we ask or not and charge no write
  // premium worth avoiding — nothing to gate.
  if (spec.cache === "automatic") return true;
  if (spec.cache === "explicit" && spec.pricing.cacheWrite === null) return true;
  if (msSinceLastRequest === null) return false;
  // 80% of TTL: leave headroom for clock skew and request latency.
  return msSinceLastRequest < spec.cacheTtlSeconds * 1000 * 0.8;
}

export function computeCost(
  model: string,
  u: { tokensIn: number; tokensOut: number; cachedTokens: number; cacheWriteTokens: number }
): number {
  const p = specFor(model).pricing;
  const freshIn = Math.max(0, u.tokensIn - u.cachedTokens - u.cacheWriteTokens);
  return (
    freshIn * p.in +
    u.cachedTokens * p.cacheRead +
    u.cacheWriteTokens * (p.cacheWrite ?? p.in) +
    u.tokensOut * p.out
  );
}
