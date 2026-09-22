import { appRoute, notFound } from "@/lib/session";
import { themes } from "@/lib/themes";
import { buildThemeSource } from "@/lib/themes/source";

export const dynamic = "force-dynamic";

/**
 * THE ONLY PLACE plan entitlement touches the design system.
 *
 * Rendering a design deliberately carries no check — every design works on
 * every tier, which is what deletes the whole class of "my widget changed
 * appearance after I cancelled" bugs. Source is the one asymmetry, because
 * copying it is irreversible the instant it happens.
 *
 * The string is built here and returned only to an entitled session. It is
 * never serialised into public HTML and hidden with CSS; view-source
 * defeats that in one keystroke, and a test greps every gallery page to
 * prove it has not crept back in.
 */
export const GET = appRoute<{ slug: string }>(async ({ session, params }) => {
  const theme = themes.find((t) => t.slug === params.slug);
  if (!theme) return notFound();

  // Open designs are public by intent — no session needed to read them
  // elsewhere, and no reason to refuse them here.
  if (!theme.sourceOpen && !session.plan.sourceAccess) {
    return Response.json(
      { error: "Copying source is part of the paid plans.", upgrade: "/pricing" },
      { status: 403 }
    );
  }

  return Response.json({
    slug: theme.slug,
    name: theme.name,
    license: "MIT",
    source: buildThemeSource(theme),
  });
});
