import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, knowledgeSources } from "@/db";
import { appRoute, badRequest, notFound } from "@/lib/session";
import { ownedChatbot, knowledgeChars } from "@/lib/app/chatbots";
import { clean } from "@/lib/app/knowledge";

export const dynamic = "force-dynamic";

type P = { id: string };

export const GET = appRoute<P>(async ({ session, params }) => {
  const bot = await ownedChatbot(session, params.id);
  if (!bot) return notFound();
  const rows = await db.select().from(knowledgeSources)
    .where(eq(knowledgeSources.chatbotId, bot.id))
    .orderBy(asc(knowledgeSources.id));
  return Response.json({
    sources: rows,
    used: rows.reduce((n, r) => n + r.charCount, 0),
    cap: session.plan.knowledgeChars,
  });
});

const Create = z.object({
  title: z.string().trim().min(1).max(120),
  content: z.string().min(1).max(200_000),
});

export const POST = appRoute<P>(async ({ session, req, params }) => {
  const bot = await ownedChatbot(session, params.id);
  if (!bot) return notFound();

  const parsed = Create.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest("A title and some content, please.");

  // Control characters are stripped on ingest. Knowledge is untrusted data
  // and this is one of the layers keeping it from reading as instructions.
  const content = clean(parsed.data.content);
  const cap = session.plan.knowledgeChars;
  const used = await knowledgeChars(bot.id);

  // The cap is enforced HERE, server-side. The live counter in the editor
  // is a courtesy; the prefix size is what the cache and the margin depend on.
  if (used + content.length > cap) {
    return badRequest(
      `That would put you at ${(used + content.length).toLocaleString()} characters, past the ${cap.toLocaleString()} the ${session.plan.name} plan allows.`
    );
  }

  const [row] = await db.insert(knowledgeSources).values({
    chatbotId: bot.id,
    type: "text",
    title: parsed.data.title,
    content,
    charCount: content.length,
  }).returning();

  return Response.json({ source: row, used: used + content.length, cap }, { status: 201 });
});

