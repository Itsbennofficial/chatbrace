/**
 * The ChatBrace worker: everything that runs on a clock rather than on a
 * request. One process, one instance — and even if two ever run, every job
 * holds a Postgres advisory lock, so nothing is charged twice.
 *
 * Bundled by worker/build.mjs into dist/worker.mjs, so production needs no
 * TypeScript tooling. Runs as its own systemd unit next to the web app.
 */
import { runBillingJobs, runReconcileJob, runRetentionJob } from "@/lib/jobs";
import { withJobLock } from "@/lib/jobs/lock";
import { sendDue, recoverStuck, closeTransport } from "@/lib/mail/sender";
import { deliverDue } from "@/lib/mail/webhooks";
import { expandDue } from "@/lib/mail/broadcasts";
import { sql } from "@/db";
import { closeRedis } from "@/lib/ratelimit";

const MINUTE = 60_000;

type Job = { name: string; everyMs: number; run: () => Promise<unknown>; last: number };

// Billing every 15 minutes: renewals are due to the minute, and a retry
// scheduled "2 hours before the deadline" needs a run close to it.
const jobs: Job[] = [
  { name: "billing", everyMs: 15 * MINUTE, run: () => runBillingJobs(), last: 0 },
  { name: "retention", everyMs: 60 * MINUTE, run: () => runRetentionJob(), last: 0 },
  // A customer who paid and closed the tab before the popup reported back.
  { name: "billing-reconcile", everyMs: 2 * MINUTE, run: () => runReconcileJob(), last: 0 },
  // Mail: the queue is drained often so an API send goes out within seconds.
  // It never exceeds the warm-up ceiling, which is 0 until warm-up starts.
  { name: "mail-send", everyMs: 5_000, run: () => withJobLock("chatbrace:mail-send", () => sendDue()), last: 0 },
  { name: "mail-recover", everyMs: 5 * MINUTE, run: () => withJobLock("chatbrace:mail-recover", () => recoverStuck()), last: 0 },
  // Customer webhooks (events and inbound). SSRF-guarded, signed, retried.
  { name: "mail-webhooks", everyMs: 5_000, run: () => deliverDue(), last: 0 },
  // Broadcasts become individual queued messages; sending them still goes
  // through the warm-up ceiling like everything else.
  { name: "mail-broadcasts", everyMs: 30_000, run: () => withJobLock("chatbrace:mail-broadcasts", () => expandDue()), last: 0 },
];

/** Jobs that run every few seconds would flood the journal; log them only when they did something. */
const quiet = new Set(["mail-send", "mail-webhooks", "mail-broadcasts", "billing-reconcile"]);
const idle = (r: unknown) =>
  r === "locked" || (typeof r === "object" && r !== null &&
    ((r as { claimed?: number }).claimed === 0 || (r as { broadcasts?: number }).broadcasts === 0 ||
     (r as { checked?: number }).checked === 0 || "skipped" in r));

let stopping = false;
let running: Promise<unknown> | null = null;

async function tick() {
  const now = Date.now();
  for (const job of jobs) {
    if (stopping) return;
    if (now - job.last < job.everyMs) continue;
    job.last = now;
    const started = Date.now();
    try {
      running = job.run();
      const result = await running;
      if (!(quiet.has(job.name) && idle(result))) {
        console.log(JSON.stringify({ job: job.name, ms: Date.now() - started, result }));
      }
    } catch (err) {
      // One failing job must not stop the others, or the next tick.
      console.error(JSON.stringify({ job: job.name, error: String(err) }));
    } finally {
      running = null;
    }
  }
}

async function main() {
  console.log(JSON.stringify({ worker: "started", jobs: jobs.map((j) => j.name) }));
  while (!stopping) {
    await tick();
    // Wake every second; each job decides whether it is due.
    await new Promise((r) => setTimeout(r, 1000));
  }
}

/**
 * On SIGTERM (a deploy, a reboot) finish the job in hand rather than cut a
 * charge off halfway, then close connections. systemd's TimeoutStopSec gives
 * it the time to do so.
 */
async function shutdown(signal: string) {
  if (stopping) return;
  stopping = true;
  console.log(JSON.stringify({ worker: "stopping", signal }));
  if (running) await running.catch(() => {});
  closeTransport();
  await closeRedis();
  await sql.end({ timeout: 5 });
  process.exit(0);
}
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));

void main();
