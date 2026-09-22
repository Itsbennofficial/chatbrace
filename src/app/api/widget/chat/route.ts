import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import {
  db, chatbots, conversations, messages, knowledgeSources,
  subscriptions, quotaPeriods,
} from "@/db";
import { resolveChatbot, originAllowed, widgetCors } from "@/lib/widget-auth";
import { rateLimit, clientIp, hashIp } from "@/lib/ratelimit";
import { consumeQuota, releaseQuota } from "@/lib/quota";
import { buildPrompt } from "@/lib/llm/prompt";
import { getProvider } from "@/lib/llm/openrouter";
import { specFor, FALLBACK_MODEL } from "@/lib/llm/models";
import { MAX_MESSAGE_CHARS, HISTORY_TURNS, type Tier } from "@/lib/plans";

export const dynamic = "force-dynamic";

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

  const subRows = await db.select().from(subscriptions)
    .where(eq(subscriptions.accountId, bot.accountId)).limit(1);
  const sub = subRows[0];
  if (!sub) return json({ error: "This chatbot is not active." }, 402);

  const periodRows = await db.select().from(quotaPeriods)
    .where(eq(quotaPeriods.accountId, bot.accountId))
    .orderBy(asc(quotaPeriods.periodStart)).limit(50);
  const now = new Date();
  const period = periodRows.find((p) => p.periodStart <= now && p.periodEnd > now);
  if (!period) return json({ error: "This chatbot is not active." }, 402);

  // Ownership check on EVERY call. A conversation from another chatbot is
  // silently replaced rather than erroring, which would leak existence.
  let conversation = null;
  if (conversationId) {
    const rows = await db.select().from(conversations)
      .where(and(eq(conversations.id, conversationId), eq(conversations.chatbotId, bot.id)))
      .limit(1);
    conversation = rows[0] ?? null;
  }
  if (!conversation) {
    const created = await db.insert(conversations).values({
      chatbotId: bot.id, accountId: bot.accountId, visitorHash: ip,
    }).returning();
    conversation = created[0]!;
  }

  const quota = await consumeQuota(
    bot.accountId, sub.tier as Tier, sub.quotaOverride, period.periodStart
  );
  if (!quota.allowed) {
    return json({
      reply: bot.fallbackMessage,
      conversationId: conversation.id,
      quotaExhausted: true,
    });
  }

  try {
    const [sources, history] = await Promise.all([
      db.select().from(knowledgeSources).where(eq(knowledgeSources.chatbotId, bot.id)),
      db.select().from(messages)
        .where(eq(messages.conversationId, conversation.id))
        .orderBy(asc(messages.createdAt)).limit(HISTORY_TURNS * 2),
    ]);

    const model = bot.model ?? process.env.DEFAULT_MODEL ?? FALLBACK_MODEL;
    const spec = specFor(model);

    const built = buildPrompt({
      botName: bot.name,
      systemPrompt: bot.systemPrompt,
      fallbackMessage: bot.fallbackMessage,
      sources: sources.map((s) => ({ id: s.id, title: s.title, content: s.content })),
      history: history.map((m) => ({ role: m.role as "user" | "assistant", content: m.content })),
      message,
    });

    // Only pay the 1.27x cache-write premium when a read is plausible.
    const msSinceLast = now.getTime() - conversation.lastMessageAt.getTime();
    const cacheLikelyWarm =
      history.length > 0 && msSinceLast < spec.cacheTtlSeconds * 1000 * 0.8;

    const result = await getProvider().complete({
      model,
      prefix: built.prefix,
      volatile: built.volatile,
      cacheLikelyWarm,
      signal: req.signal,
    });

    const unanswered = result.text.trim() === bot.fallbackMessage.trim();

    await db.insert(messages).values([
      { conversationId: conversation.id, role: "user", content: message },
      {
        conversationId: conversation.id, role: "assistant", content: result.text,
        model: result.model,
        tokensIn: result.usage.tokensIn,
        tokensOut: result.usage.tokensOut,
        cachedTokens: result.usage.cachedTokens,
        cacheWriteTokens: result.usage.cacheWriteTokens,
        costUsd: result.usage.costUsd,
        latencyMs: result.latencyMs,
        isOverage: quota.isOverage,
      },
    ]);

    await db.update(conversations).set({
      lastMessageAt: now,
      messageCount: conversation.messageCount + 2,
      wasUnanswered: conversation.wasUnanswered || unanswered,
    }).where(eq(conversations.id, conversation.id));

    if (!bot.prefixHash || bot.prefixHash !== built.prefixHash) {
      await db.update(chatbots).set({ prefixHash: built.prefixHash })
        .where(eq(chatbots.id, bot.id));
    }

    return json({ reply: result.text, conversationId: conversation.id });
  } catch (err) {
    // The call failed, so the customer gets the reservation back.
    await releaseQuota(bot.accountId, period.periodStart);
    console.error("[widget/chat]", err);
    // Sanitised: upstream status codes and provider names never leak here.
    return json({ reply: bot.fallbackMessage, conversationId: conversation.id }, 200);
  }
}
