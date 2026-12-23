import { stepResearchJob } from "../../server/jobs.js";
// The evaluation runs in two server steps: rule scoring of the whole pool, then the AI step
// on the shortlist. This runs both against a mock repository, the way the database would:
// the first commit stores rows and the next task, the AI step reads those rows back.
// Returns every commit; "merged" holds the latest version of each row.
export async function evaluateTwoSteps(repo, personal, config, options) {
  let next = null;
  const stored = new Map(),
    commits = [];
  const wrapped = {
    ...personal,
    claim: async (id) => {
      const job = await personal.claim(id);
      return next
        ? {
            ...job,
            tasks: job.tasks.map((t, i) => (i === job.cursor ? next : t)),
          }
        : job;
    },
    videosByIds: async (ids) =>
      ids.filter((id) => stored.has(id)).map((id) => stored.get(id)),
    commit: async (job, result) => {
      commits.push(result);
      for (const item of result.items || [])
        stored.set(item.youtube_id, {
          youtube_id: item.youtube_id,
          data: item,
          sources: item.sources,
          collected_at: item.collected_at,
          analysis: item.analysis,
        });
      if (result.done === false) next = result.task;
      return personal.commit(job, result);
    },
  };
  await stepResearchJob(repo, wrapped, "job", config, options);
  if (next) await stepResearchJob(repo, wrapped, "job", config, options);
  const merged = new Map();
  for (const c of commits)
    for (const item of c.items || []) merged.set(item.youtube_id, item);
  return { commits, merged, items: [...merged.values()] };
}
