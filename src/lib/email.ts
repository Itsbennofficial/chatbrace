import { Resend } from "resend";

const FROM = process.env.EMAIL_FROM ?? "ChatBrace <hello@chatbrace.com>";

let client: Resend | null = null;
function resend(): Resend | null {
  if (!process.env.RESEND_API_KEY) return null;
  client ??= new Resend(process.env.RESEND_API_KEY);
  return client;
}

/**
 * With no RESEND_API_KEY the link goes to the console instead of failing.
 * Verification gates the trial, so without this fallback nobody could
 * complete a signup locally and none of this would be testable.
 */
async function send(to: string, subject: string, text: string, link?: string) {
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

/** Quota warnings. Surprise charges cause chargebacks; a warning costs nothing. */
export function sendQuotaWarningEmail(to: string, pct: number, used: number, limit: number) {
  return send(
    to,
    pct >= 100 ? "You've used your message quota" : `You're at ${pct}% of your message quota`,
    pct >= 100
      ? `You've used ${used.toLocaleString()} of ${limit.toLocaleString()} messages this period. Your chatbot keeps answering — extra messages bill at $4 per 1,000 at the end of the period.`
      : `You've used ${used.toLocaleString()} of ${limit.toLocaleString()} messages this period.`
  );
}
