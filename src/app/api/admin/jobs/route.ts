import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { runBillingJobs, runRetentionJob } from "@/lib/jobs";

export const dynamic = "force-dynamic";

/**
 * Run a job now instead of waiting for the worker. Safe to press twice: the
 * jobs hold an advisory lock, so a second run while one is going returns
 * "locked" instead of charging anyone again.
 */
export const POST = adminRoute(async ({ req }) => {
  const parsed = z.object({ job: z.enum(["billing", "retention"]) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid job." }, { status: 400 });
  const result = parsed.data.job === "billing" ? await runBillingJobs() : await runRetentionJob();
  return Response.json({ result });
});
