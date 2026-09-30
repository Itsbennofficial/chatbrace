/**
 * The Postgres error code from a failed query. Drizzle wraps the driver's
 * error and puts the original — with `code` — on `.cause`; reading `.code`
 * directly is always undefined and every such check silently never fires.
 */
export function pgCode(err: unknown): string | undefined {
  const e = err as { code?: string; cause?: { code?: string } } | null;
  return e?.code ?? e?.cause?.code;
}

export const UNIQUE_VIOLATION = "23505";
