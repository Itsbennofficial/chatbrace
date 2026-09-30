import { and, eq, gte, sql } from "drizzle-orm";
import { db, mailMessages } from "@/db";
import { getSetting } from "@/lib/settings";

const DAY = 86_400_000;

/**
 * Recipients per UTC day, by day since warm-up started. A new IP that sends
 * thousands on day one is treated as a spammer; one that grows steadily
 * earns a reputation. This IP is shared with ~12 client websites, so a bad
 * day here must never become a Contabo suspension of the whole box.
 */
export const RAMP = [50, 100, 200, 350, 500, 750, 1000, 1500, 2000, 3000, 4000, 5000];

/**
 * 0 until warm-up is started by hand — nothing sends by accident, even
 * with early-access accounts queueing mail. After the ramp, the ceiling is
 * `mail_daily_cap_max` (default 5,000) until someone deliberately raises it.
 */
export function dailyCap(startedAt: Date | null, now: Date, max = 5000): number {
  if (!startedAt || startedAt.getTime() > now.getTime()) return 0;
  const day = Math.floor((now.getTime() - startedAt.getTime()) / DAY);
  if (day < RAMP.length) return Math.min(RAMP[day]!, max);
  return max;
}

export const startOfUtcDay = (now: Date) =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

export const startOfNextUtcDay = (now: Date) => new Date(startOfUtcDay(now).getTime() + DAY);

const recipientCount = sql<number>`coalesce(sum(cardinality(${mailMessages.to}) + cardinality(${mailMessages.cc}) + cardinality(${mailMessages.bcc})), 0)::int`;

export async function sentToday(now: Date, accountId?: string): Promise<number> {
  const since = startOfUtcDay(now);
  const [row] = await db.select({ n: recipientCount }).from(mailMessages)
    .where(accountId
      ? and(gte(mailMessages.sentAt, since), eq(mailMessages.accountId, accountId))
      : gte(mailMessages.sentAt, since));
  return row?.n ?? 0;
}

export async function capsFor(now: Date) {
  const started = await getSetting("mail_warmup_started_at");
  const max = Number(await getSetting("mail_daily_cap_max") ?? 5000);
  const perAccount = Number(await getSetting("mail_account_daily_cap") ?? 200);
  const global = dailyCap(started ? new Date(started) : null, now, max);
  return { global, perAccount, warmupStartedAt: started };
}
