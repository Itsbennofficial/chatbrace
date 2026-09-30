import type { ZodError } from "zod";

/** One shape for every validation failure on /api/mail/v1. */
export const invalid = (err: ZodError) => {
  const first = err.issues[0];
  return Response.json(
    { error: { status: 422, message: `Invalid request: ${first?.path.join(".") || "body"} — ${first?.message}` } },
    { status: 422 }
  );
};
export const notFoundBody = (what: string) =>
  Response.json({ error: { status: 404, message: `No such ${what}.` } }, { status: 404 });
