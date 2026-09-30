import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import { signedInUser } from "../helpers/auth.mjs";

/**
 * The admin area answers 404 to everyone but the founder — signed out, and
 * (the case that matters) signed in as an ordinary customer.
 * Needs the test server: npm run test:serve (ADMIN_EMAILS is set there).
 */

const BASE = process.env.TEST_BASE_URL ?? "http://localhost:3000";
const ADMIN = "founder@admin-test.invalid";
let db, sql, s, eq, customer, founder;
const emails = [];

before(async () => {
  process.env.DATABASE_URL ??= "postgres://chatbrace:chatbrace@localhost:5432/chatbrace";
  ({ db, sql } = await import("../../src/db/index.ts"));
  s = await import("../../src/db/schema.ts");
  ({ eq } = await import("drizzle-orm"));
  const customerEmail = `customer-${Date.now()}@admin-test.invalid`;
  emails.push(customerEmail, ADMIN);
  customer = await signedInUser(BASE, db, s, eq, customerEmail);
  founder = await signedInUser(BASE, db, s, eq, ADMIN);
});

after(async () => {
  for (const e of emails) {
    const [u] = await db.select().from(s.users).where(eq(s.users.email, e));
    if (u?.accountId) await db.delete(s.accounts).where(eq(s.accounts.id, u.accountId));
  }
  await sql.end();
});

const ADMIN_API = [
  ["POST", "/api/admin/jobs", { job: "retention" }],
  ["POST", "/api/admin/accounts/00000000-0000-0000-0000-000000000000/mail-access", { enabled: true }],
  ["POST", "/api/admin/accounts/00000000-0000-0000-0000-000000000000/enterprise", { quotaOverride: 1, maxChatbotsOverride: 1, months: 1 }],
  ["POST", "/api/admin/overage/00000000-0000-0000-0000-000000000000/resolve", { how: "waived" }],
  // Starting warm-up opens the mail floodgate: the most important one to hide.
  ["POST", "/api/admin/mail/warmup", { action: "start" }],
];

describe("admin is invisible to non-admins", () => {
  for (const [method, path, body] of ADMIN_API) {
    test(`${path} → 404 signed out`, async () => {
      const res = await fetch(BASE + path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      assert.equal(res.status, 404);
    });
    test(`${path} → 404 for a signed-in customer`, async () => {
      const res = await fetch(BASE + path, {
        method, headers: { "Content-Type": "application/json", Cookie: customer.cookie }, body: JSON.stringify(body),
      });
      assert.equal(res.status, 404);
    });
  }

  test("the /admin page is a 404 for a signed-in customer", async () => {
    const res = await fetch(`${BASE}/admin`, { headers: { Cookie: customer.cookie }, redirect: "manual" });
    assert.equal(res.status, 404);
  });
});

describe("the founder can use it", () => {
  test("/admin renders", async () => {
    const res = await fetch(`${BASE}/admin`, { headers: { Cookie: founder.cookie } });
    assert.equal(res.status, 200);
    assert.match(await res.text(), /Margin by tier/);
  });

  test("granting mail early access works, and only on the named account", async () => {
    const res = await fetch(`${BASE}/api/admin/accounts/${customer.user.accountId}/mail-access`, {
      method: "POST", headers: { "Content-Type": "application/json", Cookie: founder.cookie },
      body: JSON.stringify({ enabled: true }),
    });
    assert.equal(res.status, 200);
    const [a] = await db.select().from(s.accounts).where(eq(s.accounts.id, customer.user.accountId));
    assert.equal(a.mailAccess, true);
    const [f] = await db.select().from(s.accounts).where(eq(s.accounts.id, founder.user.accountId));
    assert.equal(f.mailAccess, false);
  });

  test("an Enterprise plan uses the negotiated quota and leaves every charge path", async () => {
    const res = await fetch(`${BASE}/api/admin/accounts/${customer.user.accountId}/enterprise`, {
      method: "POST", headers: { "Content-Type": "application/json", Cookie: founder.cookie },
      body: JSON.stringify({ quotaOverride: 75000, maxChatbotsOverride: -1, months: 12 }),
    });
    assert.equal(res.status, 200);
    const [sub] = await db.select().from(s.subscriptions).where(eq(s.subscriptions.accountId, customer.user.accountId));
    assert.equal(sub.tier, "enterprise");
    assert.equal(sub.provider, "manual");
    assert.equal(sub.quotaOverride, 75000);
    assert.equal(sub.nextChargeAt, null);

    const usage = await (await fetch(`${BASE}/api/app/usage`, { headers: { Cookie: customer.cookie } })).json();
    assert.equal(usage.quota, 75000, "the customer sees the negotiated quota, not a tier constant");
  });
});
