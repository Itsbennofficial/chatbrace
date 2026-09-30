import { test, before, after } from "node:test";
import assert from "node:assert/strict";

/**
 * The privacy policy: conversations are "kept until you delete them, or
 * automatically after the retention window you set". Both halves tested.
 */

let db, sql, s, provision, runRetention, eq, inArray;
const created = [];
const DAY = 86_400_000;

before(async () => {
  process.env.DATABASE_URL ??= "postgres://chatbrace:chatbrace@localhost:5432/chatbrace";
  ({ db, sql } = await import("../../src/db/index.ts"));
  s = await import("../../src/db/schema.ts");
  provision = await import("../../src/lib/provision.ts");
  ({ runRetention } = await import("../../src/lib/jobs/retention.ts"));
  ({ eq, inArray } = await import("drizzle-orm"));
});

after(async () => {
  for (const id of created) await db.delete(s.accounts).where(eq(s.accounts.id, id));
  await sql.end();
});

async function account(retentionDays) {
  const addr = `ret-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@retention-test.invalid`;
  const [u] = await db.insert(s.users).values({ email: addr, name: "r", emailVerified: true }).returning();
  const accountId = await provision.provisionAccount({ userId: u.id, email: addr });
  created.push(accountId);
  await db.update(s.accounts).set({ retentionDays }).where(eq(s.accounts.id, accountId));
  const [bot] = await db.insert(s.chatbots).values({ accountId, name: "b", widgetKey: `cb_ret_${Date.now()}_${Math.random()}` }).returning();
  return { accountId, bot };
}

async function conversation(a, daysAgo, messages = 2) {
  const at = new Date(Date.now() - daysAgo * DAY);
  const [c] = await db.insert(s.conversations).values({
    chatbotId: a.bot.id, accountId: a.accountId, startedAt: at, lastMessageAt: at, messageCount: messages,
  }).returning();
  return c.id;
}
const exists = async (ids) =>
  (await db.select({ id: s.conversations.id }).from(s.conversations).where(inArray(s.conversations.id, ids))).map((r) => r.id);

test("no window set: nothing is deleted, however old", async () => {
  const a = await account(null);
  const ancient = await conversation(a, 900);
  await runRetention(new Date());
  assert.deepEqual(await exists([ancient]), [ancient]);
});

test("a 30-day window deletes day 31 and keeps day 29", async () => {
  const a = await account(30);
  const old = await conversation(a, 31);
  const recent = await conversation(a, 29);
  await runRetention(new Date());
  assert.deepEqual(await exists([old, recent]), [recent]);
});

test("one account's window never touches another account", async () => {
  const strict = await account(1);
  const lax = await account(null);
  const laxOld = await conversation(lax, 10);
  await conversation(strict, 10);
  await runRetention(new Date());
  assert.deepEqual(await exists([laxOld]), [laxOld]);
});

test("empty shells older than a day are cleared; fresh ones are left alone", async () => {
  const a = await account(null);
  const oldShell = await conversation(a, 2, 0);
  const newShell = await conversation(a, 0.01, 0);
  await runRetention(new Date());
  assert.deepEqual(await exists([oldShell, newShell]), [newShell]);
});
