import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import { startPaystackStub } from "../helpers/stub-paystack.mjs";

/** The two public billing endpoints, called as Next would call them. */

let stub, db, sql, s, svc, provision, eq, like, webhook, callback;
const created = [];

before(async () => {
  stub = await startPaystackStub({ port: 4321 });
  process.env.PAYSTACK_BASE_URL = stub.url;
  process.env.PAYSTACK_SECRET_KEY = stub.secret;
  process.env.EMAIL_TRANSPORT = "memory";
  process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";
  process.env.DATABASE_URL ??= "postgres://chatbrace:chatbrace@localhost:5432/chatbrace";
  ({ db, sql } = await import("../../src/db/index.ts"));
  s = await import("../../src/db/schema.ts");
  svc = await import("../../src/lib/billing/service.ts");
  provision = await import("../../src/lib/provision.ts");
  ({ eq, like } = await import("drizzle-orm"));
  webhook = (await import("../../src/app/api/webhooks/paystack/route.ts")).POST;
  callback = (await import("../../src/app/api/billing/callback/route.ts")).GET;
});

after(async () => {
  for (const id of created) await db.delete(s.accounts).where(eq(s.accounts.id, id));
  await db.delete(s.payments).where(like(s.payments.customerEmail, "%@routes-test.invalid"));
  await db.delete(s.webhookEvents).where(like(s.webhookEvents.providerEventId, "paystack:charge.success:rt-%"));
  await stub.close();
  await sql.end();
});

async function paidCheckout(label) {
  const addr = `${label}-${Date.now()}@routes-test.invalid`;
  const [user] = await db.insert(s.users).values({ email: addr, name: label, emailVerified: true }).returning();
  const accountId = await provision.provisionAccount({ userId: user.id, email: addr });
  created.push(accountId);
  const url = (await svc.startCheckout({ accountId, email: addr, tier: "growth", interval: "monthly" })).authorizationUrl;
  const reference = new URL(url).pathname.split("/").pop();
  await fetch(`${url}?outcome=success`, { redirect: "manual" });
  return { accountId, reference };
}
const tier = async (accountId) =>
  (await db.select().from(s.subscriptions).where(eq(s.subscriptions.accountId, accountId)))[0].tier;

const hook = (raw, signature) => webhook(new Request("http://localhost/api/webhooks/paystack", {
  method: "POST", body: raw,
  headers: { "Content-Type": "application/json", ...(signature ? { "x-paystack-signature": signature } : {}) },
}));

describe("POST /api/webhooks/paystack", () => {
  test("no signature is refused and changes nothing", async () => {
    const { accountId, reference } = await paidCheckout("wh-nosig");
    const raw = JSON.stringify({ event: "charge.success", data: { id: "rt-1", reference } });
    assert.equal((await hook(raw)).status, 401);
    assert.equal(await tier(accountId), "trial");
  });

  test("a forged signature is refused", async () => {
    const { accountId, reference } = await paidCheckout("wh-forged");
    const raw = JSON.stringify({ event: "charge.success", data: { id: "rt-2", reference } });
    assert.equal((await hook(raw, "a".repeat(128))).status, 401);
    assert.equal((await hook(raw, "short")).status, 401, "a length mismatch is a 401, never a 500");
    assert.equal(await tier(accountId), "trial");
  });

  test("a signature over DIFFERENT bytes is refused", async () => {
    const { reference } = await paidCheckout("wh-bytes");
    const signed = JSON.stringify({ event: "charge.success", data: { id: "rt-3", reference } });
    const sent = JSON.stringify({ event: "charge.success", data: { id: "rt-3", reference } }, null, 1);
    assert.equal((await hook(sent, stub.sign(signed))).status, 401);
  });

  test("a genuine event settles the payment, and its retry is a duplicate", async () => {
    const { accountId, reference } = await paidCheckout("wh-good");
    const raw = JSON.stringify({ event: "charge.success", data: { id: "rt-4", reference } });
    const first = await hook(raw, stub.sign(raw));
    assert.equal(first.status, 200);
    assert.equal(await tier(accountId), "growth");

    const verifiesBefore = stub.calls.verify;
    const retry = await hook(raw, stub.sign(raw));
    assert.equal(retry.status, 200);
    assert.match(await retry.text(), /duplicate/);
    assert.equal(stub.calls.verify, verifiesBefore, "a duplicate does not even re-verify");
  });

  test("an event for a transaction we never created is acknowledged and ignored", async () => {
    const raw = JSON.stringify({ event: "charge.success", data: { id: "rt-5", reference: "not-ours-123" } });
    assert.equal((await hook(raw, stub.sign(raw))).status, 200);
  });
});

describe("GET /api/billing/callback", () => {
  const cb = (q) => callback(new Request(`http://localhost/api/billing/callback?${q}`));

  test("a paid checkout lands on billing with payment=applied", async () => {
    const { accountId, reference } = await paidCheckout("cb-good");
    const res = await cb(`trxref=${reference}&reference=${reference}`);
    assert.equal(res.status, 303);
    const to = new URL(res.headers.get("location"));
    assert.equal(to.pathname, "/dashboard/billing");
    assert.equal(to.searchParams.get("payment"), "applied");
    assert.equal(await tier(accountId), "growth");
  });

  test("garbage references never reach the provider, and the redirect is fixed", async () => {
    const before = stub.calls.verify;
    for (const bad of ["", "https://evil.example", "cb-co-../../x", "x".repeat(500)]) {
      const res = await cb(`reference=${encodeURIComponent(bad)}`);
      assert.equal(res.status, 303);
      const to = new URL(res.headers.get("location"));
      assert.equal(to.origin, "http://localhost:3000", "never an open redirect");
      assert.equal(to.searchParams.get("payment"), "unknown");
    }
    assert.equal(stub.calls.verify, before);
  });
});
