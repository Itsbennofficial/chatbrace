import { mailConfig } from "./config";
import { signHex, verifyHex } from "./crypto";

/**
 * Envelope sender per message: b-<messageId>-<sig>@bounce.<platform>.
 *
 * An asynchronous bounce comes back to exactly this address, which tells us
 * which message bounced without trusting anything in the bounce body. The
 * signature stops a forged "bounce" from suppressing a real recipient.
 */
export const bounceAddress = (messageId: string) =>
  `b-${messageId}-${signHex(`b:${messageId}`)}@${mailConfig.bounceDomain}`;

export function parseBounceAddress(address: string): string | null {
  const m = /^b-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})-([0-9a-f]{12})@(.+)$/i.exec(address.trim());
  if (!m || m[3]!.toLowerCase() !== mailConfig.bounceDomain) return null;
  const id = m[1]!.toLowerCase();
  return verifyHex(`b:${id}`, m[2]!) ? id : null;
}

/** One-click unsubscribe by email (RFC 8058's mailto: alternative). */
export const unsubscribeAddress = (contactId: string) =>
  `u-${contactId}-${signHex(`u:${contactId}`)}@${mailConfig.bounceDomain}`;

export function parseUnsubscribeAddress(address: string): string | null {
  const m = /^u-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})-([0-9a-f]{12})@(.+)$/i.exec(address.trim());
  if (!m || m[3]!.toLowerCase() !== mailConfig.bounceDomain) return null;
  const id = m[1]!.toLowerCase();
  return verifyHex(`u:${id}`, m[2]!) ? id : null;
}
