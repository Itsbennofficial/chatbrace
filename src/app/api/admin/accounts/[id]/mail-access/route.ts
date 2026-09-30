import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, accounts } from "@/db";
import { adminRoute } from "@/lib/admin";

export const dynamic = "force-dynamic";

/** ChatBrace Mail is Coming soon publicly; early access is granted one account at a time. */
export const POST = adminRoute(async ({ req, params }) => {
  const parsed = z.object({ enabled: z.boolean() }).safeParse(await req.json().catch(() => null));
  if (!parsed.success || !/^[0-9a-f-]{36}$/i.test(params.id ?? "")) {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  const rows = await db.update(accounts).set({ mailAccess: parsed.data.enabled })
    .where(eq(accounts.id, params.id!)).returning({ id: accounts.id });
  return rows.length ? Response.json({ ok: true }) : Response.json({ error: "No such account." }, { status: 404 });
});
