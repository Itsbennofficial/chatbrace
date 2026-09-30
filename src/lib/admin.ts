import { notFound } from "next/navigation";
import { and, eq, gte, isNotNull, isNull, sql } from "drizzle-orm";
import {
  db, accounts, subscriptions, quotaPeriods, payments, conversations, messages, chatbots,
} from "@/db";
import { requireSession, AuthError, type AppSession } from "@/lib/session";
import { PLANS, type Tier } from "@/lib/plans";

/**
 * Founder-only. The list lives in env, never in the database, so no bug in
 * account management can promote anyone. Everyone else gets a 404 rather
 * than a 403: an admin area should not confirm it exists.
 */
export function isAdminEmail(email: string): boolean {
  const list = (process.env.ADMIN_EMAILS ?? "")
    .split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  return list.includes(email.trim().toLowerCase());
}

/** For pages: renders the 404 page for anyone who isn't an admin. */
export async function requireAdminPage(): Promise<AppSession> {
  let session: AppSession;
  try {
    session = await requireSession();
  } catch {
    notFound();
  }
  if (!isAdminEmail(session.email)) notFound();
  return session;
}

type Handler = (ctx: { session: AppSession; req: Request; params: Record<string, string> }) => Promise<Response>;

/** For API routes: 404 for everyone who isn't an admin, signed in or not. */
export function adminRoute(handler: Handler) {
  return async (req: Request, ctx?: { params: Promise<Record<string, string>> }) => {
    let session: AppSession;
    try {
      session = await requireSession();
    } catch (err) {
      if (err instanceof AuthError) return new Response("Not found", { status: 404 });
      throw err;
    }
    if (!isAdminEmail(session.email)) return new Response("Not found", { status: 404 });
    try {
      return await handler({ session, req, params: ctx?.params ? await ctx.params : {} });
    } catch (err) {
      console.error("[api/admin]", err);
      return Response.json({ error: "Something went wrong." }, { status: 500 });
    }
  };
}

/** Monthly-equivalent revenue in cents for a subscription, or null if invoiced by hand. */
export function monthlyRevenueCents(sub: { tier: string; billingInterval: string; provider: string; status: string }) {
  // null means "invoiced by hand, amount unknown here" — only manual plans.
  if (sub.provider === "manual") return null;
  if (sub.status !== "active") return 0;
  const plan = PLANS[sub.tier as Tier];
  if (!plan || plan.monthly === null || plan.monthly === 0) return 0;
  return sub.billingInterval === "yearly" ? Math.round((plan.yearly ?? 0) / 12) : plan.monthly;
}

const DAY = 86_400_000;

/**
 * The numbers the margin table in the plan was a guess at: real model cost
 * per account over the last 30 days against what the account pays.
 */
export async function adminOverview(now = new Date()) {
  const since = new Date(now.getTime() - 30 * DAY);

  const rows = await db.select({
    accountId: accounts.id,
    name: accounts.name,
    email: accounts.billingEmail,
    mailAccess: accounts.mailAccess,
    createdAt: accounts.createdAt,
    tier: subscriptions.tier,
    status: subscriptions.status,
    provider: subscriptions.provider,
    billingInterval: subscriptions.billingInterval,
    quotaOverride: subscriptions.quotaOverride,
  })
    .from(accounts)
    .leftJoin(subscriptions, eq(subscriptions.accountId, accounts.id))
    .orderBy(accounts.createdAt);

  const cost = await db.select({
    accountId: conversations.accountId,
    usd: sql<number>`coalesce(sum(${messages.costUsd}), 0)::float`,
    tokensIn: sql<number>`coalesce(sum(${messages.tokensIn}), 0)::bigint`,
    cached: sql<number>`coalesce(sum(${messages.cachedTokens}), 0)::bigint`,
    answers: sql<number>`count(*) filter (where ${messages.role} = 'assistant')::int`,
  })
    .from(messages)
    .innerJoin(conversations, eq(conversations.id, messages.conversationId))
    .where(gte(messages.createdAt, since))
    .groupBy(conversations.accountId);
  const costBy = new Map(cost.map((c) => [c.accountId, c]));

  const bots = await db.select({ accountId: chatbots.accountId, n: sql<number>`count(*)::int` })
    .from(chatbots).groupBy(chatbots.accountId);
  const botsBy = new Map(bots.map((b) => [b.accountId, b.n]));

  const accountsView = rows.map((r) => {
    const c = costBy.get(r.accountId);
    const revenue = r.tier ? monthlyRevenueCents({
      tier: r.tier, billingInterval: r.billingInterval ?? "monthly",
      provider: r.provider ?? "paystack", status: r.status ?? "",
    }) : 0;
    const costCents = Math.round((c?.usd ?? 0) * 100);
    return {
      ...r,
      chatbots: botsBy.get(r.accountId) ?? 0,
      answers30d: c?.answers ?? 0,
      costUsd30d: c?.usd ?? 0,
      cacheHitRate: c && Number(c.tokensIn) > 0 ? Number(c.cached) / Number(c.tokensIn) : null,
      revenueCents: revenue,
      marginPct: revenue && revenue > 0 ? (revenue - costCents) / revenue : null,
    };
  });

  // Per-tier rollup: the real version of the margin table.
  const byTier = new Map<string, { accounts: number; revenueCents: number; costUsd: number }>();
  for (const a of accountsView) {
    if (!a.tier || (a.status !== "active" && a.status !== "trialing")) continue;
    const t = byTier.get(a.tier) ?? { accounts: 0, revenueCents: 0, costUsd: 0 };
    t.accounts++;
    t.revenueCents += a.revenueCents ?? 0;
    t.costUsd += a.costUsd30d;
    byTier.set(a.tier, t);
  }

  const totals = cost.reduce(
    (acc, c) => ({ usd: acc.usd + c.usd, tokensIn: acc.tokensIn + Number(c.tokensIn), cached: acc.cached + Number(c.cached) }),
    { usd: 0, tokensIn: 0, cached: 0 }
  );

  // Things a person has to look at.
  const flaggedOverage = await db.select({
    periodId: quotaPeriods.id, accountId: quotaPeriods.accountId, overage: quotaPeriods.overageMessages,
    periodEnd: quotaPeriods.periodEnd, attempts: quotaPeriods.overageAttempts, name: accounts.name,
  })
    .from(quotaPeriods).innerJoin(accounts, eq(accounts.id, quotaPeriods.accountId))
    .where(and(isNotNull(quotaPeriods.overageFlaggedAt), isNull(quotaPeriods.overageChargedAt)));

  const stuckPayments = await db.select().from(payments).where(and(
    eq(payments.status, "pending"),
    sql`${payments.createdAt} < now() - interval '2 hours'`,
  ));

  const pastDue = accountsView.filter((a) => a.status === "past_due");

  return {
    accounts: accountsView,
    byTier: [...byTier.entries()].map(([tier, v]) => ({
      tier, ...v,
      marginPct: v.revenueCents > 0 ? (v.revenueCents - v.costUsd * 100) / v.revenueCents : null,
    })),
    totals: {
      accounts: accountsView.length,
      paying: accountsView.filter((a) => (a.revenueCents ?? 0) > 0).length,
      mrrCents: accountsView.reduce((n, a) => n + (a.revenueCents ?? 0), 0),
      costUsd30d: totals.usd,
      cacheHitRate: totals.tokensIn > 0 ? totals.cached / totals.tokensIn : null,
    },
    flaggedOverage,
    stuckPayments,
    pastDue,
  };
}


/* ------------------------------------------------------------- actions */

/**
 * Put an account on a manually invoiced Enterprise plan. provider='manual'
 * takes it out of every charge path and every overage flag; the quota is the
 * negotiated override, never a tier constant. Opens a fresh quota period now,
 * closing whatever covered "now", exactly as a checkout does.
 */
export async function setEnterprisePlan(accountId: string, opts: {
  quotaOverride: number; maxChatbotsOverride: number | null; months: number;
}) {
  const { addMonths } = await import("@/lib/provision");
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx.update(subscriptions).set({
      tier: "enterprise",
      provider: "manual",
      status: "active",
      billingInterval: "monthly",
      quotaOverride: opts.quotaOverride,
      maxChatbotsOverride: opts.maxChatbotsOverride,
      anchorAt: now,
      monthsPaid: opts.months,
      billingPeriodStart: now,
      billingPeriodEnd: addMonths(now, opts.months),
      nextChargeAt: null,
      chargeAttempts: 0,
      pastDueAt: null,
      cancelAtPeriodEnd: false,
      scheduledTier: null,
      scheduledInterval: null,
      updatedAt: now,
    }).where(eq(subscriptions.accountId, accountId));
    await tx.update(quotaPeriods).set({ periodEnd: now })
      .where(and(eq(quotaPeriods.accountId, accountId), sql`${quotaPeriods.periodEnd} > ${now.toISOString()}::timestamptz`));
    await tx.insert(quotaPeriods).values({ accountId, periodStart: now, periodEnd: addMonths(now, 1) })
      .onConflictDoNothing();
    await tx.update(accounts).set({ pendingTier: null }).where(eq(accounts.id, accountId));
  });
}

/**
 * Close a flagged overage by hand — collected some other way, or written off.
 * Recorded as a payment row so the ledger says what happened and who decided.
 */
export async function resolveOverage(periodId: string, how: "collected" | "waived", by: string) {
  const [p] = await db.select().from(quotaPeriods).where(eq(quotaPeriods.id, periodId)).limit(1);
  if (!p || p.overageChargedAt) return false;
  const [acct] = await db.select({ email: accounts.billingEmail }).from(accounts).where(eq(accounts.id, p.accountId)).limit(1);
  const { overageCents, refs, CURRENCY } = await import("@/lib/billing/service");
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx.insert(payments).values({
      accountId: p.accountId, quotaPeriodId: p.id, kind: "overage",
      reference: `${refs.overage(p.id, 0).replace(/-0$/, "")}-admin-${now.getTime()}`,
      amountCents: overageCents(p.overageMessages), currency: CURRENCY,
      customerEmail: acct?.email ?? "unknown",
      status: how === "collected" ? "success" : "waived",
      gatewayMessage: `Resolved by ${by}: ${how === "collected" ? "collected outside Paystack" : "written off"}`,
      settledAt: now,
    });
    await tx.update(quotaPeriods).set({ overageChargedAt: now }).where(eq(quotaPeriods.id, p.id));
  });
  return true;
}

/* ---------------------------------------------------------------- mail */

export async function mailOverview(now = new Date()) {
  const { capsFor, sentToday } = await import("@/lib/mail/warmup");
  const { mailMessages, mailWaitlist } = await import("@/db");
  const { desc, inArray } = await import("drizzle-orm");
  const caps = await capsFor(now);
  const [queue] = await db.select({ n: sql<number>`count(*)::int` }).from(mailMessages)
    .where(inArray(mailMessages.status, ["queued", "scheduled", "sending"]));
  const [failed] = await db.select({ n: sql<number>`count(*)::int` }).from(mailMessages)
    .where(and(eq(mailMessages.status, "failed"), gte(mailMessages.updatedAt, new Date(now.getTime() - 86_400_000))));
  const [early] = await db.select({ n: sql<number>`count(*)::int` }).from(accounts).where(eq(accounts.mailAccess, true));
  const [wl] = await db.select({ n: sql<number>`count(*)::int` }).from(mailWaitlist);
  const recent = await db.select().from(mailWaitlist).orderBy(desc(mailWaitlist.createdAt)).limit(20);
  return {
    warmupStartedAt: caps.warmupStartedAt,
    ceilingToday: caps.global,
    perAccountCap: caps.perAccount,
    sentToday: await sentToday(now),
    queueDepth: queue?.n ?? 0,
    failed24h: failed?.n ?? 0,
    earlyAccess: early?.n ?? 0,
    waitlist: wl?.n ?? 0,
    recentWaitlist: recent,
  };
}
