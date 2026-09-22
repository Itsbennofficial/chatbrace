/**
 * The margin tests. These guard the two things that silently halve
 * revenue if they regress, so they fail the build rather than warn.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildPrompt } from "../src/lib/llm/prompt.ts";
import { shouldCache, specFor, computeCost } from "../src/lib/llm/models.ts";

const input = {
  botName: "Northwind Supply",
  systemPrompt: "Be brief and accurate.",
  fallbackMessage: "I don't have that in my notes.",
  sources: [
    { id: "b", title: "Shipping", content: "Free over EUR 60." },
    { id: "a", title: "Returns", content: "Thirty days from delivery." },
  ],
  history: [],
  message: "Do you ship to Germany?",
};

test("prefix is byte-stable across builds", () => {
  const a = buildPrompt(input);
  const b = buildPrompt({ ...input, message: "Totally different question" });
  assert.equal(a.prefixHash, b.prefixHash,
    "prefix changed when only the volatile message changed — cache is dead");
});

test("source order does not affect the prefix", () => {
  const a = buildPrompt(input);
  const b = buildPrompt({ ...input, sources: [...input.sources].reverse() });
  assert.equal(a.prefixHash, b.prefixHash,
    "source ordering is not deterministic — cache misses on every reorder");
});

test("history never leaks into the prefix", () => {
  const a = buildPrompt(input);
  const b = buildPrompt({
    ...input,
    history: [{ role: "user", content: "earlier" }, { role: "assistant", content: "reply" }],
  });
  assert.equal(a.prefixHash, b.prefixHash, "history contaminated the cached prefix");
});

test("cold cache is not paid for on an explicit provider", () => {
  const qwen = specFor("qwen/qwen3.7-flash");
  assert.equal(qwen.cache, "explicit", "default model must use explicit breakpoints");
  assert.equal(shouldCache(qwen, 8000, null), false,
    "would pay the 1.27x write premium with no chance of a read");
  assert.equal(shouldCache(qwen, 8000, 60_000), true, "warm cache should be used");
  assert.equal(shouldCache(qwen, 8000, 290_000), false, "past TTL — treat as cold");
});

test("a cold cache_control genuinely costs more than none", () => {
  const cold = computeCost("qwen/qwen3.7-flash",
    { tokensIn: 38525, tokensOut: 150, cachedTokens: 0, cacheWriteTokens: 37800 });
  const uncached = computeCost("qwen/qwen3.7-flash",
    { tokensIn: 38525, tokensOut: 150, cachedTokens: 0, cacheWriteTokens: 0 });
  assert.ok(cold > uncached, "premise of the adaptive gate is wrong");
});

test("Pro at full quota stays profitable in the worst case", () => {
  const perMsg = computeCost("qwen/qwen3.7-flash",
    { tokensIn: 38525, tokensOut: 150, cachedTokens: 0, cacheWriteTokens: 0 });
  const monthly = perMsg * 20000;
  const net = 79 * (1 - 0.038);              // Paystack international card
  const margin = (net - monthly) / net;
  assert.ok(margin > 0.6, `worst-case Pro margin fell to ${(margin * 100).toFixed(1)}%`);
});
