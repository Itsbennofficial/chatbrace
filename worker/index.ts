/**
 * The ChatBrace worker: everything that runs on a clock rather than on a
 * request. One process, one instance — and even if two ever run, every job
 * holds a Postgres advisory lock, so nothing is charged twice.
 *
 * Bundled by worker/build.mjs into dist/worker.mjs, so production needs no
 * TypeScript tooling. Runs as its own systemd unit next to the web app.
 */
import { runBillingJobs, runRetentionJob } from "@/lib/jobs";
import { sql } from "@/db";
import { closeRedis } from "@/lib/ratelimit";

const MINUTE = 60_000;

type Job = { name: string; everyMs: number; run: () => Promise<unknown>; last: number };

// Billing every 15 minutes: renewals are due to the minute, and a retry
// scheduled "2 hours before the deadline" needs a run close to it.
const jobs: Job[] = [
  { name: "billing", everyMs: 15 * MINUTE, run: () => runBillingJobs(), last: 0 },
  { name: "retention", everyMs: 60 * MINUTE, run: () => runRetentionJob(), last: 0 },
];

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
      console.log(JSON.stringify({ job: job.name, ms: Date.now() - started, result }));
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
    for (let i = 0; i < 30 && !stopping; i++) await new Promise((r) => setTimeout(r, 1000));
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
  await closeRedis();
  await sql.end({ timeout: 5 });
  process.exit(0);
}
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));

void main();
