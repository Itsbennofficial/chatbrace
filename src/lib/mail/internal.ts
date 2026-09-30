import { timingSafeEqual } from "node:crypto";

/**
 * Only the host's own mail scripts may call /api/mail/internal/*. Two locks:
 *  1. MAIL_INTERNAL_SECRET, compared in constant time;
 *  2. no X-Forwarded-For — Caddy adds one to every request it proxies, so a
 *     request that came in from the internet is refused even if the secret
 *     ever leaked. The scripts call 127.0.0.1 directly and never carry it.
 * (The Caddy block also answers 404 for this path — a third lock.)
 */
export function internalCallAllowed(req: Request): boolean {
  if (req.headers.get("x-forwarded-for") || req.headers.get("forwarded")) return false;
  const secret = process.env.MAIL_INTERNAL_SECRET ?? "";
  if (secret.length < 32) return false;
  const got = /^Bearer (.+)$/.exec(req.headers.get("authorization") ?? "")?.[1] ?? "";
  const a = Buffer.from(secret), b = Buffer.from(got);
  return a.length === b.length && timingSafeEqual(a, b);
}
