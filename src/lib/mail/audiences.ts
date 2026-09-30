import { and, asc, eq, gt, sql } from "drizzle-orm";
import { db, mailAudiences, mailContacts } from "@/db";
import { MailError } from "./domains";
import { canonical, isEmail } from "./addresses";

export async function createAudience(accountId: string, name: string) {
  const n = name.trim();
  if (!n || n.length > 120) throw new MailError("Give the audience a name (up to 120 characters).");
  const [a] = await db.insert(mailAudiences).values({ accountId, name: n }).returning();
  return a!;
}

export async function listAudiences(accountId: string) {
  return db.select({
    id: mailAudiences.id,
    name: mailAudiences.name,
    createdAt: mailAudiences.createdAt,
    contacts: sql<number>`(select count(*)::int from mail_contacts c where c.audience_id = ${mailAudiences.id})`,
    subscribed: sql<number>`(select count(*)::int from mail_contacts c where c.audience_id = ${mailAudiences.id} and not c.unsubscribed)`,
  }).from(mailAudiences).where(eq(mailAudiences.accountId, accountId)).orderBy(asc(mailAudiences.createdAt));
}

export async function ownedAudience(accountId: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [a] = await db.select().from(mailAudiences)
    .where(and(eq(mailAudiences.id, id), eq(mailAudiences.accountId, accountId))).limit(1);
  return a ?? null;
}

export type ContactInput = { email: string; first_name?: string | null; last_name?: string | null; unsubscribed?: boolean };

const nameField = (v: string | null | undefined) => {
  const t = v?.trim();
  if (!t) return null;
  if (/[\r\n]/.test(t) || t.length > 120) throw new MailError("Names are single-line, up to 120 characters.");
  return t;
};

/**
 * Add or update a contact. Re-adding someone does NOT re-subscribe them: an
 * unsubscribe can only be undone by setting unsubscribed=false explicitly,
 * never by an import that happens to contain their address.
 */
export async function upsertContact(accountId: string, audienceId: string, input: ContactInput) {
  const email = canonical(input.email);
  if (!isEmail(email)) throw new MailError(`"${input.email}" isn't a valid email address.`);
  const values = {
    audienceId, accountId, email,
    firstName: nameField(input.first_name),
    lastName: nameField(input.last_name),
    ...(input.unsubscribed === true ? { unsubscribed: true, unsubscribedAt: new Date() } : {}),
  };
  const [row] = await db.insert(mailContacts).values(values)
    .onConflictDoUpdate({
      target: [mailContacts.audienceId, mailContacts.email],
      set: {
        firstName: values.firstName ?? sql`${mailContacts.firstName}`,
        lastName: values.lastName ?? sql`${mailContacts.lastName}`,
        ...(input.unsubscribed === true ? { unsubscribed: true, unsubscribedAt: new Date() } : {}),
        ...(input.unsubscribed === false ? { unsubscribed: false, unsubscribedAt: null } : {}),
      },
    })
    .returning();
  return row!;
}

/** Paste-in import: "email,first,last" per line. Invalid lines are reported, not fatal. */
export async function importContacts(accountId: string, audienceId: string, csv: string) {
  const lines = csv.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length > 10_000) throw new MailError("Up to 10,000 contacts per import.");
  let added = 0;
  const invalid: string[] = [];
  for (const line of lines) {
    const [email, first, last] = line.split(",").map((x) => x?.trim().replace(/^"|"$/g, ""));
    if (!email || /^email$/i.test(email)) continue; // header row
    try {
      await upsertContact(accountId, audienceId, { email, first_name: first, last_name: last });
      added++;
    } catch {
      if (invalid.length < 20) invalid.push(line.slice(0, 80));
    }
  }
  return { added, invalid };
}

export async function listContacts(accountId: string, audienceId: string, after?: string, limit = 100) {
  return db.select().from(mailContacts)
    .where(and(
      eq(mailContacts.accountId, accountId),
      eq(mailContacts.audienceId, audienceId),
      ...(after ? [gt(mailContacts.email, after)] : []),
    ))
    .orderBy(asc(mailContacts.email)).limit(Math.min(limit, 500));
}

export async function deleteContact(accountId: string, contactId: string) {
  const rows = await db.delete(mailContacts)
    .where(and(eq(mailContacts.id, contactId), eq(mailContacts.accountId, accountId)))
    .returning({ id: mailContacts.id });
  if (!rows.length) throw new MailError("No such contact.", 404);
}
