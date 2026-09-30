import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePostfixLine, bounceType } from "../src/lib/mail/postfix-log.ts";

// Real-format lines, as Ubuntu's Postfix writes them to the journal.
const SENT = "Oct 12 10:00:01 mail postfix/smtp[812]: 4XyZq3LmNp: to=<Reader@Example.org>, relay=mx.example.org[203.0.113.5]:25, delay=1.2, delays=0.1/0/0.4/0.7, dsn=2.0.0, status=sent (250 2.0.0 OK 1698765 abc.123 - gsmtp)";
const DEFER = "postfix/smtp[813]: 4XyZq3LmNp: to=<slow@example.org>, relay=mx.slow.example[198.51.100.7]:25, delay=301, delays=0.1/0/300/0, dsn=4.4.1, status=deferred (connect to mx.slow.example[198.51.100.7]:25: Connection timed out)";
const BOUNCE = "postfix/smtp[814]: 4XyZq3LmNp: to=<nobody@example.org>, relay=mx.example.org[203.0.113.5]:25, delay=0.9, delays=0.1/0/0.3/0.5, dsn=5.1.1, status=bounced (host mx.example.org[203.0.113.5] said: 550 5.1.1 The email account that you tried to reach does not exist. (in reply to RCPT TO command))";
const EXPIRED = "postfix/qmgr[801]: 4XyZq3LmNp: from=<b-x@bounce.chatbrace.com>, status=expired, returned to sender";

test("a delivered line", () => {
  const d = parsePostfixLine(SENT);
  assert.equal(d.queueId, "4XyZq3LmNp");
  assert.equal(d.recipient, "reader@example.org", "lowercased for matching");
  assert.equal(d.status, "sent");
  assert.equal(d.dsn, "2.0.0");
  assert.equal(d.relay, "mx.example.org[203.0.113.5]:25");
});

test("deferred and bounced carry their DSN and the remote's words", () => {
  assert.equal(parsePostfixLine(DEFER).status, "deferred");
  const b = parsePostfixLine(BOUNCE);
  assert.equal(b.status, "bounced");
  assert.equal(b.dsn, "5.1.1");
  assert.match(b.detail, /does not exist/);
});

test("expiry is per message", () => {
  const e = parsePostfixLine(EXPIRED);
  assert.equal(e.status, "expired");
  assert.equal(e.recipient, null);
});

test("unrelated and malformed lines are ignored, never guessed at", () => {
  for (const line of [
    "postfix/qmgr[801]: 4XyZq3LmNp: removed",
    "postfix/smtpd[900]: connect from unknown[192.0.2.1]",
    "postfix/smtp[812]: 4XyZq3LmNp: to=<a@b.c>, status=sent",
    "someapp[1]: 4XyZq3LmNp: to=<a@b.c>, dsn=2.0.0, status=sent (250 ok)",
    "",
  ]) assert.equal(parsePostfixLine(line), null, line);
});

test("5.x.x is hard; 4.x.x and unknown are soft", () => {
  assert.equal(bounceType("5.1.1"), "hard");
  assert.equal(bounceType("4.2.2"), "soft");
  assert.equal(bounceType(null), "soft");
});
