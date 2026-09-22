/**
 * Knowledge is untrusted data. Stripping control characters on ingest is
 * one layer of the prompt-injection defence — the load-bearing one is that
 * the model has no tools, so there is nothing to escalate into.
 */
export function clean(s: string): string {
  // eslint-disable-next-line no-control-regex
  return s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
}
