import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db, users, subscriptions, accounts } from "@/db";
import { provisionAccount } from "@/lib/provision";
import { PLANS, type Plan, type Tier } from "@/lib/plans";

/**
 * Auth lives HERE, in the route handlers, and nowhere else.
 *
 * Not in a proxy: Next's docs steer away from it for authorisation, and
 * CVE-2025-29927 was a middleware auth bypass. Worse, a leftover
 * `middleware.ts` in v16 is silently ignored at build time — it takes its
 * logic with it and nothing tells you. One gate, in the request path,
 * asserted by a test that loops the route manifest.
 */

export class AuthError extends Error {
  constructor(readonly status: 401 | 402 | 403, message: string) {
    super(message);
  }
}

export type AppSession = {
  userId: string;
  email: string;
  name: string | null;
  accountId: string;
  accountName: string;
  pendingTier: Tier | null;
  tier: Tier;
  plan: Plan;
  /** Always quotaOverride ?? plan.messageQuota — never the tier constant. */
  messageQuota: number;
  maxChatbots: number;
  subscriptionId: string;
  /** 'trialing' | 'active' | 'past_due' | 'cancelled' | 'expired' */
  subscriptionStatus: string;
  billingPeriodEnd: Date;
  /** True when chatbots can answer right now. */
  live: boolean;
};

export async function requireSession(): Promise<AppSession> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) throw new AuthError(401, "Sign in to continue.");

  const rows = await db.select().from(users).where(eq(users.id, session.user.id)).limit(1);
  const user = rows[0];
  if (!user) throw new AuthError(401, "Sign in to continue.");

  // Self-healing: if the create hook ever failed, the first authenticated
  // request does the provisioning instead of the account being dead forever.
  const accountId = user.accountId ?? (await provisionAccount({
    userId: user.id,
    email: user.email,
    name: user.name,
  }));

  const [account] = await db.select().from(accounts).where(eq(accounts.id, accountId)).limit(1);
  const [sub] = await db.select().from(subscriptions)
    .where(eq(subscriptions.accountId, accountId)).limit(1);

  if (!account || !sub) throw new AuthError(402, "This account has no active plan.");

  const tier = sub.tier as Tier;
  const plan = PLANS[tier] ?? PLANS.trial;

  return {
    userId: user.id,
    email: user.email,
    name: user.name || null,
    accountId,
    accountName: account.name,
    pendingTier: (account.pendingTier as Tier | null) ?? null,
    tier,
    plan,
    messageQuota: sub.quotaOverride ?? plan.messageQuota,
    maxChatbots: sub.maxChatbotsOverride ?? plan.maxChatbots,
    subscriptionId: sub.id,
    subscriptionStatus: sub.status,
    billingPeriodEnd: sub.billingPeriodEnd,
    live: (sub.status === "active" || sub.status === "trialing") && sub.billingPeriodEnd > new Date(),
  };
}

type Handler<C> = (ctx: { session: AppSession; req: Request; params: C }) => Promise<Response>;

/**
 * Every /api/app/* handler is wrapped in this. It is also what makes the
 * boundary testable: a route that forgets requireSession() never reaches
 * this wrapper's 401 and the manifest test catches it.
 *
 * Unlike /api/widget/*, this surface is never open-CORS.
 */
export function appRoute<C = unknown>(handler: Handler<C>) {
  return async (req: Request, ctx?: { params: Promise<C> }): Promise<Response> => {
    try {
      const session = await requireSession();
      const params = ctx?.params ? await ctx.params : ({} as C);
      return await handler({ session, req, params });
    } catch (err) {
      if (err instanceof AuthError) {
        return Response.json({ error: err.message }, { status: err.status });
      }
      console.error("[api/app]", err);
      return Response.json({ error: "Something went wrong." }, { status: 500 });
    }
  };
}

/** 400 with a message the UI can show verbatim. */
export function badRequest(message: string) {
  return Response.json({ error: message }, { status: 400 });
}

export function notFound() {
  return Response.json({ error: "Not found." }, { status: 404 });
}
