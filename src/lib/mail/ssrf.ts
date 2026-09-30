import { BlockList, isIP } from "node:net";
import { lookup as dnsLookup } from "node:dns";
import type { LookupFunction } from "node:net";

/**
 * Addresses a customer-supplied URL must never reach. This server also runs
 * other clients' backends on loopback, a database and Redis — a webhook
 * pointed at http://127.0.0.1:8787 must be a refusal, not a request.
 */
const blocked = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16],
  ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) blocked.addSubnet(net, prefix, "ipv4");
// NOT ::ffff:0:0/96. Node's BlockList treats every IPv4 address as inside
// that range, so the rule blocks ALL IPv4 — every normal customer webhook.
// It is also unneeded: BlockList already checks IPv4-mapped addresses
// (::ffff:127.0.0.1, ::ffff:7f00:1) against the IPv4 rules above.
for (const [net, prefix] of [
  ["::", 128], ["::1", 128], ["64:ff9b::", 96], ["100::", 64], ["2001::", 32],
  ["2001:db8::", 32], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8],
] as const) blocked.addSubnet(net, prefix, "ipv6");

export function isBlockedAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 0) return true; // not an IP at all: refuse
  return blocked.check(address, family === 6 ? "ipv6" : "ipv4");
}

export class UnsafeUrlError extends Error {}

/** Shape checks that need no DNS. */
export function assertSafeUrlShape(raw: string, opts: { allowHttp?: boolean; allowPrivate?: boolean } = {}): URL {
  let url: URL;
  try { url = new URL(raw); } catch { throw new UnsafeUrlError("That isn't a valid URL."); }
  if (url.protocol !== "https:" && !(opts.allowHttp && url.protocol === "http:")) {
    throw new UnsafeUrlError("Webhook URLs must use https.");
  }
  if (url.username || url.password) throw new UnsafeUrlError("Webhook URLs can't contain a username or password.");
  if (!opts.allowPrivate && isIP(url.hostname.replace(/^\[|\]$/g, "")) && isBlockedAddress(url.hostname.replace(/^\[|\]$/g, ""))) {
    throw new UnsafeUrlError("That address is private or reserved.");
  }
  if (!opts.allowPrivate && /^(localhost|.*\.localhost|.*\.local|.*\.internal)$/i.test(url.hostname)) {
    throw new UnsafeUrlError("That address is private or reserved.");
  }
  return url;
}

/**
 * A DNS lookup for the HTTP client that refuses to hand back a blocked
 * address. Because the client connects to exactly what this returns, the
 * address checked IS the address connected to — DNS can't be re-pointed
 * between the check and the connection (rebinding).
 */
export function guardedLookup(opts: { unsafeAllowPrivate?: boolean } = {}): LookupFunction {
  return ((hostname: string, options: object, callback: (...a: unknown[]) => void) => {
    dnsLookup(hostname, { all: true }, (err, addresses) => {
      if (err) return callback(err);
      const list = addresses as { address: string; family: number }[];
      // ALL must be public: a hostname resolving to one public and one
      // private address is exactly how rebinding tricks work.
      const bad = list.find((a) => isBlockedAddress(a.address));
      if (bad && !opts.unsafeAllowPrivate) {
        return callback(Object.assign(new UnsafeUrlError(`Refused: ${hostname} resolves to a private or reserved address.`), { code: "EUNSAFE" }));
      }
      const pick = list.find((a) => a.family === 4) ?? list[0];
      if (!pick) return callback(Object.assign(new Error("no address"), { code: "ENOTFOUND" }));
      const wantsAll = (options as { all?: boolean }).all;
      return wantsAll ? callback(null, [pick]) : callback(null, pick.address, pick.family);
    });
  }) as LookupFunction;
}
