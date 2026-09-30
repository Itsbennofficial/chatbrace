import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, accounts } from "@/db";
import { appRoute, badRequest } from "@/lib/session";

export const dynamic = "force-dynamic";

const Patch = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  billingEmail: z.string().trim().email().max(254).optional(),
  // null = keep until deleted (the default the privacy policy describes).
  retentionDays: z.union([z.null(), z.number().int().min(1).max(3650)]).optional(),
});

export const PATCH = appRoute(async ({ session, req }) => {
  const parsed = Patch.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest("Those settings weren't valid.");
  const d = parsed.data;
  const [row] = await db.update(accounts).set({
    ...(d.name !== undefined && { name: d.name }),
    // The card on file stays bound to the email that created it — changing
    // this only changes where we SEND mail, never what we charge.
    ...(d.billingEmail !== undefined && { billingEmail: d.billingEmail }),
    ...(d.retentionDays !== undefined && { retentionDays: d.retentionDays }),
  }).where(eq(accounts.id, session.accountId)).returning();
  return Response.json({ account: { name: row!.name, billingEmail: row!.billingEmail, retentionDays: row!.retentionDays } });
});

const Del = z.object({ confirm: z.string() });

/**
 * Close the account. Chatbots, knowledge, conversations, users and sessions
 * go with it (cascades). Payment records do NOT — they are SET NULL and kept
 * for as long as tax law requires, as the privacy policy says. There is no
 * Paystack subscription to cancel: renewals are ours, and with the account
 * gone there is nothing left for the job to charge.
 */
export const DELETE = appRoute(async ({ session, req }) => {
  const parsed = Del.safeParse(await req.json().catch(() => null));
  if (!parsed.success || parsed.data.confirm.trim() !== session.accountName.trim()) {
    return badRequest("Type the account name exactly to confirm.");
  }
  await db.delete(accounts).where(eq(accounts.id, session.accountId));
  return Response.json({ ok: true });
});
