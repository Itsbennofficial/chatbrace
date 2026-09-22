import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, knowledgeSources, chatbots } from "@/db";
import { appRoute, badRequest, notFound } from "@/lib/session";
import { knowledgeChars } from "@/lib/app/chatbots";
import { clean } from "@/lib/app/knowledge";

export const dynamic = "force-dynamic";

type P = { kid: string };

/** Joined to chatbots so ownership is proved by the query, not by a second check. */
async function owned(accountId: string, kid: string) {
  if (!/^[0-9a-f-]{36}$/i.test(kid)) return null;
  const rows = await db.select({ src: knowledgeSources })
    .from(knowledgeSources)
    .innerJoin(chatbots, eq(chatbots.id, knowledgeSources.chatbotId))
    .where(and(eq(knowledgeSources.id, kid), eq(chatbots.accountId, accountId)))
    .limit(1);
  return rows[0]?.src ?? null;
}

const Patch = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  content: z.string().min(1).max(200_000).optional(),
});

export const PATCH = appRoute<P>(async ({ session, req, params }) => {
  const src = await owned(session.accountId, params.kid);
  if (!src) return notFound();

  const parsed = Patch.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest("That edit wasn't valid.");

  const content = parsed.data.content !== undefined ? clean(parsed.data.content) : null;
  if (content !== null) {
    const used = await knowledgeChars(src.chatbotId);
    const after = used - src.charCount + content.length;
    if (after > session.plan.knowledgeChars) {
      return badRequest(
        `That would put you at ${after.toLocaleString()} characters, past the ${session.plan.knowledgeChars.toLocaleString()} the ${session.plan.name} plan allows.`
      );
    }
  }

  const [row] = await db.update(knowledgeSources).set({
    ...(parsed.data.title !== undefined && { title: parsed.data.title }),
    ...(content !== null && { content, charCount: content.length }),
    updatedAt: new Date(),
  }).where(eq(knowledgeSources.id, src.id)).returning();

  return Response.json({ source: row });
});

export const DELETE = appRoute<P>(async ({ session, params }) => {
  const src = await owned(session.accountId, params.kid);
  if (!src) return notFound();
  await db.delete(knowledgeSources).where(eq(knowledgeSources.id, src.id));
  return Response.json({ ok: true });
});
