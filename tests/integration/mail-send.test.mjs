import { test, describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { startSmtpCapture } from "../helpers/smtp-capture.mjs";

/**
 * ChatBrace Mail, from API call to the bytes on the wire. The SMTP capture
 * records exactly what was transmitted; DKIM is verified by mailauth the way
 * a receiving server would, with DNS answered from our own database.
 */

let smtp, db, sql, s, eq, and, domains, keys, send, sender, warmup, settings, tracking, unsub, dkimVerify;
const created = [];
let savedWarmup;

before(async () => {
  smtp = await startSmtpCapture({ port: 2526 });
  process.env.MAIL_SMTP_HOST = "127.0.0.1";
  process.env.MAIL_SMTP_PORT = "2526";
  process.env.MAIL_PLATFORM_DOMAIN = "chatbrace.test";
  process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";
  process.env.DATABASE_URL ??= "postgres://chatbrace:chatbrace@localhost:5432/chatbrace";
  process.env.MAIL_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString("base64");

  ({ db, sql } = await import("../../src/db/index.ts"));
  s = await import("../../src/db/schema.ts");
  ({ eq, and } = await import("drizzle-orm"));
  domains = await import("../../src/lib/mail/domains.ts");
  keys = await import("../../src/lib/mail/keys.ts");
  send = await import("../../src/lib/mail/send.ts");
  sender = await import("../../src/lib/mail/sender.ts");
  warmup = await import("../../src/lib/mail/warmup.ts");
  settings = await import("../../src/lib/settings.ts");
  tracking = await import("../../src/lib/mail/tracking.ts");
  unsub = await import("../../src/lib/mail/unsubscribe.ts");
  ({ dkimVerify } = await import("mailauth/lib/dkim/verify"));

  // The warm-up setting is global: remember it and put it back afterwards.
  savedWarmup = await settings.getSetting("mail_warmup_started_at");
});

after(async () => {
  if (savedWarmup === null) await db.delete(s.appSettings).where(eq(s.appSettings.key, "mail_warmup_started_at"));
  else await settings.setSetting("mail_warmup_started_at", savedWarmup);
  for (const id of created) await db.delete(s.accounts).where(eq(s.accounts.id, id));
  sender.closeTransport();
  await smtp.close();
  await sql.end();
  await (await import("../../src/lib/ratelimit.ts")).closeRedis();
});

beforeEach(async () => {
  smtp.clear();
  // Warm-up started 30 days ago: the ceiling is the full 5,000 unless a test says otherwise.
  await settings.setSetting("mail_warmup_started_at", new Date(Date.now() - 30 * 86_400_000).toISOString());
});

/** DNS answered from the database, as the customer's DNS would once they publish. */
function resolverFor(domainRow) {
  return async (name, type) => {
    if (type === "TXT" && name === `${domainRow.dkimSelector}._domainkey.${domainRow.name}`) {
      return [[`v=DKIM1; k=rsa; p=${domainRow.dkimPublicKey}`]];
    }
    const err = new Error("not found"); err.code = "ENOTFOUND"; throw err;
  };
}
const txtResolver = (d) => ({ resolveTxt: (name) => resolverFor(d)(name, "TXT") });

async function account(label, { mailAccess = true } = {}) {
  const [a] = await db.insert(s.accounts).values({
    name: label, billingEmail: `${label}@mail-test.invalid`, mailAccess,
  }).returning();
  created.push(a.id);
  return a;
}

async function verifiedDomain(accountId, name) {
  const d = await domains.createDomain(accountId, name);
  const r = await domains.verifyDomain(d.id, txtResolver(d));
  assert.equal(r.verified, true);
  return (await db.select().from(s.mailDomains).where(eq(s.mailDomains.id, d.id)))[0];
}

const message = async (id) => (await db.select().from(s.mailMessages).where(eq(s.mailMessages.id, id)))[0];
const events = async (id) => (await db.select().from(s.mailEvents).where(eq(s.mailEvents.messageId, id))).map((e) => e.type);
const uniq = () => `${Date.now()}${Math.random().toString(36).slice(2, 6)}`;

/* ------------------------------------------------------------ domains */

describe("domains", () => {
  test("names are normalised, and bad or reserved ones refused", () => {
    assert.equal(domains.normalizeDomain(" Mail.Example.COM. "), "mail.example.com");
    // Only the system bootstrap may claim the platform root; subdomains never.
    assert.equal(domains.normalizeDomain("chatbrace.test", { platformRoot: true }), "chatbrace.test");
    assert.throws(() => domains.normalizeDomain("bounce.chatbrace.test", { platformRoot: true }));
    for (const bad of ["localhost", "1.2.3.4", "exa_mple.com", "-a.com", "chatbrace.test", "x.chatbrace.test", "a..com"]) {
      assert.throws(() => domains.normalizeDomain(bad), undefined, bad);
    }
  });

  test("verification needs the EXACT published key", async () => {
    const a = await account(`dom-${uniq()}`);
    const d = await domains.createDomain(a.id, `v-${uniq()}.example.com`);
    assert.equal((await domains.verifyDomain(d.id, { resolveTxt: async () => { const e = new Error(); e.code = "ENOTFOUND"; throw e; } })).dkim, "missing");
    assert.equal((await domains.verifyDomain(d.id, { resolveTxt: async () => [["v=DKIM1; k=rsa; p=MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAwrong"]] })).dkim, "mismatch");
    // A 2048-bit key published as several strings in one record must still match.
    const chunks = `v=DKIM1; k=rsa; p=${d.dkimPublicKey}`.match(/.{1,200}/g);
    const ok = await domains.verifyDomain(d.id, { resolveTxt: async () => [chunks] });
    assert.equal(ok.verified, true);
  });

  test("a domain verified on one account can't be verified on another", async () => {
    const name = `shared-${uniq()}.example.com`;
    const a = await account(`own-${uniq()}`);
    await verifiedDomain(a.id, name);
    const b = await account(`other-${uniq()}`);
    await assert.rejects(domains.createDomain(b.id, name), /already verified on another/);
  });

  test("the DKIM private key is encrypted at rest", async () => {
    const a = await account(`enc-${uniq()}`);
    const d = await domains.createDomain(a.id, `enc-${uniq()}.example.com`);
    assert.doesNotMatch(d.dkimPrivateKeyEnc, /BEGIN PRIVATE KEY/);
    assert.match(d.dkimPrivateKeyEnc, /^v1\./);
  });
});

/* ------------------------------------------------------------ API keys */

describe("API keys", () => {
  test("a key authenticates, and only its hash is stored", async () => {
    const a = await account(`key-${uniq()}`);
    const { key, token } = await keys.createApiKey(a.id, { name: "k", permission: "sending" });
    assert.match(token, /^cbm_/);
    assert.notEqual(key.keyHash, token);
    const p = await keys.authenticateKey(`Bearer ${token}`);
    assert.equal(p.accountId, a.id);
  });

  test("revoked, malformed and no-early-access keys are refused with the right status", async () => {
    const a = await account(`key2-${uniq()}`);
    const { key, token } = await keys.createApiKey(a.id, { name: "k", permission: "full" });
    await keys.revokeApiKey(a.id, key.id);
    await assert.rejects(keys.authenticateKey(`Bearer ${token}`), (e) => e.status === 401);
    await assert.rejects(keys.authenticateKey("Bearer nope"), (e) => e.status === 401);
    const closed = await account(`key3-${uniq()}`, { mailAccess: false });
    const k2 = await keys.createApiKey(closed.id, { name: "k", permission: "full" });
    await assert.rejects(keys.authenticateKey(`Bearer ${k2.token}`), (e) => e.status === 403 && /coming soon/i.test(e.message));
  });
});

/* ------------------------------------------------------------ validation */

describe("what the send API refuses", () => {
  let a, d;
  before(async () => {
    a = await account(`val-${uniq()}`);
    d = await verifiedDomain(a.id, `val-${uniq()}.example.com`);
  });
  const base = () => ({ from: `hi@${d.name}`, to: "reader@example.org", subject: "Hello", text: "Body" });
  const q = (input, extra = {}) => send.queueEmail({ accountId: a.id, input: { ...base(), ...input }, ...extra });

  test("an unverified or foreign From domain", async () => {
    await assert.rejects(q({ from: "hi@not-mine.example.com" }), (e) => e.status === 403);
  });
  test("header injection through the subject", async () => {
    await assert.rejects(q({ subject: "Hi\r\nBcc: victim@example.org" }), /line breaks/);
  });
  test("injection through a template variable in the subject", async () => {
    await assert.rejects(q({ subject: "Hi {{name}}", variables: { name: "x\nBcc: v@example.org" } }), /line breaks/);
  });
  test("headers outside the X- allow-list, and our own X-ChatBrace-", async () => {
    await assert.rejects(q({ headers: { "Return-Path": "a@b.c" } }), /can't be set/);
    await assert.rejects(q({ headers: { "X-ChatBrace-Message-Id": "x" } }), /can't be set/);
    await assert.rejects(q({ headers: { "X-Ok": "a\r\nFrom: evil@x.com" } }), /line breaks/);
  });
  test("more than 50 recipients", async () => {
    const to = Array.from({ length: 51 }, (_, i) => `r${i}@example.org`);
    await assert.rejects(q({ to }), /50 recipients/);
  });
  test("a schedule in the past", async () => {
    await assert.rejects(q({ scheduled_at: new Date(Date.now() - 60_000).toISOString() }), /future/);
  });
  test("an Idempotency-Key replays the first message instead of sending twice", async () => {
    const k = `idem-${uniq()}`;
    const one = await q({}, { idempotencyKey: k });
    const [two, three] = await Promise.all([q({}, { idempotencyKey: k }), q({}, { idempotencyKey: k })]);
    assert.equal(two.id, one.id);
    assert.equal(three.id, one.id);
    assert.equal(two.duplicate, true);
  });
  test("a key restricted to one domain can't send from another", async () => {
    const other = await verifiedDomain(a.id, `val2-${uniq()}.example.com`);
    await assert.rejects(q({ from: `x@${other.name}` }, { restrictDomainId: d.id }), (e) => e.status === 403);
  });
});

/* ------------------------------------------------------------ the wire */

describe("what goes over the wire", () => {
  let a, d;
  before(async () => {
    a = await account(`wire-${uniq()}`);
    d = await verifiedDomain(a.id, `wire-${uniq()}.example.com`);
  });

  test("DKIM verifies as a receiving server would, and Bcc never appears", async () => {
    const { id } = await send.queueEmail({ accountId: a.id, input: {
      from: `Ada <ada@${d.name}>`, to: "reader@example.org", bcc: "secret@example.org",
      subject: "Signed hello", html: "<p>Hi there</p>", text: "Hi there",
    } });
    const r = await sender.sendDue(new Date());
    assert.equal(r.sent >= 1, true, JSON.stringify(r));

    // Header NAMES are case-insensitive, and nodemailer writes X-Chatbrace-Message-Id.
    const wire = smtp.messages.find((m) => new RegExp(`^X-ChatBrace-Message-Id: ${id}$`, "im").test(m.raw));
    assert.ok(wire, "message reached the MTA");
    assert.doesNotMatch(wire.raw, /^bcc:/im, "no Bcc header on the wire");
    assert.ok(!wire.raw.includes("secret@example.org"), "the hidden address is nowhere in the bytes");
    assert.deepEqual(wire.envelope.to.sort(), ["reader@example.org", "secret@example.org"], "but it IS delivered");
    assert.match(wire.envelope.from, new RegExp(`^b-${id}-[0-9a-f]{12}@bounce\\.chatbrace\\.test$`));

    const result = await dkimVerify(Buffer.from(wire.raw), { resolver: resolverFor(d) });
    const sig = result.results.find((x) => x.signingDomain === d.name);
    assert.ok(sig, "signed with the customer's domain");
    assert.equal(sig.status.result, "pass", JSON.stringify(sig.status));

    const m = await message(id);
    assert.equal(m.status, "sent");
    assert.equal(m.mtaQueueId, wire.queueId, "the MTA's queue id is kept for delivery events");
  });

  test("a tampered body fails DKIM — the signature really covers it", async () => {
    const { id } = await send.queueEmail({ accountId: a.id, input: {
      from: `ada@${d.name}`, to: "reader@example.org", subject: "Tamper", text: "Pay invoice 100",
    } });
    await sender.sendDue(new Date());
    const wire = smtp.messages.find((m) => m.raw.includes(id));
    const tampered = wire.raw.replace("Pay invoice 100", "Pay invoice 999");
    const result = await dkimVerify(Buffer.from(tampered), { resolver: resolverFor(d) });
    assert.notEqual(result.results[0].status.result, "pass");
  });

  test("attachments go out once, then are deleted from our database", async () => {
    const { id } = await send.queueEmail({ accountId: a.id, input: {
      from: `ada@${d.name}`, to: "reader@example.org", subject: "File", text: "See attached",
      attachments: [{ filename: "hello.txt", content: Buffer.from("hello attachment").toString("base64") }],
    } });
    await sender.sendDue(new Date());
    const wire = smtp.messages.find((m) => m.raw.includes(id));
    assert.match(wire.raw, /filename="?hello\.txt/);
    const left = await db.select().from(s.mailAttachments).where(eq(s.mailAttachments.messageId, id));
    assert.equal(left.length, 0);
  });
});

/* ------------------------------------------------------------ warm-up */

describe("the warm-up ceiling", () => {
  test("the ramp", () => {
    const start = new Date("2026-10-01T00:00:00Z");
    assert.equal(warmup.dailyCap(null, new Date()), 0, "not started: nothing sends");
    assert.equal(warmup.dailyCap(start, new Date("2026-10-01T12:00:00Z")), 50);
    assert.equal(warmup.dailyCap(start, new Date("2026-10-03T12:00:00Z")), 200);
    assert.equal(warmup.dailyCap(start, new Date("2026-12-01T00:00:00Z")), 5000, "then holds at the maximum");
  });

  test("before warm-up starts, queued mail stays queued and nothing is sent", async () => {
    await db.delete(s.appSettings).where(eq(s.appSettings.key, "mail_warmup_started_at"));
    const a = await account(`cold-${uniq()}`);
    const d = await verifiedDomain(a.id, `cold-${uniq()}.example.com`);
    const { id } = await send.queueEmail({ accountId: a.id, input: { from: `x@${d.name}`, to: "r@example.org", subject: "s", text: "t" } });
    const r = await sender.sendDue(new Date());
    assert.equal(r.ceiling, 0);
    assert.equal(r.claimed, 0);
    assert.equal((await message(id)).status, "queued");
    assert.equal(smtp.messages.length, 0);
  });

  test("past the day's ceiling, mail waits for tomorrow without using up an attempt", async () => {
    // Deterministic: whatever was sent today, leave room for exactly 10 more.
    const saved = await settings.getSetting("mail_daily_cap_max");
    const already = await warmup.sentToday(new Date());
    await settings.setSetting("mail_daily_cap_max", String(already + 10));
    try {
      const a = await account(`cap-${uniq()}`);
      const d = await verifiedDomain(a.id, `cap-${uniq()}.example.com`);
      const to = Array.from({ length: 20 }, (_, i) => `r${i}@example.org`);
      const { id } = await send.queueEmail({ accountId: a.id, input: { from: `x@${d.name}`, to, subject: "s", text: "t" } });
      const r = await sender.sendDue(new Date());
      const m = await message(id);
      assert.equal(m.status, "queued", "not sent: 20 recipients don't fit in 10");
      assert.equal(m.attempts, 0, "a deferral is not an attempt");
      assert.ok(m.scheduledAt > new Date(), "rescheduled for tomorrow");
      assert.ok(r.deferred >= 1);
      assert.ok(!smtp.messages.some((w) => w.raw.includes(id)));
    } finally {
      if (saved === null) await db.delete(s.appSettings).where(eq(s.appSettings.key, "mail_daily_cap_max"));
      else await settings.setSetting("mail_daily_cap_max", saved);
    }
  });
});

/* ------------------------------------------------------------ suppression + failures */

describe("suppression and failure", () => {
  let a, d;
  before(async () => {
    a = await account(`sup-${uniq()}`);
    d = await verifiedDomain(a.id, `sup-${uniq()}.example.com`);
  });

  test("a suppressed recipient is dropped at send time, the rest still get it", async () => {
    await db.insert(s.mailSuppressions).values({ accountId: a.id, email: "gone@example.org", reason: "hard_bounce" });
    const { id } = await send.queueEmail({ accountId: a.id, input: { from: `x@${d.name}`, to: ["gone@example.org", "here@example.org"], subject: "s", text: "t" } });
    await sender.sendDue(new Date());
    const wire = smtp.messages.find((m) => m.raw.includes(id));
    assert.deepEqual(wire.envelope.to, ["here@example.org"]);
    assert.ok((await events(id)).includes("suppressed"));
  });

  test("suppression is per account: another customer can still mail that address", async () => {
    const b = await account(`sup2-${uniq()}`);
    const db2 = await verifiedDomain(b.id, `sup2-${uniq()}.example.com`);
    const { id } = await send.queueEmail({ accountId: b.id, input: { from: `x@${db2.name}`, to: "gone@example.org", subject: "s", text: "t" } });
    await sender.sendDue(new Date());
    assert.ok(smtp.messages.some((m) => m.raw.includes(id)));
  });

  test("when every recipient is suppressed nothing is sent", async () => {
    const { id } = await send.queueEmail({ accountId: a.id, input: { from: `x@${d.name}`, to: "gone@example.org", subject: "s", text: "t" } });
    await sender.sendDue(new Date());
    assert.equal((await message(id)).status, "suppressed");
    assert.ok(!smtp.messages.some((m) => m.raw.includes(id)));
  });

  test("an unreachable MTA is a retry with backoff, not a lost message", async () => {
    const { id } = await send.queueEmail({ accountId: a.id, input: { from: `x@${d.name}`, to: "r@example.org", subject: "s", text: "t" } });
    sender.closeTransport();
    process.env.MAIL_SMTP_PORT = "2599"; // nothing listens here
    await sender.sendDue(new Date());
    sender.closeTransport();
    process.env.MAIL_SMTP_PORT = "2526";
    const m = await message(id);
    assert.equal(m.status, "queued");
    assert.ok(m.scheduledAt > new Date(), "retry scheduled later");
    assert.ok(m.lastError);
  });

  test("a permanent 5xx from the MTA fails the message and records why", async () => {
    const { id } = await send.queueEmail({ accountId: a.id, input: { from: `x@${d.name}`, to: "r@example.org", subject: "s", text: "t" } });
    smtp.reject(552);
    await sender.sendDue(new Date());
    const m = await message(id);
    assert.equal(m.status, "failed");
    assert.ok((await events(id)).includes("failed"));
  });
});

/* ------------------------------------------------------------ tracking + unsubscribe */

describe("tracking and unsubscribe", () => {
  test("click links are signed; a tampered one is refused; mailto is left alone", async () => {
    const id = "5e0b1f7e-1111-4222-8333-444455556666";
    const html = `<a href="https://shop.example/a?x=1&amp;y=2">Buy</a> <a href="mailto:hi@x.org">Mail</a>`;
    const out = tracking.trackLinks(html, id);
    assert.match(out, /mailto:hi@x\.org/);
    const link = /href="([^"]+\/api\/mail\/t\/c\/[^"]+)"/.exec(out)[1];
    const token = link.split("/").pop();
    assert.deepEqual(tracking.parseClickToken(token), { messageId: id, destination: "https://shop.example/a?x=1&y=2" });
    const parts = token.split(".");
    const evil = `${parts[0]}.${Buffer.from("https://evil.example").toString("base64url")}.${parts[2]}`;
    assert.equal(tracking.parseClickToken(evil), null, "no open redirect");
  });

  test("the click route redirects only signed links", async () => {
    const { GET } = await import("../../src/app/api/mail/t/c/[token]/route.ts");
    const bad = await GET(new Request("http://x"), { params: Promise.resolve({ token: "junk" }) });
    assert.equal(bad.status, 404);
  });

  test("unsubscribe: GET only asks, POST does it, and transactional mail still flows", async () => {
    const a = await account(`un-${uniq()}`);
    const d = await verifiedDomain(a.id, `un-${uniq()}.example.com`);
    const [aud1] = await db.insert(s.mailAudiences).values({ accountId: a.id, name: "News" }).returning();
    const [aud2] = await db.insert(s.mailAudiences).values({ accountId: a.id, name: "Offers" }).returning();
    const [c1] = await db.insert(s.mailContacts).values({ audienceId: aud1.id, accountId: a.id, email: "sub@example.org" }).returning();
    await db.insert(s.mailContacts).values({ audienceId: aud2.id, accountId: a.id, email: "sub@example.org" });
    const { id } = await send.queueEmail({ accountId: a.id, contactId: c1.id, input: { from: `x@${d.name}`, to: "sub@example.org", subject: "News", html: "<p>News</p>" } });
    await sender.sendDue(new Date());

    const wire = smtp.messages.find((m) => m.raw.includes(id));
    assert.match(wire.raw, /^List-Unsubscribe-Post: List-Unsubscribe=One-Click/im);
    const url = /List-Unsubscribe: <([^>]+)>/i.exec(wire.raw.replace(/\r\n\s+/g, " "))[1];
    const token = url.split("/").pop();

    const route = await import("../../src/app/api/mail/u/[token]/route.ts");
    await route.GET(new Request(url), { params: Promise.resolve({ token }) });
    let contacts = await db.select().from(s.mailContacts).where(eq(s.mailContacts.email, "sub@example.org"));
    assert.ok(contacts.filter((c) => c.accountId === a.id).every((c) => !c.unsubscribed), "a link scanner's GET changes nothing");

    const res = await route.POST(new Request(url, { method: "POST", body: "List-Unsubscribe=One-Click" }), { params: Promise.resolve({ token }) });
    assert.equal(res.status, 200);
    contacts = (await db.select().from(s.mailContacts).where(eq(s.mailContacts.email, "sub@example.org"))).filter((c) => c.accountId === a.id);
    assert.ok(contacts.every((c) => c.unsubscribed), "off every list of this sender");

    const sup = await db.select().from(s.mailSuppressions).where(and(eq(s.mailSuppressions.accountId, a.id), eq(s.mailSuppressions.email, "sub@example.org")));
    assert.equal(sup.length, 0, "not suppressed: receipts and password resets still reach them");
  });
});
