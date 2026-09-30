import { authenticateKey, type MailPrincipal } from "./keys";
import { MailError } from "./domains";
import { rateLimit } from "@/lib/ratelimit";
import { MAIL_LIMITS } from "./config";

/**
 * The THIRD API surface, alongside /api/app (session) and /api/widget
 * (public widget key). /api/mail/v1 authenticates with a secret API key and
 * nothing else: no session cookie is ever consulted, so a logged-in browser
 * can't be tricked into sending mail (no CSRF surface), and a key can't be
 * used to reach the dashboard.
 */
type Handler<P> = (ctx: { auth: MailPrincipal; req: Request; params: P }) => Promise<Response>;

const errorBody = (status: number, message: string) =>
  Response.json({ error: { status, message } }, { status });

export function mailApiRoute<P = Record<string, string>>(
  handler: Handler<P>,
  opts: { needs?: "sending" | "full" } = {}
) {
  return async (req: Request, ctx?: { params: Promise<P> }): Promise<Response> => {
    try {
      const auth = await authenticateKey(req.headers.get("authorization"));
      if (opts.needs === "full" && auth.permission !== "full") {
        return errorBody(403, "This key can only send. Use a full-access key for this endpoint.");
      }
      const limit = await rateLimit(`mailapi:${auth.keyId}`, MAIL_LIMITS.apiRequestsPerSecond, 1);
      if (!limit.ok) return errorBody(429, "Too many requests. The limit is 10 per second per key.");
      const params = ctx?.params ? await ctx.params : ({} as P);
      return await handler({ auth, req, params });
    } catch (err) {
      if (err instanceof MailError) return errorBody(err.status, err.message);
      console.error("[api/mail]", err);
      return errorBody(500, "Something went wrong.");
    }
  };
}
