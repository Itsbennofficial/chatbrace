import {
  pgTable, text, timestamp, integer, boolean, jsonb, uuid,
  uniqueIndex, index, real, char,
} from "drizzle-orm/pg-core";

/* ---------------- accounts & auth ---------------- */

export const accounts = pgTable("accounts", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  billingEmail: text("billing_email").notNull(),
  billingCustomerRef: text("billing_customer_ref"),
  // VAT determination: non-EU sellers owe EU VAT from the first B2C sale,
  // so country and a validated VAT number decide reverse-charge at checkout.
  country: char("country", { length: 2 }),
  vatNumber: text("vat_number"),
  vatValidatedAt: timestamp("vat_validated_at", { withTimezone: true }),
  // What they picked at signup before checkout existed. The dashboard says
  // "finish setting up Growth" instead of quietly putting them on trial.
  pendingTier: text("pending_tier"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  // Nullable ONLY because Better Auth inserts this row itself and knows
  // nothing about billing accounts. provisionAccount() fills it in the
  // create hook, and requireSession() back-fills it if that ever missed.
  accountId: uuid("account_id").references(() => accounts.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  // Better Auth owns this boolean and requires it. emailVerifiedAt is ours,
  // kept for the audit trail — never read it to decide access.
  emailVerified: boolean("email_verified").notNull().default(false),
  emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
  name: text("name").notNull().default(""),
  image: text("image"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [uniqueIndex("users_email_idx").on(t.email)]);

/* ---------------- Better Auth ----------------
 *
 * Property names here are Better Auth's field names, not ours: the Drizzle
 * adapter looks up `table[fieldName]`, so renaming a property breaks auth
 * at runtime rather than at compile time. Column names stay snake_case.
 *
 * The adapter is handed an EXPLICIT schema map in lib/auth.ts. Do not set
 * `usePlural` — Better Auth's `account` model means "a linked OAuth
 * identity", and with pluralisation it would resolve to our billing
 * `accounts` table and write OAuth tokens into it.
 */

export const sessions = pgTable("sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  token: text("token").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  uniqueIndex("sessions_token_idx").on(t.token),
  index("sessions_user_idx").on(t.userId),
]);

export const oauthAccounts = pgTable("accounts_oauth", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  // The PROVIDER's user id — not a ChatBrace billing account. The name is
  // Better Auth's and cannot be changed without remapping the adapter.
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  scope: text("scope"),
  // Argon2 hash for the 'credential' provider. This is the ONLY credential
  // store — users has no password column, so there is nothing to drift.
  password: text("password"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  index("oauth_user_idx").on(t.userId),
  uniqueIndex("oauth_provider_idx").on(t.providerId, t.accountId),
]);

export const verifications = pgTable("verifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [index("verifications_identifier_idx").on(t.identifier)]);

/* ---------------- billing ---------------- */

export const subscriptions = pgTable("subscriptions", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: uuid("account_id").references(() => accounts.id, { onDelete: "cascade" }).notNull(),
  tier: text("tier").notNull().default("trial"),
  billingInterval: text("billing_interval").notNull().default("monthly"),
  // 'manual' = Enterprise, invoiced by hand. BOTH crons must skip these.
  provider: text("provider").notNull().default("paystack"),
  providerSubscriptionRef: text("provider_subscription_ref"),
  providerAuthorizationRef: text("provider_authorization_ref"),
  status: text("status").notNull().default("active"),
  // Negotiated per account. Runtime limit is always
  // `quotaOverride ?? PLANS[tier].messageQuota` — never the constant.
  quotaOverride: integer("quota_override"),
  maxChatbotsOverride: integer("max_chatbots_override"),
  billingPeriodStart: timestamp("billing_period_start", { withTimezone: true }).notNull(),
  billingPeriodEnd: timestamp("billing_period_end", { withTimezone: true }).notNull(),
  // Paystack Subscriptions do not retry and do not let you pick the date,
  // so renewals run off our own cron via charge_authorization.
  nextChargeAt: timestamp("next_charge_at", { withTimezone: true }),
  chargeAttempts: integer("charge_attempts").notNull().default(0),
  pastDueAt: timestamp("past_due_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  uniqueIndex("subs_account_idx").on(t.accountId),
  index("subs_next_charge_idx").on(t.nextChargeAt),
]);

export const quotaPeriods = pgTable("quota_periods", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: uuid("account_id").references(() => accounts.id, { onDelete: "cascade" }).notNull(),
  // Rolls on the MONTHLY anniversary of subscription start, independent of
  // billing cadence — otherwise an annual Pro gets 20,000 msgs for the year.
  periodStart: timestamp("period_start", { withTimezone: true }).notNull(),
  periodEnd: timestamp("period_end", { withTimezone: true }).notNull(),
  messagesUsed: integer("messages_used").notNull().default(0),
  overageMessages: integer("overage_messages").notNull().default(0),
  overageChargedAt: timestamp("overage_charged_at", { withTimezone: true }),
}, (t) => [uniqueIndex("quota_account_period_idx").on(t.accountId, t.periodStart)]);

export const salesEnquiries = pgTable("sales_enquiries", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  company: text("company"),
  message: text("message").notNull(),
  sourcePage: text("source_page"),
  ipHash: text("ip_hash"),
  status: text("status").notNull().default("new"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

/* ---------------- chatbots & knowledge ---------------- */

export const chatbots = pgTable("chatbots", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: uuid("account_id").references(() => accounts.id, { onDelete: "cascade" }).notNull(),
  name: text("name").notNull(),
  systemPrompt: text("system_prompt").notNull().default(""),
  model: text("model"), // null = system default from app_settings
  // Public by design — a scope, not a secret.
  widgetKey: text("widget_key").notNull(),
  allowedOrigins: text("allowed_origins").array().notNull().default([]),
  themeSlug: text("theme_slug").notNull().default("graphite"),
  themeOverrides: jsonb("theme_overrides").$type<Record<string, string>>().default({}),
  fallbackMessage: text("fallback_message").notNull()
    .default("I don't have that in my notes — let me pass you to a person."),
  // Hash of the stable cached prefix. CI asserts it does not drift.
  prefixHash: text("prefix_hash"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  uniqueIndex("chatbots_widget_key_idx").on(t.widgetKey),
  index("chatbots_account_idx").on(t.accountId),
]);

export const knowledgeSources = pgTable("knowledge_sources", {
  id: uuid("id").primaryKey().defaultRandom(),
  chatbotId: uuid("chatbot_id").references(() => chatbots.id, { onDelete: "cascade" }).notNull(),
  type: text("type").notNull().default("text"),
  title: text("title").notNull(),
  content: text("content").notNull(),
  charCount: integer("char_count").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [index("knowledge_chatbot_idx").on(t.chatbotId)]);

/* ---------------- conversations ---------------- */

export const conversations = pgTable("conversations", {
  // Unguessable: the widget sends this back, so it must not be enumerable.
  id: uuid("id").primaryKey().defaultRandom(),
  chatbotId: uuid("chatbot_id").references(() => chatbots.id, { onDelete: "cascade" }).notNull(),
  accountId: uuid("account_id").references(() => accounts.id, { onDelete: "cascade" }).notNull(),
  visitorHash: text("visitor_hash"), // HMAC, never a raw IP
  startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
  lastMessageAt: timestamp("last_message_at", { withTimezone: true }).defaultNow().notNull(),
  messageCount: integer("message_count").notNull().default(0),
  wasUnanswered: boolean("was_unanswered").notNull().default(false),
  retentionDeleteAt: timestamp("retention_delete_at", { withTimezone: true }),
}, (t) => [
  index("conv_chatbot_idx").on(t.chatbotId),
  index("conv_retention_idx").on(t.retentionDeleteAt),
]);

export const messages = pgTable("messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  conversationId: uuid("conversation_id").references(() => conversations.id, { onDelete: "cascade" }).notNull(),
  role: text("role").notNull(),
  content: text("content").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  model: text("model"),
  tokensIn: integer("tokens_in"),
  tokensOut: integer("tokens_out"),
  // Without these two the margin table stays theoretical. cache_write is
  // 1.27x, so a cold cache_control costs MORE than not caching at all.
  cachedTokens: integer("cached_tokens"),
  cacheWriteTokens: integer("cache_write_tokens"),
  costUsd: real("cost_usd"),
  latencyMs: integer("latency_ms"),
  isOverage: boolean("is_overage").notNull().default(false),
}, (t) => [index("msg_conversation_idx").on(t.conversationId, t.createdAt)]);

/* ---------------- infrastructure ---------------- */

export const webhookEvents = pgTable("webhook_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  providerEventId: text("provider_event_id").notNull(),
  type: text("type").notNull(),
  processedAt: timestamp("processed_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [uniqueIndex("webhook_event_idx").on(t.providerEventId)]);

export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
