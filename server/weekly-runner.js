import { repository } from "./repository.js";
import { personalRepository } from "./personal-repository.js";
import { startResearchJob, stepResearchJob } from "./jobs.js";
import { ResearchError } from "./validation.js";
import { weeklyTick } from "./weekly.js";
// One weekly pass over every account that follows channels: start this week's run if
// needed, then advance it until "deadline". Used by the Render endpoint (a minute per call)
// and by GitHub Actions (scripts/weekly-run.mjs), which runs the whole week in one go.
export function weeklyRunner(admin, config, { stepOptions = {} } = {}) {
  // stepOptions are shared by every step: never put a ready-made signal in them.
  return async ({ force = false, deadline = Date.now() + 60000 } = {}) => {
    const owners = await admin
      .from("content_research_channels")
      .select("user_id")
      .eq("enabled", true)
      .limit(5000);
    if (owners.error)
      throw new ResearchError(
        "WEEKLY_USERS",
        "Chưa đọc được danh sách kênh.",
        503,
      );
    return weeklyTick({
      users: [...new Set(owners.data.map((r) => r.user_id))],
      force,
      deadline,
      jobsOf: async (userId) => {
        const { data, error } = await admin
          .from("content_research_jobs")
          .select(
            "id,run_id,status,settings,cursor,tasks,api_units,created_at,updated_at",
          )
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(20);
        if (error)
          throw new ResearchError(
            "WEEKLY_JOBS",
            "Chưa đọc được tiến trình.",
            503,
          );
        return data;
      },
      cancelJob: async (userId, id, runId) => {
        const at = new Date().toISOString();
        if (runId)
          await admin
            .from("content_research_runs")
            .update({
              status: "failed",
              completed_at: at,
              error_code: "WEEKLY_REPLACED",
              error_message: "Lượt cũ bỏ dở; lượt tuần đã thay.",
            })
            .eq("id", runId)
            .eq("user_id", userId);
        await admin
          .from("content_research_jobs")
          .update({
            status: "cancelled",
            lease_token: null,
            leased_until: null,
            updated_at: at,
          })
          .eq("id", id)
          .eq("user_id", userId);
      },
      start: (userId) =>
        startResearchJob(
          repository(admin, userId),
          personalRepository(admin, userId),
          { kind: "weekly" },
        ),
      step: (userId, id) =>
        stepResearchJob(
          repository(admin, userId),
          personalRepository(admin, userId),
          id,
          config,
          stepOptions,
        ),
    });
  };
}
