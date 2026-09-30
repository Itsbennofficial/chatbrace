import { randomBytes } from "node:crypto";
import { and, eq, isNull, lt, or } from "drizzle-orm";
import { db, accounts, mailApiKeys, mailDomains } from "@/db";
import { sha256 } from "./crypto";
import { MailError } from "./domains";

export type KeyPermission = "sending" | "full";

/**
 * `cbm_` + 256 random bits. Returned ONCE; only its SHA-256 is stored, so a
 * database leak exposes no usable key. A fast hash is right here — the key is
 * long and random, not a password to be brute-forced.
 */
export async function createApiKey(accountId: string, opts: {
  name: string; permission: KeyPermission; domainId?: string | null;
}) {
  if (opts.domainId) {
    const [d] = await db.select({ id: mailDomains.id }).from(mailDomains)
      .where(and(eq(mailDomains.id, opts.domainId), eq(mailDomains.accountId, accountId))).limit(1);
    if (!d) throw new MailError("That domain isn't on this account.", 404);
  }
  const token = `cbm_${randomBytes(32).toString("base64url")}`;
  const [row] = await db.insert(mailApiKeys).values({
    accountId,
    name: opts.name,
    prefix: token.slice(0, 12),
    keyHash: sha256(token),
    permission: opts.permission,
    domainId: opts.domainId ?? null,
  }).returning();
  return { key: row!, token };
}

export type MailPrincipal = {
  keyId: string;
  accountId: string;
  permission: KeyPermission;
  domainId: string | null;
};

/**
 * Bearer token -> principal, or a MailError with the status to return.
 * The account must have ChatBrace Mail early access; everyone else gets a
 * clear "coming soon", not a confusing 401.
 */
export async function authenticateKey(authorization: string | null): Promise<MailPrincipal> {
  const token = /^Bearer\s+(cbm_[A-Za-z0-9_-]{20,})$/.exec(authorization?.trim() ?? "")?.[1];
  if (!token) throw new MailError("Missing or malformed API key. Send Authorization: Bearer cbm_…", 401);

  const [row] = await db.select({ key: mailApiKeys, mailAccess: accounts.mailAccess })
    .from(mailApiKeys)
    .innerJoin(accounts, eq(accounts.id, mailApiKeys.accountId))
    .where(and(eq(mailApiKeys.keyHash, sha256(token)), isNull(mailApiKeys.revokedAt)))
    .limit(1);
  if (!row) throw new MailError("Invalid API key.", 401);
  if (!row.mailAccess) throw new MailError("ChatBrace Mail is coming soon. This account doesn't have early access yet.", 403);

  // Touch last_used_at at most once a minute — not a write per request.
  const minuteAgo = new Date(Date.now() - 60_000);
  void db.update(mailApiKeys).set({ lastUsedAt: new Date() })
    .where(and(eq(mailApiKeys.id, row.key.id), or(isNull(mailApiKeys.lastUsedAt), lt(mailApiKeys.lastUsedAt, minuteAgo))))
    .catch(() => {});

  return {
    keyId: row.key.id,
    accountId: row.key.accountId,
    permission: row.key.permission as KeyPermission,
    domainId: row.key.domainId,
  };
}

export async function revokeApiKey(accountId: string, keyId: string) {
  const rows = await db.update(mailApiKeys).set({ revokedAt: new Date() })
    .where(and(eq(mailApiKeys.id, keyId), eq(mailApiKeys.accountId, accountId), isNull(mailApiKeys.revokedAt)))
    .returning({ id: mailApiKeys.id });
  if (!rows.length) throw new MailError("No such key.", 404);
}
