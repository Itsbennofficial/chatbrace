import { assertHeaderSafe } from "./addresses";

export type Vars = Record<string, string | number | null | undefined>;

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const TOKEN = /\{\{\s*([A-Za-z0-9_]{1,64})\s*\}\}/g;

/**
 * {{name}} substitution — deliberately no logic, no raw-output syntax, no
 * code. In HTML every value is escaped, so a contact whose first name is
 * `<script>` gets exactly that text, not markup. Unknown names render empty.
 */
export function renderHtml(template: string, vars: Vars): string {
  return template.replace(TOKEN, (_, k: string) => escapeHtml(String(vars[k] ?? "")));
}

export function renderText(template: string, vars: Vars): string {
  return template.replace(TOKEN, (_, k: string) => String(vars[k] ?? ""));
}

/** A subject becomes a header: a value with a line break would inject headers. */
export function renderSubject(template: string, vars: Vars): string {
  const out = renderText(template, vars).trim();
  assertHeaderSafe(out, "The subject");
  return out;
}
