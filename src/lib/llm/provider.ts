/**
 * The seam. Everything above this file talks in these types, so swapping
 * OpenRouter for a direct Anthropic/Google/OpenAI implementation is one
 * new file — which matters because OpenRouter's DPA is enterprise-tier
 * only, and you cannot offer your customers a DPA without one upstream.
 */

export type ChatRole = "system" | "user" | "assistant";

export type PromptPart = {
  text: string;
  /** Mark the end of the byte-stable prefix. Only the provider decides
   *  whether this becomes a cache_control breakpoint. */
  cacheable?: boolean;
};

export type CompletionRequest = {
  model: string;
  /** Byte-identical across calls for a given chatbot. */
  prefix: PromptPart[];
  /** History + current message. Varies every call. */
  volatile: { role: ChatRole; content: string }[];
  maxTokens?: number;
  temperature?: number;
  /** Caller's judgement on whether the cache is likely warm.
   *  False means do not pay the 1.27x write premium. */
  cacheLikelyWarm?: boolean;
  signal?: AbortSignal;
};

export type Usage = {
  tokensIn: number;
  tokensOut: number;
  cachedTokens: number;
  cacheWriteTokens: number;
  costUsd: number;
};

export type CompletionResult = {
  text: string;
  usage: Usage;
  model: string;
  latencyMs: number;
};

export interface ModelProvider {
  readonly id: string;
  complete(req: CompletionRequest): Promise<CompletionResult>;
  stream(req: CompletionRequest): AsyncIterable<
    { type: "delta"; text: string } | { type: "done"; result: CompletionResult }
  >;
  countTokens(text: string): number;
  costOf(model: string, usage: Omit<Usage, "costUsd">): number;
}

/**
 * Rough but stable: ~4 chars per token for English prose. Only used for
 * budgeting and pre-flight caps — billing always uses the provider's
 * reported usage, never this.
 */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}
