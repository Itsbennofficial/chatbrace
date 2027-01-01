import { sql } from "drizzle-orm";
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
  // NULL = keep until the customer deletes. The privacy policy promises exactly
  // that; the retention job must never apply a default window of its own.
  retentionDays: integer("retention_days"),
  // ChatBrace Mail is Coming soon publicly. Early access is granted per account.
  mailAccess: boolean("mail_access").notNull().default(false),
  // Inbound addresses are <anything>@<slug>.in.<platform>. Random, not the
  // account name: guessable slugs would invite spam to every customer.
  mailInboundSlug: text("mail_inbound_slug"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [uniqueIndex("accounts_mail_inbound_slug_idx").on(t.mailInboundSlug)]);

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
  // Paystack: "only the email used to create an authorization can be used to
  // charge it". Stored apart from billing_email, which the customer may change.
  providerAuthorizationEmail: text("provider_authorization_email"),
  cardBrand: text("card_brand"),
  cardLast4: text("card_last4"),
  cardExp: text("card_exp"),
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
  // Every period is derived from ONE anchor: period k is
  // [addMonths(anchor, k), addMonths(anchor, k+1)). Chaining addMonths off the
  // previous end drifts (Jan 31 -> Feb 28 -> Mar 28) and quietly shortens
  // every month after a short one.
  anchorAt: timestamp("anchor_at", { withTimezone: true }),
  // Months of service paid for since the anchor. billing_period_end is always
  // addMonths(anchor_at, months_paid), so an interval change cannot break it.
  monthsPaid: integer("months_paid").notNull().default(0),
  cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
  // Plan changes between paid tiers take effect at the next renewal. No
  // proration maths, so no proration mistakes.
  scheduledTier: text("scheduled_tier"),
  scheduledInterval: text("scheduled_interval"),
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
  overageAttempts: integer("overage_attempts").notNull().default(0),
  // Set when retries are exhausted or there is no card: a human follows up.
  overageFlaggedAt: timestamp("overage_flagged_at", { withTimezone: true }),
  // Claimed with a conditional UPDATE, so each warning goes out exactly once
  // even when a released reservation walks the counter back over a threshold.
  warned80At: timestamp("warned_80_at", { withTimezone: true }),
  warned100At: timestamp("warned_100_at", { withTimezone: true }),
}, (t) => [uniqueIndex("quota_account_period_idx").on(t.accountId, t.periodStart)]);

/**
 * Every money movement, attempted or settled. Written BEFORE the provider is
 * called, so a crash between "charged" and "recorded" still leaves a row the
 * webhook can settle — rather than a charge nobody knows about.
 */
export const payments = pgTable("payments", {
  id: uuid("id").primaryKey().defaultRandom(),
  // SET NULL, not cascade: the privacy policy keeps account records "for as
  // long afterwards as tax law requires". Deleting an account removes the
  // customer's content, never the ledger of what they paid.
  accountId: uuid("account_id").references(() => accounts.id, { onDelete: "set null" }),
  // Who was charged, kept with the row because the account may be gone.
  customerEmail: text("customer_email").notNull(),
  subscriptionId: uuid("subscription_id").references(() => subscriptions.id, { onDelete: "set null" }),
  quotaPeriodId: uuid("quota_period_id").references(() => quotaPeriods.id, { onDelete: "set null" }),
  // 'checkout' | 'renewal' | 'overage'
  kind: text("kind").notNull(),
  provider: text("provider").notNull().default("paystack"),
  // Paystack allows only - . = and alphanumerics. Unique per attempt.
  reference: text("reference").notNull(),
  amountCents: integer("amount_cents").notNull(),
  currency: text("currency").notNull(),
  // What this payment buys, snapshotted — the plan may change afterwards.
  tier: text("tier"),
  billingInterval: text("billing_interval"),
  // 'pending' | 'success' | 'failed' | 'waived'
  status: text("status").notNull().default("pending"),
  gatewayMessage: text("gateway_message"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  settledAt: timestamp("settled_at", { withTimezone: true }),
}, (t) => [
  uniqueIndex("payments_reference_idx").on(t.reference),
  index("payments_account_idx").on(t.accountId, t.createdAt),
]);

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
  // The first line a visitor sees. NULL = the generic default in
  // lib/widget-auth.ts, so existing bots keep working untouched.
  greeting: text("greeting"),
  // Up to four questions offered as one-tap buttons before the first message.
  suggestions: text("suggestions").array().notNull().default([]),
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

/* ================================================================== MAIL
 *
 * ChatBrace Mail. Every table is scoped by account: suppressions, webhooks,
 * analytics and inbound are per-tenant — the isolation Resend's flat,
 * account-wide model doesn't give platforms that send for their customers.
 */

export const mailDomains = pgTable("mail_domains", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: uuid("account_id").references(() => accounts.id, { onDelete: "cascade" }).notNull(),
  name: text("name").notNull(),                         // lowercased, no trailing dot
  status: text("status").notNull().default("pending"),  // pending | verified | failed
  dkimSelector: text("dkim_selector").notNull(),
  // AES-256-GCM with MAIL_ENCRYPTION_KEY. A database leak alone must not
  // hand anyone the ability to sign mail as a customer's domain.
  dkimPrivateKeyEnc: text("dkim_private_key_enc").notNull(),
  dkimPublicKey: text("dkim_public_key").notNull(),     // base64 SPKI, as published in DNS
  openTracking: boolean("open_tracking").notNull().default(false),
  clickTracking: boolean("click_tracking").notNull().default(false),
  checkResult: jsonb("check_result").$type<Record<string, unknown>>(),
  lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  uniqueIndex("mail_domains_account_name_idx").on(t.accountId, t.name),
  index("mail_domains_name_idx").on(t.name),
  // A domain can be VERIFIED by one account only. Pending duplicates are
  // allowed, so a squatter adding someone else's domain can't block them.
  uniqueIndex("mail_domains_verified_name_idx").on(t.name).where(sql`status = 'verified'`),
]);

export const mailApiKeys = pgTable("mail_api_keys", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: uuid("account_id").references(() => accounts.id, { onDelete: "cascade" }).notNull(),
  name: text("name").notNull(),
  // Shown once at creation. Only the SHA-256 is stored; the prefix is for
  // recognising a key in a list, never for looking it up.
  prefix: text("prefix").notNull(),
  keyHash: text("key_hash").notNull(),
  permission: text("permission").notNull().default("sending"), // sending | full
  domainId: uuid("domain_id").references(() => mailDomains.id, { onDelete: "cascade" }),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  uniqueIndex("mail_api_keys_hash_idx").on(t.keyHash),
  index("mail_api_keys_account_idx").on(t.accountId),
]);

export const mailMessages = pgTable("mail_messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: uuid("account_id").references(() => accounts.id, { onDelete: "cascade" }).notNull(),
  domainId: uuid("domain_id").references(() => mailDomains.id, { onDelete: "set null" }),
  apiKeyId: uuid("api_key_id").references(() => mailApiKeys.id, { onDelete: "set null" }),
  broadcastId: uuid("broadcast_id"),
  contactId: uuid("contact_id"),
  fromAddress: text("from_address").notNull(),
  to: text("to").array().notNull(),
  cc: text("cc").array().notNull().default([]),
  bcc: text("bcc").array().notNull().default([]),
  replyTo: text("reply_to").array().notNull().default([]),
  subject: text("subject").notNull(),
  html: text("html"),
  text: text("text"),
  headers: jsonb("headers").$type<Record<string, string>>().default({}),
  tags: jsonb("tags").$type<{ name: string; value: string }[]>().default([]),
  // queued | scheduled | sending | sent | delivered | delivery_delayed |
  // bounced | complained | failed | suppressed | cancelled
  status: text("status").notNull().default("queued"),
  scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  // Postfix's queue id, from "250 2.0.0 Ok: queued as XXXX". Delivery events
  // in the MTA log are keyed by it.
  mtaQueueId: text("mta_queue_id"),
  attempts: integer("attempts").notNull().default(0),
  lastError: text("last_error"),
  idempotencyKey: text("idempotency_key"),
  openCount: integer("open_count").notNull().default(0),
  clickCount: integer("click_count").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  index("mail_messages_account_idx").on(t.accountId, t.createdAt),
  index("mail_messages_queue_idx").on(t.status, t.scheduledAt),
  index("mail_messages_mta_idx").on(t.mtaQueueId),
  index("mail_messages_sent_idx").on(t.sentAt),
  uniqueIndex("mail_messages_idempotency_idx").on(t.accountId, t.idempotencyKey),
]);

/** Held only until the message is handed to the MTA, then deleted. */
export const mailAttachments = pgTable("mail_attachments", {
  id: uuid("id").primaryKey().defaultRandom(),
  messageId: uuid("message_id").references(() => mailMessages.id, { onDelete: "cascade" }).notNull(),
  filename: text("filename").notNull(),
  contentType: text("content_type"),
  contentBase64: text("content_base64").notNull(),
  size: integer("size").notNull(),
}, (t) => [index("mail_attachments_message_idx").on(t.messageId)]);

export const mailEvents = pgTable("mail_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  messageId: uuid("message_id").references(() => mailMessages.id, { onDelete: "cascade" }).notNull(),
  accountId: uuid("account_id").references(() => accounts.id, { onDelete: "cascade" }).notNull(),
  // queued | sent | delivered | delivery_delayed | bounced | complained |
  // opened | clicked | unsubscribed | failed | suppressed
  type: text("type").notNull(),
  recipient: text("recipient"),
  data: jsonb("data").$type<Record<string, unknown>>().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  index("mail_events_message_idx").on(t.messageId, t.createdAt),
  index("mail_events_account_idx").on(t.accountId, t.createdAt),
  // Outcomes happen once per recipient. A bounce reported by the log AND by
  // the bounce message it generates must not fire the customer's webhook
  // twice — so the database refuses the second one. Opens and clicks repeat
  // legitimately and are not covered.
  uniqueIndex("mail_events_once_idx")
    .on(t.messageId, t.type, sql`coalesce(${t.recipient}, '')`)
    .where(sql`type in ('sent','delivered','delivery_delayed','bounced','complained','failed','suppressed','unsubscribed')`),
]);

/** Per account: one customer's bounce never silences another customer's mail. */
export const mailSuppressions = pgTable("mail_suppressions", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: uuid("account_id").references(() => accounts.id, { onDelete: "cascade" }).notNull(),
  email: text("email").notNull(),                 // lowercased
  reason: text("reason").notNull(),               // hard_bounce | complaint | unsubscribe | manual
  sourceMessageId: uuid("source_message_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [uniqueIndex("mail_suppressions_idx").on(t.accountId, t.email)]);

export const mailWebhooks = pgTable("mail_webhooks", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: uuid("account_id").references(() => accounts.id, { onDelete: "cascade" }).notNull(),
  url: text("url").notNull(),
  secret: text("secret").notNull(),               // whsec_… — signs every delivery
  events: text("events").array().notNull(),
  enabled: boolean("enabled").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [index("mail_webhooks_account_idx").on(t.accountId)]);

export const mailWebhookDeliveries = pgTable("mail_webhook_deliveries", {
  id: uuid("id").primaryKey().defaultRandom(),
  // Exactly one of these: an event webhook, or an inbound route. One queue,
  // so both get the same signing, retries and SSRF guard.
  webhookId: uuid("webhook_id").references(() => mailWebhooks.id, { onDelete: "cascade" }),
  inboundRouteId: uuid("inbound_route_id").references(() => mailInboundRoutes.id, { onDelete: "cascade" }),
  accountId: uuid("account_id").references(() => accounts.id, { onDelete: "cascade" }).notNull(),
  // The exact JSON sent — so every retry is byte-identical and verifiable.
  payload: text("payload").notNull(),
  eventType: text("event_type").notNull(),
  status: text("status").notNull().default("pending"),   // pending | delivered | failed
  attempts: integer("attempts").notNull().default(0),
  nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).defaultNow().notNull(),
  lastStatusCode: integer("last_status_code"),
  lastError: text("last_error"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  deliveredAt: timestamp("delivered_at", { withTimezone: true }),
}, (t) => [index("mail_webhook_deliveries_due_idx").on(t.status, t.nextAttemptAt)]);

export const mailAudiences = pgTable("mail_audiences", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: uuid("account_id").references(() => accounts.id, { onDelete: "cascade" }).notNull(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [index("mail_audiences_account_idx").on(t.accountId)]);

export const mailContacts = pgTable("mail_contacts", {
  id: uuid("id").primaryKey().defaultRandom(),
  audienceId: uuid("audience_id").references(() => mailAudiences.id, { onDelete: "cascade" }).notNull(),
  accountId: uuid("account_id").references(() => accounts.id, { onDelete: "cascade" }).notNull(),
  email: text("email").notNull(),                 // lowercased
  firstName: text("first_name"),
  lastName: text("last_name"),
  unsubscribed: boolean("unsubscribed").notNull().default(false),
  unsubscribedAt: timestamp("unsubscribed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [uniqueIndex("mail_contacts_audience_email_idx").on(t.audienceId, t.email)]);

export const mailTemplates = pgTable("mail_templates", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: uuid("account_id").references(() => accounts.id, { onDelete: "cascade" }).notNull(),
  name: text("name").notNull(),
  subject: text("subject").notNull(),
  html: text("html"),
  text: text("text"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [index("mail_templates_account_idx").on(t.accountId)]);

export const mailBroadcasts = pgTable("mail_broadcasts", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: uuid("account_id").references(() => accounts.id, { onDelete: "cascade" }).notNull(),
  audienceId: uuid("audience_id").references(() => mailAudiences.id, { onDelete: "set null" }),
  domainId: uuid("domain_id").references(() => mailDomains.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  fromAddress: text("from_address").notNull(),
  replyTo: text("reply_to"),
  subject: text("subject").notNull(),
  html: text("html"),
  text: text("text"),
  status: text("status").notNull().default("draft"), // draft | queued | sending | sent | cancelled
  scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
  startedAt: timestamp("started_at", { withTimezone: true }),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  recipients: integer("recipients").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [index("mail_broadcasts_account_idx").on(t.accountId)]);

export const mailInboundRoutes = pgTable("mail_inbound_routes", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: uuid("account_id").references(() => accounts.id, { onDelete: "cascade" }).notNull(),
  localPart: text("local_part").notNull(),        // "support", or "*" for catch-all
  webhookUrl: text("webhook_url").notNull(),
  secret: text("secret").notNull(),
  enabled: boolean("enabled").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [uniqueIndex("mail_inbound_routes_idx").on(t.accountId, t.localPart)]);

export const mailInboundMessages = pgTable("mail_inbound_messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: uuid("account_id").references(() => accounts.id, { onDelete: "cascade" }).notNull(),
  routeId: uuid("route_id").references(() => mailInboundRoutes.id, { onDelete: "set null" }),
  envelopeTo: text("envelope_to").notNull(),
  fromAddress: text("from_address"),
  toAddresses: text("to_addresses").array().notNull().default([]),
  subject: text("subject"),
  text: text("text"),
  html: text("html"),                             // untrusted: only ever shown in a sandboxed iframe
  headers: jsonb("headers").$type<Record<string, string>>().default({}),
  attachments: jsonb("attachments").$type<{ filename: string; contentType: string; size: number }[]>().default([]),
  size: integer("size").notNull().default(0),
  receivedAt: timestamp("received_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [index("mail_inbound_account_idx").on(t.accountId, t.receivedAt)]);

/** "Get notified" for Coming soon — public, so rate-limited and deduplicated. */
export const mailWaitlist = pgTable("mail_waitlist", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull(),
  accountId: uuid("account_id").references(() => accounts.id, { onDelete: "set null" }),
  source: text("source"),
  ipHash: text("ip_hash"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [uniqueIndex("mail_waitlist_email_idx").on(t.email)]);
