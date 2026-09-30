import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, mailDomains, mailMessages, mailAttachments, mailEvents, mailTemplates } from "@/db";
import { MAIL_LIMITS } from "./config";
import { MailError } from "./domains";
import {
  assertHeaderSafe, canonical, domainOf, formatMailbox, parseMailbox, parseMailboxes,
} from "./addresses";
import { renderHtml, renderSubject, renderText, type Vars } from "./render";
import { pgCode, UNIQUE_VIOLATION } from "@/lib/pg-errors";

const addressList = z.union([z.string(), z.array(z.string()).max(MAIL_LIMITS.maxRecipients)]);

export const SendEmailInput = z.object({
  from: z.string().min(3).max(320),
  to: addressList,
  cc: addressList.optional(),
  bcc: addressList.optional(),
  reply_to: addressList.optional(),
  subject: z.string().max(MAIL_LIMITS.maxSubject).optional(),
  html: z.string().optional(),
  text: z.string().optional(),
  headers: z.record(z.string(), z.string()).optional(),
  tags: z.array(z.object({
    name: z.string().regex(/^[A-Za-z0-9_-]{1,256}$/),
    value: z.string().regex(/^[A-Za-z0-9_-]{1,256}$/),
  })).max(20).optional(),
  attachments: z.array(z.object({
    filename: z.string().min(1).max(255),
    content: z.string(),                        // base64
    content_type: z.string().max(255).optional(),
  })).max(MAIL_LIMITS.maxAttachments).optional(),
  scheduled_at: z.string().datetime({ offset: true }).optional(),
  template_id: z.string().uuid().optional(),
  variables: z.record(z.string(), z.union([z.string(), z.number(), z.null()])).optional(),
});
export type SendEmailInput = z.infer<typeof SendEmailInput>;

/**
 * Custom headers are an allow-list by construction: X-* only, and never our
 * own X-ChatBrace-*. Anything that shapes routing or authentication — From,
 * Return-Path, DKIM-Signature, Received, List-* — is ours to set, not the
 * caller's, or a key holder could forge them.
 */
function cleanHeaders(input: Record<string, string> | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(input ?? {})) {
    if (!/^X-[A-Za-z0-9-]{1,74}$/.test(name) || /^X-ChatBrace-/i.test(name)) {
      throw new MailError(`Header "${name}" can't be set. Custom headers must start with X- (and not X-ChatBrace-).`);
    }
    assertHeaderSafe(value, `Header ${name}`);
    if (value.length > 998) throw new MailError(`Header ${name} is too long.`);
    out[name] = value;
  }
  return out;
}

function decodeAttachments(list: SendEmailInput["attachments"]) {
  let total = 0;
  return (list ?? []).map((a) => {
    assertHeaderSafe(a.filename, "An attachment filename");
    if (/[\\/]/.test(a.filename)) throw new MailError("Attachment filenames can't contain slashes.");
    if (!/^[A-Za-z0-9+/=\s]*$/.test(a.content)) throw new MailError(`Attachment "${a.filename}" isn't valid base64.`);
    const bytes = Buffer.from(a.content, "base64");
    total += bytes.length;
    if (total > MAIL_LIMITS.maxAttachmentsBytes) throw new MailError("Attachments add up to more than 10 MB.");
    if (a.content_type) assertHeaderSafe(a.content_type, "An attachment content type");
    return {
      filename: a.filename,
      contentType: a.content_type ?? null,
      contentBase64: bytes.toString("base64"),
      size: bytes.length,
    };
  });
}

/**
 * Validate, then queue. Nothing is sent here — the worker hands messages to
 * the MTA — so the API answers in milliseconds and an MTA hiccup is a retry,
 * not a customer-facing error.
 */
export async function queueEmail(opts: {
  accountId: string;
  apiKeyId?: string | null;
  restrictDomainId?: string | null;
  input: SendEmailInput;
  idempotencyKey?: string | null;
  broadcastId?: string | null;
  contactId?: string | null;
}): Promise<{ id: string; duplicate: boolean }> {
  const { accountId, input } = opts;

  // Idempotency: a retried request returns the original message, sends nothing.
  const idem = opts.idempotencyKey?.trim() || null;
  if (idem !== null && (idem.length > 256 || /[\r\n]/.test(idem))) throw new MailError("Idempotency-Key is too long or malformed.");
  if (idem) {
    const [existing] = await db.select({ id: mailMessages.id }).from(mailMessages)
      .where(and(eq(mailMessages.accountId, accountId), eq(mailMessages.idempotencyKey, idem))).limit(1);
    if (existing) return { id: existing.id, duplicate: true };
  }

  // Template, if any, then variables.
  let subject = input.subject;
  let html = input.html;
  let text = input.text;
  if (input.template_id) {
    const [t] = await db.select().from(mailTemplates)
      .where(and(eq(mailTemplates.id, input.template_id), eq(mailTemplates.accountId, accountId))).limit(1);
    if (!t) throw new MailError("No such template.", 404);
    subject ??= t.subject;
    html ??= t.html ?? undefined;
    text ??= t.text ?? undefined;
  }
  const vars: Vars = input.variables ?? {};
  if (!subject) throw new MailError("A subject is required.");
  subject = renderSubject(subject, vars);
  if (!subject) throw new MailError("A subject is required.");
  html = html ? renderHtml(html, vars) : undefined;
  text = text ? renderText(text, vars) : undefined;
  if (!html && !text) throw new MailError("Send html, text, or both.");
  if (Buffer.byteLength((html ?? "") + (text ?? "")) > MAIL_LIMITS.maxBodyBytes) {
    throw new MailError("The message body is over 5 MB.");
  }

  // Sender: a verified domain on THIS account (and on the key's domain, if restricted).
  const from = parseMailbox(input.from, "From");
  const fromDomain = domainOf(from.address);
  const [domain] = await db.select().from(mailDomains)
    .where(and(eq(mailDomains.accountId, accountId), eq(mailDomains.name, fromDomain))).limit(1);
  if (!domain || domain.status !== "verified") {
    throw new MailError(`${fromDomain} isn't a verified domain on this account. Add it and publish its DKIM record first.`, 403);
  }
  if (opts.restrictDomainId && opts.restrictDomainId !== domain.id) {
    throw new MailError(`This API key can only send from its own domain, not ${fromDomain}.`, 403);
  }

  // Recipients: parsed, counted, de-duplicated across to/cc/bcc.
  const to = parseMailboxes(input.to, "To");
  const cc = parseMailboxes(input.cc, "Cc");
  const bcc = parseMailboxes(input.bcc, "Bcc");
  const replyTo = parseMailboxes(input.reply_to, "Reply-To");
  if (to.length === 0) throw new MailError("At least one To address is required.");
  const all = [...to, ...cc, ...bcc].map((m) => canonical(m.address));
  if (new Set(all).size > MAIL_LIMITS.maxRecipients) {
    throw new MailError(`Up to ${MAIL_LIMITS.maxRecipients} recipients per message across to, cc and bcc.`);
  }

  let scheduledAt: Date | null = null;
  if (input.scheduled_at) {
    scheduledAt = new Date(input.scheduled_at);
    const max = Date.now() + 30 * 86_400_000;
    if (scheduledAt.getTime() <= Date.now()) throw new MailError("scheduled_at must be in the future.");
    if (scheduledAt.getTime() > max) throw new MailError("scheduled_at can be at most 30 days ahead.");
  }

  const headers = cleanHeaders(input.headers);
  const attachments = decodeAttachments(input.attachments);

  try {
    return await db.transaction(async (tx) => {
      const [msg] = await tx.insert(mailMessages).values({
        accountId,
        domainId: domain.id,
        apiKeyId: opts.apiKeyId ?? null,
        broadcastId: opts.broadcastId ?? null,
        contactId: opts.contactId ?? null,
        fromAddress: formatMailbox(from),
        to: to.map(formatMailbox),
        cc: cc.map(formatMailbox),
        bcc: bcc.map(formatMailbox),
        replyTo: replyTo.map(formatMailbox),
        subject,
        html: html ?? null,
        text: text ?? null,
        headers,
        tags: input.tags ?? [],
        status: scheduledAt ? "scheduled" : "queued",
        scheduledAt,
        idempotencyKey: idem,
      }).returning({ id: mailMessages.id });

      if (attachments.length) {
        await tx.insert(mailAttachments).values(attachments.map((a) => ({ ...a, messageId: msg!.id })));
      }
      await tx.insert(mailEvents).values({
        messageId: msg!.id, accountId,
        type: scheduledAt ? "scheduled" : "queued",
        data: scheduledAt ? { scheduledAt: scheduledAt.toISOString() } : {},
      });
      return { id: msg!.id, duplicate: false };
    });
  } catch (err) {
    // Two requests with one Idempotency-Key racing: the loser returns the winner.
    if (idem && pgCode(err) === UNIQUE_VIOLATION) {
      const [existing] = await db.select({ id: mailMessages.id }).from(mailMessages)
        .where(and(eq(mailMessages.accountId, accountId), eq(mailMessages.idempotencyKey, idem))).limit(1);
      if (existing) return { id: existing.id, duplicate: true };
    }
    throw err;
  }
}

/** Only a scheduled message that hasn't started sending can be cancelled. */
export async function cancelScheduled(accountId: string, messageId: string) {
  const rows = await db.update(mailMessages).set({ status: "cancelled", updatedAt: new Date() })
    .where(and(eq(mailMessages.id, messageId), eq(mailMessages.accountId, accountId), eq(mailMessages.status, "scheduled")))
    .returning({ id: mailMessages.id });
  if (!rows.length) throw new MailError("Only a scheduled message that hasn't been sent can be cancelled.", 409);
  await db.insert(mailEvents).values({ messageId, accountId, type: "cancelled" });
}
