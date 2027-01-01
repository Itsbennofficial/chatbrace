import { and, asc, desc, eq, sql } from "drizzle-orm";
import {
  db, chatbots, conversations, messages, knowledgeSources,
  subscriptions, quotaPeriods,
} from "@/db";
import { consumeQuota, releaseQuota } from "@/lib/quota";
import { maybeWarnQuota } from "@/lib/quota-warnings";
import { buildPrompt } from "@/lib/llm/prompt";
import { getProvider } from "@/lib/llm/openrouter";
import { specFor, FALLBACK_MODEL } from "@/lib/llm/models";
import { computeCost } from "@/lib/llm/models";
import { estimateTokens } from "@/lib/llm/provider";
import { touchAndGetLast } from "@/lib/ratelimit";
import { HISTORY_TURNS, SESSION_IDLE_HOURS, type Tier } from "@/lib/plans";

/**
 * The one implementation of "answer a message".
 *
 * The widget endpoint and the hosted playground both call it. They differ
 * only in how the caller is authenticated — widget key plus origin check
 * versus a session — and that difference stops at the door. Duplicating
 * this would let the convenience path drift from the security-critical
 * one, and the widget path is the one that must not drift.
 */

type Bot = typeof chatbots.$inferSelect;
type Conversation = typeof conversations.$inferSelect;

export type ChatContext = {
  bot: Bot;
  tier: Tier;
  quotaOverride: number | null;
  periodStart: Date;
  conversation: Conversation;
};

export type ChatOutcome =
  | { kind: "answered"; text: string; conversationId: string }
  | { kind: "quota"; text: string; conversationId: string }
  | { kind: "failed"; text: string; conversationId: string };

/**
 * Resolve (or create) the conversation for this message.
 *
 * Ownership is checked on EVERY call: a conversationId belonging to a
 * different chatbot is silently replaced rather than rejected, because an
 * error would confirm the id exists.
 */
export async function resolveConversation(
  bot: Bot,
  conversationId: string | null | undefined,
  visitorHash: string | null
): Promise<Conversation> {
  if (conversationId) {
    const rows = await db.select().from(conversations)
      .where(and(eq(conversations.id, conversationId), eq(conversations.chatbotId, bot.id)))
      .limit(1);
    // A session idle for a day is over. The widget has dropped its copy by
    // then; a client that still sends the old id gets a fresh conversation
    // rather than a model that "remembers" yesterday.
    const live = rows[0];
    if (live && Date.now() - live.lastMessageAt.getTime() < SESSION_IDLE_HOURS * 3_600_000) return live;
  }
  const created = await db.insert(conversations).values({
    chatbotId: bot.id,
    accountId: bot.accountId,
    visitorHash,
  }).returning();
  return created[0]!;
}

/** The subscription + current quota period, or null if the bot cannot bill. */
export async function loadBilling(accountId: string) {
  const [sub] = await db.select().from(subscriptions)
    .where(eq(subscriptions.accountId, accountId)).limit(1);
  if (!sub) return null;

  const periods = await db.select().from(quotaPeriods)
    .where(eq(quotaPeriods.accountId, accountId))
    .orderBy(asc(quotaPeriods.periodStart)).limit(50);
  const now = new Date();
  const period = periods.find((p) => p.periodStart <= now && p.periodEnd > now);
  if (!period) return null;

  return { sub, period };
}

type Prepared = {
  built: ReturnType<typeof buildPrompt>;
  model: string;
  cacheLikelyWarm: boolean;
  isOverage: boolean;
};

/**
 * Reserve quota, then assemble the prompt. Returns null when the trial is
 * exhausted — paid tiers are never cut off, they go to overage instead.
 */
async function prepare(ctx: ChatContext, message: string): Promise<Prepared | null> {
  const quota = await consumeQuota(
    ctx.bot.accountId, ctx.tier, ctx.quotaOverride, ctx.periodStart
  );

  // Never awaited: a slow mail send must not delay a visitor's answer.
  if (quota.reason !== "no_period") {
    void maybeWarnQuota({
      accountId: ctx.bot.accountId,
      periodStart: ctx.periodStart,
      used: quota.used,
      limit: quota.limit,
      paid: ctx.tier !== "trial",
    }).catch((err) => console.error("[chat] quota warning", err));
  }

  if (!quota.allowed) return null;

  const [sources, recent] = await Promise.all([
    db.select().from(knowledgeSources).where(eq(knowledgeSources.chatbotId, ctx.bot.id)),
    // The MOST RECENT turns, newest first, then flipped to reading order.
    // Ascending + limit would hand the model the oldest six turns of a long
    // conversation and answer a follow-up without the context it follows.
    // role DESC breaks ties so a question always precedes its answer, even
    // for rows written before the two were given distinct timestamps.
    db.select().from(messages)
      .where(eq(messages.conversationId, ctx.conversation.id))
      .orderBy(desc(messages.createdAt), asc(messages.role)).limit(HISTORY_TURNS * 2),
  ]);
  const history = recent.reverse();

  const model = ctx.bot.model || process.env.DEFAULT_MODEL || FALLBACK_MODEL;
  const spec = specFor(model);

  const built = buildPrompt({
    botName: ctx.bot.name,
    systemPrompt: ctx.bot.systemPrompt,
    fallbackMessage: ctx.bot.fallbackMessage,
    sources: sources.map((s) => ({ id: s.id, title: s.title, content: s.content })),
    history: history.map((m) => ({ role: m.role as "user" | "assistant", content: m.content })),
    message,
  });

  // Warmth is a property of the CHATBOT, not of one visitor's conversation.
  // Keyed per conversation, a busy bot's second visitor looks cold and pays
  // the 1.27x cache-write premium for a read that would have landed. That
  // premium is the difference between 69% and 93% margin on Pro.
  const lastSeen = await touchAndGetLast(`bot:${ctx.bot.id}`, spec.cacheTtlSeconds * 2);
  const cacheLikelyWarm =
    lastSeen !== null && Date.now() - lastSeen < spec.cacheTtlSeconds * 1000 * 0.8;

  return { built, model, cacheLikelyWarm, isOverage: quota.isOverage };
}

/** Persist the exchange and the cost. Called on success AND on abort. */
async function persist(
  ctx: ChatContext,
  message: string,
  result: {
    text: string; model: string; latencyMs: number;
    usage: { tokensIn: number; tokensOut: number; cachedTokens: number; cacheWriteTokens: number; costUsd: number };
  },
  prefixHash: string,
  isOverage: boolean
) {
  const unanswered = result.text.trim() === ctx.bot.fallbackMessage.trim();

  // Explicit, distinct timestamps. Inserted together, both rows would get the
  // same now() to the microsecond and their order would be down to luck.
  const askedAt = new Date();
  const answeredAt = new Date(askedAt.getTime() + 1);

  await db.insert(messages).values([
    { conversationId: ctx.conversation.id, role: "user", content: message, createdAt: askedAt },
    {
      conversationId: ctx.conversation.id, role: "assistant", content: result.text, createdAt: answeredAt,
      model: result.model,
      tokensIn: result.usage.tokensIn,
      tokensOut: result.usage.tokensOut,
      cachedTokens: result.usage.cachedTokens,
      cacheWriteTokens: result.usage.cacheWriteTokens,
      costUsd: result.usage.costUsd,
      latencyMs: result.latencyMs,
      isOverage,
    },
  ]);

  // Computed in SQL, not from the copy loaded at the start of the request:
  // two messages in one conversation at once would otherwise lose an update.
  await db.update(conversations).set({
    lastMessageAt: answeredAt,
    messageCount: sql`${conversations.messageCount} + 2`,
    wasUnanswered: sql`${conversations.wasUnanswered} or ${unanswered}`,
  }).where(eq(conversations.id, ctx.conversation.id));

  if (ctx.bot.prefixHash !== prefixHash) {
    await db.update(chatbots).set({ prefixHash })
      .where(eq(chatbots.id, ctx.bot.id));
  }
}

/** Non-streaming. Used by tests and anything that wants one JSON response. */
export async function respond(
  ctx: ChatContext,
  message: string,
  signal?: AbortSignal
): Promise<ChatOutcome> {
  const prepared = await prepare(ctx, message);
  if (!prepared) {
    return { kind: "quota", text: ctx.bot.fallbackMessage, conversationId: ctx.conversation.id };
  }

  try {
    const result = await getProvider().complete({
      model: prepared.model,
      prefix: prepared.built.prefix,
      volatile: prepared.built.volatile,
      cacheLikelyWarm: prepared.cacheLikelyWarm,
      signal,
    });
    await persist(ctx, message, result, prepared.built.prefixHash, prepared.isOverage);
    return { kind: "answered", text: result.text, conversationId: ctx.conversation.id };
  } catch (err) {
    // The call failed, so the customer gets the reservation back. Never
    // count a message whose upstream call did not happen.
    await releaseQuota(ctx.bot.accountId, ctx.periodStart);
    console.error("[chat] upstream failed", err);
    return { kind: "failed", text: ctx.bot.fallbackMessage, conversationId: ctx.conversation.id };
  }
}

/**
 * Streaming, as newline-delimited JSON.
 *
 * The abort listener is not optional: without it every visitor who closes
 * the tab mid-answer leaks a stream. On abort we persist what arrived and
 * STILL record the cost, because the upstream call happened either way.
 */
export function respondStream(
  ctx: ChatContext,
  message: string,
  signal: AbortSignal
): ReadableStream<Uint8Array> {
  const enc = new TextEncoder();
  const line = (o: unknown) => enc.encode(JSON.stringify(o) + "\n");

  return new ReadableStream({
    async start(controller) {
      // Inside the guard, not before it: a throw here used to abort the
      // whole stream with an empty body, which looks to a visitor like the
      // server hanging up rather than a chatbot that could not answer.
      let prepared: Prepared | null;
      try {
        prepared = await prepare(ctx, message);
      } catch (err) {
        console.error("[chat] could not prepare", err);
        controller.enqueue(line({
          type: "done",
          text: ctx.bot.fallbackMessage,
          conversationId: ctx.conversation.id,
        }));
        controller.close();
        return;
      }

      if (!prepared) {
        controller.enqueue(line({
          type: "done",
          text: ctx.bot.fallbackMessage,
          conversationId: ctx.conversation.id,
          quotaExhausted: true,
        }));
        controller.close();
        return;
      }

      controller.enqueue(line({ type: "start", conversationId: ctx.conversation.id }));

      let settled = false;
      // Accumulated here rather than only inside the provider, because on
      // abort the generator throws before it yields its `done` frame and
      // the partial answer would otherwise be lost along with its cost.
      let acc = "";
      const started = Date.now();

      try {
        const iter = getProvider().stream({
          model: prepared.model,
          prefix: prepared.built.prefix,
          volatile: prepared.built.volatile,
          cacheLikelyWarm: prepared.cacheLikelyWarm,
          signal,
        });

        for await (const ev of iter) {
          if (ev.type === "delta") {
            acc += ev.text;
            controller.enqueue(line({ type: "delta", text: ev.text }));
          } else {
            settled = true;
            await persist(ctx, message, ev.result, prepared.built.prefixHash, prepared.isOverage);
            controller.enqueue(line({
              type: "done",
              text: ev.result.text,
              conversationId: ctx.conversation.id,
            }));
          }
        }
      } catch (err) {
        if (settled) {
          // Nothing to do: the answer was already persisted and billed.
        } else if (acc.length > 0) {
          // The visitor left mid-answer. The upstream call happened and was
          // charged for, so it is recorded. Usage is ESTIMATED — the real
          // figures only arrive in the final frame we never received.
          const tokensIn = estimateTokens(prepared.built.prefix.map((p) => p.text).join(""));
          const tokensOut = estimateTokens(acc);
          const usage = { tokensIn, tokensOut, cachedTokens: 0, cacheWriteTokens: 0 };
          await persist(
            ctx, message,
            {
              text: acc,
              model: prepared.model,
              latencyMs: Date.now() - started,
              usage: { ...usage, costUsd: computeCost(prepared.model, usage) },
            },
            prepared.built.prefixHash, prepared.isOverage
          );
        } else {
          // Nothing arrived at all, so nothing was delivered — give the
          // reservation back rather than charging for a failed call.
          await releaseQuota(ctx.bot.accountId, ctx.periodStart);
          console.error("[chat] stream failed", err);
          controller.enqueue(line({
            type: "done",
            text: ctx.bot.fallbackMessage,
            conversationId: ctx.conversation.id,
          }));
        }
      } finally {
        controller.close();
      }
    },
  });
}
