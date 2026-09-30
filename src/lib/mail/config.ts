import { site } from "@/lib/site";

/**
 * Where ChatBrace Mail lives. In production MAIL_PLATFORM_DOMAIN is
 * chatbrace.com — never crashlift.com: an experimental mail platform must
 * not share reputation with the founder's main business. `.test` is a
 * reserved TLD, so the development default can never send real mail.
 */
export const mailConfig = {
  platform: (process.env.MAIL_PLATFORM_DOMAIN || "chatbrace.test").toLowerCase(),
  get bounceDomain() { return `bounce.${this.platform}`; },
  get inboundDomain() { return `in.${this.platform}`; },
  get mtaHostname() { return `mail.${this.platform}`; },
  // On the bounce subdomain, not the root: this server only ever receives
  // mail for bounce.<platform> and *.in.<platform>. The root domain's own
  // mail (privacy@, hello@ — published in the privacy policy) stays with a
  // proper forwarder and can never be swallowed by this MTA.
  get complaintsAddress() { return `fbl@${this.bounceDomain}`; },
  /** Where tracking pixels, click redirects and unsubscribe links point. */
  get appUrl() { return site.url.replace(/\/+$/, ""); },
  // Read live, not at import: tests point the sender at a dead port to prove
  // that a failed hand-off is retried rather than lost.
  get smtpHost() { return process.env.MAIL_SMTP_HOST || "127.0.0.1"; },
  get smtpPort() { return Number(process.env.MAIL_SMTP_PORT || 25); },
};

/** Hard limits. Generous enough for real mail, tight enough to stop abuse. */
export const MAIL_LIMITS = {
  maxRecipients: 50,              // to + cc + bcc per message, as Resend allows
  maxSubject: 998,
  maxBodyBytes: 5 * 1024 * 1024,
  maxAttachmentsBytes: 10 * 1024 * 1024,
  maxAttachments: 20,
  apiRequestsPerSecond: 10,
  sendAttempts: 6,
};
