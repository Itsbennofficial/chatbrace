/**
 * Machine-readable mail reports:
 *  - RFC 3464 delivery status notifications (bounces), and
 *  - RFC 5965 abuse reports (ARF), what feedback loops send for complaints.
 * Both are header-style field blocks; this reads them without trusting any
 * value that isn't where the standard puts it.
 */

/** Unfold RFC 5322 continuation lines, then split "Name: value" fields. */
function fields(block: string): Map<string, string> {
  const out = new Map<string, string>();
  const unfolded = block.replace(/\r\n/g, "\n").replace(/\n[ \t]+/g, " ");
  for (const line of unfolded.split("\n")) {
    const i = line.indexOf(":");
    if (i <= 0) continue;
    const name = line.slice(0, i).trim().toLowerCase();
    if (!out.has(name)) out.set(name, line.slice(i + 1).trim());
  }
  return out;
}

/** "rfc822; Someone@Example.org" -> "someone@example.org" */
const addressFrom = (v: string | undefined) => {
  if (!v) return null;
  const a = v.includes(";") ? v.slice(v.indexOf(";") + 1) : v;
  const m = /<?([^\s<>;]+@[^\s<>;]+)>?/.exec(a.trim());
  return m ? m[1]!.toLowerCase() : null;
};

export type DsnRecipient = {
  recipient: string;
  action: "failed" | "delayed" | "delivered" | "relayed" | "expanded" | string;
  status: string | null;       // e.g. 5.1.1
  diagnostic: string | null;
};

/**
 * The per-recipient blocks of a message/delivery-status part. The first block
 * is per-message; each following block describes one recipient.
 */
export function parseDeliveryStatus(text: string): DsnRecipient[] {
  const blocks = text.replace(/\r\n/g, "\n").split(/\n\s*\n/).map(fields);
  const out: DsnRecipient[] = [];
  for (const f of blocks) {
    const recipient = addressFrom(f.get("final-recipient") ?? f.get("original-recipient"));
    const action = f.get("action")?.toLowerCase();
    if (!recipient || !action) continue;
    const status = /\d\.\d{1,3}\.\d{1,3}/.exec(f.get("status") ?? "")?.[0] ?? null;
    out.push({ recipient, action, status, diagnostic: f.get("diagnostic-code")?.slice(0, 500) ?? null });
  }
  return out;
}

export type FeedbackReport = {
  feedbackType: string | null;      // abuse | fraud | virus | other | not-spam
  originalRecipient: string | null;
};

export function parseFeedbackReport(text: string): FeedbackReport {
  const f = fields(text);
  return {
    feedbackType: f.get("feedback-type")?.toLowerCase() ?? null,
    originalRecipient: addressFrom(f.get("original-rcpt-to")),
  };
}

/**
 * A header from an embedded original message (message/rfc822 or
 * text/rfc822-headers). Case-insensitive, because header names are — and
 * nodemailer writes ours as X-Chatbrace-Message-Id.
 */
export function headerOf(rawOriginal: string, name: string): string | null {
  const head = rawOriginal.replace(/\r\n/g, "\n").split(/\n\n/)[0] ?? "";
  return fields(head).get(name.toLowerCase()) ?? null;
}

export type MimePart = { contentType: string; body: string };

function decodeBody(body: string, encoding: string | undefined): string {
  const enc = (encoding ?? "7bit").trim().toLowerCase();
  if (enc === "base64") return Buffer.from(body.replace(/\s+/g, ""), "base64").toString("utf8");
  if (enc === "quoted-printable") {
    return body.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
  }
  return body;
}

/**
 * The top-level parts of a multipart/report, with their own content types.
 *
 * Read directly rather than through mailparser, which folds the
 * message/delivery-status part into the plain-text body — every standard
 * bounce then looked unreadable. Reports are a flat, fully specified
 * structure (RFC 6522), so a small reader is the dependable choice.
 */
export function reportParts(raw: string): MimePart[] {
  const text = raw.replace(/\r\n/g, "\n");
  const split = text.indexOf("\n\n");
  if (split === -1) return [];
  const top = fields(text.slice(0, split));
  const ct = top.get("content-type") ?? "";
  if (!/^multipart\//i.test(ct)) return [];
  const boundary = /boundary\s*=\s*(?:"([^"]+)"|([^;\s]+))/i.exec(ct);
  const b = boundary?.[1] ?? boundary?.[2];
  if (!b) return [];

  const body = text.slice(split + 2);
  const parts: MimePart[] = [];
  const pieces = body.split(`--${b}`);
  // pieces[0] is the preamble; a piece starting "--" is the closing delimiter.
  for (const piece of pieces.slice(1)) {
    if (piece.startsWith("--")) break;
    const p = piece.replace(/^[ \t]*\n/, "");
    const cut = p.indexOf("\n\n");
    const headerText = cut === -1 ? p : p.slice(0, cut);
    const partBody = cut === -1 ? "" : p.slice(cut + 2);
    const h = fields(headerText);
    const contentType = (h.get("content-type") ?? "text/plain").split(";")[0]!.trim().toLowerCase();
    parts.push({ contentType, body: decodeBody(partBody.replace(/\n$/, ""), h.get("content-transfer-encoding")) });
  }
  return parts;
}

export const partOf = (parts: MimePart[], types: string[]) =>
  parts.find((p) => types.includes(p.contentType))?.body ?? null;
