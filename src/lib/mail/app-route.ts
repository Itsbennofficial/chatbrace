import { eq } from "drizzle-orm";
import { db, accounts } from "@/db";
import { appRoute, type AppSession } from "@/lib/session";
import { MailError } from "./domains";

/**
 * Dashboard routes for ChatBrace Mail: a signed-in session (appRoute) AND
 * early access on the account. Everyone else gets the same clear
 * "coming soon" the public API gives.
 */
export function mailAppRoute<P = Record<string, string>>(
  handler: (ctx: { session: AppSession; req: Request; params: P }) => Promise<Response>
) {
  return appRoute<P>(async (ctx) => {
    const [a] = await db.select({ ok: accounts.mailAccess }).from(accounts).where(eq(accounts.id, ctx.session.accountId)).limit(1);
    if (!a?.ok) return Response.json({ error: "ChatBrace Mail is coming soon. This account doesn't have early access yet." }, { status: 403 });
    try {
      return await handler(ctx);
    } catch (err) {
      if (err instanceof MailError) return Response.json({ error: err.message }, { status: err.status });
      throw err;
    }
  });
}

export async function hasMailAccess(accountId: string) {
  const [a] = await db.select({ ok: accounts.mailAccess }).from(accounts).where(eq(accounts.id, accountId)).limit(1);
  return !!a?.ok;
}
