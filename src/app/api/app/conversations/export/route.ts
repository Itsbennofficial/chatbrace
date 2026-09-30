import { asc, eq, inArray } from "drizzle-orm";
import { db, conversations, chatbots, messages } from "@/db";
import { appRoute } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * Everything, as JSON. The terms tell customers to export before they leave,
 * so the export has to be complete — every conversation, every message.
 * Batched so a large account doesn't build one enormous query.
 */
export const GET = appRoute(async ({ session }) => {
  const convs = await db.select({
    id: conversations.id,
    chatbot: chatbots.name,
    startedAt: conversations.startedAt,
    lastMessageAt: conversations.lastMessageAt,
    unanswered: conversations.wasUnanswered,
  })
    .from(conversations)
    .innerJoin(chatbots, eq(chatbots.id, conversations.chatbotId))
    .where(eq(conversations.accountId, session.accountId))
    .orderBy(asc(conversations.startedAt));

  const byConv = new Map<string, { role: string; content: string; at: Date }[]>();
  for (let i = 0; i < convs.length; i += 500) {
    const ids = convs.slice(i, i + 500).map((c) => c.id);
    const rows = await db.select({
      conversationId: messages.conversationId, role: messages.role,
      content: messages.content, createdAt: messages.createdAt,
    }).from(messages).where(inArray(messages.conversationId, ids))
      .orderBy(asc(messages.createdAt));
    for (const r of rows) {
      const list = byConv.get(r.conversationId) ?? [];
      list.push({ role: r.role, content: r.content, at: r.createdAt });
      byConv.set(r.conversationId, list);
    }
  }

  const body = JSON.stringify({
    account: session.accountName,
    exportedAt: new Date().toISOString(),
    conversations: convs.map((c) => ({ ...c, messages: byConv.get(c.id) ?? [] })),
  }, null, 2);

  const day = new Date().toISOString().slice(0, 10);
  return new Response(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="chatbrace-conversations-${day}.json"`,
      "Cache-Control": "no-store",
    },
  });
});
