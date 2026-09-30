import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startSmtpCapture } from "../helpers/smtp-capture.mjs";

/** ChatBrace's own mail through its own MTA: signed, and never through the customer queue. */

let smtp, db, sql, s, eq, domains, email, sender, dkimVerify, d;
let accountId;
const SYS = `sys-${Date.now()}.example.com`;

before(async () => {
  smtp = await startSmtpCapture({ port: 2529 });
  Object.assign(process.env, {
    EMAIL_TRANSPORT: "smtp", EMAIL_FROM: `ChatBrace <hello@${SYS}>`,
    MAIL_SMTP_HOST: "127.0.0.1", MAIL_SMTP_PORT: "2529", MAIL_PLATFORM_DOMAIN: "chatbrace.test",
  });
  process.env.DATABASE_URL ??= "postgres://chatbrace:chatbrace@localhost:5432/chatbrace";
  process.env.MAIL_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString("base64");
  ({ db, sql } = await import("../../src/db/index.ts"));
  s = await import("../../src/db/schema.ts");
  ({ eq } = await import("drizzle-orm"));
  domains = await import("../../src/lib/mail/domains.ts");
  email = await import("../../src/lib/email.ts");
  sender = await import("../../src/lib/mail/sender.ts");
  ({ dkimVerify } = await import("mailauth/lib/dkim/verify"));
  const [a] = await db.insert(s.accounts).values({ name: "Founder", billingEmail: "f@sysmail-test.invalid", mailAccess: true }).returning();
  accountId = a.id;
  const created = await domains.createDomain(a.id, SYS);
  await domains.verifyDomain(created.id, { resolveTxt: async () => [[`v=DKIM1; k=rsa; p=${created.dkimPublicKey}`]] });
  [d] = await db.select().from(s.mailDomains).where(eq(s.mailDomains.id, created.id));
});

after(async () => {
  await db.delete(s.accounts).where(eq(s.accounts.id, accountId));
  sender.closeTransport();
  await smtp.close();
  await sql.end();
});

test("a sign-in email goes out signed with the platform's own key", async () => {
  await email.sendVerificationEmail("new.user@example.org", "https://chatbrace.test/verify?token=abc");
  const wire = smtp.messages.find((m) => m.envelope.to.includes("new.user@example.org"));
  assert.ok(wire, "sent over SMTP");
  assert.match(wire.envelope.from, /^system@bounce\.chatbrace\.test$/);
  const r = await dkimVerify(Buffer.from(wire.raw), { resolver: async (name, type) => {
    if (type === "TXT" && name === `${d.dkimSelector}._domainkey.${SYS}`) return [[`v=DKIM1; k=rsa; p=${d.dkimPublicKey}`]];
    const e = new Error("nx"); e.code = "ENOTFOUND"; throw e;
  } });
  assert.equal(r.results[0].status.result, "pass");
});

test("it bypasses the customer queue — nothing written to mail_messages", async () => {
  const before = (await db.select().from(s.mailMessages).where(eq(s.mailMessages.accountId, accountId))).length;
  await email.sendPasswordResetEmail("someone@example.org", "https://chatbrace.test/reset?t=1");
  const after = (await db.select().from(s.mailMessages).where(eq(s.mailMessages.accountId, accountId))).length;
  assert.equal(after, before);
  assert.ok(smtp.messages.some((m) => m.envelope.to.includes("someone@example.org")));
});
