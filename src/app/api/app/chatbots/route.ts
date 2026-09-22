import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, chatbots } from "@/db";
import { appRoute, badRequest } from "@/lib/session";
import { newWidgetKey } from "@/lib/widget-auth";
import { chatbotCount } from "@/lib/app/chatbots";
import { themes } from "@/lib/themes";

export const dynamic = "force-dynamic";

export const GET = appRoute(async ({ session }) => {
  const rows = await db.select().from(chatbots)
    .where(eq(chatbots.accountId, session.accountId))
    .orderBy(desc(chatbots.createdAt));
  return Response.json({ chatbots: rows });
});

const Create = z.object({
  name: z.string().trim().min(1).max(80),
  systemPrompt: z.string().max(4000).optional(),
  themeSlug: z.string().max(60).optional(),
});

export const POST = appRoute(async ({ session, req }) => {
  const parsed = Create.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest("Give the chatbot a name.");

  // -1 means unlimited. Enterprise reads maxChatbotsOverride, which is why
  // the session resolves this rather than each route reading the constant.
  if (session.maxChatbots >= 0) {
    const n = await chatbotCount(session.accountId);
    if (n >= session.maxChatbots) {
      return badRequest(
        `The ${session.plan.name} plan covers ${session.maxChatbots} chatbot${session.maxChatbots === 1 ? "" : "s"}. Upgrade to add another.`
      );
    }
  }

  const slug = parsed.data.themeSlug;
  const theme = slug && themes.some((t) => t.slug === slug) ? slug : "graphite";

  const [bot] = await db.insert(chatbots).values({
    accountId: session.accountId,
    name: parsed.data.name,
    systemPrompt: parsed.data.systemPrompt ?? "",
    themeSlug: theme,
    widgetKey: newWidgetKey(),
  }).returning();

  return Response.json({ chatbot: bot }, { status: 201 });
});
