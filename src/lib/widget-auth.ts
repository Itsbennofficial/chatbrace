import { eq } from "drizzle-orm";
import { db, chatbots } from "@/db";

/** Shown when a chatbot has no greeting of its own. Says nothing about what
 *  the business sells, because we don't know. */
export const DEFAULT_GREETING = "Hi — ask me anything and I'll answer from what I know.";

/**
 * The widget key is PUBLIC BY DESIGN — a scope, not a secret. It appears
 * in the customer's page source and always will. Defence is origin
 * checking plus rate limiting, never secrecy of the key.
 */
export async function resolveChatbot(widgetKey: string) {
  if (!widgetKey || widgetKey.length > 100) return null;
  const rows = await db
    .select()
    .from(chatbots)
    .where(eq(chatbots.widgetKey, widgetKey))
    .limit(1);
  const bot = rows[0];
  return bot && bot.isActive ? bot : null;
}

/**
 * Origin gate. An empty allow-list means "any origin" so a customer is
 * never locked out of their own widget by a misconfiguration — the quota
 * is the real spend limit, not this.
 */
export function originAllowed(req: Request, allowed: string[]): boolean {
  if (allowed.length === 0) return true;

  const origin = req.headers.get("origin");
  const referer = req.headers.get("referer");
  const candidate = origin ?? (referer ? safeOrigin(referer) : null);
  if (!candidate) return false;

  return allowed.some((entry) => {
    const a = entry.trim().toLowerCase().replace(/\/+$/, "");
    const c = candidate.toLowerCase().replace(/\/+$/, "");
    if (a === c) return true;
    // One level of wildcard: https://*.example.com
    if (a.includes("://*.")) {
      const suffix = a.split("://*.")[1]!;
      const host = safeHost(c);
      return !!host && (host === suffix || host.endsWith(`.${suffix}`));
    }
    return false;
  });
}

function safeOrigin(url: string): string | null {
  try { return new URL(url).origin; } catch { return null; }
}
function safeHost(url: string): string | null {
  try { return new URL(url).host; } catch { return null; }
}

/** /api/widget/* is intentionally open-CORS. /api/app/* must never be. */
export function widgetCors(origin: string | null): HeadersInit {
  return {
    "Access-Control-Allow-Origin": origin ?? "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

/**
 * Public by design, so this needs to be unguessable but not secret. 160
 * bits of randomness, prefixed so a leaked key is identifiable on sight.
 */
export function newWidgetKey(): string {
  const bytes = new Uint8Array(20);
  crypto.getRandomValues(bytes);
  let out = "";
  for (const b of bytes) out += b.toString(36).padStart(2, "0");
  return `cb_${out}`;
}
