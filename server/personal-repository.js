import { ResearchError } from "./validation.js";
import { isDeepStrictEqual } from "node:util";
const check = ({ data, error }) => {
  if (error)
    throw new ResearchError(
      "PERSONAL_DATABASE",
      "Chưa đọc/ghi được nền tảng cá nhân hóa. Kiểm tra migration 003.",
      503,
    );
  return data;
};
// Most rows of the running job one weekly step reads (about 1.4 KB each; Render's free
// server has 512 MB and a tenth of a CPU, and reading is the slow part of a step).
export const CACHE_MAX = 20000;
// Rows of other runs of the same day add peers and earlier search results; the newest
// few are enough. Real run 13/12/2026: reading 18,168 rows took most of a step.
export const CACHE_OTHER_MAX = 2000;
// The most one commit sends to Supabase (see commit).
export const COMMIT_MAX_BYTES = 350000;
function splitBySize(items, max) {
  const parts = [[]];
  let size = 0;
  for (const item of items) {
    const bytes = Buffer.byteLength(JSON.stringify(item));
    if (size + bytes > max && parts[parts.length - 1].length) {
      parts.push([]);
      size = 0;
    }
    parts[parts.length - 1].push(item);
    size += bytes;
  }
  return parts;
}
const single = (value) => (Array.isArray(value) ? value[0] : value);
export function personalRepository(admin, userId) {
  const query = (table) => admin.from(table).select("*").eq("user_id", userId);
  return {
    async ensureSearchReady() {
      const { data, error } = await admin.rpc("content_search_capabilities");
      if (error || data !== 4)
        throw new ResearchError(
          "SEARCH_SCHEMA",
          "Tìm kiếm AI chưa sẵn sàng: cần phê duyệt và cài migration 004.",
          503,
        );
    },
    async channels() {
      return check(
        await query("content_research_channels")
          .order("canonical_url")
          .limit(500),
      );
    },
    async channel(id) {
      return check(
        await query("content_research_channels").eq("id", id).maybeSingle(),
      );
    },
    async channelVideoIds(channelId) {
      return check(
        await query("content_research_videos")
          .eq("data->>channel_id", channelId)
          .order("data->>published_at", { ascending: false })
          .order("youtube_id")
          .limit(150),
      ).map((row) => row.youtube_id);
    },
    // Videos the Chrome extension saw on anh's YouTube pages (supabase/008). Starred and
    // often re-recommended first. Before 008 is applied the weekly run simply has none.
    async homeInbox(since, limit = 1000) {
      const { data, error } = await query("content_home_inbox")
        .gte("last_seen", new Date(since).toISOString())
        .order("starred", { ascending: false })
        .order("seen_days", { ascending: false })
        .order("last_seen", { ascending: false })
        .limit(limit);
      if (error) {
        console.warn(JSON.stringify({ event: "home_inbox_unavailable" }));
        return [];
      }
      return data || [];
    },
    // Videos anh marked "Không đáng làm" in the extension (supabase/009): the weekly run
    // leaves them out. Before 009 is applied there are none.
    async skippedVideos() {
      const { data, error } = await admin
        .from("content_home_inbox")
        .select("youtube_id")
        .eq("user_id", userId)
        .eq("verdict", "skip")
        .limit(5000);
      if (error) return [];
      return (data || []).map((r) => r.youtube_id);
    },
    async profile(id = undefined) {
      if (id === null) return null;
      if (id === undefined) {
        const p = check(await query("content_criteria_profiles").maybeSingle());
        id = p?.version_id;
      }
      return id
        ? check(await query("content_criteria_versions").eq("id", id).single())
        : null;
    },
    async memories() {
      return check(
        await query("content_preference_memories")
          .eq("confirmed", true)
          .order("updated_at", { ascending: false })
          .limit(500),
      );
    },
    // With "since": the weekly run's working set. Rows written by this run always come first
    // and whole, then other fresh rows (another run of the same day) fill what room is left.
    // History, 13/12/2026: "newest 2,000 rows", then "newest 10,000 rows", each pushed the
    // followed channels out once a run read more than that. Never cut by recency alone, and
    // never cut silently: "truncated" tells the caller that rows of this run were left out.
    async cache(since = null, runId = null) {
      const read = async (filter, cap) => {
        const rows = [];
        for (let offset = 0; offset < cap; offset += 1000) {
          const data = check(
            await filter(query("content_research_videos"))
              .order("collected_at", { ascending: false })
              .order("youtube_id")
              .range(offset, Math.min(offset + 999, cap - 1)),
          );
          rows.push(...data);
          if (data.length < 1000) break;
        }
        return rows;
      };
      if (!since) return read((q) => q, 2000);
      const from = new Date(since).toISOString(),
        mine = runId
          ? await read((q) => q.eq("last_run_id", runId), CACHE_MAX)
          : [],
        rest = await read(
          (q) =>
            runId
              ? q.gte("collected_at", from).neq("last_run_id", runId)
              : q.gte("collected_at", from),
          CACHE_OTHER_MAX + 1,
        ),
        room = CACHE_OTHER_MAX,
        rows = [...mine, ...rest.slice(0, room)];
      // Rows of other runs are capped by design; only an overflow of this run's own rows
      // means the run could not see everything it collected.
      rows.truncated = mine.length >= CACHE_MAX;
      return rows;
    },
    // The shortlist of the AI step, by id (200 ids per request keeps the address short).
    async videosByIds(ids) {
      const rows = [];
      for (let i = 0; i < ids.length; i += 200)
        rows.push(
          ...check(
            await query("content_research_videos").in(
              "youtube_id",
              ids.slice(i, i + 200),
            ),
          ),
        );
      return rows;
    },
    async start(settings, tasks) {
      const result = await admin.rpc("start_content_research_job", {
        p_user_id: userId,
        p_settings: settings,
        p_tasks: tasks,
      });
      if (
        /SCAN_(RUNNING|COOLDOWN|DAILY_LIMIT)/.test(result.error?.message || "")
      )
        throw new ResearchError(
          "SCAN_LIMIT",
          "Đang quét, chưa hết 60 giây chờ hoặc đã đạt 10 lần/24 giờ.",
          429,
        );
      const job = single(check(result));
      if (
        settings.mission &&
        (!isDeepStrictEqual(job.settings?.mission, settings.mission) ||
          job.settings.kind !== settings.kind)
      )
        throw new ResearchError(
          "JOB_ACTIVE",
          "Đang có tiến trình khác. Hoàn tất, tiếp tục hoặc hủy tiến trình đó trước khi đổi nhiệm vụ.",
          409,
        );
      return job;
    },
    async reserveAI(id, phase) {
      const result = await admin.rpc("reserve_content_search_ai", {
        p_user_id: userId,
        p_job_id: id,
        p_phase: phase,
      });
      if (result.error)
        throw new ResearchError(
          "AI_BUDGET",
          "AI đã đạt giới hạn thử lại/24 giờ hoặc chưa cài migration 004.",
          429,
        );
      return result.data;
    },
    async claim(id) {
      const { data, error } = await admin.rpc("claim_content_research_step", {
        p_user_id: userId,
        p_job_id: id,
      });
      if (error) {
        if (error.message.includes("JOB_BUSY"))
          throw new ResearchError(
            "JOB_BUSY",
            "Một thiết bị khác đang xử lý lô này. Chờ hai phút rồi tiếp tục.",
            409,
          );
        throw new ResearchError(
          "JOB_ACCESS",
          "Không truy cập được tiến trình hoặc chưa cài migration 003.",
          403,
        );
      }
      return single(data);
    },
    async commit(
      job,
      {
        items = [],
        task = null,
        done = true,
        units = 0,
        channel = null,
        error = null,
      } = {},
    ) {
      const send = (part, last) =>
        admin.rpc("commit_content_research_step", {
          p_user_id: userId,
          p_job_id: job.id,
          p_token: job.lease_token,
          p_items: part,
          // Parts before the last leave the step where it is and only save their items.
          p_task: last ? task : job.tasks[job.cursor],
          p_done: last ? done : false,
          p_units: last ? units : 0,
          p_channel: last ? channel : null,
          p_error: error,
        });
      // A scoring step only changes the assessment: the database reads youtube_id, analysis
      // and proposed of each item and nothing else (supabase/003). Whole rows made the weekly
      // scoring commit 4.5 MB on 23/12/2026; Supabase took 14.6 seconds and refused it.
      const scoring = !error && job.tasks?.[job.cursor]?.type === "evaluate";
      if (scoring)
        items = items.map(({ youtube_id, analysis, proposed }) => ({
          youtube_id,
          analysis,
          proposed,
        }));
      // Even slim, 1,500 scored videos are about 2.7 MB: send them in parts under
      // COMMIT_MAX_BYTES. Each part releases the lease, so the next part claims it again
      // (and the caller's job keeps the newest lease, for its own error report).
      const parts = scoring ? splitBySize(items, COMMIT_MAX_BYTES) : [items];
      for (let i = 0; i < parts.length - 1; i++) {
        check(await send(parts[i], false));
        job.lease_token = (await this.claim(job.id)).lease_token;
      }
      return single(check(await send(parts[parts.length - 1], true)));
    },
  };
}
