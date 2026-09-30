import { parseUnsubscribeToken, unsubscribeContact } from "@/lib/mail/unsubscribe";

export const dynamic = "force-dynamic";

const page = (title: string, body: string, form = "") => new Response(
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${title}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#040404;color:#efefef;font:16px/1.6 system-ui,sans-serif}
main{max-width:28rem;padding:2rem 1.5rem}h1{font-size:1.5rem;margin:0 0 .75rem}p{color:#a5a5a5;margin:0 0 1.25rem}
button{background:#ee421b;color:#fff;border:0;border-radius:999px;padding:.75rem 1.4rem;font:inherit;cursor:pointer}</style></head>
<body><main><h1>${title}</h1><p>${body}</p>${form}</main></body></html>`,
  { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } }
);

/**
 * GET only CONFIRMS. Corporate link scanners open every URL in an email, and
 * an unsubscribe that fired on GET would remove people who never clicked.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  if (!parseUnsubscribeToken(token)) return page("Link not recognised", "This unsubscribe link is incomplete or has been altered.");
  return page(
    "Unsubscribe?",
    "You'll stop getting marketing email from this sender. Receipts and account messages still reach you.",
    `<form method="post"><button type="submit">Unsubscribe</button></form>`
  );
}

/**
 * POST unsubscribes — both from the button above and from mail clients doing
 * RFC 8058 one-click (body "List-Unsubscribe=One-Click"). No session, no
 * login: that's the point of one click.
 */
export async function POST(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const parsed = parseUnsubscribeToken(token);
  if (!parsed) return new Response("Not found", { status: 404 });
  await unsubscribeContact(parsed.contactId, parsed.messageId);
  return page("You're unsubscribed", "You won't get marketing email from this sender again.");
}
