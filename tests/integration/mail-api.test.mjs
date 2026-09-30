import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { signedInUser } from "../helpers/auth.mjs";

/**
 * The mail API's boundaries, over HTTP against the running server:
 * key-only auth (a session cookie is never enough), scopes, early access,
 * and the public waitlist. Needs: npm run test:serve.
 */

const BASE = process.env.TEST_BASE_URL ?? "http://localhost:3000";
let db, sql, s, eq, user, domains;
const emails = [];

function routes(dir, prefix) {
  const out = [];
  for (const e of readdirSync(dir)) {
    const full = join(dir, e);
    if (statSync(full).isDirectory()) out.push(...routes(full, `${prefix}/${e.startsWith("[") ? "00000000-0000-0000-0000-000000000000" : e}`));
    else if (e === "route.ts") out.push(prefix);
  }
  return out;
}

before(async () => {
  process.env.DATABASE_URL ??= "postgres://chatbrace:chatbrace@localhost:5432/chatbrace";
  process.env.MAIL_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString("base64");
  ({ db, sql } = await import("../../src/db/index.ts"));
  s = await import("../../src/db/schema.ts");
  ({ eq } = await import("drizzle-orm"));
  domains = await import("../../src/lib/mail/domains.ts");
  const email = `mailapi-${Date.now()}@mailapi-test.invalid`;
  emails.push(email);
  user = await signedInUser(BASE, db, s, eq, email);
});

after(async () => {
  for (const e of emails) {
    const [u] = await db.select().from(s.users).where(eq(s.users.email, e));
    if (u?.accountId) await db.delete(s.accounts).where(eq(s.accounts.id, u.accountId));
  }
  await db.delete(s.mailWaitlist).where(eq(s.mailWaitlist.source, "test-suite"));
  await sql.end();
});

const post = (path, body, headers = {}) =>
  fetch(BASE + path, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });

describe("/api/mail/v1 authenticates with an API key and nothing else", () => {
  for (const path of routes("src/app/api/mail/v1", "/api/mail/v1")) {
    test(`${path}: no key → 401`, async () => {
      for (const method of ["GET", "POST", "DELETE"]) {
        const res = await fetch(BASE + path, { method, headers: { "Content-Type": "application/json" }, ...(method === "GET" ? {} : { body: "{}" }) });
        assert.ok(res.status === 401 || res.status === 405, `${method} ${path} → ${res.status}`);
      }
    });
  }

  test("a signed-in browser session can NOT send mail — no CSRF path", async () => {
    await db.update(s.accounts).set({ mailAccess: true }).where(eq(s.accounts.id, user.user.accountId));
    const res = await post("/api/mail/v1/emails", { from: "a@b.com", to: "c@d.com", subject: "x", text: "y" }, { Cookie: user.cookie });
    assert.equal(res.status, 401);
  });
});

describe("early access, scopes and a real send over HTTP", () => {
  test("without early access the dashboard routes say coming soon", async () => {
    await db.update(s.accounts).set({ mailAccess: false }).where(eq(s.accounts.id, user.user.accountId));
    const res = await post("/api/app/mail/domains", { name: "example.com" }, { Cookie: user.cookie });
    assert.equal(res.status, 403);
    assert.match((await res.json()).error, /coming soon/i);
  });

  test("a sending key sends; only a full key can read", async () => {
    await db.update(s.accounts).set({ mailAccess: true }).where(eq(s.accounts.id, user.user.accountId));
    // A verified domain, as if DNS had been published.
    const name = `api-${Date.now()}.example.com`;
    const d = await domains.createDomain(user.user.accountId, name);
    await domains.verifyDomain(d.id, { resolveTxt: async () => [[`v=DKIM1; k=rsa; p=${d.dkimPublicKey}`]] });

    const sending = await (await post("/api/app/mail/keys", { name: "s", permission: "sending" }, { Cookie: user.cookie })).json();
    const full = await (await post("/api/app/mail/keys", { name: "f", permission: "full" }, { Cookie: user.cookie })).json();
    assert.match(sending.token, /^cbm_/);

    const sent = await post("/api/mail/v1/emails", { from: `hi@${name}`, to: "reader@example.org", subject: "Hello", text: "Hi" },
      { Authorization: `Bearer ${sending.token}`, "Idempotency-Key": "k-1" });
    assert.equal(sent.status, 200);
    const { id } = await sent.json();

    const again = await post("/api/mail/v1/emails", { from: `hi@${name}`, to: "reader@example.org", subject: "Hello", text: "Hi" },
      { Authorization: `Bearer ${sending.token}`, "Idempotency-Key": "k-1" });
    assert.equal((await again.json()).id, id, "a retried request returns the same email");
    assert.equal(again.headers.get("idempotent-replayed"), "true");

    const readWithSending = await fetch(`${BASE}/api/mail/v1/emails/${id}`, { headers: { Authorization: `Bearer ${sending.token}` } });
    assert.equal(readWithSending.status, 403);
    const readWithFull = await fetch(`${BASE}/api/mail/v1/emails/${id}`, { headers: { Authorization: `Bearer ${full.token}` } });
    assert.equal(readWithFull.status, 200);
    assert.equal((await readWithFull.json()).status, "queued");

    const bad = await post("/api/mail/v1/emails", { from: `hi@${name}`, to: "x@example.org", subject: "a\r\nBcc: v@x.com", text: "y" },
      { Authorization: `Bearer ${sending.token}` });
    assert.equal(bad.status, 400, "header injection is refused at the API");
  });
});

describe("the internal endpoint over HTTP", () => {
  test("unreachable without the secret", async () => {
    const res = await fetch(`${BASE}/api/mail/internal/receive`, { method: "POST", headers: { "X-Envelope-To": "a@b.c" }, body: "x" });
    assert.equal(res.status, 404);
  });
});

describe("the public waitlist", () => {
  test("accepts, deduplicates without saying so, and ignores bots", async () => {
    const addr = `wl-${Date.now()}@waitlist-test.invalid`;
    const a = await post("/api/mail/waitlist", { email: addr, source: "test-suite" }, { "X-Forwarded-For": `198.51.100.${Math.floor(Math.random() * 200)}` });
    const b = await post("/api/mail/waitlist", { email: addr, source: "test-suite" }, { "X-Forwarded-For": `198.51.100.${Math.floor(Math.random() * 200)}` });
    assert.deepEqual([a.status, b.status], [200, 200]);
    assert.deepEqual(await a.json(), await b.json(), "same answer whether new or already listed");
    const bot = await post("/api/mail/waitlist", { email: `bot-${Date.now()}@waitlist-test.invalid`, website: "http://spam", source: "test-suite" });
    assert.equal(bot.status, 200);
    const rows = await db.select().from(s.mailWaitlist).where(eq(s.mailWaitlist.source, "test-suite"));
    assert.equal(rows.filter((r) => r.email.startsWith("bot-")).length, 0, "the honeypot entry was not stored");
  });
});
