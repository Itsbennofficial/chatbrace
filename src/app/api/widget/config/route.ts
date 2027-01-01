import { themeBySlug, themes } from "@/lib/themes";
import { resolveChatbot, widgetCors, DEFAULT_GREETING } from "@/lib/widget-auth";
import { PLANS, type Tier } from "@/lib/plans";
import { db, subscriptions } from "@/db";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function OPTIONS(req: Request) {
  return new Response(null, { status: 204, headers: widgetCors(req.headers.get("origin")) });
}

/**
 * Theme rendering deliberately carries NO entitlement check.
 *
 * Every design works on every plan, so there is no plan lookup for the
 * theme, no downgrade fallback, and nobody ever files "my widget changed
 * appearance after I cancelled". The ONLY plan read here is branding,
 * which is a paid feature. Do not add a theme entitlement check back.
 */
export async function GET(req: Request) {
  const cors = widgetCors(req.headers.get("origin"));
  const key = new URL(req.url).searchParams.get("key") ?? "";

  const bot = await resolveChatbot(key);
  if (!bot) {
    return Response.json({ error: "Unknown widget." }, { status: 404, headers: cors });
  }

  const theme = themeBySlug(bot.themeSlug) ?? themes[0]!;

  const rows = await db.select({ tier: subscriptions.tier })
    .from(subscriptions).where(eq(subscriptions.accountId, bot.accountId)).limit(1);
  const tier = (rows[0]?.tier ?? "trial") as Tier;

  return Response.json(
    {
      name: bot.name,
      layout: theme.layout,
      // Customer overrides layer on any design without forking it.
      tokens: { ...theme.tokens, ...(bot.themeOverrides ?? {}) },
      greeting: bot.greeting?.trim() || DEFAULT_GREETING,
      suggestions: bot.suggestions,
      placeholder: "Ask a question",
      branding: PLANS[tier].branding,
      position: "right",
    },
    {
      headers: {
        ...cors,
        // Short cache: a theme change should land quickly, but this is
        // hit on every widget boot on the customer's site.
        "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
      },
    }
  );
}
