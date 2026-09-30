/**
 * Parse Postfix delivery log lines. Postfix writes one line per recipient
 * per attempt, keyed by the queue id it gave us at hand-off:
 *
 *   postfix/smtp[812]: 4XyZq3: to=<r@example.org>, relay=mx.example.org[203.0.113.5]:25,
 *     delay=1.2, delays=0.1/0/0.4/0.7, dsn=2.0.0, status=sent (250 2.0.0 OK 1698..)
 *   ... dsn=4.2.0, status=deferred (host mx.example.org[...] said: 451 4.2.0 Try again later)
 *   ... dsn=5.1.1, status=bounced (host mx.example.org[...] said: 550 5.1.1 User unknown)
 *   postfix/qmgr[801]: 4XyZq3: from=<b-...@bounce.x>, status=expired, returned to sender
 *
 * Nothing here trusts the line blindly: a line that doesn't match exactly is
 * ignored, never guessed at.
 */

export type DeliveryStatus = "sent" | "deferred" | "bounced" | "expired";

export type DeliveryLine = {
  queueId: string;
  recipient: string | null;   // null for "expired", which is per-message
  status: DeliveryStatus;
  dsn: string | null;
  relay: string | null;
  detail: string;
};

const RECIPIENT_LINE =
  /postfix\/(?:smtp|lmtp|local|virtual|pipe|error|discard)\[\d+\]: ([A-Za-z0-9]+): to=<([^>]*)>,(?:.*?\brelay=([^,\s]+))?.*?(?:\bdsn=(\d\.\d{1,3}\.\d{1,3}))?, status=(sent|deferred|bounced) \((.*)\)\s*$/;

const EXPIRED_LINE =
  /postfix\/qmgr\[\d+\]: ([A-Za-z0-9]+): from=<[^>]*>, status=expired, returned to sender/;

export function parsePostfixLine(line: string): DeliveryLine | null {
  const r = RECIPIENT_LINE.exec(line);
  if (r) {
    return {
      queueId: r[1]!,
      recipient: r[2]!.toLowerCase() || null,
      status: r[5] as DeliveryStatus,
      dsn: r[4] ?? null,
      relay: r[3] ?? null,
      detail: r[6]!.slice(0, 500),
    };
  }
  const e = EXPIRED_LINE.exec(line);
  if (e) return { queueId: e[1]!, recipient: null, status: "expired", dsn: null, relay: null, detail: "Gave up after the maximum queue lifetime." };
  return null;
}

/**
 * 5.x.x is permanent: the address is dead and must be suppressed.
 * 4.x.x is temporary. Anything unparseable counts as soft, because
 * wrongly suppressing a real customer's address is worse than one more try.
 */
export function bounceType(dsn: string | null): "hard" | "soft" {
  return dsn?.startsWith("5.") ? "hard" : "soft";
}
