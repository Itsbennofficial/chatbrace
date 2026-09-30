import { mailConfig } from "./config";
import { sign, verifySigned } from "./crypto";

/**
 * Opens and clicks. Off by default, per domain — tracking pixels cost
 * deliverability and privacy, and customers should choose it.
 *
 * Every click URL carries an HMAC over (message, destination). An unsigned
 * or altered link is a 404, never a redirect: otherwise our domain becomes an
 * open redirect that phishing mail can hide behind.
 */

export const openPixelUrl = (messageId: string) =>
  `${mailConfig.appUrl}/api/mail/t/o/${messageId}.${sign(`o:${messageId}`)}.gif`;

export function clickUrl(messageId: string, destination: string): string {
  const target = Buffer.from(destination, "utf8").toString("base64url");
  return `${mailConfig.appUrl}/api/mail/t/c/${messageId}.${target}.${sign(`c:${messageId}:${destination}`)}`;
}

export function parseOpenToken(token: string): string | null {
  const m = /^([0-9a-f-]{36})\.([A-Za-z0-9_-]+)\.gif$/.exec(token);
  if (!m || !verifySigned(`o:${m[1]}`, m[2]!)) return null;
  return m[1]!;
}

export function parseClickToken(token: string): { messageId: string; destination: string } | null {
  const m = /^([0-9a-f-]{36})\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(token);
  if (!m) return null;
  const destination = Buffer.from(m[2]!, "base64url").toString("utf8");
  if (!/^https?:\/\//i.test(destination)) return null;
  if (!verifySigned(`c:${m[1]}:${destination}`, m[3]!)) return null;
  return { messageId: m[1]!, destination };
}

// &amp; in an href means &. The redirect must go where the link really points.
const decodeAttr = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&#38;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'");

/**
 * Rewrite http(s) links in <a href>. mailto:, tel:, anchors and our own
 * unsubscribe links are left alone — an unsubscribe must work even if the
 * tracking service is down, and must never be counted as engagement.
 */
export function trackLinks(html: string, messageId: string, keep: (url: string) => boolean = () => false): string {
  return html.replace(
    /(<a\b[^>]*?\bhref\s*=\s*)(["'])(https?:\/\/[^"']+)\2/gi,
    (whole, pre: string, q: string, raw: string) => {
      const url = decodeAttr(raw);
      if (keep(url)) return whole;
      return `${pre}${q}${clickUrl(messageId, url)}${q}`;
    }
  );
}

/** Before </body> when there is one; otherwise at the end. */
export function addOpenPixel(html: string, messageId: string): string {
  const img = `<img src="${openPixelUrl(messageId)}" width="1" height="1" alt="" style="display:block;border:0;width:1px;height:1px" />`;
  return /<\/body>/i.test(html) ? html.replace(/<\/body>/i, `${img}</body>`) : html + img;
}
