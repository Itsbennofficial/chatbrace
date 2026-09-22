import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { db, users, sessions, oauthAccounts, verifications } from "@/db";
import { provisionAccount } from "@/lib/provision";
import { sendVerificationEmail, sendPasswordResetEmail } from "@/lib/email";
import { PLANS, type Tier } from "@/lib/plans";

const isTier = (v: unknown): v is Tier =>
  typeof v === "string" && Object.prototype.hasOwnProperty.call(PLANS, v);

export const auth = betterAuth({
  appName: "ChatBrace",
  baseURL: process.env.BETTER_AUTH_URL ?? process.env.NEXT_PUBLIC_SITE_URL,
  secret: process.env.BETTER_AUTH_SECRET,

  database: drizzleAdapter(db, {
    provider: "pg",
    // EXPLICIT map, and deliberately no `usePlural`. Better Auth's `account`
    // model means "a linked OAuth identity"; pluralised it would resolve to
    // our billing `accounts` table and write OAuth tokens into it.
    schema: {
      user: users,
      session: sessions,
      account: oauthAccounts,
      verification: verifications,
    },
  }),

  // Postgres generates the uuids. Better Auth's own ids are text and would
  // not fit a uuid column, and every FK in the schema is already a uuid.
  advanced: { database: { generateId: false } },

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 12,
    // The trial runs on the real model and costs real money, so verification
    // is the cheap defence against farming quota across throwaway addresses.
    requireEmailVerification: true,
    sendResetPassword: async ({ user, url }) => {
      await sendPasswordResetEmail(user.email, url);
    },
  },

  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      await sendVerificationEmail(user.email, url);
    },
  },

  socialProviders: process.env.GOOGLE_CLIENT_ID
    ? {
        google: {
          clientId: process.env.GOOGLE_CLIENT_ID,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
        },
      }
    : {},

  account: {
    accountLinking: {
      enabled: true,
      // Google asserts email_verified. Linking on an UNVERIFIED assertion is
      // an account-takeover vector: an attacker registers on the victim's
      // address, never verifies, and waits for the victim to sign in social.
      trustedProviders: ["google"],
      allowDifferentEmails: false,
    },
  },

  databaseHooks: {
    user: {
      create: {
        after: async (user, context) => {
          const body = (context?.body ?? {}) as Record<string, unknown>;
          const plan = isTier(body.plan) ? body.plan : null;
          const company = typeof body.company === "string" ? body.company : null;
          try {
            await provisionAccount({
              userId: user.id,
              email: user.email,
              name: user.name,
              company,
              pendingTier: plan,
            });
          } catch (err) {
            // Never fail the signup on this — requireSession() provisions
            // lazily, so the worst case is a first request that does the work.
            console.error("[auth] provisioning deferred", err);
          }
        },
      },
    },
  },

  // Per-instance, which is correct for a single container and honest about
  // its limits. The internet-facing widget path uses the Redis limiter in
  // lib/ratelimit.ts; this one only guards login and signup.
  rateLimit: { enabled: true, window: 60, max: 30 },

  plugins: [nextCookies()],
});

export type Session = typeof auth.$Infer.Session;
