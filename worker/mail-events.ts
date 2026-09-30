/**
 * Follows Postfix's delivery log in the journal and turns each line into a
 * delivered / delayed / bounced event. Runs as its own systemd unit
 * (chatbrace-mail-events) with read access to the journal.
 *
 * --cursor-file makes it resume exactly where it stopped after a restart:
 * no line is skipped, none is applied twice (and the database would refuse
 * a second outcome for the same recipient anyway).
 */
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { parsePostfixLine } from "@/lib/mail/postfix-log";
import { applyDeliveryLine } from "@/lib/mail/delivery";
import { sql } from "@/db";

const CURSOR = process.env.MAIL_EVENTS_CURSOR || "/var/lib/chatbrace/postfix-journal.cursor";

/**
 * journald's JSON keeps the "postfix/smtp[812]: " prefix OUT of MESSAGE, in
 * SYSLOG_IDENTIFIER and SYSLOG_PID. The parser anchors on that prefix, so put
 * it back exactly as the text log would show it.
 */
export function lineFromJournal(entry: Record<string, unknown>): string | null {
  const ident = entry.SYSLOG_IDENTIFIER;
  const msg = entry.MESSAGE;
  if (typeof ident !== "string" || typeof msg !== "string") return null;
  const pid = entry.SYSLOG_PID ?? entry._PID ?? "0";
  return `${ident}[${pid}]: ${msg}`;
}

function follow() {
  const jc = spawn("journalctl", [
    "-f", "-o", "json", "--no-pager", `--cursor-file=${CURSOR}`,
    "SYSLOG_IDENTIFIER=postfix/smtp", "SYSLOG_IDENTIFIER=postfix/qmgr",
    "SYSLOG_IDENTIFIER=postfix/error", "SYSLOG_IDENTIFIER=postfix/bounce",
  ], { stdio: ["ignore", "pipe", "inherit"] });

  const rl = createInterface({ input: jc.stdout });
  // One at a time, in order: a delivery must not be applied before its
  // deferral for the same recipient.
  let chain = Promise.resolve();
  rl.on("line", (raw) => {
    chain = chain.then(async () => {
      let entry: Record<string, unknown>;
      try { entry = JSON.parse(raw); } catch { return; }
      const line = lineFromJournal(entry);
      const parsed = line ? parsePostfixLine(line) : null;
      if (!parsed) return;
      try {
        const r = await applyDeliveryLine(parsed);
        if (r !== "unknown") console.log(JSON.stringify({ queueId: parsed.queueId, status: parsed.status, result: r }));
      } catch (err) {
        console.error(JSON.stringify({ queueId: parsed.queueId, error: String(err) }));
      }
    });
  });
  jc.on("exit", (code) => {
    console.error(JSON.stringify({ journalctl: "exited", code }));
    // systemd restarts the unit; exiting beats running blind.
    void sql.end({ timeout: 5 }).finally(() => process.exit(1));
  });
  const stop = () => { jc.kill("SIGTERM"); };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
}

if (process.argv[1]?.endsWith("mail-events.mjs")) follow();
