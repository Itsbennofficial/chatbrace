import { mailApiRoute } from "@/lib/mail/api";
import { SendEmailInput, queueEmail } from "@/lib/mail/send";

export const dynamic = "force-dynamic";

/** Send (queue) an email. Idempotency-Key makes a retried request safe. */
export const POST = mailApiRoute(async ({ auth, req }) => {
  const raw = await req.json().catch(() => null);
  const parsed = SendEmailInput.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return Response.json(
      { error: { status: 422, message: `Invalid request: ${first?.path.join(".") || "body"} — ${first?.message}` } },
      { status: 422 }
    );
  }
  const { id, duplicate } = await queueEmail({
    accountId: auth.accountId,
    apiKeyId: auth.keyId,
    restrictDomainId: auth.domainId,
    input: parsed.data,
    idempotencyKey: req.headers.get("idempotency-key"),
  });
  return Response.json({ id }, { status: 200, headers: duplicate ? { "Idempotent-Replayed": "true" } : {} });
}, { needs: "sending" });
