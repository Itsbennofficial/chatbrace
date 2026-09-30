// nodemailer's own parser: RFC 5322 display names, quoting and groups done right.
import addressparser from "nodemailer/lib/addressparser";
import { MailError } from "./domains";

export type Mailbox = { name: string; address: string };

// Deliberately conservative: rejects what most MTAs would reject anyway.
const EMAIL = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@(?=.{1,253}$)(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/;

/** No CR/LF/NUL anywhere a header is built from: that is header injection. */
export function assertHeaderSafe(value: string, what: string) {
  if (/[\r\n\0]/.test(value)) throw new MailError(`${what} can't contain line breaks.`);
}

export function isEmail(s: string): boolean {
  return EMAIL.test(s);
}

/** "Ada <ada@x.com>" or "ada@x.com" -> exactly one mailbox, or MailError. */
export function parseMailbox(input: string, what: string): Mailbox {
  assertHeaderSafe(input, what);
  const parsed = addressparser(input, { flatten: true }) as { name: string; address: string }[];
  if (parsed.length !== 1 || !parsed[0]!.address) throw new MailError(`${what} must be one email address.`);
  const { name, address } = parsed[0]!;
  if (!isEmail(address)) throw new MailError(`${what} "${address}" isn't a valid email address.`);
  return { name: name.trim(), address: address.trim() };
}

export function parseMailboxes(input: string | string[] | undefined, what: string): Mailbox[] {
  if (input === undefined) return [];
  const list = Array.isArray(input) ? input : [input];
  return list.map((v) => parseMailbox(v, what));
}

/** The form stored and used for suppression lookups. */
export const canonical = (address: string) => address.trim().toLowerCase();

export const domainOf = (address: string) => address.slice(address.lastIndexOf("@") + 1).toLowerCase();

export const formatMailbox = (m: Mailbox) =>
  m.name ? `"${m.name.replace(/["\\]/g, "")}" <${m.address}>` : m.address;
