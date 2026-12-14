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
// Most rows one weekly step keeps in memory (about 1.4 KB each; the small server has 512 MB).
export const CACHE_MAX = 25000;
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
    // never cut silently: "truncated" tells the caller that some fresh rows were left out.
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
          Math.max(0, CACHE_MAX - mine.length) + 1,
        ),
        room = Math.max(0, CACHE_MAX - mine.length),
        rows = [...mine, ...rest.slice(0, room)];
      rows.truncated = rest.length > room;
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
      return single(
        check(
          await admin.rpc("commit_content_research_step", {
            p_user_id: userId,
            p_job_id: job.id,
            p_token: job.lease_token,
            p_items: items,
            p_task: task,
            p_done: done,
            p_units: units,
            p_channel: channel,
            p_error: error,
          }),
        ),
      );
    },
  };
}
