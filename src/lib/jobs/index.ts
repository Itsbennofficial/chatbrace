import { withJobLock } from "./lock";
import { runRenewals, runExpiry, runRollover, runOverage, runReconcile } from "./billing";
import { runRetention } from "./retention";

/**
 * Order matters: a due renewal that succeeds must extend the period BEFORE
 * the expiry sweep looks at it, and the rollover must see the extension
 * before deciding whether a new quota period is paid for.
 */
export async function runBillingJobs(now = new Date()) {
  return withJobLock("chatbrace:billing", async () => ({
    renewals: await runRenewals(now),
    expiry: await runExpiry(now),
    rollover: await runRollover(now),
    overage: await runOverage(now),
  }));
}

/** Its own lock and a short interval: a paying customer shouldn't wait 15 minutes. */
export async function runReconcileJob(now = new Date()) {
  return withJobLock("chatbrace:billing-reconcile", () => runReconcile(now));
}

export async function runRetentionJob(now = new Date()) {
  return withJobLock("chatbrace:retention", () => runRetention(now));
}
