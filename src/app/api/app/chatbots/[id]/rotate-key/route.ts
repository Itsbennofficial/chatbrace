import { eq } from "drizzle-orm";
import { db, chatbots } from "@/db";
import { appRoute, notFound } from "@/lib/session";
import { ownedChatbot } from "@/lib/app/chatbots";
import { newWidgetKey } from "@/lib/widget-auth";

export const dynamic = "force-dynamic";

/** One click, because the key is public and will end up somewhere awkward. */
export const POST = appRoute<{ id: string }>(async ({ session, params }) => {
  const bot = await ownedChatbot(session, params.id);
  if (!bot) return notFound();
  const [updated] = await db.update(chatbots)
    .set({ widgetKey: newWidgetKey() })
    .where(eq(chatbots.id, bot.id)).returning();
  return Response.json({ chatbot: updated });
});
