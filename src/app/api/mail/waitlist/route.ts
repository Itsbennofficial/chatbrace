import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, mailWaitlist, users } from "@/db";
import { rateLimit, clientIp, hashIp } from "@/lib/ratelimit";
import { isEmail, canonical } from "@/lib/mail/addresses";
import { auth } from "@/lib/auth";

export const dynamic = "force-dynamic";

const Body = z.object({
  email: z.string().max(320).optional(),
  source: z.string().max(60).optional(),
  // Honeypot: invisible to people, filled in by bots. Accepted, then ignored.
  website: z.string().max(200).optional(),
});

/**
 * "Get notified" for ChatBrace Mail. Public, so: rate limited per IP, a
 * honeypot, and the SAME answer whether the address was new or already on
 * the list — it must not reveal who has signed up.
 */
export async function POST(req: Request) {
  const ip = hashIp(clientIp(req));
  const limit = await rateLimit(`waitlist:${ip}`, 5, 3600);
  if (!limit.ok) return Response.json({ error: "Too many requests. Try again later." }, { status: 429 });

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Enter an email address." }, { status: 400 });
  if (parsed.data.website) return Response.json({ ok: true });

  // A signed-in customer can join with one click; their account email is used.
  const session = await auth.api.getSession({ headers: req.headers }).catch(() => null);
  const email = canonical(parsed.data.email ?? session?.user.email ?? "");
  if (!isEmail(email)) return Response.json({ error: "Enter a valid email address." }, { status: 400 });

  let accountId: string | null = null;
  if (session?.user) {
    const [u] = await db.select({ a: users.accountId }).from(users).where(eq(users.id, session.user.id)).limit(1);
    accountId = u?.a ?? null;
  }

  await db.insert(mailWaitlist).values({
    email, accountId, source: parsed.data.source ?? null, ipHash: ip,
  }).onConflictDoNothing();
  return Response.json({ ok: true });
}
