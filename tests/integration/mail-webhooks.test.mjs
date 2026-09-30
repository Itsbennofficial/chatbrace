import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createHmac } from "node:crypto";

/**
 * Webhooks: signatures a customer can verify with standard libraries, the
 * SSRF guard, retries, and the rule that redirects are never followed.
 */

let db, sql, s, eq, ssrf, hooks, events;
const created = [];
let receiver, received = [], respond = () => [200, "ok"];

before(async () => {
  process.env.DATABASE_URL ??= "postgres://chatbrace:chatbrace@localhost:5432/chatbrace";
  ({ db, sql } = await import("../../src/db/index.ts"));
  s = await import("../../src/db/schema.ts");
  ({ eq } = await import("drizzle-orm"));
  ssrf = await import("../../src/lib/mail/ssrf.ts");
  hooks = await import("../../src/lib/mail/webhooks.ts");
  events = await import("../../src/lib/mail/events.ts");
  receiver = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      received.push({ headers: req.headers, body, url: req.url });
      const [code, text, headers] = respond(req);
      res.writeHead(code, headers ?? {}); res.end(text);
    });
  });
  await new Promise((r) => receiver.listen(4390, "127.0.0.1", r));
});

after(async () => {
  for (const id of created) await db.delete(s.accounts).where(eq(s.accounts.id, id));
  await new Promise((r) => receiver.close(r));
  await sql.end();
});

async function account(label) {
  const [a] = await db.insert(s.accounts).values({ name: label, billingEmail: `${label}@wh-test.invalid`, mailAccess: true }).returning();
  created.push(a.id);
  return a;
}

/** A delivery sitting in the queue, as recordEvent would leave it. */
async function queued(accountId, url, secret, payload = '{"type":"email.delivered","data":{"email_id":"x"}}') {
  const [w] = await db.insert(s.mailWebhooks).values({ accountId, url, secret, events: ["delivered"] }).returning();
  const [d] = await db.insert(s.mailWebhookDeliveries).values({ webhookId: w.id, accountId, payload, eventType: "delivered" }).returning();
  return { w, d };
}
const delivery = async (id) => (await db.select().from(s.mailWebhookDeliveries).where(eq(s.mailWebhookDeliveries.id, id)))[0];

/** Verification exactly as the Svix libraries do it — independent of our code. */
function svixVerify(secret, headers, body) {
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const expected = createHmac("sha256", key).update(`${headers["webhook-id"]}.${headers["webhook-timestamp"]}.${body}`).digest("base64");
  return headers["webhook-signature"].split(" ").some((sig) => sig === `v1,${expected}`);
}

describe("the SSRF guard", () => {
  test("private, loopback, link-local and reserved addresses are all blocked", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.5.4", "192.168.1.1", "169.254.169.254", "100.64.0.1",
      "0.0.0.0", "::1", "fe80::1", "fc00::1", "::ffff:127.0.0.1", "224.0.0.1", "198.18.0.1"]) {
      assert.equal(ssrf.isBlockedAddress(ip), true, ip);
    }
    // Public IPv4 must pass. Node's BlockList counts every IPv4 address as
    // inside ::ffff:0:0/96; a rule on that range once blocked them all.
    for (const ip of ["93.184.216.34", "8.8.8.8", "1.1.1.1", "2606:4700:4700::1111", "::ffff:8.8.8.8"]) {
      assert.equal(ssrf.isBlockedAddress(ip), false, ip);
    }
    assert.equal(ssrf.isBlockedAddress("::ffff:7f00:1"), true, "hex-form mapped loopback");
  });

  test("URLs that point inward are refused before any request", () => {
    for (const u of ["http://example.com/x", "https://user:pw@example.com/", "https://localhost/x", "https://127.0.0.1/x",
      "https://[::1]/x", "https://169.254.169.254/latest/meta-data/", "https://db.internal/x", "not a url"]) {
      assert.throws(() => ssrf.assertSafeUrlShape(u), undefined, u);
    }
    assert.ok(ssrf.assertSafeUrlShape("https://hooks.example.com/chatbrace"));
  });

  test("a public-looking hostname that RESOLVES to loopback is refused at connect time", async () => {
    // ip6-localhost -> ::1 via /etc/hosts: passes every name check, so only
    // the pinned lookup can stop it.
    const a = await account(`rebind-${Date.now()}`);
    const { d } = await queued(a.id, "https://ip6-localhost:4390/hook", hooks.newWebhookSecret());
    received = [];
    await hooks.deliverDue();
    const after = await delivery(d.id);
    assert.equal(after.status, "pending", "a retry, not a delivery");
    assert.match(after.lastError, /private or reserved/);
    assert.equal(received.length, 0, "no request reached the loopback listener");
  });

  test("the real guard refuses our local receiver too — only the test flag opens it", async () => {
    const a = await account(`guard-${Date.now()}`);
    const { d } = await queued(a.id, "http://127.0.0.1:4390/hook", hooks.newWebhookSecret());
    received = [];
    await hooks.deliverDue();
    assert.equal(received.length, 0);
    assert.match((await delivery(d.id)).lastError, /https|private/);
  });
});

describe("delivery", () => {
  test("the signature verifies with the standard (Svix) algorithm, over the exact body", async () => {
    const a = await account(`sig-${Date.now()}`);
    const secret = hooks.newWebhookSecret();
    const payload = JSON.stringify({ type: "email.delivered", data: { email_id: "abc", note: "ünïcode ✓" } });
    const { d } = await queued(a.id, "http://127.0.0.1:4390/ok", secret, payload);
    received = []; respond = () => [200, "ok"];
    await hooks.deliverDue({ unsafeAllowPrivate: true });
    const got = received.find((r) => r.headers["webhook-id"] === d.id);
    assert.ok(got, "delivered");
    assert.equal(got.body, payload, "byte-identical to what was frozen at event time");
    assert.ok(svixVerify(secret, got.headers, got.body), "verifies");
    assert.ok(!svixVerify(hooks.newWebhookSecret(), got.headers, got.body), "and fails with any other secret");
    assert.equal((await delivery(d.id)).status, "delivered");
  });

  test("a 500 is retried later; a 3xx is NOT followed and counts as a failure", async () => {
    const a = await account(`retry-${Date.now()}`);
    const { d } = await queued(a.id, "http://127.0.0.1:4390/err", hooks.newWebhookSecret());
    respond = () => [500, "boom"]; received = [];
    await hooks.deliverDue({ unsafeAllowPrivate: true });
    let after = await delivery(d.id);
    assert.equal(after.status, "pending");
    assert.equal(after.lastStatusCode, 500);
    assert.ok(after.nextAttemptAt > new Date());

    const r = await queued(a.id, "http://127.0.0.1:4390/redir", hooks.newWebhookSecret());
    respond = () => [302, "", { Location: "http://127.0.0.1:4390/internal-admin" }]; received = [];
    await hooks.deliverDue({ unsafeAllowPrivate: true });
    assert.equal(received.filter((x) => x.url === "/internal-admin").length, 0, "the redirect target was never requested");
    after = await delivery(r.d.id);
    assert.equal(after.status, "pending");
    assert.equal(after.lastStatusCode, 302);
    respond = () => [200, "ok"];
  });

  test("after the last retry the delivery is marked failed, not retried forever", async () => {
    const a = await account(`giveup-${Date.now()}`);
    const { d } = await queued(a.id, "http://127.0.0.1:4390/err", hooks.newWebhookSecret());
    await db.update(s.mailWebhookDeliveries).set({ attempts: hooks.MAX_DELIVERY_ATTEMPTS - 1 }).where(eq(s.mailWebhookDeliveries.id, d.id));
    respond = () => [503, "down"];
    await hooks.deliverDue({ unsafeAllowPrivate: true });
    assert.equal((await delivery(d.id)).status, "failed");
    respond = () => [200, "ok"];
  });

  test("creating a webhook validates the URL and the event names", async () => {
    const a = await account(`create-${Date.now()}`);
    await assert.rejects(hooks.createWebhook(a.id, "http://hooks.example.com/x", ["delivered"]), /https/);
    await assert.rejects(hooks.createWebhook(a.id, "https://hooks.example.com/x", ["exploded"]), /Events must be/);
    const w = await hooks.createWebhook(a.id, "https://hooks.example.com/x", ["delivered", "bounced"]);
    assert.match(w.secret, /^whsec_/);
  });
});
