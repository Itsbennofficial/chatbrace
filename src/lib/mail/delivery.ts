import { eq } from "drizzle-orm";
import addressparser from "nodemailer/lib/addressparser";
import { db, mailMessages } from "@/db";
import { recordEvent } from "./events";
import { bounceType, type DeliveryLine } from "./postfix-log";
import { canonical } from "./addresses";

type Msg = typeof mailMessages.$inferSelect;

export const recipientsOf = (m: Pick<Msg, "to" | "cc" | "bcc">) =>
  new Set([...m.to, ...m.cc, ...m.bcc]
    .flatMap((v) => (addressparser(v, { flatten: true }) as { address: string }[]).map((a) => canonical(a.address))));

/**
 * Apply one Postfix log line. Keyed by the MTA's queue id, which only the
 * sender stored — so a line for someone else's mail on the same box simply
 * matches nothing.
 */
export async function applyDeliveryLine(line: DeliveryLine) {
  const [m] = await db.select().from(mailMessages).where(eq(mailMessages.mtaQueueId, line.queueId)).limit(1);
  if (!m) return "unknown";
  const snapshot = { id: m.id, accountId: m.accountId, fromAddress: m.fromAddress, to: m.to, subject: m.subject, tags: m.tags };

  if (line.recipient && !recipientsOf(m).has(line.recipient)) return "not-a-recipient";

  switch (line.status) {
    case "sent":
      await recordEvent({ messageId: m.id, message: snapshot, type: "delivered", recipient: line.recipient,
        data: { relay: line.relay, response: line.detail } });
      return "delivered";
    case "deferred":
      await recordEvent({ messageId: m.id, message: snapshot, type: "delivery_delayed", recipient: line.recipient,
        data: { dsn: line.dsn, response: line.detail } });
      return "delayed";
    case "bounced":
      await recordEvent({ messageId: m.id, message: snapshot, type: "bounced", recipient: line.recipient,
        data: { bounceType: bounceType(line.dsn), dsn: line.dsn, response: line.detail } });
      return "bounced";
    case "expired":
      // Per message; which recipients were still pending isn't in the line.
      // Soft — never grounds for suppressing anyone.
      await recordEvent({ messageId: m.id, message: snapshot, type: "bounced",
        data: { bounceType: "soft", reason: "expired", response: line.detail } });
      return "expired";
  }
}
