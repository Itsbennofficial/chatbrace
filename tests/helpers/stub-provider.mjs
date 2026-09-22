import { createServer } from "node:http";

/**
 * A minimal OpenAI-compatible endpoint, so the whole chat path — quota,
 * prompt assembly, streaming, persistence, cost recording — can be
 * exercised without live credit.
 *
 * It also reports cache usage, which is how the cache-gating assertions
 * check that a cold call does NOT pay the write premium.
 */
export function startStub({ port = 4319 } = {}) {
  const calls = [];

  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const parsed = JSON.parse(body || "{}");
      calls.push(parsed);

      const system = parsed.messages?.[0]?.content ?? [];
      const parts = Array.isArray(system) ? system : [{ text: String(system) }];
      const promptChars = parts.reduce((n, p) => n + (p.text?.length ?? 0), 0);
      const wroteCache = parts.some((p) => p.cache_control);

      // Warm only when this exact prefix has been seen before.
      const key = parts.map((p) => p.text).join("");
      const warm = seen.has(key);
      seen.add(key);

      const text = "Yes — standard delivery is 3-5 working days.";
      const usage = {
        prompt_tokens: Math.ceil(promptChars / 4),
        completion_tokens: Math.ceil(text.length / 4),
        prompt_tokens_details: {
          cached_tokens: warm ? Math.ceil(promptChars / 4) : 0,
          cache_write_tokens: wroteCache && !warm ? Math.ceil(promptChars / 4) : 0,
        },
      };

      if (parsed.stream) {
        res.writeHead(200, { "Content-Type": "text/event-stream" });
        for (const word of text.split(" ")) {
          res.write(`data: ${JSON.stringify({
            choices: [{ delta: { content: word + " " } }], model: parsed.model,
          })}\n\n`);
        }
        res.write(`data: ${JSON.stringify({ usage, model: parsed.model, choices: [{ delta: {} }] })}\n\n`);
        res.write("data: [DONE]\n\n");
        res.end();
      } else {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({
          choices: [{ message: { content: text } }], usage, model: parsed.model,
        }));
      }
    });
  });

  const seen = new Set();
  return new Promise((resolve) => {
    server.listen(port, () => resolve({
      url: `http://localhost:${port}/api/v1`,
      calls,
      reset: () => { calls.length = 0; seen.clear(); },
      close: () => new Promise((r) => server.close(r)),
    }));
  });
}
