// Diễn tập lượt tuần. Each test runs the whole weekly job, first step to last, on a real
// Postgres with this repository's SQL and a make-believe YouTube and AI at production size.
// Why it exists (13/12/2026): five fixes in a row (PR 33 to 37) each passed small unit tests
// and then failed at the next step of the real run, because nothing ran the whole week at
// real size before merging. Every real failure becomes a rule here, so it cannot come back.
import { test } from "node:test";
import assert from "node:assert/strict";
import { appendFileSync } from "node:fs";
import {
  createStage,
  runWeekly,
  passTime,
  formatReport,
  REAL_SIZE,
} from "./helpers/weekly-rehearsal.js";
import { circleOfTitle } from "./helpers/youtube-world.js";
import { CACHE_MAX } from "../server/personal-repository.js";
import { weeklyRunner } from "../server/weekly-runner.js";
import { pgSupabase, REAL_BODY_LIMIT } from "./helpers/pg-supabase.js";

const quiet = (t) => {
  t.mock.method(console, "info", () => {});
  t.mock.method(console, "warn", () => {});
};
const publish = (title, report) => {
  const text = formatReport(title, report);
  // On GitHub the table appears on the run's summary page; locally it is printed.
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + "\n\n");
  else console.log(text);
};
// The rules a healthy weekly run keeps, whatever the size of the week.
function assertHealthy(r, { followed, ai = true, shorts = true } = {}) {
  const where = `${r.provider}, ${followed} kênh`;
  // PR 33 (database refused half an emoji), PR 35 (searches ran out), PR 36 (endless step).
  assert.equal(r.failure, null, `${where}: lượt tuần phải chạy xong`);
  assert.equal(r.completed, true);
  // Each followed channel needs at most 3 pages; unknown channels at most 4 steps; videos
  // from the Chrome extension at most 4 steps.
  assert.ok(
    r.steps <= r.job.total + followed * 2 + 8,
    `${where}: ${r.steps} lần gọi là quá nhiều cho ${r.job.total} bước`,
  );
  // Budgets: half of the 2,500 units a run may use, and YouTube's daily searches.
  assert.ok(r.apiUnits <= 1250, `${where}: ${r.apiUnits} đơn vị API`);
  assert.ok((r.youtubeCalls.search || 0) <= 60);
  // PR 36: unknown channels are measured at most 30 per run from search, and at most 30
  // from anh's own YouTube pages (Chrome extension).
  assert.ok(
    r.baselineSearch <= 30 && r.baselineHome <= 30,
    `${where}: đo ${r.baselineSearch} + ${r.baselineHome} kênh lạ`,
  );
  // PR 34 and the 10,000-row cap after it: every followed video of the month is weighed.
  assert.equal(
    r.followedMissing,
    0,
    `${where}: bỏ sót video của kênh theo dõi`,
  );
  // The page gets a full week: 12 long videos and Shorts apart.
  // Videos anh starred come on top of the week (at most 5) and never as noise.
  const own = r.picks.filter((p) => !p.starred),
    long = own.filter((p) => p.seconds > 180);
  assert.equal(long.length, 12, `${where}: số video dài được đề xuất`);
  assert.ok(own.length - long.length <= 3);
  assert.ok(r.picks.length - own.length <= 5);
  if (shorts) assert.ok(own.length > long.length, `${where}: thiếu Shorts`);
  // The extension's videos reach the run: numbers read, weighed like any other source.
  assert.ok(r.runReport.home_seen > 0, `${where}: không có video từ tiện ích`);
  assert.ok(r.runReport.home_candidates > 0);
  // PR 34: followed channels are on the page; the search tier still feeds the run
  // (its videos are weighed and new channels are suggested).
  assert.ok(
    r.picks.filter((p) => p.source === "followed" && p.seconds > 180).length >=
      6,
    `${where}: kênh theo dõi phải chiếm ít nhất nửa 12 video dài`,
  );
  assert.ok(r.runReport.discovery_candidates > 0);
  assert.ok(r.suggested.length > 0, `${where}: không có kênh gợi ý`);
  if (ai) {
    // PR 37: search noise (kids songs, films, games) never reaches the page or the
    // suggested channels, with either AI provider.
    for (const p of [...r.picks, ...r.suggested])
      assert.notEqual(
        circleOfTitle(p.title),
        "outside",
        `${where}: rác lọt lên trang: ${p.title}`,
      );
    assert.ok(
      r.picks.every((p) => p.topic),
      `${where}: thiếu chủ đề`,
    );
    // AI stays affordable and inside one server step: few calls, few at a time.
    // About 6 circle sorts, one detailed reading per video (15 first, then up to 4 extra
    // rounds when about half are put outside) and one topic grouping: at most about 50.
    assert.ok(r.ai.calls <= 50, `${where}: ${r.ai.calls} lần gọi AI`);
    assert.ok(r.ai.maxRunning <= 15);
    assert.ok(r.ai.maxTitles <= 100);
    assert.deepEqual(r.warnings, [], `${where}: không được có cảnh báo`);
  }
  // The heaviest step leaves room inside the server's 85 seconds (pure computing here).
  assert.ok(r.byType.evaluate.slowest < 20000);
  // Every call stays under what the real Supabase takes (23/12/2026: 4.5 MB refused).
  assert.ok(r.database.maxBody <= REAL_BODY_LIMIT);
  // The run explains itself in numbers.
  assert.equal(r.runReport.pool_truncated, false);
  assert.equal(r.runReport.searches_planned, 24);
}

test("diễn tập, quy mô thật: hai lượt tuần trong một ngày đều chạy xong và đủ kênh theo dõi", async (t) => {
  quiet(t);
  const stage = await createStage(REAL_SIZE);
  const first = await runWeekly(stage, { provider: "openai" });
  publish("Diễn tập lượt 1: quy mô thật, OpenAI", first);
  assertHealthy(first, REAL_SIZE);
  assert.equal(first.runReport.searches_with_results, 24);
  // The same day again, with YouTube's daily searches nearly used up (13/12/2026).
  await passTime(stage, 1);
  const second = await runWeekly(stage, {
    provider: "openai",
    searchQuota: 20,
  });
  publish("Diễn tập lượt 2: chạy lại sau 1 giờ, sắp hết lượt tìm kiếm", second);
  assertHealthy(second, REAL_SIZE);
  // Videos found by the first run are still fresh, so discovery is not lost.
  assert.equal(second.runReport.searches_with_results, 24);
});

test("diễn tập, lớn hơn thật 50% với Claude: lượt tuần vẫn chạy xong khi anh theo dõi thêm kênh", async (t) => {
  quiet(t);
  const size = { followed: 66, unknown: 1600 },
    stage = await createStage(size),
    report = await runWeekly(stage, { provider: "claude" });
  publish("Diễn tập: 66 kênh theo dõi, Claude", report);
  assertHealthy(report, size);
  // More candidates than one database call accepts (2,000): the batch stays bounded.
  assert.ok(report.runReport.candidates > 2000);
  assert.ok(report.evaluated <= 1500);
});

test("diễn tập: kho tạm đầy video của lượt khác trong ngày không đẩy kênh theo dõi ra ngoài", async (t) => {
  quiet(t);
  const stage = await createStage(REAL_SIZE);
  // The state of 13/12/2026: a faulty run had read 330 unknown channels, leaving far more
  // fresh rows than one step can hold. They belong to another run and are newer.
  await stage.db.exec(`
    insert into super_content.content_research_runs(id,user_id,status,started_at,completed_at)
      values('00000000-0000-0000-0000-00000000aaaa','${stage.userId}','succeeded',now()-interval '3 hours',now()-interval '2 hours');
    insert into super_content.content_research_videos(user_id,youtube_id,data,sources,collected_at,last_run_id)
      select '${stage.userId}','Z'||lpad(g::text,10,'0'),
        jsonb_build_object('youtube_id','Z'||lpad(g::text,10,'0'),'title','Video cũ '||g,'description','','channel_id','UCZ'||(g%400),'channel','Kênh cũ','published_at',now()-interval '40 days','duration_seconds',600,'views',1000,'likes',10,'comments',1,'language','en'),
        '["Đối chiếu: Kênh cũ"]'::jsonb, now()+interval '1 hour','00000000-0000-0000-0000-00000000aaaa'
      from generate_series(1,${CACHE_MAX + 2000}) g;`);
  const report = await runWeekly(stage, { provider: "openai" });
  publish("Diễn tập: kho tạm quá đầy", report);
  assert.equal(report.failure, null);
  assert.equal(report.followedMissing, 0);
  assert.equal(
    report.picks.filter((p) => p.seconds > 180 && !p.starred).length,
    12,
  );
  // The other run's rows are read only up to a small, fixed number.
  assert.equal(report.runReport.pool_truncated, false);
  assert.ok(
    report.byType.evaluate.rows < 20000,
    `một bước chấm đọc ${report.byType.evaluate.rows} dòng`,
  );
});

test("diễn tập: video anh bấm Không đáng làm trong tiện ích không lên trang tuần sau", async (t) => {
  quiet(t);
  const size = { followed: 12, unknown: 150, home: 120 };
  const stage = await createStage(size);
  const first = await runWeekly(stage, { provider: "openai" });
  assert.equal(first.failure, null);
  const skipped = first.picks.slice(0, 3).map((p) => p.youtube_id);
  assert.equal(skipped.length, 3);
  for (const id of skipped)
    await stage.db.query(
      `insert into super_content.content_home_inbox(user_id,youtube_id,surfaces,seen_count,seen_days,verdict)
         values($1,$2,'{analyze}',0,0,'skip')
       on conflict (user_id,youtube_id) do update set verdict='skip'`,
      [stage.userId, id],
    );
  await passTime(stage, 1);
  const second = await runWeekly(stage, { provider: "openai" });
  assert.equal(second.failure, null);
  const shown = new Set(second.picks.map((p) => p.youtube_id));
  for (const id of skipped)
    assert.equal(shown.has(id), false, `${id} vẫn lên trang`);
  assert.ok(
    second.picks.length >= 10,
    "những chỗ trống được video khác lấp vào",
  );
});

test("diễn tập: AI chậm hoặc không có khóa AI thì lượt tuần vẫn kết thúc, kèm cảnh báo rõ", async (t) => {
  quiet(t);
  const size = { followed: 8, unknown: 150 };
  // Every AI answer takes longer than the AI time of the step.
  const slow = await runWeekly(await createStage(size), {
    provider: "openai",
    aiDelay: 400,
    stepOptions: { aiBudgetMs: 300 },
  });
  assert.equal(slow.failure, null);
  assert.equal(slow.completed, true);
  assert.ok(slow.picks.length > 0);
  assert.match(slow.warnings.join(" "), /AI_TRIAGE_FAILED/);
  assert.match(slow.warnings.join(" "), /AI_PERSONAL_FAILED/);
  const none = await runWeekly(await createStage(size), { provider: "none" });
  assert.equal(none.failure, null);
  assert.equal(none.ai.calls, 0);
  assert.ok(none.picks.length > 0);
  assert.match(none.warnings.join(" "), /AI chưa cấu hình/);
});

test("diễn tập: máy chủ đọc kho chậm như Render thật thì AI vẫn có đủ thời gian của nó", async (t) => {
  quiet(t);
  // Real run 13/12/2026 on 04b1ce8: reading the cache took most of the step, so the AI
  // time (counted from the start of the step) was gone before the first call: 0 AI calls,
  // noise on the page. Here every request and row costs time, and the AI time is short.
  const stage = await createStage({ followed: 12, unknown: 300 });
  // Rows of an earlier run of the same day, still fresh.
  await stage.db.exec(`
    insert into super_content.content_research_runs(id,user_id,status,started_at,completed_at)
      values('00000000-0000-0000-0000-00000000bbbb','${stage.userId}','succeeded',now()-interval '3 hours',now()-interval '2 hours');
    insert into super_content.content_research_videos(user_id,youtube_id,data,sources,collected_at,last_run_id)
      select '${stage.userId}','Y'||lpad(g::text,10,'0'),
        jsonb_build_object('youtube_id','Y'||lpad(g::text,10,'0'),'title','Video cũ '||g,'description','','channel_id','UCY'||(g%300),'channel','Kênh cũ','published_at',now()-interval '40 days','duration_seconds',600,'views',1000,'likes',10,'comments',1,'language','en'),
        '["Đối chiếu: Kênh cũ"]'::jsonb, now()-interval '2 hours','00000000-0000-0000-0000-00000000bbbb'
      from generate_series(1,6000) g;`);
  const report = await runWeekly(stage, {
    provider: "openai",
    // Reading the pool takes about 5 seconds; the AI has 4 seconds of its own.
    latency: { requestMs: 20, rowMs: 0.5 },
    stepOptions: { aiBudgetMs: 4000 },
  });
  publish("Diễn tập: đọc kho chậm như máy chủ thật", report);
  assert.equal(report.failure, null);
  assert.ok(report.ai.calls > 0, "AI phải được gọi");
  assert.deepEqual(
    report.warnings.filter((w) => /^AI_/.test(w)),
    [],
    "AI không được hết giờ vì phần đọc kho",
  );
  for (const p of [...report.picks, ...report.suggested])
    assert.notEqual(
      circleOfTitle(p.title),
      "outside",
      `rác lọt lên trang: ${p.title}`,
    );
  // One step never reads the whole day's cache: the other run's rows are mostly left alone.
  assert.ok(
    report.byType.evaluate.rows < 10000,
    `một bước chấm đọc ${report.byType.evaluate.rows} dòng`,
  );
});

test("diễn tập: đường chạy của GitHub Actions (weeklyRunner) đi trọn lượt tuần trong một lần gọi", async (t) => {
  quiet(t);
  const stage = await createStage({ followed: 12, unknown: 300 }),
    run = weeklyRunner(
      stage.admin,
      { youtubeKey: "rehearsal", openaiKey: "rehearsal" },
      { stepOptions: { fetcher: stage.world.fetcher } },
    );
  const first = await run({ force: true, deadline: Date.now() + 120000 });
  assert.equal(first.done, true);
  assert.equal(first.results[0].state, "done");
  // The same week again without "force" is skipped, so a repeated schedule costs nothing.
  const again = await run({ deadline: Date.now() + 120000 });
  assert.equal(again.results[0].skipped, true);
  const picks = (
    await stage.db.query(
      "select count(*)::int n from super_content.content_research_videos where analysis->>'weekly_run' is not null",
    )
  ).rows[0].n;
  assert.ok(picks >= 12);
});

test("diễn tập: Supabase từ chối một lần ghi thì bước dừng có lý do và nhả khóa, lần sau chạy tiếp được", async (t) => {
  quiet(t);
  // Real run 23/12/2026: the scoring commit was refused, the step never released its lease,
  // and the next two tries met JOB_BUSY. Here every call over 20 KB is refused.
  const stage = await createStage({ followed: 12, unknown: 300 });
  const strict = {
    ...stage,
    admin: pgSupabase(stage.db, "super_content", undefined, {
      maxBodyBytes: 20000,
    }),
  };
  const r = await runWeekly(strict, { provider: "openai" });
  assert.equal(r.completed, false);
  assert.match(r.failure, /PERSONAL_DATABASE/);
  assert.doesNotMatch(r.failure, /bị khóa/);
  const job = (
    await stage.db.query(
      "select status,lease_token from super_content.content_research_jobs where id=$1",
      [r.job.id],
    )
  ).rows[0];
  assert.equal(job.status, "paused");
  assert.equal(job.lease_token, null);
});
