import type {
  ModelProvider, CompletionRequest, CompletionResult, Usage,
} from "./provider";
import { estimateTokens } from "./provider";
import { specFor, shouldCache, computeCost, FALLBACK_MODEL } from "./models";

/**
 * Overridable so the chat path can be exercised against a stub — and, more
 * usefully, so a direct provider or a local model can be pointed at without
 * a code change. The default is unchanged.
 */
const ENDPOINT =
  process.env.OPENROUTER_BASE_URL
    ? `${process.env.OPENROUTER_BASE_URL.replace(/\/+$/, "")}/chat/completions`
    : "https://openrouter.ai/api/v1/chat/completions";

/**
 * The only module that touches OPENROUTER_API_KEY. Upstream errors are
 * sanitised here so provider detail never reaches a widget response.
 */
export class OpenRouterProvider implements ModelProvider {
  readonly id = "openrouter";
  #key: string;

  constructor(key = process.env.OPENROUTER_API_KEY ?? "") {
    if (!key) throw new Error("OPENROUTER_API_KEY is not set");
    this.#key = key;
  }

  countTokens(text: string) {
    return estimateTokens(text);
  }

  costOf(model: string, usage: Omit<Usage, "costUsd">) {
    return computeCost(model, usage);
  }

  #body(req: CompletionRequest, stream: boolean) {
    const spec = specFor(req.model);
    const prefixTokens = estimateTokens(req.prefix.map((p) => p.text).join("\n\n"));
    const cache = shouldCache(spec, prefixTokens, req.cacheLikelyWarm ? 0 : null);

    // Explicit providers (Anthropic, Qwen) need a breakpoint on the last
    // cacheable block. Automatic providers ignore it entirely.
    const systemContent = req.prefix.map((part, i) => {
      const isLastCacheable =
        part.cacheable && !req.prefix.slice(i + 1).some((p) => p.cacheable);
      return {
        type: "text" as const,
        text: part.text,
        ...(cache && spec.cache === "explicit" && isLastCacheable
          ? { cache_control: { type: "ephemeral" as const } }
          : {}),
      };
    });

    return {
      model: req.model,
      messages: [
        { role: "system", content: systemContent },
        ...req.volatile,
      ],
      max_tokens: req.maxTokens ?? 400,
      temperature: req.temperature ?? 0.2,
      stream,
      usage: { include: true },
      // The privacy policy promises: "We do not permit providers to train
      // models on your data." OpenRouter's default is "allow" — providers that
      // may store inputs and train on them. "deny" is what makes the promise
      // true. It is deliberately not configurable.
      //
      // If a model has no qualifying host, OpenRouter refuses the request and
      // the chat route falls back gracefully (quota refunded). The fix then is
      // a different default model, never loosening this line.
      //
      // Not `zdr: true`: that is a hard restriction, and the policy only
      // commits to zero-retention endpoints "where a provider offers" one.
      provider: { data_collection: "deny" },
    };
  }

  #usage(raw: unknown, model: string, fallbackIn: number, fallbackOut: number): Usage {
    const u = (raw ?? {}) as Record<string, number | Record<string, number> | undefined>;
    const details = (u.prompt_tokens_details ?? {}) as Record<string, number>;
    const tokensIn = (u.prompt_tokens as number) ?? fallbackIn;
    const tokensOut = (u.completion_tokens as number) ?? fallbackOut;
    const cachedTokens = details.cached_tokens ?? 0;
    const cacheWriteTokens = details.cache_write_tokens ?? 0;
    // What OpenRouter actually charged, when it says. Our price table is only
    // a fallback: it can't know every model (a free model would otherwise be
    // billed at the default model's rates) and prices move.
    const reported = typeof u.cost === "number" && Number.isFinite(u.cost) ? u.cost : null;
    return {
      tokensIn, tokensOut, cachedTokens, cacheWriteTokens,
      costUsd: reported ?? computeCost(model, { tokensIn, tokensOut, cachedTokens, cacheWriteTokens }),
    };
  }

  async #call(req: CompletionRequest, stream: boolean) {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.#key}`,
        "Content-Type": "application/json",
        "HTTP-Referer": process.env.NEXT_PUBLIC_SITE_URL || "https://chatbrace.com",
        "X-Title": "ChatBrace",
      },
      body: JSON.stringify(this.#body(req, stream)),
      signal: req.signal,
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      // Logged in full, never returned to the caller.
      console.error("[openrouter] upstream error", res.status, detail.slice(0, 500));
      throw new UpstreamError(res.status);
    }
    return res;
  }

  async complete(req: CompletionRequest): Promise<CompletionResult> {
    const started = Date.now();
    const res = await this.#call(req, false);
    const json = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
      usage?: unknown;
      model?: string;
    };

    const text = json.choices?.[0]?.message?.content ?? "";
    const model = json.model ?? req.model ?? FALLBACK_MODEL;

    return {
      text,
      model,
      latencyMs: Date.now() - started,
      usage: this.#usage(
        json.usage, model,
        estimateTokens(req.prefix.map((p) => p.text).join("")),
        estimateTokens(text)
      ),
    };
  }

  async *stream(req: CompletionRequest) {
    const started = Date.now();
    const res = await this.#call(req, true);
    const reader = res.body?.getReader();
    if (!reader) throw new UpstreamError(502);

    const decoder = new TextDecoder();
    let buffer = "";
    let text = "";
    let usage: unknown = null;
    let model = req.model;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        const payload = line.slice(6).trim();
        if (payload === "[DONE]") continue;
        try {
          const chunk = JSON.parse(payload);
          const delta = chunk.choices?.[0]?.delta?.content;
          if (delta) {
            text += delta;
            yield { type: "delta" as const, text: delta };
          }
          if (chunk.usage) usage = chunk.usage;
          if (chunk.model) model = chunk.model;
        } catch {
          // Partial frame — it will complete on the next read.
        }
      }
    }

    yield {
      type: "done" as const,
      result: {
        text,
        model,
        latencyMs: Date.now() - started,
        usage: this.#usage(
          usage, model,
          estimateTokens(req.prefix.map((p) => p.text).join("")),
          estimateTokens(text)
        ),
      },
    };
  }
}

export class UpstreamError extends Error {
  constructor(public status: number) {
    super(`Upstream returned ${status}`);
    this.name = "UpstreamError";
  }
}

let cached: ModelProvider | null = null;
export function getProvider(): ModelProvider {
  if (!cached) cached = new OpenRouterProvider();
  return cached;
}
