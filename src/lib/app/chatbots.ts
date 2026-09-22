import { and, eq, sql } from "drizzle-orm";
import { db, chatbots, knowledgeSources } from "@/db";
import type { AppSession } from "@/lib/session";

/**
 * Every chatbot lookup goes through here, scoped by the accountId from the
 * SESSION — never from the request. An id in a URL is a claim, not proof.
 */
export async function ownedChatbot(session: AppSession, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const rows = await db.select().from(chatbots)
    .where(and(eq(chatbots.id, id), eq(chatbots.accountId, session.accountId)))
    .limit(1);
  return rows[0] ?? null;
}

export async function chatbotCount(accountId: string): Promise<number> {
  const [row] = await db.select({ n: sql<number>`count(*)::int` })
    .from(chatbots).where(eq(chatbots.accountId, accountId));
  return row?.n ?? 0;
}

/** Total knowledge characters for one bot — the number the cap is applied to. */
export async function knowledgeChars(chatbotId: string): Promise<number> {
  const [row] = await db.select({ n: sql<number>`coalesce(sum(char_count), 0)::int` })
    .from(knowledgeSources).where(eq(knowledgeSources.chatbotId, chatbotId));
  return row?.n ?? 0;
}
