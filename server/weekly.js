import { timingSafeEqual, createHash } from "node:crypto";
const ACTIVE = ["pending", "running", "paused"];
const DAY = 86400000;
// Constant-time comparison of the scheduler's secret header.
export function secretMatches(given, expected) {
  if (!expected || typeof given !== "string" || !given) return false;
  const a = createHash("sha256").update(given).digest(),
    b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}
// One scheduler call: start this week's run if needed, then advance it until the time budget ends.
// The scheduler calls again until every account reports done.
export async function weeklyTick({
  users,
  jobsOf,
  cancelJob,
  start,
  step,
  force = false,
  now = Date.now(),
  deadline = Date.now() + 60000,
  clock = () => Date.now(),
}) {
  const results = [];
  for (const userId of users) {
    const jobs = await jobsOf(userId);
    let job = jobs.find((j) => ACTIVE.includes(j.status));
    if (job && job.settings?.kind !== "weekly") {
      // A manual run left half-way for hours must not block the weekly run forever.
      if (now - Date.parse(job.updated_at) > 6 * 3600000) {
        await cancelJob(userId, job.id, job.run_id);
        job = null;
      } else {
        results.push({ state: "busy", job: job.id });
        continue;
      }
    }
    if (!job) {
      const last = jobs.find(
        (j) => j.settings?.kind === "weekly" && j.status === "completed",
      );
      if (!force && last && now - Date.parse(last.created_at) < 5 * DAY) {
        results.push({ state: "done", job: last.id, skipped: true });
        continue;
      }
      job = await start(userId);
    }
    while (
      !["completed", "cancelled"].includes(job.status) &&
      clock() < deadline
    )
      job = await step(userId, job.id);
    results.push({
      state: job.status === "completed" ? "done" : "running",
      job: job.id,
      cursor: job.cursor ?? null,
      total: job.tasks?.length ?? null,
      api_units: job.api_units ?? null,
    });
  }
  return {
    done: results.every((r) => r.state === "done"),
    results,
  };
}
