// Lượt nghiên cứu tuần chạy trên GitHub Actions (từ 13/12/2026), nói chuyện thẳng với
// Supabase, không qua máy chủ Render. Không bị giới hạn một phút mỗi lần gọi, và nhật ký
// đọc được trên GitHub. Khóa bí mật chỉ đến từ secret của kho, không bao giờ in ra.
//   node scripts/weekly-run.mjs            (bỏ qua nếu tuần này đã chạy)
//   FORCE=true node scripts/weekly-run.mjs (chạy lại dù tuần này đã chạy)
import { readFileSync, appendFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { weeklyRunner } from "../server/weekly-runner.js";

const env = process.env,
  publicUrl = (readFileSync(
    new URL("../.env.production", import.meta.url),
    "utf8",
  ).match(/^VITE_SUPABASE_URL=(.+)$/m) || [])[1],
  url = env.SUPABASE_URL || publicUrl,
  missing = [
    ["SUPABASE_SERVICE_ROLE_KEY", env.SUPABASE_SERVICE_ROLE_KEY],
    ["YOUTUBE_API_KEY", env.YOUTUBE_API_KEY],
    [
      "OPENAI_API_KEY hoặc ANTHROPIC_API_KEY",
      env.OPENAI_API_KEY || env.ANTHROPIC_API_KEY,
    ],
  ]
    .filter(([, value]) => !value)
    .map(([name]) => name);
if (!url || missing.length) {
  console.error(
    `::error::Thiếu khóa trong secret của kho: ${missing.join(", ") || "SUPABASE_URL"}.`,
  );
  process.exit(1);
}
const admin = createClient(url, env.SUPABASE_SERVICE_ROLE_KEY, {
  db: { schema: "super_content" },
  auth: { persistSession: false, autoRefreshToken: false },
  global: {
    fetch: (input, init = {}) =>
      fetch(input, { ...init, signal: AbortSignal.timeout(60000) }),
  },
});
const config = {
  youtubeKey: env.YOUTUBE_API_KEY,
  openaiKey: env.OPENAI_API_KEY,
  openaiModel: env.OPENAI_MODEL || undefined,
  anthropicKey: env.ANTHROPIC_API_KEY,
  aiProvider: env.AI_PROVIDER === "claude" ? "claude" : "openai",
};
// No one-minute limit here: each step may take 5 minutes, AI 4 of them.
const run = weeklyRunner(admin, config, {
    stepOptions: { stepMs: 300000, aiBudgetMs: 240000 },
  }),
  started = Date.now(),
  limit = started + 35 * 60000;
let force = env.FORCE === "true",
  result;
for (let pass = 1; Date.now() < limit; pass++) {
  try {
    result = await run({
      force,
      deadline: Math.min(limit, Date.now() + 300000),
    });
  } catch (error) {
    console.error(
      `::error::Lần ${pass} dừng: ${error.code || "LỖI"} ${error.message || ""}`,
    );
    // A step that failed is paused and resumes on the next pass; stop after three in a row.
    if (pass >= 3 && !result) process.exit(1);
    await new Promise((done) => setTimeout(done, 10000));
    continue;
  }
  force = false;
  for (const r of result.results)
    console.log(
      `Lần ${pass}: ${r.state}, bước ${r.cursor ?? "?"}/${r.total ?? "?"}, ${r.api_units ?? 0} đơn vị YouTube, ${Math.round((Date.now() - started) / 1000)} giây`,
    );
  if (result.done) break;
}
if (!result?.done) {
  console.error("::error::Lượt tuần chưa xong sau 35 phút.");
  process.exit(1);
}
// The run's own report, so its health can be read from the log without opening the app.
for (const r of result.results) {
  const { data } = await admin
    .from("content_research_jobs")
    .select("run_id")
    .eq("id", r.job)
    .maybeSingle();
  if (!data?.run_id) continue;
  const { data: rows } = await admin
    .from("content_research_videos")
    .select("analysis")
    .eq("analysis->>weekly_run", data.run_id)
    .limit(20);
  const report = rows?.find((x) => x.analysis?.weekly_report)?.analysis
      ?.weekly_report,
    warnings = [
      ...new Set(
        (rows || []).flatMap((x) => x.analysis?.evaluation_warnings || []),
      ),
    ];
  const text = [
    `### Lượt tuần ${r.skipped ? "(tuần này đã chạy, bỏ qua)" : "đã chạy xong"}`,
    "",
    "```json",
    JSON.stringify(report || null, null, 2),
    "```",
    "",
    `Cảnh báo: ${warnings.join(" / ") || "không có"}`,
  ].join("\n");
  console.log(text);
  if (env.GITHUB_STEP_SUMMARY)
    appendFileSync(env.GITHUB_STEP_SUMMARY, text + "\n");
  if (
    !r.skipped &&
    (report?.ai_calls === 0 || warnings.some((w) => /^AI_/.test(w)))
  )
    console.log(
      "::warning::AI chưa chạy trọn trong lượt này; xem cảnh báo ở trên.",
    );
}
