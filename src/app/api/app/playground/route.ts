import { z } from "zod";
import { appRoute, badRequest } from "@/lib/session";
import { ownedChatbot } from "@/lib/app/chatbots";
import { rateLimit } from "@/lib/ratelimit";
import {
  loadBilling, resolveConversation, respondStream, type ChatContext,
} from "@/lib/chat/respond";
import { MAX_MESSAGE_CHARS, type Tier } from "@/lib/plans";

export const dynamic = "force-dynamic";

/**
 * The activation moment: chat with the bot before installing anything.
 *
 * Same respond() as the widget, same quota, same cost recording — the only
 * difference is that the caller proved a session instead of a widget key.
 * Playground messages count against quota because they cost exactly the
 * same money as real ones.
 */

const Body = z.object({
  chatbotId: z.string().uuid(),
  conversationId: z.string().uuid().nullish(),
  message: z.string().trim().min(1).max(MAX_MESSAGE_CHARS),
});

export const POST = appRoute(async ({ session, req }) => {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid request.");
  const { chatbotId, conversationId, message } = parsed.data;

  const bot = await ownedChatbot(session, chatbotId);
  if (!bot) return badRequest("That chatbot doesn't exist.");

  const limit = await rateLimit(`pg:${session.accountId}`, 30, 60);
  if (!limit.ok) return Response.json({ error: "Slow down a moment." }, { status: 429 });

  const billing = await loadBilling(session.accountId);
  if (!billing) return Response.json({ error: "No active plan." }, { status: 402 });

  const conversation = await resolveConversation(bot, conversationId, `pg:${session.userId}`);

  const ctx: ChatContext = {
    bot,
    tier: billing.sub.tier as Tier,
    quotaOverride: billing.sub.quotaOverride,
    periodStart: billing.period.periodStart,
    conversation,
  };

  return new Response(respondStream(ctx, message, req.signal), {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    },
  });
});
