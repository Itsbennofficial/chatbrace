import { Resend } from "resend";

const FROM = process.env.EMAIL_FROM ?? "ChatBrace <hello@chatbrace.com>";

let client: Resend | null = null;
function resend(): Resend | null {
  if (!process.env.RESEND_API_KEY) return null;
  client ??= new Resend(process.env.RESEND_API_KEY);
  return client;
}

/** Filled only when EMAIL_TRANSPORT=memory, so tests can assert what was sent. */
export const outbox: { to: string; subject: string; text: string }[] = [];

/**
 * With no RESEND_API_KEY the link goes to the console instead of failing.
 * Verification gates the trial, so without this fallback nobody could
 * complete a signup locally and none of this would be testable.
 */
async function send(to: string, subject: string, text: string, link?: string) {
  if (process.env.EMAIL_TRANSPORT === "memory") {
    outbox.push({ to, subject, text });
    return;
  }
  const r = resend();
  if (!r) {
    console.log(`\n[email:dev] to=${to}\n  ${subject}\n  ${link ?? text}\n`);
    return;
  }
  try {
    await r.emails.send({ from: FROM, to, subject, text });
  } catch (err) {
    // A mail failure must not take the request down with it — the caller
    // is mid-signup and can always ask for another link.
    console.error("[email] send failed", err);
  }
}

export function sendVerificationEmail(to: string, url: string) {
  return send(
    to,
    "Confirm your email address",
    `Confirm your email to finish setting up ChatBrace:\n\n${url}\n\nThe link is good for an hour. If you didn't sign up, ignore this.`,
    url
  );
}

export function sendPasswordResetEmail(to: string, url: string) {
  return send(
    to,
    "Reset your password",
    `Set a new ChatBrace password:\n\n${url}\n\nThe link is good for an hour. If you didn't ask for this, nothing has changed.`,
    url
  );
}

/**
 * Quota warnings. Surprise charges cause chargebacks; a warning costs nothing.
 * The copy differs by plan because the behaviour does: a trial stops at its
 * limit, a paid plan keeps answering and bills the overage.
 */
export function sendQuotaWarningEmail(opts: {
  to: string; pct: 80 | 100; used: number; limit: number; paid: boolean;
}) {
  const { to, pct, used, limit, paid } = opts;
  const counts = `${used.toLocaleString("en-US")} of ${limit.toLocaleString("en-US")}`;
  const body =
    pct < 100
      ? `You've used ${counts} messages this period.` +
        (paid
          ? " If you go over, your chatbot keeps answering and extra messages bill at $4 per 1,000."
          : " The free trial stops at its limit — pick a plan to keep your chatbot answering.")
      : paid
        ? `You've used ${counts} messages this period. Your chatbot keeps answering — extra messages bill at $4 per 1,000 at the end of the period.`
        : `You've used all ${limit.toLocaleString("en-US")} trial messages, so your chatbot has stopped answering. Pick a plan from your dashboard to switch it back on.`;
  return send(
    to,
    pct >= 100
      ? paid ? "You've used your message quota" : "Your free trial has run out"
      : `You're at 80% of your message quota`,
    body
  );
}

const fmtDate = (d: Date) =>
  d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** Sent on the FIRST failed renewal attempt — early enough to fix it. */
export function sendRenewalFailedEmail(opts: { to: string; planName: string; periodEnd: Date; reason: string | null }) {
  return send(
    opts.to,
    "We couldn't renew your ChatBrace plan",
    `We tried to renew your ${opts.planName} plan and the payment didn't go through` +
      (opts.reason ? ` (${opts.reason})` : "") +
      `.\n\nWe'll try again every day until ${fmtDate(opts.periodEnd)}. Your chatbot keeps working until then.` +
      `\n\nTo pay now with a different card, open Billing in your dashboard.`
  );
}

export function sendPastDueEmail(opts: { to: string; planName: string }) {
  return send(
    opts.to,
    "Your ChatBrace plan has lapsed",
    `We couldn't collect payment for your ${opts.planName} plan before the period ended, so your chatbot has stopped answering.` +
      `\n\nYour chatbots, knowledge and settings are all still there. Pick a plan from Billing in your dashboard and it switches straight back on.`
  );
}

export function sendTrialEndedEmail(opts: { to: string }) {
  return send(
    opts.to,
    "Your ChatBrace trial has ended",
    "Your free trial period is over, so your chatbot has stopped answering. Everything you set up is still there — pick a plan from your dashboard to switch it back on."
  );
}
