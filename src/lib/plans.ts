/**
 * Single source of truth for quotas, prices, caps and plan codes.
 * Nothing else may hardcode a quota — the runtime limit is always
 * `subscriptions.quota_override ?? PLANS[tier].messageQuota`, or
 * Enterprise accounts silently inherit a Pro ceiling.
 */
export type Tier = "trial" | "starter" | "growth" | "pro" | "enterprise";

export type Plan = {
  tier: Tier;
  name: string;
  /** USD cents. null = not publicly priced. */
  monthly: number | null;
  yearly: number | null;
  messageQuota: number;
  maxChatbots: number;
  /** Hard cap on knowledge characters. Drives the cached prefix size. */
  knowledgeChars: number;
  branding: boolean;
  sourceAccess: boolean;
  blurb: string;
  features: string[];
  cta: string;
  ctaHref: string;
  highlight?: boolean;
};

export const OVERAGE_PER_1K_CENTS = 400;
export const HISTORY_TURNS = 6;
export const MAX_MESSAGE_CHARS = 500;
/** A visitor's chat session ends after this long without a message. The
 *  widget forgets its copy on the same clock (TTL in widget/src/widget.ts). */
export const SESSION_IDLE_HOURS = 24;

export const PLANS: Record<Tier, Plan> = {
  trial: {
    tier: "trial",
    name: "Free trial",
    monthly: 0,
    yearly: 0,
    messageQuota: 100,
    maxChatbots: 1,
    knowledgeChars: 10_000,
    branding: true,
    sourceAccess: false,
    blurb: "Enough to know whether it actually answers your customers.",
    features: [
      "100 messages, on the real model",
      "1 chatbot",
      "10,000 characters of knowledge",
      "All 24 designs",
      "Hosted playground",
    ],
    cta: "Start free",
    ctaHref: "/signup",
  },
  starter: {
    tier: "starter",
    name: "Starter",
    monthly: 1000,
    yearly: 10000,
    messageQuota: 1000,
    maxChatbots: 1,
    knowledgeChars: 10_000,
    branding: true,
    sourceAccess: true,
    blurb: "One site, one chatbot, live support that pays for itself.",
    features: [
      "1,000 messages a month",
      "1 chatbot",
      "10,000 characters of knowledge",
      "All 24 designs + copyable source",
      "Conversation log and unanswered questions",
      "Email support",
    ],
    cta: "Choose Starter",
    ctaHref: "/signup?plan=starter",
  },
  growth: {
    tier: "growth",
    name: "Growth",
    monthly: 2900,
    yearly: 29000,
    messageQuota: 5000,
    maxChatbots: 3,
    knowledgeChars: 50_000,
    branding: false,
    sourceAccess: true,
    blurb: "Multiple sites, more knowledge, and your name instead of ours.",
    features: [
      "5,000 messages a month",
      "3 chatbots",
      "50,000 characters of knowledge",
      "No ChatBrace branding",
      "Custom fallback and tone",
      "Priority email support",
    ],
    cta: "Choose Growth",
    ctaHref: "/signup?plan=growth",
    highlight: true,
  },
  pro: {
    tier: "pro",
    name: "Pro",
    monthly: 7900,
    yearly: 79000,
    messageQuota: 20000,
    maxChatbots: -1,
    knowledgeChars: 150_000,
    branding: false,
    sourceAccess: true,
    blurb: "High volume, unlimited bots, and the full knowledge budget.",
    features: [
      "20,000 messages a month",
      "Unlimited chatbots",
      "150,000 characters of knowledge",
      "No ChatBrace branding",
      "Per-message cost and latency data",
      "Configurable retention windows",
    ],
    cta: "Choose Pro",
    ctaHref: "/signup?plan=pro",
  },
  enterprise: {
    tier: "enterprise",
    name: "Enterprise",
    monthly: null,
    yearly: null,
    // Both overridden per account via subscriptions.quota_override.
    messageQuota: 0,
    maxChatbots: -1,
    knowledgeChars: 150_000,
    branding: false,
    sourceAccess: true,
    blurb: "For teams past the point where a self-serve plan and a help article are enough.",
    features: [
      "Volume-negotiated message quota",
      "Multiple team members on one account",
      "Full white-label — no ChatBrace branding anywhere",
      "DPA, security review, custom retention windows",
      "Priority support with a response-time commitment",
      "Invoice or bank payment instead of card",
    ],
    cta: "Talk to us",
    ctaHref: "/contact",
  },
};

export const SELF_SERVE: Tier[] = ["trial", "starter", "growth", "pro"];

export const usd = (cents: number) =>
  cents % 100 === 0 ? `$${cents / 100}` : `$${(cents / 100).toFixed(2)}`;

/** Yearly billing is 10 months for 12 — state the saving, don't imply it. */
export const yearlySavingMonths = 2;
