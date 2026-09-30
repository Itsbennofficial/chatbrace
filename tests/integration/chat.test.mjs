import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import { startStub } from "../helpers/stub-provider.mjs";

/**
 * The chat core, end to end against a model stub: what history the model is
 * actually shown, and how the exchange is stored.
 */

let stub, db, sql, s, respond, provision, convs, eq;
const created = [];

before(async () => {
  stub = await startStub({ port: 4322 });
  process.env.OPENROUTER_API_KEY = "stub";
  process.env.OPENROUTER_BASE_URL = stub.url;
  process.env.EMAIL_TRANSPORT = "memory";
  process.env.DATABASE_URL ??= "postgres://chatbrace:chatbrace@localhost:5432/chatbrace";
  ({ db, sql } = await import("../../src/db/index.ts"));
  s = await import("../../src/db/schema.ts");
  respond = await import("../../src/lib/chat/respond.ts");
  provision = await import("../../src/lib/provision.ts");
  convs = await import("../../src/lib/app/conversations.ts");
  ({ eq } = await import("drizzle-orm"));
});

after(async () => {
  for (const id of created) await db.delete(s.accounts).where(eq(s.accounts.id, id));
  await stub.close();
  await sql.end();
  await (await import("../../src/lib/ratelimit.ts")).closeRedis();
});

async function setup(label) {
  const addr = `${label}-${Date.now()}@chat-test.invalid`;
  const [user] = await db.insert(s.users).values({ email: addr, name: label, emailVerified: true }).returning();
  const accountId = await provision.provisionAccount({ userId: user.id, email: addr });
  created.push(accountId);
  const [bot] = await db.insert(s.chatbots).values({
    accountId, name: "Test bot", widgetKey: `cb_test_${label}_${Date.now()}`,
    fallbackMessage: "I don't have that in my notes.",
  }).returning();
  const billing = await respond.loadBilling(accountId);
  const conversation = await respond.resolveConversation(bot, null, "t");
  const ctx = {
    bot, tier: billing.sub.tier, quotaOverride: billing.sub.quotaOverride,
    periodStart: billing.period.periodStart, conversation,
  };
  return { accountId, bot, conversation, ctx };
}

describe("conversation history sent to the model", () => {
  test("the MOST RECENT six turns, in reading order, question before answer", async () => {
    const { conversation, ctx } = await setup("history");
    const base = Date.now() - 3_600_000;
    const rows = [];
    for (let t = 1; t <= 8; t++) {
      rows.push({ conversationId: conversation.id, role: "user", content: `question ${t}`, createdAt: new Date(base + t * 60_000) });
      rows.push({ conversationId: conversation.id, role: "assistant", content: `answer ${t}`, createdAt: new Date(base + t * 60_000 + 1) });
    }
    // Two legacy turns written the old way: question and answer share a timestamp.
    for (let t = 9; t <= 10; t++) {
      const at = new Date(base + t * 60_000);
      rows.push({ conversationId: conversation.id, role: "assistant", content: `answer ${t}`, createdAt: at });
      rows.push({ conversationId: conversation.id, role: "user", content: `question ${t}`, createdAt: at });
    }
    await db.insert(s.messages).values(rows);

    const out = await respond.respond(ctx, "question 11");
    assert.equal(out.kind, "answered");

    const sent = stub.calls.at(-1).messages.slice(1).map((m) => `${m.role}:${m.content}`);
    const expected = [];
    for (let t = 5; t <= 10; t++) expected.push(`user:question ${t}`, `assistant:answer ${t}`);
    expected.push("user:question 11");
    assert.deepEqual(sent, expected);
  });

  test("a new exchange is stored with the question strictly before the answer", async () => {
    const { conversation, ctx } = await setup("stamps");
    await respond.respond(ctx, "hello");
    const stored = await db.select().from(s.messages).where(eq(s.messages.conversationId, conversation.id));
    const u = stored.find((m) => m.role === "user");
    const a = stored.find((m) => m.role === "assistant");
    assert.ok(u.createdAt < a.createdAt, `${u.createdAt.toISOString()} !< ${a.createdAt.toISOString()}`);
  });
});

describe("what every model request promises", () => {
  test("providers that train on inputs are excluded, as the privacy policy says", async () => {
    const { ctx } = await setup("privacy");
    await respond.respond(ctx, "hello");
    const body = stub.calls.at(-1);
    assert.equal(body.provider?.data_collection, "deny",
      "without this OpenRouter defaults to providers that may train on customer data");
  });
});

describe("unanswered questions", () => {
  test("a question answered with the fallback is listed; an answered one is not", async () => {
    const { accountId, conversation } = await setup("unans");
    const t = Date.now();
    await db.insert(s.messages).values([
      { conversationId: conversation.id, role: "user", content: "Do you ship to Mars?", createdAt: new Date(t) },
      { conversationId: conversation.id, role: "assistant", content: "I don't have that in my notes.", createdAt: new Date(t + 1) },
      { conversationId: conversation.id, role: "user", content: "Do you ship to Kenya?", createdAt: new Date(t + 10) },
      { conversationId: conversation.id, role: "assistant", content: "Yes, in 5 days.", createdAt: new Date(t + 11) },
    ]);
    const qs = await convs.unansweredQuestions(accountId);
    assert.deepEqual(qs.map((q) => q.question), ["Do you ship to Mars?"]);
  });

  test("ranked by how often they're asked; case, spacing and punctuation don't split a question", async () => {
    const { accountId, conversation } = await setup("rank");
    const fb = "I don't have that in my notes.";
    const t = Date.now();
    const turn = (q, i) => [
      { conversationId: conversation.id, role: "user", content: q, createdAt: new Date(t + i * 10) },
      { conversationId: conversation.id, role: "assistant", content: fb, createdAt: new Date(t + i * 10 + 1) },
    ];
    await db.insert(s.messages).values([
      ...turn("Do you have a store in Nairobi?", 0),
      ...turn("Do you price-match?", 1),
      ...turn("do you have a store  in nairobi", 2),
      ...turn("Do you have a store in Nairobi??", 3),
    ]);
    const qs = await convs.unansweredQuestions(accountId);
    assert.equal(qs[0].times, 3);
    assert.match(qs[0].question, /nairobi/i);
    assert.equal(qs[1].times, 1);
  });

  test("another account's conversations never appear", async () => {
    const a = await setup("iso-a");
    const b = await setup("iso-b");
    await db.insert(s.messages).values([
      { conversationId: a.conversation.id, role: "user", content: "A's secret question", createdAt: new Date() },
      { conversationId: a.conversation.id, role: "assistant", content: "I don't have that in my notes.", createdAt: new Date(Date.now() + 1) },
    ]);
    assert.equal((await convs.unansweredQuestions(b.accountId)).length, 0);
    assert.equal((await convs.listConversations(b.accountId, {})).some((c) => c.id === a.conversation.id), false);
    assert.equal(await convs.getConversation(b.accountId, a.conversation.id), null);
  });
});
