import {
  createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual,
} from "node:crypto";

/**
 * One master secret (MAIL_ENCRYPTION_KEY, 32 random bytes, base64), with a
 * separate sub-key derived for each job so a key used for one thing is
 * never reused for another.
 */
function master(): Buffer {
  const raw = process.env.MAIL_ENCRYPTION_KEY;
  if (!raw) throw new Error("MAIL_ENCRYPTION_KEY is not set");
  const k = Buffer.from(raw, "base64");
  if (k.length !== 32) throw new Error("MAIL_ENCRYPTION_KEY must be 32 bytes, base64-encoded");
  return k;
}
const derived = new Map<string, Buffer>();
function subKey(purpose: "dkim-at-rest" | "tokens"): Buffer {
  let k = derived.get(purpose);
  if (!k) {
    k = Buffer.from(hkdfSync("sha256", master(), Buffer.from("chatbrace-mail"), Buffer.from(purpose), 32));
    derived.set(purpose, k);
  }
  return k;
}

/** AES-256-GCM. Output: v1.<iv>.<tag>.<ciphertext>, all base64url. */
export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", subKey("dkim-at-rest"), iv);
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), ct.toString("base64url")].join(".");
}

export function decryptSecret(blob: string): string {
  const [v, iv, tag, ct] = blob.split(".");
  if (v !== "v1" || !iv || !tag || !ct) throw new Error("unrecognised secret format");
  const d = createDecipheriv("aes-256-gcm", subKey("dkim-at-rest"), Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(ct, "base64url")), d.final()]).toString("utf8");
}

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/**
 * Short HMAC for tokens that travel in URLs and addresses (tracking,
 * unsubscribe, bounce addresses). Without it, anyone could forge an
 * unsubscribe for someone else or an open redirect through our domain.
 */
export function sign(value: string, length = 16): string {
  return createHmac("sha256", subKey("tokens")).update(value).digest("base64url").slice(0, length);
}

export function verifySigned(value: string, signature: string, length = 16): boolean {
  const expected = Buffer.from(sign(value, length));
  const got = Buffer.from(signature);
  return expected.length === got.length && timingSafeEqual(expected, got);
}

/**
 * Lowercase hex HMAC, for tokens inside EMAIL ADDRESSES. Some servers
 * lowercase local parts; a base64 signature would then never verify and
 * every bounce would be dropped as forged.
 */
export function signHex(value: string, length = 12): string {
  return createHmac("sha256", subKey("tokens")).update(value).digest("hex").slice(0, length);
}

export function verifyHex(value: string, signature: string, length = 12): boolean {
  const expected = Buffer.from(signHex(value, length));
  const got = Buffer.from(signature.toLowerCase());
  return expected.length === got.length && timingSafeEqual(expected, got);
}
