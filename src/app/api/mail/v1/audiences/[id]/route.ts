import { and, eq } from "drizzle-orm";
import { db, mailAudiences } from "@/db";
import { mailApiRoute } from "@/lib/mail/api";
import { ownedAudience } from "@/lib/mail/audiences";
import { notFoundBody } from "@/lib/mail/api-errors";

export const dynamic = "force-dynamic";

export const DELETE = mailApiRoute<{ id: string }>(async ({ auth, params }) => {
  if (!(await ownedAudience(auth.accountId, params.id))) return notFoundBody("audience");
  await db.delete(mailAudiences).where(and(eq(mailAudiences.id, params.id), eq(mailAudiences.accountId, auth.accountId)));
  return Response.json({ id: params.id, deleted: true });
}, { needs: "full" });
