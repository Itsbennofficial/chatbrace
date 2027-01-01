import { NextResponse } from "next/server";
import { z } from "zod";
import { rateLimit, clientIp, hashIp } from "@/lib/ratelimit";
import { db, salesEnquiries } from "@/db";

export const dynamic = "force-dynamic";

const Body = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(200),
  company: z.string().trim().max(160).optional().default(""),
  volume: z.string().trim().max(40).optional().default(""),
  message: z.string().trim().min(10).max(4000),
  // Honeypot — must be empty.
  company_website: z.string().max(0).optional().default(""),
});

/**
 * Strip anything that could break out of a header into a new one.
 * Subject / From / Reply-To are injection targets, so submitted values
 * go in the BODY only, escaped — never interpolated into a header.
 */
const stripCrlf = (s: string) => s.replace(/[\r\n\u2028\u2029]+/g, " ").trim();
const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!
  );

export async function POST(req: Request) {
  const ip = clientIp(req);

  const limit = await rateLimit(`contact:${hashIp(ip)}`, 5, 3600);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many enquiries from this address. Try again in an hour." },
      { status: 429, headers: { "Retry-After": "3600" } }
    );
  }

  let parsed;
  try {
    parsed = Body.safeParse(await req.json());
  } catch {
    return NextResponse.json({ error: "Malformed request." }, { status: 400 });
  }

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please check the form and try again." },
      { status: 400 }
    );
  }

  const data = parsed.data;

  // Honeypot tripped: accept silently so the bot learns nothing.
  if (data.company_website.length > 0) {
    return NextResponse.json({ ok: true });
  }

  const record = {
    name: stripCrlf(data.name),
    email: stripCrlf(data.email),
    company: stripCrlf(data.company),
    volume: stripCrlf(data.volume),
    message: data.message,
    ipHash: hashIp(ip),
    sourcePage: stripCrlf(req.headers.get("referer") ?? ""),
    createdAt: new Date().toISOString(),
  };

  // Stored FIRST, then emailed: a mail outage cannot lose a lead. If the
  // database refuses it, say so — "sent" would be a lie the visitor acts on.
  try {
    const [row] = await db.insert(salesEnquiries).values({
      name: record.name,
      email: record.email,
      company: record.company || null,
      // The table has no volume column; it reads best next to the message.
      message: record.volume ? `${record.message}\n\n[Monthly volume: ${record.volume}]` : record.message,
      sourcePage: record.sourcePage || null,
      ipHash: record.ipHash,
    }).returning({ id: salesEnquiries.id });
    console.log("[sales_enquiry] stored", row!.id);
  } catch (err) {
    console.error("[sales_enquiry] could not store", err);
    return NextResponse.json(
      { ok: false, error: "We couldn't save your message. Please try again in a moment." },
      { status: 500 }
    );
  }

  if (process.env.RESEND_API_KEY) {
    try {
      const { Resend } = await import("resend");
      const resend = new Resend(process.env.RESEND_API_KEY);
      await resend.emails.send({
        // Every header value is a constant. Nothing submitted goes here.
        from: "ChatBrace <sales@chatbrace.com>",
        to: process.env.SALES_INBOX || "sales@chatbrace.com",
        subject: "New sales enquiry",
        // No reply_to from user input — that is a header injection target,
        // and an auto-reply to a forged address makes us a spam relay.
        html: `<h2>New sales enquiry</h2>
<table cellpadding="6">
<tr><td><b>Name</b></td><td>${escapeHtml(record.name)}</td></tr>
<tr><td><b>Email</b></td><td>${escapeHtml(record.email)}</td></tr>
<tr><td><b>Company</b></td><td>${escapeHtml(record.company) || "—"}</td></tr>
<tr><td><b>Volume</b></td><td>${escapeHtml(record.volume) || "—"}</td></tr>
<tr><td><b>Page</b></td><td>${escapeHtml(record.sourcePage) || "—"}</td></tr>
</table>
<h3>Message</h3>
<pre style="white-space:pre-wrap;font-family:inherit">${escapeHtml(record.message)}</pre>`,
      });
    } catch (err) {
      // The lead is already recorded above, so a mail failure is not fatal.
      console.error("[sales_enquiry] email failed", err);
    }
  }

  return NextResponse.json({ ok: true });
}
