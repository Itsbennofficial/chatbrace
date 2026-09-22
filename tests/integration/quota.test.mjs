import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";

/**
 * These run against a real Postgres, because the thing being tested is a
 * database guarantee. An in-memory fake would pass while the real counter
 * raced — which is exactly the bug that costs money.
 *
 *   docker compose up -d db redis && npm run db:migrate
 */

let db, sql, schema, quota, provision;
let accountId, periodStart;

before(async () => {
  process.env.DATABASE_URL ??= "postgres://chatbrace:chatbrace@localhost:5432/chatbrace";
  ({ db, sql } = await import("../../src/db/index.ts"));
  schema = await import("../../src/db/schema.ts");
  quota = await import("../../src/lib/quota.ts");
  provision = await import("../../src/lib/provision.ts");

  const [account] = await db.insert(schema.accounts).values({
    name: "Quota Test", billingEmail: `quota-${Date.now()}@test.invalid`,
  }).returning();
  accountId = account.id;

  periodStart = new Date();
  await db.insert(schema.quotaPeriods).values({
    accountId, periodStart, periodEnd: provision.addMonths(periodStart, 1),
  });
});

after(async () => {
  const { eq } = await import("drizzle-orm");
  await db.delete(schema.accounts).where(eq(schema.accounts.id, accountId));
  await sql.end();
});

async function setUsed(n) {
  await sql`update quota_periods set messages_used = ${n}, overage_messages = 0
             where account_id = ${accountId}`;
}
async function used() {
  const [r] = await sql`select messages_used, overage_messages from quota_periods
                         where account_id = ${accountId}`;
  return r;
}

describe("the atomic quota counter", () => {
  test("a Date binds correctly — the driver returns timestamptz as strings", async () => {
    // Passing Drizzle's Date straight into raw SQL throws "Received an
    // instance of Date" and takes down EVERY message, not just an edge case.
    await setUsed(0);
    const d = await quota.consumeQuota(accountId, "trial", null, periodStart);
    assert.equal(d.allowed, true);
    assert.equal(d.used, 1);
  });

  test("50 concurrent requests at the boundary let exactly one cross", async () => {
    await setUsed(99); // trial limit is 100
    const results = await Promise.all(
      Array.from({ length: 50 }, () => quota.consumeQuota(accountId, "trial", null, periodStart))
    );
    const allowed = results.filter((r) => r.allowed).length;
    assert.equal(allowed, 1, `${allowed} requests crossed the limit, expected exactly 1`);
    assert.equal((await used()).messages_used, 100, "counter must not overshoot");
  });

  test("the free trial hard-stops — there is no card to bill against", async () => {
    await setUsed(100);
    const d = await quota.consumeQuota(accountId, "trial", null, periodStart);
    assert.equal(d.allowed, false);
    assert.equal(d.reason, "trial_exhausted");
    assert.equal((await used()).messages_used, 100, "a refused message must not be counted");
  });

  test("a paid tier is never cut off — it goes to overage instead", async () => {
    await setUsed(1000); // starter limit is 1000
    const d = await quota.consumeQuota(accountId, "starter", null, periodStart);
    assert.equal(d.allowed, true, "a chatbot going silent costs the customer more than an overage line");
    assert.equal(d.isOverage, true);
    assert.equal((await used()).overage_messages, 1);
  });

  test("quota_override beats the tier constant", async () => {
    // Without this, every Enterprise account silently inherits a Pro ceiling.
    await setUsed(20_000);
    const d = await quota.consumeQuota(accountId, "enterprise", 50_000, periodStart);
    assert.equal(d.allowed, true);
    assert.equal(d.isOverage, false);
    assert.equal(d.limit, 50_000);
  });

  test("a released reservation is given back", async () => {
    await setUsed(5);
    await quota.consumeQuota(accountId, "starter", null, periodStart);
    assert.equal((await used()).messages_used, 6);
    await quota.releaseQuota(accountId, periodStart);
    assert.equal((await used()).messages_used, 5, "never bill for a call that failed");
  });
});

describe("monthly rollover is independent of billing cadence", () => {
  test("addMonths clamps rather than rolling into the next month", () => {
    // An annual Pro subscriber must get 20,000 messages a MONTH, not a year,
    // and the 31st must not quietly become the 1st.
    const jan31 = new Date(Date.UTC(2026, 0, 31));
    assert.equal(provision.addMonths(jan31, 1).toISOString().slice(0, 10), "2026-02-28");
    const mar31 = new Date(Date.UTC(2026, 2, 31));
    assert.equal(provision.addMonths(mar31, 1).toISOString().slice(0, 10), "2026-04-30");
    const jun15 = new Date(Date.UTC(2026, 5, 15));
    assert.equal(provision.addMonths(jun15, 1).toISOString().slice(0, 10), "2026-07-15");
  });
});
