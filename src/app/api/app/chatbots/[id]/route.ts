import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, chatbots } from "@/db";
import { appRoute, badRequest, notFound } from "@/lib/session";
import { ownedChatbot, knowledgeChars } from "@/lib/app/chatbots";
import { themes } from "@/lib/themes";

export const dynamic = "force-dynamic";

type P = { id: string };

export const GET = appRoute<P>(async ({ session, params }) => {
  const bot = await ownedChatbot(session, params.id);
  if (!bot) return notFound();
  return Response.json({
    chatbot: bot,
    knowledgeChars: await knowledgeChars(bot.id),
    knowledgeCap: session.plan.knowledgeChars,
  });
});

const Patch = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  systemPrompt: z.string().max(4000).optional(),
  fallbackMessage: z.string().trim().min(1).max(400).optional(),
  // Empty clears it back to the default greeting.
  greeting: z.string().trim().max(200).optional(),
  suggestions: z.array(z.string().trim().max(80)).max(4).optional(),
  themeSlug: z.string().max(60).optional(),
  themeOverrides: z.record(z.string(), z.string()).optional(),
  allowedOrigins: z.array(z.string().max(200)).max(20).optional(),
  isActive: z.boolean().optional(),
});

export const PATCH = appRoute<P>(async ({ session, req, params }) => {
  const bot = await ownedChatbot(session, params.id);
  if (!bot) return notFound();

  const parsed = Patch.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest("Those settings weren't valid.");
  const d = parsed.data;

  if (d.themeSlug && !themes.some((t) => t.slug === d.themeSlug)) {
    return badRequest("That design doesn't exist.");
  }

  const [updated] = await db.update(chatbots).set({
    ...(d.name !== undefined && { name: d.name }),
    ...(d.systemPrompt !== undefined && { systemPrompt: d.systemPrompt }),
    ...(d.fallbackMessage !== undefined && { fallbackMessage: d.fallbackMessage }),
    ...(d.greeting !== undefined && { greeting: d.greeting || null }),
    ...(d.suggestions !== undefined && { suggestions: d.suggestions.filter(Boolean) }),
    // Theme selection carries NO entitlement check. Every design works on
    // every tier including the trial; only the source is gated. Adding a
    // check back here is how "my widget changed after I cancelled" starts.
    ...(d.themeSlug !== undefined && { themeSlug: d.themeSlug }),
    ...(d.themeOverrides !== undefined && { themeOverrides: d.themeOverrides }),
    ...(d.allowedOrigins !== undefined && {
      allowedOrigins: d.allowedOrigins.map((o) => o.trim()).filter(Boolean),
    }),
    ...(d.isActive !== undefined && { isActive: d.isActive }),
  }).where(eq(chatbots.id, bot.id)).returning();

  return Response.json({ chatbot: updated });
});

export const DELETE = appRoute<P>(async ({ session, params }) => {
  const bot = await ownedChatbot(session, params.id);
  if (!bot) return notFound();
  await db.delete(chatbots).where(eq(chatbots.id, bot.id));
  return Response.json({ ok: true });
});
