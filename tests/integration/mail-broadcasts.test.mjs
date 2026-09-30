import { test, describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { startSmtpCapture } from "../helpers/smtp-capture.mjs";

let smtp, db, sql, s, eq, and, domains, send, sender, settings, aud, bc, tpl;
const created = [];
let savedWarmup;

before(async () => {
  smtp = await startSmtpCapture({ port: 2528 });
  Object.assign(process.env, { MAIL_SMTP_HOST: "127.0.0.1", MAIL_SMTP_PORT: "2528", MAIL_PLATFORM_DOMAIN: "chatbrace.test", NEXT_PUBLIC_SITE_URL: "http://localhost:3000" });
  process.env.DATABASE_URL ??= "postgres://chatbrace:chatbrace@localhost:5432/chatbrace";
  process.env.MAIL_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString("base64");
  ({ db, sql } = await import("../../src/db/index.ts"));
  s = await import("../../src/db/schema.ts");
  ({ eq, and } = await import("drizzle-orm"));
  domains = await import("../../src/lib/mail/domains.ts");
  send = await import("../../src/lib/mail/send.ts");
  sender = await import("../../src/lib/mail/sender.ts");
  settings = await import("../../src/lib/settings.ts");
  aud = await import("../../src/lib/mail/audiences.ts");
  bc = await import("../../src/lib/mail/broadcasts.ts");
  tpl = await import("../../src/lib/mail/templates.ts");
  savedWarmup = await settings.getSetting("mail_warmup_started_at");
  await settings.setSetting("mail_warmup_started_at", new Date(Date.now() - 30 * 86_400_000).toISOString());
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

beforeEach(() => smtp.clear());
const uniq = () => `${Date.now()}${Math.random().toString(36).slice(2, 6)}`;

async function setup(label) {
  const [a] = await db.insert(s.accounts).values({ name: label, billingEmail: `${label}@bc-test.invalid`, mailAccess: true }).returning();
  created.push(a.id);
  const d = await domains.createDomain(a.id, `${label}.example.com`);
  assert.ok((await domains.verifyDomain(d.id, { resolveTxt: async () => [[`v=DKIM1; k=rsa; p=${d.dkimPublicKey}`]] })).verified);
  return { a, d };
}

describe("contacts", () => {
  test("upsert is per audience, and re-adding never re-subscribes someone", async () => {
    const { a } = await setup(`ct-${uniq()}`);
    const list = await aud.createAudience(a.id, "News");
    await aud.upsertContact(a.id, list.id, { email: "Ada@Example.org", first_name: "Ada" });
    await aud.upsertContact(a.id, list.id, { email: "ada@example.org", unsubscribed: true });
    await aud.upsertContact(a.id, list.id, { email: "ada@example.org", first_name: "Ada L" }); // an import, say
    const rows = await aud.listContacts(a.id, list.id);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].unsubscribed, true, "still unsubscribed");
    assert.equal(rows[0].firstName, "Ada L");
  });

  test("CSV import reports bad lines instead of failing the whole import", async () => {
    const { a } = await setup(`imp-${uniq()}`);
    const list = await aud.createAudience(a.id, "Imported");
    const r = await aud.importContacts(a.id, list.id, "email,first,last\nx@example.org,X,Y\nnot-an-email\ny@example.org");
    assert.equal(r.added, 2);
    assert.deepEqual(r.invalid, ["not-an-email"]);
  });
});

describe("broadcasts", () => {
  test("one message per SUBSCRIBED contact, personalised, with its own working unsubscribe", async () => {
    const { a, d } = await setup(`bc-${uniq()}`);
    const list = await aud.createAudience(a.id, "Customers");
    await aud.upsertContact(a.id, list.id, { email: "one@example.org", first_name: "Wanjiru" });
    await aud.upsertContact(a.id, list.id, { email: "two@example.org", first_name: "<script>alert(1)</script>" });
    await aud.upsertContact(a.id, list.id, { email: "gone@example.org", unsubscribed: true });

    const b = await bc.createBroadcast(a.id, { name: "Launch", audienceId: list.id, from: `news@${d.name}`,
      subject: "Hi {{first_name}}", html: "<p>Hello {{first_name}}</p>", text: "Hello {{first_name}}" });
    await bc.sendBroadcast(a.id, b.id);
    const r = await bc.expandDue(new Date());
    assert.equal(r.queued, 2, "the unsubscribed contact is skipped");

    await sender.sendDue(new Date());
    const toOne = smtp.messages.find((m) => m.envelope.to.includes("one@example.org"));
    const toTwo = smtp.messages.find((m) => m.envelope.to.includes("two@example.org"));
    assert.ok(toOne && toTwo);
    assert.match(toOne.raw, /Subject: Hi Wanjiru/);
    // In the HTML part a name must be escaped. (The subject and the text/plain
    // part legitimately carry it verbatim: both are plain text to a mail client.)
    const { simpleParser } = await import("mailparser");
    const parsedTwo = await simpleParser(toTwo.raw);
    assert.ok(!parsedTwo.html.includes("<script>"), "no live markup in the HTML part");
    assert.ok(parsedTwo.html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"), "escaped instead");
    assert.equal(parsedTwo.text.trim().split("\n")[0], "Hello <script>alert(1)</script>", "plain text stays plain");

    // No sentinel leaks; a real signed link in the body and the header.
    const flat = toOne.raw.replace(/=\r\n/g, "").replace(/=3D/g, "=");
    assert.ok(!flat.includes("%%CB_UNSUBSCRIBE_URL%%"));
    const url = /List-Unsubscribe: <([^>]+)>/i.exec(toOne.raw.replace(/\r\n\s+/g, " "))[1];
    assert.ok(flat.includes(url), "the footer links to the same signed URL as the header");
    const token = url.split("/").pop();
    const route = await import("../../src/app/api/mail/u/[token]/route.ts");
    await route.POST(new Request(url, { method: "POST" }), { params: Promise.resolve({ token }) });
    const [c] = (await aud.listContacts(a.id, list.id)).filter((x) => x.email === "one@example.org");
    assert.equal(c.unsubscribed, true);
  });

  test("a crash mid-expansion resumes without emailing anyone twice", async () => {
    const { a, d } = await setup(`crash-${uniq()}`);
    const list = await aud.createAudience(a.id, "Big");
    for (let i = 0; i < 30; i++) await aud.upsertContact(a.id, list.id, { email: `p${i}@example.org` });
    const b = await bc.createBroadcast(a.id, { name: "x", audienceId: list.id, from: `n@${d.name}`, subject: "s", text: "t" });
    await bc.sendBroadcast(a.id, b.id);
    await bc.expandDue(new Date());
    // Pretend the worker died after expanding: back to queued, started long ago.
    await db.update(s.mailBroadcasts).set({ status: "sending", startedAt: new Date(Date.now() - 3_600_000) }).where(eq(s.mailBroadcasts.id, b.id));
    await bc.expandDue(new Date());
    await bc.expandDue(new Date());
    const msgs = await db.select().from(s.mailMessages).where(eq(s.mailMessages.broadcastId, b.id));
    assert.equal(msgs.length, 30);
    assert.equal(new Set(msgs.map((m) => m.contactId)).size, 30);
  });

  test("the unsubscribe footer is added once, and not when the author placed the link", () => {
    const auto = bc.withUnsubscribe("<p>Hi</p>", "Hi");
    assert.match(auto.html, /\{\{unsubscribe_url\}\}/);
    assert.match(auto.text, /Unsubscribe: \{\{unsubscribe_url\}\}/);
    const own = bc.withUnsubscribe('<a href="{{unsubscribe_url}}">Leave</a>', null);
    assert.equal(own.html.match(/unsubscribe_url/g).length, 1);
  });

  test("a draft from an unverified domain or someone else's audience is refused", async () => {
    const { a, d } = await setup(`bad-${uniq()}`);
    const other = await setup(`other-${uniq()}`);
    const theirs = await aud.createAudience(other.a.id, "Theirs");
    await assert.rejects(bc.createBroadcast(a.id, { name: "x", audienceId: theirs.id, from: `n@${d.name}`, subject: "s", text: "t" }), /No such audience/);
    const mine = await aud.createAudience(a.id, "Mine");
    await assert.rejects(bc.createBroadcast(a.id, { name: "x", audienceId: mine.id, from: "n@unverified.example.com", subject: "s", text: "t" }), /verified/);
  });
});

describe("templates", () => {
  test("send by template id, with variables", async () => {
    const { a, d } = await setup(`tpl-${uniq()}`);
    const t = await tpl.createTemplate(a.id, { name: "Receipt", subject: "Receipt #{{n}}", html: "<p>Thanks {{name}}</p>" });
    const { id } = await send.queueEmail({ accountId: a.id, input: { from: `r@${d.name}`, to: "buyer@example.org", template_id: t.id, variables: { n: 42, name: "Ada" } } });
    const [m] = await db.select().from(s.mailMessages).where(eq(s.mailMessages.id, id));
    assert.equal(m.subject, "Receipt #42");
    assert.equal(m.html, "<p>Thanks Ada</p>");
  });
});
