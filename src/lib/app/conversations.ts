import { and, desc, eq, gt, lt, sql } from "drizzle-orm";
import { db, conversations, chatbots, messages } from "@/db";

/** Conversations for one account, newest activity first. Scoped by the session's account. */
export async function listConversations(accountId: string, opts: {
  chatbotId?: string; unansweredOnly?: boolean; before?: Date; limit?: number;
}) {
  // Shells with no messages (a call that failed before anything was stored)
  // are noise in a customer's log; the retention job clears them out.
  const where = [eq(conversations.accountId, accountId), gt(conversations.messageCount, 0)];
  if (opts.chatbotId) where.push(eq(conversations.chatbotId, opts.chatbotId));
  if (opts.unansweredOnly) where.push(eq(conversations.wasUnanswered, true));
  if (opts.before) where.push(lt(conversations.lastMessageAt, opts.before));

  return db.select({
    id: conversations.id,
    chatbotId: conversations.chatbotId,
    botName: chatbots.name,
    startedAt: conversations.startedAt,
    lastMessageAt: conversations.lastMessageAt,
    messageCount: conversations.messageCount,
    wasUnanswered: conversations.wasUnanswered,
  })
    .from(conversations)
    .innerJoin(chatbots, eq(chatbots.id, conversations.chatbotId))
    .where(and(...where))
    .orderBy(desc(conversations.lastMessageAt))
    .limit(Math.min(opts.limit ?? 50, 200));
}

/** One conversation and its messages — or null if it isn't this account's. */
export async function getConversation(accountId: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [conv] = await db.select({
    id: conversations.id,
    botName: chatbots.name,
    startedAt: conversations.startedAt,
    lastMessageAt: conversations.lastMessageAt,
    wasUnanswered: conversations.wasUnanswered,
  })
    .from(conversations)
    .innerJoin(chatbots, eq(chatbots.id, conversations.chatbotId))
    .where(and(eq(conversations.id, id), eq(conversations.accountId, accountId)))
    .limit(1);
  if (!conv) return null;

  const rows = await db.select().from(messages)
    .where(eq(messages.conversationId, id))
    .orderBy(messages.createdAt, sql`${messages.role} desc`);
  return { ...conv, messages: rows };
}

/**
 * The actionable list: questions whose answer was the fallback — what to add
 * to the knowledge base next — RANKED BY HOW OFTEN THEY ARE ASKED, as the
 * product page promises. The same question in different case, spacing or
 * trailing punctuation counts as one.
 *
 * The prompt tells the model to reply with the fallback EXACTLY when it
 * doesn't know, which is what makes an exact match a reliable signal.
 */
export async function unansweredQuestions(accountId: string, limit = 100) {
  const rows = await db.execute<{
    question: string; times: number; last_asked: string; conversation_id: string; bot_name: string;
  }>(sql`
    with asked as (
      select q.content, q.created_at, q.conversation_id, b.name as bot_name,
             -- POSIX classes, not \\s: inside this JS template literal a lone
             -- backslash-s is silently read as the letter "s".
             regexp_replace(lower(regexp_replace(btrim(q.content), '[[:space:]]+', ' ', 'g')), '[?!.[:space:]]+$', '') as norm
        from (
          select m.conversation_id, m.role, m.content, m.created_at,
                 lead(m.content) over (
                   partition by m.conversation_id order by m.created_at, m.role desc
                 ) as reply
            from messages m
            join conversations c on c.id = m.conversation_id
           where c.account_id = ${accountId}
        ) q
        join conversations c on c.id = q.conversation_id
        join chatbots b on b.id = c.chatbot_id
       where q.role = 'user'
         and btrim(q.reply) = btrim(b.fallback_message)
    )
    select (array_agg(content order by created_at desc))[1]          as question,
           count(*)::int                                            as times,
           max(created_at)                                          as last_asked,
           (array_agg(conversation_id order by created_at desc))[1] as conversation_id,
           (array_agg(bot_name order by created_at desc))[1]        as bot_name
      from asked
     group by norm
     order by times desc, last_asked desc
     limit ${limit}
  `);
  return rows.map((r) => ({
    question: r.question,
    times: Number(r.times),
    askedAt: new Date(r.last_asked),
    conversationId: r.conversation_id,
    botName: r.bot_name,
  }));
}
