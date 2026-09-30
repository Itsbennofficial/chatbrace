import { and, asc, eq } from "drizzle-orm";
import { db, mailMessages, mailEvents } from "@/db";
import { mailApiRoute } from "@/lib/mail/api";

export const dynamic = "force-dynamic";

export const GET = mailApiRoute<{ id: string }>(async ({ auth, params }) => {
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) return Response.json({ error: { status: 404, message: "No such email." } }, { status: 404 });
  const [m] = await db.select().from(mailMessages)
    .where(and(eq(mailMessages.id, params.id), eq(mailMessages.accountId, auth.accountId))).limit(1);
  if (!m) return Response.json({ error: { status: 404, message: "No such email." } }, { status: 404 });
  const events = await db.select({ type: mailEvents.type, recipient: mailEvents.recipient, at: mailEvents.createdAt })
    .from(mailEvents).where(eq(mailEvents.messageId, m.id)).orderBy(asc(mailEvents.createdAt));
  return Response.json({
    id: m.id, from: m.fromAddress, to: m.to, cc: m.cc, bcc: m.bcc, reply_to: m.replyTo,
    subject: m.subject, status: m.status, tags: m.tags,
    created_at: m.createdAt, scheduled_at: m.scheduledAt, sent_at: m.sentAt,
    opens: m.openCount, clicks: m.clickCount, events,
  });
}, { needs: "full" });
