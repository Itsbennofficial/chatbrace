import { test, describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { startSmtpCapture } from "../helpers/smtp-capture.mjs";

/**
 * What comes BACK: delivery lines from the Postfix log, bounce reports,
 * complaint reports, unsubscribe-by-mail and customers' inbound mail — plus
 * the locks on the endpoint the MTA calls.
 */

const SECRET = "t".repeat(40);
let smtp, db, sql, s, eq, and, domains, send, sender, settings, delivery, postfixLog, verp, receiveRoute, receive, follower;
const created = [];
let savedWarmup;

before(async () => {
  smtp = await startSmtpCapture({ port: 2527 });
  Object.assign(process.env, {
    MAIL_SMTP_HOST: "127.0.0.1", MAIL_SMTP_PORT: "2527", MAIL_PLATFORM_DOMAIN: "chatbrace.test",
    NEXT_PUBLIC_SITE_URL: "http://localhost:3000", MAIL_INTERNAL_SECRET: SECRET,
  });
  process.env.DATABASE_URL ??= "postgres://chatbrace:chatbrace@localhost:5432/chatbrace";
  process.env.MAIL_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString("base64");
  ({ db, sql } = await import("../../src/db/index.ts"));
  s = await import("../../src/db/schema.ts");
  ({ eq, and } = await import("drizzle-orm"));
  domains = await import("../../src/lib/mail/domains.ts");
  send = await import("../../src/lib/mail/send.ts");
  sender = await import("../../src/lib/mail/sender.ts");
  settings = await import("../../src/lib/settings.ts");
  delivery = await import("../../src/lib/mail/delivery.ts");
  postfixLog = await import("../../src/lib/mail/postfix-log.ts");
  verp = await import("../../src/lib/mail/verp.ts");
  receive = await import("../../src/lib/mail/receive.ts");
  receiveRoute = (await import("../../src/app/api/mail/internal/receive/route.ts")).POST;
  follower = await import("../../worker/mail-events.ts");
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
  const [a] = await db.insert(s.accounts).values({ name: label, billingEmail: `${label}@ret-test.invalid`, mailAccess: true }).returning();
  created.push(a.id);
  const d = await domains.createDomain(a.id, `${label}.example.com`);
  const r = await domains.verifyDomain(d.id, { resolveTxt: async () => [[`v=DKIM1; k=rsa; p=${d.dkimPublicKey}`]] });
  assert.ok(r.verified);
  return { a, d };
}

async function sentMessage(a, d, to, extra = {}) {
  const { id } = await send.queueEmail({ accountId: a.id, input: { from: `x@${d.name}`, to, subject: "s", text: "t" }, ...extra });
  await sender.sendDue(new Date());
  const [m] = await db.select().from(s.mailMessages).where(eq(s.mailMessages.id, id));
  assert.equal(m.status, "sent", `setup: ${m.lastError}`);
  return m;
}

const eventsOf = async (id) => db.select().from(s.mailEvents).where(eq(s.mailEvents.messageId, id));
const suppressed = async (accountId, email) =>
  (await db.select().from(s.mailSuppressions).where(and(eq(s.mailSuppressions.accountId, accountId), eq(s.mailSuppressions.email, email)))).length > 0;

const call = (to, raw, headers = {}) => receiveRoute(new Request("http://127.0.0.1:8960/api/mail/internal/receive", {
  method: "POST", body: raw,
  headers: { Authorization: `Bearer ${SECRET}`, "X-Envelope-To": to, ...headers },
}));

function dsn({ to, from, recipient, action = "failed", status = "5.1.1", diag = "smtp; 550 5.1.1 User unknown" }) {
  return [
    `From: MAILER-DAEMON@mx.example.org`, `To: ${to}`, `Subject: Undelivered Mail Returned to Sender`,
    `MIME-Version: 1.0`, `Content-Type: multipart/report; report-type=delivery-status; boundary="B"`, ``,
    `--B`, `Content-Type: text/plain`, ``, `Your message could not be delivered.`, ``,
    `--B`, `Content-Type: message/delivery-status`, ``,
    `Reporting-MTA: dns; mx.example.org`, ``,
    `Final-Recipient: rfc822; ${recipient}`, `Action: ${action}`, `Status: ${status}`, `Diagnostic-Code: ${diag}`, ``,
    `--B`, `Content-Type: text/rfc822-headers`, ``, `From: ${from}`, `Subject: s`, ``,
    `--B--`, ``,
  ].join("\r\n");
}

function arf({ messageId, recipient, headerName = "X-Chatbrace-Message-Id" }) {
  return [
    `From: staff@hotmail.example`, `To: fbl@bounce.chatbrace.test`, `Subject: complaint`,
    `MIME-Version: 1.0`, `Content-Type: multipart/report; report-type=feedback-report; boundary="F"`, ``,
    `--F`, `Content-Type: text/plain`, ``, `This is an email abuse report.`, ``,
    `--F`, `Content-Type: message/feedback-report`, ``,
    `Feedback-Type: abuse`, `User-Agent: SomeFBL/1.0`, `Version: 1`,
    ...(recipient ? [`Original-Rcpt-To: ${recipient}`] : []), ``,
    `--F`, `Content-Type: message/rfc822`, ``,
    `From: x@example.com`, `To: ${recipient ?? "someone@example.org"}`, `Subject: s`, `${headerName}: ${messageId}`, ``, `body`, ``,
    `--F--`, ``,
  ].join("\r\n");
}

/* ------------------------------------------------------------ log lines */

describe("delivery lines from the Postfix log", () => {
  test("delivered, then a hard bounce suppresses — for this account only", async () => {
    const { a, d } = await setup(`log-${uniq()}`);
    const m = await sentMessage(a, d, ["ok@example.org", "dead@example.org"]);
    const q = m.mtaQueueId;
    assert.equal(await delivery.applyDeliveryLine(postfixLog.parsePostfixLine(
      `postfix/smtp[1]: ${q}: to=<ok@example.org>, relay=mx[1.2.3.4]:25, delay=1, delays=0/0/0/1, dsn=2.0.0, status=sent (250 ok)`)), "delivered");
    assert.equal(await delivery.applyDeliveryLine(postfixLog.parsePostfixLine(
      `postfix/smtp[1]: ${q}: to=<dead@example.org>, relay=mx[1.2.3.4]:25, delay=1, delays=0/0/0/1, dsn=5.1.1, status=bounced (550 5.1.1 no such user)`)), "bounced");
    const types = (await eventsOf(m.id)).map((e) => e.type);
    assert.ok(types.includes("delivered") && types.includes("bounced"));
    assert.equal(await suppressed(a.id, "dead@example.org"), true);
    assert.equal(await suppressed(a.id, "ok@example.org"), false);
  });

  test("a soft (4.x.x) problem never suppresses", async () => {
    const { a, d } = await setup(`soft-${uniq()}`);
    const m = await sentMessage(a, d, "busy@example.org");
    await delivery.applyDeliveryLine(postfixLog.parsePostfixLine(
      `postfix/smtp[1]: ${m.mtaQueueId}: to=<busy@example.org>, relay=mx[1.2.3.4]:25, delay=1, delays=0/0/0/1, dsn=4.2.2, status=bounced (452 mailbox full)`));
    assert.equal(await suppressed(a.id, "busy@example.org"), false);
  });

  test("a line naming someone who wasn't a recipient changes nothing", async () => {
    const { a, d } = await setup(`nr-${uniq()}`);
    const m = await sentMessage(a, d, "real@example.org");
    const r = await delivery.applyDeliveryLine(postfixLog.parsePostfixLine(
      `postfix/smtp[1]: ${m.mtaQueueId}: to=<victim@example.org>, relay=mx[1.2.3.4]:25, delay=1, delays=0/0/0/1, dsn=5.1.1, status=bounced (550 no)`));
    assert.equal(r, "not-a-recipient");
    assert.equal(await suppressed(a.id, "victim@example.org"), false);
  });

  test("the same bounce reported twice is recorded once — and webhooks fire once", async () => {
    const { a, d } = await setup(`dup-${uniq()}`);
    await db.insert(s.mailWebhooks).values({ accountId: a.id, url: "https://hooks.example.com/x", secret: "whsec_x", events: ["bounced"] });
    const m = await sentMessage(a, d, "dead@example.org");
    const line = postfixLog.parsePostfixLine(`postfix/smtp[1]: ${m.mtaQueueId}: to=<dead@example.org>, relay=mx[1.2.3.4]:25, delay=1, delays=0/0/0/1, dsn=5.1.1, status=bounced (550 no)`);
    await delivery.applyDeliveryLine(line);
    await delivery.applyDeliveryLine(line);
    // ...and again via the bounce message Postfix generates for it.
    await call(verp.bounceAddress(m.id), dsn({ to: verp.bounceAddress(m.id), from: `x@${d.name}`, recipient: "dead@example.org" }));
    assert.equal((await eventsOf(m.id)).filter((e) => e.type === "bounced").length, 1);
    const hooks = await db.select().from(s.mailWebhookDeliveries).where(and(eq(s.mailWebhookDeliveries.accountId, a.id), eq(s.mailWebhookDeliveries.eventType, "bounced")));
    assert.equal(hooks.length, 1);
  });

  test("journald entries are rebuilt into the line the parser expects", () => {
    const line = follower.lineFromJournal({ SYSLOG_IDENTIFIER: "postfix/smtp", SYSLOG_PID: "812",
      MESSAGE: "ABC123: to=<r@example.org>, relay=mx[1.2.3.4]:25, delay=1, delays=0/0/0/1, dsn=2.0.0, status=sent (250 ok)" });
    const parsed = postfixLog.parsePostfixLine(line);
    assert.equal(parsed.queueId, "ABC123");
    assert.equal(parsed.status, "sent");
  });
});

/* ------------------------------------------------------------ reports by mail */

describe("bounce and complaint reports", () => {
  test("an RFC 3464 bounce to the signed address suppresses the recipient", async () => {
    const { a, d } = await setup(`dsn-${uniq()}`);
    const m = await sentMessage(a, d, "gone@example.org");
    const to = verp.bounceAddress(m.id);
    const res = await call(to, dsn({ to, from: `x@${d.name}`, recipient: "gone@example.org" }));
    assert.equal(res.status, 200);
    assert.equal(await suppressed(a.id, "gone@example.org"), true);
  });

  test("a bounce with a forged signature, or naming a non-recipient, does nothing", async () => {
    const { a, d } = await setup(`forge-${uniq()}`);
    const m = await sentMessage(a, d, "real@example.org");
    const forged = `b-${m.id}-000000000000@bounce.chatbrace.test`;
    const r1 = await (await call(forged, dsn({ to: forged, from: "x@y.z", recipient: "real@example.org" }))).json();
    assert.equal(r1.handled, "dropped");
    const to = verp.bounceAddress(m.id);
    await call(to, dsn({ to, from: "x@y.z", recipient: "victim@example.org" }));
    assert.equal(await suppressed(a.id, "victim@example.org"), false);
    assert.equal(await suppressed(a.id, "real@example.org"), false);
  });

  test("a feedback-loop complaint suppresses and unsubscribes — matching our header in any case", async () => {
    const { a, d } = await setup(`arf-${uniq()}`);
    const [aud] = await db.insert(s.mailAudiences).values({ accountId: a.id, name: "n" }).returning();
    const [c] = await db.insert(s.mailContacts).values({ audienceId: aud.id, accountId: a.id, email: "angry@example.org" }).returning();
    const m = await sentMessage(a, d, "angry@example.org", { contactId: c.id });
    const res = await (await call("fbl@bounce.chatbrace.test", arf({ messageId: m.id, recipient: "angry@example.org", headerName: "x-chatbrace-message-id" }))).json();
    assert.equal(res.handled, "complaint");
    assert.equal(await suppressed(a.id, "angry@example.org"), true);
    const [after] = await db.select().from(s.mailContacts).where(eq(s.mailContacts.id, c.id));
    assert.equal(after.unsubscribed, true);
  });

  test("a complaint with the recipient redacted still works for a one-recipient message", async () => {
    const { a, d } = await setup(`jmrp-${uniq()}`);
    const m = await sentMessage(a, d, "solo@example.org");
    await call("fbl@bounce.chatbrace.test", arf({ messageId: m.id, recipient: null }));
    assert.equal(await suppressed(a.id, "solo@example.org"), true);
  });

  test("the complaint report itself is read: only the named complainant is suppressed", async () => {
    // Two recipients, so the one-recipient fallback can't be what makes this pass.
    const { a, d } = await setup(`arf2-${uniq()}`);
    const m = await sentMessage(a, d, ["calm@example.org", "cross@example.org"]);
    await call("fbl@bounce.chatbrace.test", arf({ messageId: m.id, recipient: "cross@example.org" }));
    assert.equal(await suppressed(a.id, "cross@example.org"), true);
    assert.equal(await suppressed(a.id, "calm@example.org"), false);
  });

  test("a base64-encoded original (as some loops send) is still matched", async () => {
    const { a, d } = await setup(`arf64-${uniq()}`);
    const m = await sentMessage(a, d, ["p@example.org", "q@example.org"]);
    const original = Buffer.from(`From: x@example.com\r\nTo: q@example.org\r\nX-Chatbrace-Message-Id: ${m.id}\r\n\r\nbody`).toString("base64");
    const raw = [
      "From: fbl@yahoo.example", "To: fbl@bounce.chatbrace.test", "MIME-Version: 1.0",
      'Content-Type: multipart/report; report-type=feedback-report; boundary="Z"', "",
      "--Z", "Content-Type: message/feedback-report", "", "Feedback-Type: abuse", "Original-Rcpt-To: <q@example.org>", "",
      "--Z", "Content-Type: message/rfc822", "Content-Transfer-Encoding: base64", "", original, "",
      "--Z--", "",
    ].join("\r\n");
    const res = await (await call("fbl@bounce.chatbrace.test", raw)).json();
    assert.equal(res.handled, "complaint");
    assert.equal(await suppressed(a.id, "q@example.org"), true);
    assert.equal(await suppressed(a.id, "p@example.org"), false);
  });

  test("unsubscribe by email, via the signed mailto: address", async () => {
    const { a } = await setup(`mu-${uniq()}`);
    const [aud] = await db.insert(s.mailAudiences).values({ accountId: a.id, name: "n" }).returning();
    const [c] = await db.insert(s.mailContacts).values({ audienceId: aud.id, accountId: a.id, email: "leave@example.org" }).returning();
    await call(verp.unsubscribeAddress(c.id), "Subject: unsubscribe\r\n\r\n");
    const [after] = await db.select().from(s.mailContacts).where(eq(s.mailContacts.id, c.id));
    assert.equal(after.unsubscribed, true);
  });
});

/* ------------------------------------------------------------ the endpoint's locks */

describe("the internal endpoint", () => {
  const body = "Subject: x\r\n\r\nhi";
  test("no secret, a wrong secret, or a request that came through the proxy: 404", async () => {
    const req = (headers) => receiveRoute(new Request("http://127.0.0.1/api/mail/internal/receive", { method: "POST", body, headers: { "X-Envelope-To": "a@b.c", ...headers } }));
    assert.equal((await req({})).status, 404);
    assert.equal((await req({ Authorization: `Bearer ${"w".repeat(40)}` })).status, 404);
    assert.equal((await req({ Authorization: `Bearer ${SECRET}`, "X-Forwarded-For": "203.0.113.9" })).status, 404, "even with the right secret");
    assert.equal((await req({ Authorization: `Bearer ${SECRET}` })).status, 200);
  });
});

/* ------------------------------------------------------------ inbound */

describe("inbound mail", () => {
  test("mail to a route is stored and queued for the route's webhook, attachments included", async () => {
    const { a } = await setup(`in-${uniq()}`);
    const slug = await receive.ensureInboundSlug(a.id);
    assert.equal(await receive.ensureInboundSlug(a.id), slug, "stable once assigned");
    await db.insert(s.mailInboundRoutes).values({ accountId: a.id, localPart: "support", webhookUrl: "https://hooks.example.com/in", secret: "whsec_in" });
    const to = receive.inboundAddress(slug, "support");
    const raw = [
      "From: Visitor <v@example.org>", `To: ${to}`, "Subject: Help please", "MIME-Version: 1.0",
      'Content-Type: multipart/mixed; boundary="M"', "", "--M", "Content-Type: text/plain", "", "My order is late.", "",
      "--M", 'Content-Type: text/plain; name="note.txt"', 'Content-Disposition: attachment; filename="note.txt"', "", "attached note", "", "--M--", "",
    ].join("\r\n");
    const res = await (await call(to, raw)).json();
    assert.equal(res.handled, "inbound");
    const [stored] = await db.select().from(s.mailInboundMessages).where(eq(s.mailInboundMessages.id, res.id));
    assert.equal(stored.subject, "Help please");
    assert.equal(stored.fromAddress, "v@example.org");
    const [dlv] = await db.select().from(s.mailWebhookDeliveries).where(eq(s.mailWebhookDeliveries.accountId, a.id));
    const payload = JSON.parse(dlv.payload);
    assert.equal(payload.type, "email.received");
    assert.equal(payload.data.attachments[0].filename, "note.txt");
    assert.equal(Buffer.from(payload.data.attachments[0].content, "base64").toString().trim(), "attached note");
  });

  test("catch-all, unknown slugs, and accounts without early access", async () => {
    const { a } = await setup(`in2-${uniq()}`);
    const slug = await receive.ensureInboundSlug(a.id);
    await db.insert(s.mailInboundRoutes).values({ accountId: a.id, localPart: "*", webhookUrl: "https://hooks.example.com/any", secret: "whsec" });
    assert.equal((await (await call(receive.inboundAddress(slug, "anything"), "Subject: x\r\n\r\nhi")).json()).handled, "inbound");
    assert.equal((await (await call("x@zzzzzzzzzz.in.chatbrace.test", "Subject: x\r\n\r\nhi")).json()).handled, "inbound-no-account");
    await db.update(s.accounts).set({ mailAccess: false }).where(eq(s.accounts.id, a.id));
    assert.equal((await (await call(receive.inboundAddress(slug, "anything"), "Subject: x\r\n\r\nhi")).json()).handled, "inbound-no-account");
  });
});
