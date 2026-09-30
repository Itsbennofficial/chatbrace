import { and, asc, eq, gt, isNull, lt, lte, or } from "drizzle-orm";
import { db, mailBroadcasts, mailContacts, mailDomains } from "@/db";
import { MailError } from "./domains";
import { assertHeaderSafe, domainOf, parseMailbox } from "./addresses";
import { ownedAudience } from "./audiences";
import { queueEmail } from "./send";

/**
 * Stands in for each recipient's own unsubscribe link until the message
 * exists. The template engine leaves it alone (no {{ }}, nothing to escape);
 * the sender swaps in the signed per-message URL at send time.
 */
export const UNSUB_SENTINEL = "%%CB_UNSUBSCRIBE_URL%%";

export type BroadcastInput = {
  name: string;
  audienceId: string;
  from: string;
  replyTo?: string | null;
  subject: string;
  html?: string | null;
  text?: string | null;
};

async function validate(accountId: string, b: BroadcastInput) {
  if (!b.name?.trim()) throw new MailError("Give the broadcast a name.");
  if (!b.subject?.trim()) throw new MailError("A subject is required.");
  assertHeaderSafe(b.subject, "The subject");
  if (!b.html && !b.text) throw new MailError("Write html, text, or both.");
  if (!(await ownedAudience(accountId, b.audienceId))) throw new MailError("No such audience.", 404);
  const from = parseMailbox(b.from, "From");
  if (b.replyTo) parseMailbox(b.replyTo, "Reply-To");
  const [d] = await db.select().from(mailDomains)
    .where(and(eq(mailDomains.accountId, accountId), eq(mailDomains.name, domainOf(from.address)))).limit(1);
  if (!d || d.status !== "verified") throw new MailError(`${domainOf(from.address)} isn't a verified domain on this account.`, 403);
  return d;
}

export async function createBroadcast(accountId: string, b: BroadcastInput) {
  const d = await validate(accountId, b);
  const [row] = await db.insert(mailBroadcasts).values({
    accountId, audienceId: b.audienceId, domainId: d.id, name: b.name.trim(),
    fromAddress: b.from, replyTo: b.replyTo ?? null, subject: b.subject.trim(),
    html: b.html ?? null, text: b.text ?? null,
  }).returning();
  return row!;
}

export async function updateBroadcast(accountId: string, id: string, b: BroadcastInput) {
  const d = await validate(accountId, b);
  const rows = await db.update(mailBroadcasts).set({
    audienceId: b.audienceId, domainId: d.id, name: b.name.trim(), fromAddress: b.from,
    replyTo: b.replyTo ?? null, subject: b.subject.trim(), html: b.html ?? null, text: b.text ?? null,
  }).where(and(eq(mailBroadcasts.id, id), eq(mailBroadcasts.accountId, accountId), eq(mailBroadcasts.status, "draft")))
    .returning();
  if (!rows.length) throw new MailError("Only a draft can be edited.", 409);
  return rows[0]!;
}

/** Queue for sending now, or at `at`. */
export async function sendBroadcast(accountId: string, id: string, at?: Date | null) {
  if (at && at.getTime() <= Date.now()) throw new MailError("The send time must be in the future.");
  const rows = await db.update(mailBroadcasts).set({ status: "queued", scheduledAt: at ?? null })
    .where(and(eq(mailBroadcasts.id, id), eq(mailBroadcasts.accountId, accountId), eq(mailBroadcasts.status, "draft")))
    .returning();
  if (!rows.length) throw new MailError("Only a draft can be sent.", 409);
  return rows[0]!;
}

export async function cancelBroadcast(accountId: string, id: string) {
  const rows = await db.update(mailBroadcasts).set({ status: "cancelled" })
    .where(and(eq(mailBroadcasts.id, id), eq(mailBroadcasts.accountId, accountId), eq(mailBroadcasts.status, "queued")))
    .returning({ id: mailBroadcasts.id });
  if (!rows.length) throw new MailError("Only a broadcast that hasn't started can be cancelled.", 409);
}

/**
 * Commercial email must carry a way out (CAN-SPAM, PECR/GDPR). If the author
 * didn't place {{unsubscribe_url}} themselves, a plain footer is added.
 */
export function withUnsubscribe(html: string | null, text: string | null) {
  const h = html && !html.includes("{{unsubscribe_url}}")
    ? `${html}<p style="margin-top:32px;font-size:12px;color:#888">Don't want these emails? <a href="{{unsubscribe_url}}">Unsubscribe</a>.</p>`
    : html;
  const t = text && !text.includes("{{unsubscribe_url}}") ? `${text}\n\nUnsubscribe: {{unsubscribe_url}}` : text;
  return { html: h, text: t };
}

/**
 * Worker job: turn due broadcasts into one queued message per subscribed
 * contact. Each message's idempotency key is (broadcast, contact), so a
 * crash half-way through and a restart can never email anyone twice.
 */
export async function expandDue(now = new Date()) {
  // A broadcast left 'sending' by a dead worker is resumed, not restarted.
  await db.update(mailBroadcasts).set({ status: "queued" })
    .where(and(eq(mailBroadcasts.status, "sending"), lt(mailBroadcasts.startedAt, new Date(now.getTime() - 15 * 60_000))));

  const due = await db.transaction(async (tx) => {
    const ids = await tx.select({ id: mailBroadcasts.id }).from(mailBroadcasts)
      .where(and(eq(mailBroadcasts.status, "queued"), or(isNull(mailBroadcasts.scheduledAt), lte(mailBroadcasts.scheduledAt, now))))
      .limit(2).for("update", { skipLocked: true });
    if (!ids.length) return [];
    return tx.update(mailBroadcasts).set({ status: "sending", startedAt: now })
      .where(or(...ids.map((i) => eq(mailBroadcasts.id, i.id)))).returning();
  });

  let queued = 0;
  for (const b of due) {
    const body = withUnsubscribe(b.html, b.text);
    let after = "";
    let count = 0;
    while (true) {
      const page = await db.select().from(mailContacts).where(and(
        eq(mailContacts.audienceId, b.audienceId!),
        eq(mailContacts.unsubscribed, false),
        gt(mailContacts.email, after),
      )).orderBy(asc(mailContacts.email)).limit(500);
      if (!page.length) break;
      for (const c of page) {
        await queueEmail({
          accountId: b.accountId,
          broadcastId: b.id,
          contactId: c.id,
          idempotencyKey: `bc:${b.id}:${c.id}`,
          input: {
            from: b.fromAddress,
            to: c.email,
            reply_to: b.replyTo ?? undefined,
            subject: b.subject,
            html: body.html ?? undefined,
            text: body.text ?? undefined,
            variables: {
              first_name: c.firstName ?? "",
              last_name: c.lastName ?? "",
              email: c.email,
              unsubscribe_url: UNSUB_SENTINEL,
            },
          },
        });
        count++;
      }
      after = page.at(-1)!.email;
    }
    await db.update(mailBroadcasts).set({ status: "sent", finishedAt: new Date(), recipients: count })
      .where(eq(mailBroadcasts.id, b.id));
    queued += count;
  }
  return { broadcasts: due.length, queued };
}
