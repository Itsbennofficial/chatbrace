import { z } from "zod";
import { resolveChatbot, originAllowed, widgetCors } from "@/lib/widget-auth";
import { rateLimit, clientIp, hashIp } from "@/lib/ratelimit";
import {
  loadBilling, resolveConversation, respondStream, type ChatContext,
} from "@/lib/chat/respond";
import { MAX_MESSAGE_CHARS, type Tier } from "@/lib/plans";

// Streaming needs a per-request runtime; a cached response would serve one
// visitor's answer to the next.
export const dynamic = "force-dynamic";

/**
 * NO SESSION, EVER.
 *
 * This is called by anonymous visitors on customers' websites. They have no
 * ChatBrace account and never will, so requiring one breaks the product
 * outright — and quietly, because the failure shows up on someone else's
 * site. There is a test guarding this direction specifically.
 */

const Body = z.object({
  widgetKey: z.string().min(1).max(100),
  // Never accept history from the client — the server owns it.
  conversationId: z.string().uuid().nullish(),
  message: z.string().trim().min(1).max(MAX_MESSAGE_CHARS),
});

export async function OPTIONS(req: Request) {
  return new Response(null, { status: 204, headers: widgetCors(req.headers.get("origin")) });
}

export async function POST(req: Request) {
  const cors = widgetCors(req.headers.get("origin"));
  const json = (body: unknown, status = 200) =>
    Response.json(body, { status, headers: cors });

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Invalid request." }, 400);
  const { widgetKey, conversationId, message } = parsed.data;

  const bot = await resolveChatbot(widgetKey);
  if (!bot) return json({ error: "Unknown widget." }, 404);

  if (!originAllowed(req, bot.allowedOrigins)) {
    return json({ error: "This widget is not enabled for this domain." }, 403);
  }

  // Three limits: per IP, per key, per conversation.
  const ip = hashIp(clientIp(req));
  for (const [key, limit, window] of [
    [`w:ip:${ip}`, 20, 60],
    [`w:key:${widgetKey}`, 120, 60],
    [`w:conv:${conversationId ?? ip}`, 12, 60],
  ] as const) {
    const r = await rateLimit(key, limit, window);
    if (!r.ok) return json({ error: "Slow down a moment." }, 429);
  }

  const billing = await loadBilling(bot.accountId);
  if (!billing) return json({ error: "This chatbot is not active." }, 402);

  const conversation = await resolveConversation(bot, conversationId, ip);

  const ctx: ChatContext = {
    bot,
    tier: billing.sub.tier as Tier,
    quotaOverride: billing.sub.quotaOverride,
    periodStart: billing.period.periodStart,
    conversation,
  };

  return new Response(respondStream(ctx, message, req.signal), {
    headers: {
      ...cors,
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    },
  });
}
