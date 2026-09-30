import { appRoute } from "@/lib/session";
import { listConversations } from "@/lib/app/conversations";

export const dynamic = "force-dynamic";

export const GET = appRoute(async ({ session, req }) => {
  const url = new URL(req.url);
  const before = url.searchParams.get("before");
  const beforeDate = before ? new Date(before) : undefined;
  const rows = await listConversations(session.accountId, {
    chatbotId: url.searchParams.get("bot") ?? undefined,
    unansweredOnly: url.searchParams.get("unanswered") === "1",
    before: beforeDate && !isNaN(+beforeDate) ? beforeDate : undefined,
  });
  return Response.json({ conversations: rows });
});
