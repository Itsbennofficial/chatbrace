/**
 * Bootstrap ChatBrace's OWN sending domain — the one sign-in, reset and
 * billing emails are signed as. It has to exist before anyone can sign up:
 * sign-up needs a verification email, and that email needs a verified,
 * DKIM-signing domain. Nobody can add one through the dashboard before they
 * can sign in, so this runs from the shell:
 *
 *   node mail-system-domain.mjs                 create (or show) it, print the DNS record, check DNS
 *   node mail-system-domain.mjs --trust-local   LOCAL ONLY: .test/.localhost domains, marked
 *                                               verified without DNS (they can't have any)
 *
 * The domain is taken from EMAIL_FROM. It is owned by a dedicated
 * "ChatBrace (system)" account with no users and no subscription, so no
 * billing job ever touches it.
 */
import { and, eq } from "drizzle-orm";
import { db, sql, accounts, mailDomains } from "@/db";
import { createDomain, dnsRecords, verifyDomain } from "@/lib/mail/domains";
import { mailConfig } from "@/lib/mail/config";

const from = process.env.EMAIL_FROM ?? "";
const address = /<([^>]+)>/.exec(from)?.[1] ?? from;
const domain = address.split("@")[1]?.toLowerCase();
if (!domain) {
  console.error("Set EMAIL_FROM, e.g. EMAIL_FROM=\"ChatBrace <hello@chatbrace.com>\"");
  process.exit(1);
}
const trustLocal = process.argv.includes("--trust-local");
if (trustLocal && !/\.(test|localhost)$/.test(domain)) {
  console.error(`--trust-local is only for .test/.localhost domains, never ${domain}.`);
  process.exit(1);
}

const SYSTEM = "ChatBrace (system)";
let [acct] = await db.select().from(accounts).where(eq(accounts.name, SYSTEM)).limit(1);
if (!acct) {
  [acct] = await db.insert(accounts).values({ name: SYSTEM, billingEmail: `system@${domain}`, mailAccess: true }).returning();
  console.log(`created account "${SYSTEM}"`);
}

let [d] = await db.select().from(mailDomains)
  .where(and(eq(mailDomains.accountId, acct!.id), eq(mailDomains.name, domain))).limit(1);
if (!d) {
  d = await createDomain(acct!.id, domain, { platformRoot: domain === mailConfig.platform });
  console.log(`created sending domain ${domain}`);
}

if (trustLocal) {
  await db.update(mailDomains).set({ status: "verified", verifiedAt: new Date(), lastCheckedAt: new Date(), checkResult: { dkim: "trusted-local", dmarc: "n/a" } })
    .where(eq(mailDomains.id, d.id));
  console.log(`${domain}: marked verified (local .test domain — no DNS exists for it)`);
} else {
  console.log("\nPublish this record at your DNS host:\n");
  for (const r of dnsRecords(d).filter((x) => x.required)) {
    console.log(`  ${r.type}  ${r.name}\n  ${r.value}\n`);
  }
  const r = await verifyDomain(d.id);
  console.log(r.verified ? `${domain}: VERIFIED — system mail will be signed.` : `${domain}: not verified yet (DKIM ${r.dkim}). Re-run once DNS has propagated.`);
}
await sql.end();
