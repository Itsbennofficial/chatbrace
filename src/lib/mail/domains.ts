import { generateKeyPairSync } from "node:crypto";
import { Resolver } from "node:dns/promises";
import { and, eq, ne } from "drizzle-orm";
import { db, mailDomains } from "@/db";
import { encryptSecret } from "./crypto";
import { mailConfig } from "./config";
import { pgCode, UNIQUE_VIOLATION } from "@/lib/pg-errors";

export class MailError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
    this.name = "MailError";
  }
}

const LABEL = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;

/** Lowercase, trimmed, no trailing dot — or a MailError saying why not. */
export function normalizeDomain(input: string, opts: { platformRoot?: boolean } = {}): string {
  const d = input.trim().toLowerCase().replace(/\.$/, "");
  const labels = d.split(".");
  if (d.length > 253 || labels.length < 2 || !labels.every((l) => LABEL.test(l))) {
    throw new MailError("That doesn't look like a domain name, e.g. example.com or mail.example.com.");
  }
  if (!/[a-z]/.test(labels.at(-1)!)) throw new MailError("Use a domain name, not an IP address.");
  // The platform domain and everything under it (bounce., in., mail.) are
  // ChatBrace's own. Only the shell bootstrap may claim the root, for signing
  // our sign-in mail — see worker/mail-system-domain.ts.
  if (d === mailConfig.platform ? !opts.platformRoot : d.endsWith(`.${mailConfig.platform}`)) {
    throw new MailError("That domain belongs to ChatBrace.");
  }
  return d;
}

export type DnsRecord = {
  purpose: "dkim" | "dmarc";
  type: "TXT";
  name: string;
  value: string;
  required: boolean;
  note: string;
};

/**
 * What the customer publishes. ONE required record: the DKIM key.
 *
 * No SPF record is asked of them. The envelope sender is our own bounce
 * domain, so SPF is checked — and passes — there; DMARC alignment comes from
 * the DKIM signature with d=<their domain>. That is one TXT record where
 * most providers ask for three.
 */
export function dnsRecords(d: { name: string; dkimSelector: string; dkimPublicKey: string }): DnsRecord[] {
  return [
    {
      purpose: "dkim", type: "TXT", required: true,
      name: `${d.dkimSelector}._domainkey.${d.name}`,
      value: `v=DKIM1; k=rsa; p=${d.dkimPublicKey}`,
      note: "Signs every message so receivers can tell it really came from you.",
    },
    {
      purpose: "dmarc", type: "TXT", required: false,
      name: `_dmarc.${d.name}`,
      value: "v=DMARC1; p=none;",
      note: "Required by Gmail and Yahoo once you send over 5,000 a day. If you already have a _dmarc record, keep yours.",
    },
  ];
}

/** The public shape of a domain, for the API and the dashboard alike. */
export const domainView = (d: typeof mailDomains.$inferSelect) => ({
  id: d.id,
  name: d.name,
  status: d.status,
  created_at: d.createdAt,
  verified_at: d.verifiedAt,
  open_tracking: d.openTracking,
  click_tracking: d.clickTracking,
  records: dnsRecords(d),
  last_check: d.checkResult,
});

export async function createDomain(accountId: string, input: string, opts: { platformRoot?: boolean } = {}) {
  const name = normalizeDomain(input, opts);

  const takenElsewhere = await db.select({ id: mailDomains.id }).from(mailDomains)
    .where(and(eq(mailDomains.name, name), eq(mailDomains.status, "verified"), ne(mailDomains.accountId, accountId)))
    .limit(1);
  if (takenElsewhere.length) throw new MailError("That domain is already verified on another ChatBrace account.", 409);

  const { publicKey, privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "der" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  const now = new Date();
  // Dated selector: a future key rotation publishes a new selector alongside
  // the old one instead of breaking mail in flight.
  const selector = `cb${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, "0")}`;

  const rows = await db.insert(mailDomains).values({
    accountId,
    name,
    dkimSelector: selector,
    dkimPrivateKeyEnc: encryptSecret(privateKey),
    dkimPublicKey: (publicKey as Buffer).toString("base64"),
  }).onConflictDoNothing().returning();
  if (!rows.length) throw new MailError("You've already added that domain.", 409);
  return rows[0]!;
}

type TxtResolver = { resolveTxt(name: string): Promise<string[][]> };

/**
 * Public resolvers, queried directly and over IPv4: a local cache would keep
 * serving "no such record" for its negative TTL after the customer adds it,
 * and this server's outbound IPv6 is intermittently slow.
 */
export function publicResolver(): TxtResolver {
  const r = new Resolver({ timeout: 4000, tries: 2 });
  r.setServers(["1.1.1.1", "8.8.8.8"]);
  return r;
}

async function txt(resolver: TxtResolver, name: string): Promise<string[]> {
  try {
    // A long DKIM key is split into several strings in ONE record: join them.
    return (await resolver.resolveTxt(name)).map((chunks) => chunks.join(""));
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "ENOTFOUND" || code === "ENODATA") return [];
    throw err;
  }
}

const compact = (s: string) => s.replace(/\s+/g, "");

/** Check DNS and record the result. Verified only when the DKIM key matches exactly. */
export async function verifyDomain(domainId: string, resolver: TxtResolver = publicResolver()) {
  const [d] = await db.select().from(mailDomains).where(eq(mailDomains.id, domainId)).limit(1);
  if (!d) throw new MailError("No such domain.", 404);

  let dkim: "found" | "missing" | "mismatch" | "error" = "missing";
  let dmarc: "found" | "missing" | "error" = "missing";
  try {
    const records = await txt(resolver, `${d.dkimSelector}._domainkey.${d.name}`);
    const keys = records
      .filter((r) => /^v=DKIM1/i.test(r.trim()) || /(^|;)\s*p=/.test(r))
      .map((r) => /(?:^|;)\s*p=([^;]*)/.exec(r)?.[1] ?? "");
    if (keys.some((k) => compact(k) === compact(d.dkimPublicKey))) dkim = "found";
    else if (keys.length) dkim = "mismatch";
  } catch {
    dkim = "error";
  }
  try {
    const records = await txt(resolver, `_dmarc.${d.name}`);
    dmarc = records.some((r) => /^v=DMARC1/i.test(r.trim())) ? "found" : "missing";
  } catch {
    dmarc = "error";
  }

  const verified = dkim === "found";
  const now = new Date();
  try {
    await db.update(mailDomains).set({
      status: verified ? "verified" : d.status === "verified" ? "failed" : "pending",
      verifiedAt: verified ? (d.verifiedAt ?? now) : d.verifiedAt,
      lastCheckedAt: now,
      checkResult: { dkim, dmarc },
    }).where(eq(mailDomains.id, d.id));
  } catch (err) {
    // The partial unique index: another account verified this name first.
    if (pgCode(err) === UNIQUE_VIOLATION) {
      throw new MailError("That domain is already verified on another ChatBrace account.", 409);
    }
    throw err;
  }
  return { verified, dkim, dmarc };
}
