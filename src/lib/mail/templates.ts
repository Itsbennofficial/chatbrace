import { and, desc, eq } from "drizzle-orm";
import { db, mailTemplates } from "@/db";
import { MailError } from "./domains";
import { assertHeaderSafe } from "./addresses";

export type TemplateInput = { name: string; subject: string; html?: string | null; text?: string | null };

function check(t: TemplateInput) {
  if (!t.name?.trim() || t.name.length > 120) throw new MailError("A template needs a name (up to 120 characters).");
  if (!t.subject?.trim()) throw new MailError("A template needs a subject.");
  assertHeaderSafe(t.subject, "The subject");
  if (!t.html && !t.text) throw new MailError("A template needs html, text, or both.");
}

export async function createTemplate(accountId: string, t: TemplateInput) {
  check(t);
  const [row] = await db.insert(mailTemplates).values({
    accountId, name: t.name.trim(), subject: t.subject.trim(), html: t.html ?? null, text: t.text ?? null,
  }).returning();
  return row!;
}

export async function updateTemplate(accountId: string, id: string, t: TemplateInput) {
  check(t);
  const rows = await db.update(mailTemplates).set({
    name: t.name.trim(), subject: t.subject.trim(), html: t.html ?? null, text: t.text ?? null, updatedAt: new Date(),
  }).where(and(eq(mailTemplates.id, id), eq(mailTemplates.accountId, accountId))).returning();
  if (!rows.length) throw new MailError("No such template.", 404);
  return rows[0]!;
}

export const listTemplates = (accountId: string) =>
  db.select().from(mailTemplates).where(eq(mailTemplates.accountId, accountId)).orderBy(desc(mailTemplates.updatedAt));

export async function deleteTemplate(accountId: string, id: string) {
  const rows = await db.delete(mailTemplates)
    .where(and(eq(mailTemplates.id, id), eq(mailTemplates.accountId, accountId))).returning({ id: mailTemplates.id });
  if (!rows.length) throw new MailError("No such template.", 404);
}
