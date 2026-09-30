import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, appSettings } from "@/db";
import { adminRoute } from "@/lib/admin";
import { setSetting } from "@/lib/settings";

export const dynamic = "force-dynamic";

/**
 * Start or stop IP warm-up. Until it is started the daily ceiling is 0 and
 * nothing sends, however much is queued. Start it only after preflight and
 * the external relay test pass (deploy/mail/DNS.md). Stopping is the brake:
 * queued mail simply waits.
 */
export const POST = adminRoute(async ({ req }) => {
  const p = z.object({ action: z.enum(["start", "stop"]) }).safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: "start or stop" }, { status: 400 });
  if (p.data.action === "start") await setSetting("mail_warmup_started_at", new Date().toISOString());
  else await db.delete(appSettings).where(eq(appSettings.key, "mail_warmup_started_at"));
  return Response.json({ ok: true });
});
