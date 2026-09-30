import { test, describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { startPaystackStub } from "../helpers/stub-paystack.mjs";

/**
 * Every path where billing can lose money or overcharge, against a Paystack
 * stub and a real Postgres. Needs: docker compose up -d db redis.
 */

let stub, db, sql, s, svc, jobs, provision, email, eq, like;
const created = [];
const DAY = 86_400_000;

before(async () => {
  stub = await startPaystackStub({ port: 4320 });
  process.env.PAYSTACK_BASE_URL = stub.url;
  process.env.PAYSTACK_SECRET_KEY = stub.secret;
  process.env.EMAIL_TRANSPORT = "memory";
  process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";
  process.env.DATABASE_URL ??= "postgres://chatbrace:chatbrace@localhost:5432/chatbrace";

  ({ db, sql } = await import("../../src/db/index.ts"));
  s = await import("../../src/db/schema.ts");
  svc = await import("../../src/lib/billing/service.ts");
  jobs = await import("../../src/lib/jobs/billing.ts");
  provision = await import("../../src/lib/provision.ts");
  email = await import("../../src/lib/email.ts");
  ({ eq, like } = await import("drizzle-orm"));
});

after(async () => {
  for (const id of created) await db.delete(s.accounts).where(eq(s.accounts.id, id));
  await db.delete(s.payments).where(like(s.payments.customerEmail, "%@billing-test.invalid"));
  await stub.close();
  await sql.end();
});

beforeEach(() => { stub.reset(); email.outbox.length = 0; });

/** A brand-new trial account, provisioned by the real code path. */
async function freshAccount(label) {
  const addr = `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@billing-test.invalid`;
  const [user] = await db.insert(s.users).values({ email: addr, name: label, emailVerified: true }).returning();
  const accountId = await provision.provisionAccount({ userId: user.id, email: addr, name: label });
  created.push(accountId);
  return { accountId, email: addr };
}

const sub = async (accountId) =>
  (await db.select().from(s.subscriptions).where(eq(s.subscriptions.accountId, accountId)))[0];
const periods = async (accountId) =>
  db.select().from(s.quotaPeriods).where(eq(s.quotaPeriods.accountId, accountId)).orderBy(s.quotaPeriods.periodStart);
const paymentsFor = async (accountId) =>
  db.select().from(s.payments).where(eq(s.payments.accountId, accountId)).orderBy(s.payments.createdAt);

/** Checkout + "customer pays on the hosted page" + settle, as the callback does. */
async function buyPlan(acct, tier = "starter", interval = "monthly") {
  const url = (await svc.startCheckout({ accountId: acct.accountId, email: acct.email, tier, interval })).authorizationUrl;
  const reference = new URL(url).pathname.split("/").pop();
  await fetch(`${url}?outcome=success`, { redirect: "manual" });
  const outcome = await svc.settle(reference);
  return { reference, outcome };
}

/* ------------------------------------------------------------------ */

describe("checkout", () => {
  test("paying moves a trial onto the plan and opens a fresh quota period", async () => {
    const acct = await freshAccount("checkout");
    await db.update(s.accounts).set({ pendingTier: "starter" }).where(eq(s.accounts.id, acct.accountId));

    const { outcome } = await buyPlan(acct, "starter", "monthly");
    assert.equal(outcome, "applied");

    const after = await sub(acct.accountId);
    assert.equal(after.tier, "starter");
    assert.equal(after.status, "active");
    assert.equal(after.monthsPaid, 1);
    assert.ok(after.providerAuthorizationRef, "a reusable card is stored for renewal");
    assert.equal(after.providerAuthorizationEmail, acct.email, "the authorization's own email is stored");
    assert.equal(+after.billingPeriodEnd, +provision.addMonths(after.anchorAt, 1));
    assert.equal(+after.nextChargeAt, +after.billingPeriodEnd - 3 * DAY);

    const [account] = await db.select().from(s.accounts).where(eq(s.accounts.id, acct.accountId));
    assert.equal(account.pendingTier, null, "the unfinished-setup banner clears");

    // Exactly ONE period covers "now" — two would make the chat route keep
    // enforcing the trial's 100 messages.
    const now = new Date();
    const covering = (await periods(acct.accountId)).filter((p) => p.periodStart <= now && p.periodEnd > now);
    assert.equal(covering.length, 1);
    assert.equal(+covering[0].periodStart, +after.anchorAt);
  });

  test("settle is exactly-once when the callback and webhook race", async () => {
    const acct = await freshAccount("race");
    const url = (await svc.startCheckout({ accountId: acct.accountId, email: acct.email, tier: "growth", interval: "monthly" })).authorizationUrl;
    const reference = new URL(url).pathname.split("/").pop();
    await fetch(`${url}?outcome=success`, { redirect: "manual" });

    const results = await Promise.all(Array.from({ length: 6 }, () => svc.settle(reference)));
    assert.equal(results.filter((r) => r === "applied").length, 1, `got ${results.join(",")}`);
    assert.equal((await sub(acct.accountId)).monthsPaid, 1, "months_paid must not double");
  });

  test("a payment whose amount does not match is refused", async () => {
    const acct = await freshAccount("tamper");
    const url = (await svc.startCheckout({ accountId: acct.accountId, email: acct.email, tier: "pro", interval: "monthly" })).authorizationUrl;
    const reference = new URL(url).pathname.split("/").pop();
    await fetch(`${url}?outcome=success`, { redirect: "manual" });
    stub.tamper(reference, { amount: 100 }); // $1 paid for a $79 plan

    assert.equal(await svc.settle(reference), "mismatch");
    assert.equal((await sub(acct.accountId)).tier, "trial", "no plan for a payment that doesn't match");
  });

  test("an abandoned checkout changes nothing", async () => {
    const acct = await freshAccount("abandon");
    const url = (await svc.startCheckout({ accountId: acct.accountId, email: acct.email, tier: "starter", interval: "monthly" })).authorizationUrl;
    const reference = new URL(url).pathname.split("/").pop();
    assert.equal(await svc.settle(reference), "failed");
    assert.equal((await sub(acct.accountId)).tier, "trial");
  });

  test("checkout hands the browser what the inline popup needs", async () => {
    const acct = await freshAccount("popup");
    const c = await svc.startCheckout({ accountId: acct.accountId, email: acct.email, tier: "growth", interval: "monthly" });
    // The popup resumes the transaction the server opened — amount fixed here.
    assert.equal(c.accessCode, `ac_stub_${c.reference}`);
    // onSuccess sends the browser to the callback, which only accepts our formats.
    assert.match(c.reference, /^cb-[a-z]{2}-[0-9a-f-]{36}(-\d{8}-\d+)?$/);
    const [row] = await db.select().from(s.payments).where(eq(s.payments.reference, c.reference));
    assert.equal(row.status, "pending");
    assert.equal(row.amountCents, svc.priceCents("growth", "monthly"));
    // The hosted page stays available as the fallback.
    assert.ok(c.authorizationUrl.endsWith(`/checkout/${c.reference}`));
  });

  test("an active paid plan can't be bought twice", async () => {
    const acct = await freshAccount("twice");
    await buyPlan(acct);
    await assert.rejects(
      svc.startCheckout({ accountId: acct.accountId, email: acct.email, tier: "pro", interval: "monthly" }),
      /already have a paid plan/
    );
  });
});

describe("renewal", () => {
  async function dueNow(acct) {
    await db.update(s.subscriptions).set({ nextChargeAt: new Date(Date.now() - 60_000) })
      .where(eq(s.subscriptions.accountId, acct.accountId));
  }

  test("a successful renewal extends by one anchored month", async () => {
    const acct = await freshAccount("renew-ok");
    await buyPlan(acct);
    const before = await sub(acct.accountId);
    await dueNow(acct);

    stub.queueCharges({ status: "success" });
    await jobs.runRenewals(new Date());

    const after = await sub(acct.accountId);
    assert.equal(after.monthsPaid, 2);
    assert.equal(+after.billingPeriodStart, +before.billingPeriodEnd);
    assert.equal(+after.billingPeriodEnd, +provision.addMonths(before.anchorAt, 2));
    assert.equal(after.chargeAttempts, 0);
    assert.equal(stub.calls.charge, 1);
  });

  test("a scheduled plan change is what the renewal charges for", async () => {
    const acct = await freshAccount("renew-change");
    await buyPlan(acct, "starter", "monthly");
    await svc.schedulePlanChange(acct.accountId, "pro", "monthly");
    await dueNow(acct);

    stub.queueCharges({ status: "success" });
    await jobs.runRenewals(new Date());

    const after = await sub(acct.accountId);
    assert.equal(after.tier, "pro");
    assert.equal(after.scheduledTier, null);
    const last = (await paymentsFor(acct.accountId)).at(-1);
    assert.equal(last.amountCents, 7900);
  });

  test("a declined card retries daily, emailing only the first time", async () => {
    const acct = await freshAccount("renew-fail");
    await buyPlan(acct);
    await dueNow(acct);

    stub.queueCharges({ status: "failed" });
    await jobs.runRenewals(new Date());
    let after = await sub(acct.accountId);
    assert.equal(after.chargeAttempts, 1);
    assert.ok(after.nextChargeAt > new Date(), "the retry is scheduled, not immediate");
    assert.equal(after.status, "active", "still working until the period ends");
    assert.equal(email.outbox.filter((m) => /couldn't renew/.test(m.subject)).length, 1);

    await dueNow(acct);
    stub.queueCharges({ status: "failed" });
    await jobs.runRenewals(new Date());
    after = await sub(acct.accountId);
    assert.equal(after.chargeAttempts, 2);
    assert.equal(email.outbox.filter((m) => /couldn't renew/.test(m.subject)).length, 1, "one email per period, not per attempt");
  });

  test("a PENDING charge is resolved before any new charge — never charged twice", async () => {
    const acct = await freshAccount("renew-pending");
    await buyPlan(acct);
    await dueNow(acct);

    stub.queueCharges({ status: "pending" });
    await jobs.runRenewals(new Date());
    assert.equal((await sub(acct.accountId)).monthsPaid, 1, "pending is not paid");
    const pendingRef = (await paymentsFor(acct.accountId)).at(-1).reference;

    // Paystack later completes it. The next run must settle THAT charge.
    stub.resolve(pendingRef, "success");
    await dueNow(acct);
    await jobs.runRenewals(new Date());

    assert.equal((await sub(acct.accountId)).monthsPaid, 2);
    assert.equal(stub.calls.charge, 1, "exactly one charge_authorization call in total");
  });

  test("a charge lost in transit is detected and retried under a new reference", async () => {
    const acct = await freshAccount("renew-lost");
    await buyPlan(acct);
    await dueNow(acct);

    stub.queueCharges({ lost: true });
    await jobs.runRenewals(new Date());
    const lost = (await paymentsFor(acct.accountId)).at(-1);
    assert.equal(lost.status, "pending", "a timeout may have charged — so it stays pending");

    await dueNow(acct);
    stub.queueCharges({ status: "success" });
    await jobs.runRenewals(new Date());

    const all = await paymentsFor(acct.accountId);
    const lostNow = all.find((p) => p.reference === lost.reference);
    assert.equal(lostNow.status, "failed", "Paystack has no record, so it never charged");
    assert.equal((await sub(acct.accountId)).monthsPaid, 2);
    assert.notEqual(all.at(-1).reference, lost.reference, "a fresh reference, never a reused one");
  });

  test("the last retry lands on the deadline day", () => {
    const end = new Date("2026-10-20T14:00:00Z");
    const now = new Date("2026-10-20T01:00:00Z");
    assert.equal(jobs.nextAttemptAt(now, end).toISOString(), "2026-10-20T12:00:00.000Z");
    const early = new Date("2026-10-15T09:00:00Z");
    assert.equal(jobs.nextAttemptAt(early, end).toISOString(), "2026-10-16T09:00:00.000Z");
  });

  test("a cancelled plan is not charged", async () => {
    const acct = await freshAccount("renew-cancel");
    await buyPlan(acct);
    await svc.setCancelAtPeriodEnd(acct.accountId, true);
    await dueNow(acct);
    await jobs.runRenewals(new Date());
    assert.equal(stub.calls.charge, 0);
  });

  test("manual (Enterprise) accounts are never charged", async () => {
    const acct = await freshAccount("renew-manual");
    await buyPlan(acct);
    await db.update(s.subscriptions).set({ provider: "manual" }).where(eq(s.subscriptions.accountId, acct.accountId));
    await dueNow(acct);
    await jobs.runRenewals(new Date());
    assert.equal(stub.calls.charge, 0);
  });
});

describe("expiry", () => {
  test("unpaid at the deadline goes past due; cancelled goes cancelled; trials expire", async () => {
    const unpaid = await freshAccount("exp-unpaid");
    await buyPlan(unpaid);
    const cancelled = await freshAccount("exp-cancel");
    await buyPlan(cancelled);
    await svc.setCancelAtPeriodEnd(cancelled.accountId, true);
    const trial = await freshAccount("exp-trial");

    const past = new Date(Date.now() - 60_000);
    for (const a of [unpaid, cancelled, trial]) {
      await db.update(s.subscriptions).set({ billingPeriodEnd: past }).where(eq(s.subscriptions.accountId, a.accountId));
    }
    await jobs.runExpiry(new Date());

    assert.equal((await sub(unpaid.accountId)).status, "past_due");
    assert.equal((await sub(cancelled.accountId)).status, "cancelled");
    assert.equal((await sub(trial.accountId)).status, "expired");
    assert.equal(email.outbox.filter((m) => m.to === unpaid.email && /lapsed/.test(m.subject)).length, 1);
    assert.equal(email.outbox.filter((m) => m.to === cancelled.email).length, 0, "a chosen cancellation isn't nagged");
  });
});

describe("quota rollover", () => {
  test("annual plans get MONTHLY periods, anchored so short months never drift", async () => {
    const acct = await freshAccount("roll-annual");
    const anchor = new Date(Date.UTC(2026, 0, 31, 9)); // 31 Jan
    await db.update(s.subscriptions).set({
      status: "active", tier: "pro", billingInterval: "yearly", provider: "paystack",
      anchorAt: anchor, monthsPaid: 12,
      billingPeriodStart: anchor, billingPeriodEnd: provision.addMonths(anchor, 12),
    }).where(eq(s.subscriptions.accountId, acct.accountId));
    await db.delete(s.quotaPeriods).where(eq(s.quotaPeriods.accountId, acct.accountId));
    await db.insert(s.quotaPeriods).values({ accountId: acct.accountId, periodStart: anchor, periodEnd: provision.addMonths(anchor, 1) });

    await jobs.runRollover(new Date(Date.UTC(2026, 3, 15))); // 15 Apr

    const starts = (await periods(acct.accountId)).map((p) => p.periodStart.toISOString().slice(0, 10));
    assert.deepEqual(starts, ["2026-01-31", "2026-02-28", "2026-03-31"],
      "Mar must start on the 31st, not drift to the 28th; Apr 30 is not yet due");
  });

  test("an unpaid monthly plan opens NO new period — the chatbot fails closed", async () => {
    const acct = await freshAccount("roll-unpaid");
    await buyPlan(acct);
    const before = (await periods(acct.accountId)).length;
    const next = provision.addMonths((await sub(acct.accountId)).anchorAt, 1);
    await jobs.runRollover(new Date(next.getTime() + DAY));
    assert.equal((await periods(acct.accountId)).length, before);
  });
});

describe("overage", () => {
  async function endedPeriodWith(acct, overage) {
    const [p] = await db.insert(s.quotaPeriods).values({
      accountId: acct.accountId,
      periodStart: new Date(Date.now() - 40 * DAY),
      periodEnd: new Date(Date.now() - 10 * DAY),
      messagesUsed: 1000 + overage,
      overageMessages: overage,
    }).returning();
    return p;
  }
  const period = async (id) => (await db.select().from(s.quotaPeriods).where(eq(s.quotaPeriods.id, id)))[0];

  test("pro-rata to the cent: 2,500 extra messages is $10.00", async () => {
    const acct = await freshAccount("ovg-charge");
    await buyPlan(acct);
    const p = await endedPeriodWith(acct, 2500);
    stub.queueCharges({ status: "success" });
    await jobs.runOverage(new Date());
    assert.ok((await period(p.id)).overageChargedAt);
    const pay = (await paymentsFor(acct.accountId)).find((x) => x.kind === "overage");
    assert.equal(pay.amountCents, 1000);
  });

  test("under a dollar is waived, not charged", async () => {
    const acct = await freshAccount("ovg-waive");
    await buyPlan(acct);
    const p = await endedPeriodWith(acct, 100); // $0.40
    await jobs.runOverage(new Date());
    assert.ok((await period(p.id)).overageChargedAt);
    assert.equal(stub.calls.charge, 0);
  });

  test("manual accounts are neither charged nor flagged", async () => {
    const acct = await freshAccount("ovg-manual");
    await buyPlan(acct);
    await db.update(s.subscriptions).set({ provider: "manual" }).where(eq(s.subscriptions.accountId, acct.accountId));
    const p = await endedPeriodWith(acct, 5000);
    await jobs.runOverage(new Date());
    const after = await period(p.id);
    assert.equal(after.overageChargedAt, null);
    assert.equal(after.overageFlaggedAt, null, "flagging these daily is noise that trains people to ignore flags");
    assert.equal(stub.calls.charge, 0);
  });

  test("no card on file is flagged for a person, never dropped", async () => {
    const acct = await freshAccount("ovg-nocard");
    await buyPlan(acct);
    await db.update(s.subscriptions).set({ providerAuthorizationRef: null }).where(eq(s.subscriptions.accountId, acct.accountId));
    const p = await endedPeriodWith(acct, 3000);
    await jobs.runOverage(new Date());
    assert.ok((await period(p.id)).overageFlaggedAt);
  });
});

describe("quota warnings", () => {
  test("each threshold emails exactly once under concurrency", async () => {
    const acct = await freshAccount("warn");
    const [p] = await periods(acct.accountId);
    const { maybeWarnQuota } = await import("../../src/lib/quota-warnings.ts");
    await Promise.all(Array.from({ length: 8 }, () =>
      maybeWarnQuota({ accountId: acct.accountId, periodStart: p.periodStart, used: 80, limit: 100, paid: false })));
    await Promise.all(Array.from({ length: 8 }, () =>
      maybeWarnQuota({ accountId: acct.accountId, periodStart: p.periodStart, used: 100, limit: 100, paid: false })));
    const mine = email.outbox.filter((m) => m.to === acct.email);
    assert.equal(mine.length, 2, mine.map((m) => m.subject).join(" | "));
    assert.match(mine[1].subject, /trial has run out/, "trial copy, not the paid overage copy");
  });
});

describe("reconcile: customer-started payments nobody reported back", () => {
  const MIN = 60_000;
  const later = (ms) => new Date(Date.now() + ms);
  const start = async (label) => {
    const acct = await freshAccount(label);
    const c = await svc.startCheckout({ accountId: acct.accountId, email: acct.email, tier: "growth", interval: "monthly" });
    return { acct, c };
  };
  // Pays on the stub's checkout; the browser never follows the redirect back.
  const pay = (c) => fetch(`${c.authorizationUrl}?outcome=success`, { redirect: "manual" });
  const row = async (ref) => (await db.select().from(s.payments).where(eq(s.payments.reference, ref)))[0];

  test("paid, then the tab closed: the plan is applied anyway", async () => {
    const { acct, c } = await start("rc-paid");
    await pay(c);
    assert.equal((await row(c.reference)).status, "pending");
    await jobs.runReconcile(later(3 * MIN));
    assert.equal((await row(c.reference)).status, "success");
    assert.equal((await sub(acct.accountId)).tier, "growth");
  });

  test("too fresh to ask about: left to the popup", async () => {
    const { c } = await start("rc-fresh");
    await pay(c);
    await jobs.runReconcile(new Date());
    assert.equal((await row(c.reference)).status, "pending");
  });

  test("abandoned mid-checkout is NOT marked failed inside the window", async () => {
    const { acct, c } = await start("rc-open"); // Paystack says "abandoned" until paid
    await jobs.runReconcile(later(3 * MIN));
    assert.equal((await row(c.reference)).status, "pending");
    // ...and finishing the payment in the same popup still lands.
    await pay(c);
    await jobs.runReconcile(later(10 * MIN));
    assert.equal((await sub(acct.accountId)).tier, "growth");
  });

  test("never paid: closed after a day, and a late payment still lands", async () => {
    const { acct, c } = await start("rc-stale");
    await jobs.runReconcile(later(DAY + MIN));
    const closed = await row(c.reference);
    assert.equal(closed.status, "failed");
    assert.equal(closed.gatewayMessage, "Checkout was not completed.");
    await pay(c);
    assert.equal(await svc.settle(c.reference), "applied");
    assert.equal((await sub(acct.accountId)).tier, "growth");
  });

  test("a mismatch waits for a human and is not asked about again", async () => {
    const { acct, c } = await start("rc-mismatch");
    await db.update(s.payments).set({ gatewayMessage: svc.MISMATCH_MESSAGE }).where(eq(s.payments.reference, c.reference));
    await pay(c); // were it asked, this would apply the plan
    await jobs.runReconcile(later(3 * MIN));
    assert.equal((await row(c.reference)).status, "pending");
    assert.equal((await sub(acct.accountId)).tier, "trial");
  });
});
