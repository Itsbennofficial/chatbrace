import { and, eq, gt, lte, sql } from "drizzle-orm";
import { db, quotaPeriods, chatbots, conversations, messages } from "@/db";
import { appRoute } from "@/lib/session";

export const dynamic = "force-dynamic";

export const GET = appRoute(async ({ session }) => {
  const now = new Date();

  const [period] = await db.select().from(quotaPeriods)
    .where(and(
      eq(quotaPeriods.accountId, session.accountId),
      lte(quotaPeriods.periodStart, now),
      gt(quotaPeriods.periodEnd, now),
    )).limit(1);

  const [bots] = await db.select({ n: sql<number>`count(*)::int` })
    .from(chatbots).where(eq(chatbots.accountId, session.accountId));

  const [unanswered] = await db.select({ n: sql<number>`count(*)::int` })
    .from(conversations)
    .where(and(
      eq(conversations.accountId, session.accountId),
      eq(conversations.wasUnanswered, true),
    ));

  // Cost is the founder-facing number that makes the margin table real
  // rather than theoretical, so it is recorded per message and summed here.
  const [spend] = await db.select({
    cost: sql<number>`coalesce(sum(${messages.costUsd}), 0)::float`,
    cached: sql<number>`coalesce(sum(${messages.cachedTokens}), 0)::int`,
    tokensIn: sql<number>`coalesce(sum(${messages.tokensIn}), 0)::int`,
  })
    .from(messages)
    .innerJoin(conversations, eq(conversations.id, messages.conversationId))
    .where(eq(conversations.accountId, session.accountId));

  const used = period?.messagesUsed ?? 0;

  return Response.json({
    tier: session.tier,
    planName: session.plan.name,
    pendingTier: session.pendingTier,
    quota: session.messageQuota,
    used,
    overage: period?.overageMessages ?? 0,
    periodEnd: period?.periodEnd ?? null,
    renewsAt: session.billingPeriodEnd,
    chatbots: bots?.n ?? 0,
    maxChatbots: session.maxChatbots,
    unansweredConversations: unanswered?.n ?? 0,
    knowledgeCap: session.plan.knowledgeChars,
    cost: {
      usd: spend?.cost ?? 0,
      cacheHitRate: spend && spend.tokensIn > 0 ? spend.cached / spend.tokensIn : 0,
    },
  });
});
