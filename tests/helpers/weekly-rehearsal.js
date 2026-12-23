// Weekly rehearsal ("diễn tập lượt tuần"): runs the whole weekly job from the first step to
// the last, exactly as the server does, against a real Postgres (PGlite + this repository's
// SQL files) and a make-believe YouTube and AI at production size. It returns a report of
// what happened, so a change can be judged before it is merged and run for real.
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { pgSupabase } from "./pg-supabase.js";
import { createWorld } from "./youtube-world.js";
import { repository } from "../../server/repository.js";
import { personalRepository } from "../../server/personal-repository.js";
import { startResearchJob, stepResearchJob } from "../../server/jobs.js";
import { defaultCriteria } from "../../shared/personalization.js";

const USER = "00000000-0000-0000-0000-000000000001";
const SQL_FILES = [
  "001_content_videos.sql",
  "002_youtube_research.sql",
  "003_personal_research.sql",
  "004_search_missions.sql",
  "005_super_content_schema.sql",
  "008_trang_chu_youtube.sql",
  "009_phan_tich_video.sql",
];
// Sizes read from the real database on 13/12/2026 (read-only): 44 followed channels,
// 24 search phrases a week, 1,063 unknown channels found by search.
// Home: what a week of anh scrolling YouTube with the Chrome extension may send (estimate,
// 300 videos a day for two days; the real number is read after the first real week).
export const REAL_SIZE = { followed: 44, unknown: 1100, home: 600 };

export async function createStage({
  followed = REAL_SIZE.followed,
  unknown = REAL_SIZE.unknown,
  home = REAL_SIZE.home,
  criteria = defaultCriteria(),
} = {}) {
  const db = new PGlite();
  await db.exec(
    `create role authenticated;create role anon;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema public,auth to authenticated,anon,service_role;grant execute on function auth.uid() to authenticated,anon;`,
  );
  for (const file of SQL_FILES)
    await db.exec(
      readFileSync(new URL(`../../supabase/${file}`, import.meta.url), "utf8"),
    );
  const world = createWorld({ followed, unknown });
  await db.query("insert into auth.users values($1)", [USER]);
  // One followed address that YouTube does not know: it must be skipped, not stall the run.
  for (const url of [
    ...world.followedUrls,
    "https://www.youtube.com/@khongtontai",
  ])
    await db.query(
      "insert into super_content.content_research_channels(user_id,url,canonical_url) values($1,$2,$2)",
      [USER, url],
    );
  const sightings = world.homeFeed(home);
  for (let i = 0; i < sightings.length; i += 500)
    await db.query("select super_content.record_home_videos($1,$2)", [
      USER,
      JSON.stringify(sightings.slice(i, i + 500)),
    ]);
  const version = (
    await db.query(
      "insert into super_content.content_criteria_versions(user_id,revision,content) values($1,1,$2) returning id",
      [USER, JSON.stringify(criteria)],
    )
  ).rows[0].id;
  await db.query(
    "insert into super_content.content_criteria_profiles(user_id,version_id) values($1,$2)",
    [USER, version],
  );
  return { db, world, admin: pgSupabase(db), userId: USER };
}

// Moves everything already stored back in time, as if the previous run happened hours ago.
export async function passTime(stage, hours) {
  const shift = `interval '${Number(hours)} hours'`;
  await stage.db.exec(
    `update super_content.content_research_runs set started_at=started_at-${shift},completed_at=completed_at-${shift};
     update super_content.content_research_jobs set created_at=created_at-${shift},updated_at=updated_at-${shift};
     update super_content.content_research_videos set collected_at=collected_at-${shift};
     update super_content.content_research_snapshots set captured_at=captured_at-${shift};
     update super_content.content_home_inbox set first_seen=first_seen-${shift},last_seen=last_seen-${shift};`,
  );
}

const CONFIGS = {
  openai: { youtubeKey: "rehearsal", openaiKey: "rehearsal" },
  claude: {
    youtubeKey: "rehearsal",
    aiProvider: "claude",
    anthropicKey: "rehearsal",
  },
  none: { youtubeKey: "rehearsal" },
};

export async function runWeekly(
  stage,
  {
    provider = "openai",
    searchQuota = Infinity,
    aiDelay = 0,
    stepOptions = {},
    maxSteps = 600,
    latency = { requestMs: 0, rowMs: 0 },
  } = {},
) {
  const { db, world, admin, userId } = stage,
    repo = repository(admin, userId),
    personal = personalRepository(admin, userId),
    config = CONFIGS[provider];
  world.state.searches = 0;
  world.state.searchQuota = searchQuota;
  world.state.aiDelay = aiDelay;
  for (const key of Object.keys(world.calls)) delete world.calls[key];
  Object.assign(world.ai, {
    calls: 0,
    byName: {},
    running: 0,
    maxRunning: 0,
    maxTitles: 0,
  });
  admin.stats.requests = 0;
  admin.stats.rows = 0;
  admin.stats.maxBody = 0;
  Object.assign(admin.latency, latency);
  const started = performance.now(),
    steps = [];
  let job = await startResearchJob(repo, personal, { kind: "weekly" }),
    failure = null;
  const total = job.tasks.length;
  while (!["completed", "cancelled"].includes(job.status)) {
    if (steps.length >= maxSteps) {
      failure = `Chưa xong sau ${maxSteps} bước (đang ở bước ${job.cursor + 1}/${total}).`;
      break;
    }
    const type = job.tasks[job.cursor].type,
      at = performance.now(),
      rowsBefore = admin.stats.rows,
      requestsBefore = admin.stats.requests;
    try {
      job = await stepResearchJob(repo, personal, job.id, config, {
        fetcher: world.fetcher,
        ...stepOptions,
      });
    } catch (error) {
      failure = `Bước ${job.cursor + 1}/${total} (${type}) dừng: ${error.code || error.message}`;
      const row = (
        await db.query(
          "select error_message,lease_token from super_content.content_research_jobs where id=$1",
          [job.id],
        )
      ).rows[0];
      if (row?.error_message) failure += ` | ${row.error_message}`;
      // Real run 23/12/2026: the failed step kept its lease, so the next two tries met JOB_BUSY.
      if (row?.lease_token)
        failure += " | tiến trình vẫn bị khóa, lần chạy tiếp sẽ gặp JOB_BUSY";
      break;
    }
    steps.push({
      type,
      ms: performance.now() - at,
      rows: admin.stats.rows - rowsBefore,
      requests: admin.stats.requests - requestsBefore,
    });
  }
  const one = async (sql, params = []) => (await db.query(sql, params)).rows[0],
    many = async (sql, params = []) => (await db.query(sql, params)).rows,
    run = job.run_id;
  const picks = await many(
      `select youtube_id,data->>'title' as title,data->>'channel_id' as channel_id,(data->>'duration_seconds')::int as seconds,
         analysis->>'circle' as circle,analysis->>'source_kind' as source,(analysis->>'starred')::boolean as starred,(analysis->>'view_ratio')::float as ratio,
         analysis->'topic'->>'title' as topic,analysis->'evaluation_warnings' as warnings,analysis->'weekly_report' as report
       from super_content.content_research_videos where analysis->>'weekly_run'=$1 order by (analysis->>'score')::float desc`,
      [run],
    ),
    evaluated = new Set(
      (
        await many(
          "select youtube_id from super_content.content_research_evaluations where run_id=$1",
          [run],
        )
      ).map((r) => r.youtube_id),
    ),
    counts = await one(
      `select count(*)::int as rows,
         count(*) filter (where collected_at>now()-interval '26 hours')::int as fresh,
         count(distinct data->>'channel_id') filter (where last_run_id=$1 and sources::text like '%Đối chiếu:%' and sources::text not like '%Khám phá:%' and sources::text not like '%Kênh:%')::int as baseline_only_channels,
         count(*) filter (where analysis->>'suggest_channel'='true')::int as suggested
       from super_content.content_research_videos`,
      [run],
    ),
    // Channels the baselines step read in this run, as the step itself counted them.
    baselineTask = job.tasks.find((t) => t.type === "baselines") || {},
    baselineSearch = (baselineTask.done || []).length,
    baselineHome = (baselineTask.done_home || []).length,
    baselineChannels = baselineSearch + baselineHome,
    suggested = await many(
      "select data->>'title' as title from super_content.content_research_videos where analysis->>'suggest_channel'='true' and last_run_id=$1",
      [run],
    ),
    expected = world.followedInWindow(29),
    byType = {};
  for (const s of steps) {
    const t = (byType[s.type] ||= {
      steps: 0,
      ms: 0,
      slowest: 0,
      rows: 0,
      requests: 0,
    });
    t.steps++;
    t.ms += s.ms;
    t.slowest = Math.max(t.slowest, s.ms);
    // The most a single step of this kind read from the database.
    t.rows = Math.max(t.rows, s.rows);
    t.requests = Math.max(t.requests, s.requests);
  }
  return {
    provider,
    completed: job.status === "completed",
    failure,
    job: { id: job.id, run, status: job.status, cursor: job.cursor, total },
    steps: steps.length,
    seconds: (performance.now() - started) / 1000,
    byType,
    apiUnits: job.api_units,
    youtubeCalls: { ...world.calls },
    ai: { ...world.ai, byName: { ...world.ai.byName } },
    database: {
      ...counts,
      requests: admin.stats.requests,
      maxBody: admin.stats.maxBody,
    },
    baselineChannels,
    baselineSearch,
    baselineHome,
    evaluated: evaluated.size,
    followedExpected: expected.length,
    // Followed videos the run should have weighed but did not (the run's own count, when
    // this version of the server reports one; otherwise what it wrote back).
    followedMissing: Math.max(
      0,
      expected.length -
        (picks.find((p) => p.report)?.report?.followed_candidates ??
          expected.filter((id) => evaluated.has(id)).length),
    ),
    picks,
    suggested,
    warnings: [...new Set(picks.flatMap((p) => p.warnings || []))],
    runReport: picks.find((p) => p.report)?.report || null,
  };
}

const fmt = (n) => Math.round(n).toLocaleString("vi-VN");
// The report as a short Vietnamese table, for the terminal, the pull request and CI.
export function formatReport(title, r) {
  const long = r.picks.filter((p) => p.seconds > 180 && !p.starred),
    lines = [
      `### ${title}`,
      "",
      "| Hạng mục | Kết quả |",
      "| --- | --- |",
      `| Trạng thái | ${r.completed ? "Chạy xong" : "CHƯA XONG"}${r.failure ? `: ${r.failure}` : ""} |`,
      `| Số bước | ${r.steps} lần gọi cho ${r.job.total} bước, ${r.seconds.toFixed(1)} giây |`,
      `| Bước chậm nhất | ${Object.entries(r.byType)
        .map(([k, v]) => `${k} ${(v.slowest / 1000).toFixed(1)} giây`)
        .join(", ")} |`,
      `| Một bước đọc nhiều nhất | ${Object.entries(r.byType)
        .map(([k, v]) => `${k} ${fmt(v.rows)} dòng`)
        .join(", ")} |`,
      `| Đơn vị YouTube API | ${fmt(r.apiUnits)} (trần 2.500) |`,
      `| Lần tìm kiếm YouTube | ${fmt(r.youtubeCalls.search || 0)} (YouTube cho khoảng 100 lần mỗi ngày) |`,
      `| Kênh lạ được đo mức thường | ${r.baselineSearch ?? 0} từ tìm kiếm (trần 30), ${r.baselineHome ?? 0} từ trang chủ (trần 30) |`,
      `| Video từ tiện ích (trang chủ YouTube) | ${fmt(r.runReport?.home_seen ?? 0)} đọc được số liệu, ${fmt(r.runReport?.home_candidates ?? 0)} vào vòng chấm, ${r.runReport?.starred ?? 0} anh bấm sao |`,
      `| Dòng trong kho tạm | ${fmt(r.database.rows)} |`,
      `| Gói gửi lên Supabase lớn nhất | ${fmt(r.database.maxBody / 1000)} KB (diễn tập từ chối gói trên 1.000 KB; Supabase thật từ chối gói 4.500 KB ngày 23/12) |`,
      `| Video được chấm | ${fmt(r.evaluated)} |`,
      `| Video kênh theo dõi trong 30 ngày | ${fmt(r.followedExpected)}, bỏ sót ${fmt(r.followedMissing)} |`,
      `| Lần gọi AI | ${r.ai.calls} (${
        Object.entries(r.ai.byName)
          .map(([k, v]) => `${k} ${v}`)
          .join(", ") || "không gọi"
      }), cùng lúc nhiều nhất ${r.ai.maxRunning} |`,
      `| Đề xuất tuần | ${long.length} video dài, ${r.picks.filter((p) => p.seconds <= 180 && !p.starred).length} Shorts, ${r.picks.filter((p) => p.starred).length} video anh bấm sao; từ kênh theo dõi ${r.picks.filter((p) => p.source === "followed").length}, từ khám phá ${r.picks.filter((p) => p.source === "discovery").length}, từ trang chủ ${r.picks.filter((p) => p.source === "home").length} |`,
      `| Kênh gợi ý theo dõi | ${r.suggested.length} video |`,
      `| Cảnh báo | ${r.warnings.join(" / ") || "không có"} |`,
    ];
  return lines.join("\n");
}
