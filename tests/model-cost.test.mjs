/**
 * What an answer cost. OpenRouter's reported figure wins over our price
 * table: the table can't know every model (a free model would otherwise be
 * recorded at the default model's rates, and admin margins would lie), and
 * prices move.
 */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { after, before, test } from "node:test";

let server;
let nextUsage;
let lastBody;

before(async () => {
  server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      lastBody = JSON.parse(raw);
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ model: lastBody.model, choices: [{ message: { content: "ok" } }], usage: nextUsage }));
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  // Read by the adapter at import time, so set before importing it.
  process.env.OPENROUTER_BASE_URL = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const request = (model) => ({
  model,
  prefix: [{ text: "You answer from the reference only.", cacheable: true }],
  volatile: [{ role: "user", content: "hello" }],
});

async function provider() {
  const { OpenRouterProvider } = await import("../src/lib/llm/openrouter.ts");
  return new OpenRouterProvider("test-key");
}

test("OpenRouter's reported cost is what gets recorded", async () => {
  nextUsage = { prompt_tokens: 1000, completion_tokens: 200, cost: 0.0123 };
  const r = await (await provider()).complete(request("qwen/qwen3.7-flash"));
  assert.equal(r.usage.costUsd, 0.0123);
});

test("without a reported cost, the price table is the fallback", async () => {
  nextUsage = { prompt_tokens: 1000, completion_tokens: 200 };
  const { computeCost } = await import("../src/lib/llm/models.ts");
  const r = await (await provider()).complete(request("qwen/qwen3.7-flash"));
  assert.ok(r.usage.costUsd > 0);
  assert.equal(r.usage.costUsd, computeCost("qwen/qwen3.7-flash", {
    tokensIn: 1000, tokensOut: 200, cachedTokens: 0, cacheWriteTokens: 0,
  }));
});

test("a free model costs nothing and sends no cache breakpoints", async () => {
  nextUsage = { prompt_tokens: 1000, completion_tokens: 200 };
  const r = await (await provider()).complete(request("inclusionai/ling-3.0-flash-sante:free"));
  assert.equal(r.usage.costUsd, 0);
  assert.ok(!JSON.stringify(lastBody.messages).includes("cache_control"));
  // The privacy promise holds on every model, free ones included.
  assert.equal(lastBody.provider.data_collection, "deny");
});
