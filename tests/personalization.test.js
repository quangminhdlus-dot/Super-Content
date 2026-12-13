import { test } from "node:test";
import assert from "node:assert/strict";
import {
  importChannels,
  defaultCriteria,
  personalScore,
  pickWeekly,
} from "../shared/personalization.js";
import { evaluatePersonalAI } from "../server/personal-ai.js";
import { startResearchJob, stepResearchJob } from "../server/jobs.js";
const base = {
  eligible: false,
  view_ratio: null,
  growth_ratio: null,
  reasons: [],
  note: "Chưa đủ thống kê.",
};
const video = (title, id = "video000000") => ({
  youtube_id: id,
  title,
  description: "",
  channel_id: "UC" + "a".repeat(22),
  channel: "Example",
  category_id: "27",
  duration_seconds: 600,
  published_at: "2026-11-01T00:00:00Z",
  views: 1000,
  likes: null,
  comments: null,
  sources: ["Kênh: Example"],
});
test("100 channels imported with canonical duplicate detection, topic and disabled state retained", () => {
  const input =
    Array.from(
      { length: 100 },
      (_, i) => `https://www.youtube.com/@channel${i}`,
    ).join("\n") +
    "\nhttps://youtube.com/@CHANNEL1/videos\nhttps://evil.test/@x";
  const result = importChannels(input, [], "Khoa học");
  assert.equal(result.added.length, 100);
  assert.equal(result.duplicates.length, 1);
  assert.equal(result.invalid.length, 1);
  assert.ok(
    result.added.every((c) => c.enabled && c.topic_group === "Khoa học"),
  );
  assert.equal(importChannels(input, result.added).added.length, 0);
});
test("score answers three questions: outperformance, audience debate, and the core or adjacent circle", () => {
  const c = defaultCriteria();
  c.core = "how to stop overthinking, mental toughness";
  c.adjacent = "money mindset, rich vs poor";
  const core = video("How To Stop Overthinking Everything"),
    adjacent = video("The Money Mindset That Changed My Life"),
    other = video("Minecraft speedrun world record");
  const sc = personalScore(core, base, c),
    sa = personalScore(adjacent, base, c),
    so = personalScore(other, base, c);
  assert.equal(sc.circle, "core");
  assert.equal(sa.circle, "adjacent");
  assert.equal(so.circle, "unknown");
  assert.ok(sc.score > sa.score && sa.score > so.score);
  // Outperformance dominates: a 5x video beats an average one in the same circle.
  const hot = personalScore(core, { ...base, view_ratio: 5 }, c);
  assert.ok(hot.score > sc.score);
  assert.equal(hot.components.outlier, 1);
  // Debate counts comments whatever their tone: 4 per 1,000 views is the maximum.
  const talked = personalScore(
    { ...core, views: 10000, comments: 40 },
    base,
    c,
  );
  assert.equal(talked.comment_rate, 4);
  assert.equal(talked.components.debate, 1);
  assert.ok(talked.score > sc.score);
  // Versions saved before the change still work: the old topics box becomes the core circle.
  const legacy = { ...defaultCriteria(), topics: "mental toughness" };
  delete legacy.core;
  assert.equal(
    personalScore(video("Mental Toughness Secrets"), base, legacy).circle,
    "core",
  );
});
test("AI gets the criteria version and top comments, decides the circle and suggests Champion titles", async () => {
  const profile = { id: "version-one", content: defaultCriteria() };
  profile.content.core = "psychology of";
  const original = JSON.stringify(profile);
  const v = video("The Psychology Of People Who Spend Without Thinking");
  v.analysis = personalScore(v, base, profile.content);
  let payload;
  const warnings = await evaluatePersonalAI([v], profile, [], {
    key: "server-only",
    comments: async (id) => [
      { text: `comment on ${id}`, likes: 3, replies: 0 },
    ],
    fetcher: async (_url, req) => {
      payload = JSON.parse(req.body);
      return Response.json({
        output: [
          {
            content: [
              {
                type: "output_text",
                text: JSON.stringify({
                  circle: "adjacent",
                  debate:
                    "Người xem tranh luận tiêu tiền là do cảm xúc hay thói quen.",
                  title_frame: "The psychology of people who ___",
                  champion_titles: [
                    "Tâm lý học của người luôn bỏ cuộc giữa chừng",
                  ],
                  reason: "Khung tiêu đề tò mò, dễ chuyển chủ đề.",
                }),
              },
            ],
          },
        ],
      });
    },
  });
  const input = JSON.parse(payload.input);
  assert.deepEqual(warnings, []);
  assert.equal(input.criteria_version, profile.id);
  assert.equal(input.core_circle, "psychology of");
  assert.equal(input.top_comments[0].text, "comment on video000000");
  assert.equal(v.analysis.ranking_engine, "ai");
  assert.equal(v.analysis.circle, "adjacent");
  assert.equal(v.analysis.components.fit, 0.6);
  assert.equal(v.analysis.title_frame, "The psychology of people who ___");
  assert.deepEqual(v.analysis.champion_titles, [
    "Tâm lý học của người luôn bỏ cuộc giữa chừng",
  ]);
  assert.match(v.analysis.debate, /tranh luận/);
  assert.equal(JSON.stringify(profile), original);
});
test("weekly picks keep 70% for the core circle, need 1.5x for core and 3x for adjacent", () => {
  const mk = (id, circle, score, view_ratio) => ({
    youtube_id: id,
    analysis: { circle, score, view_ratio },
  });
  const list = [
    ...Array.from({ length: 12 }, (_, i) => mk(`c${i}`, "core", 50 - i, 2)),
    mk("c-flat", "core", 99, 0.6),
    mk("a-hot", "adjacent", 90, 6),
    mk("a-mild", "adjacent", 95, 1.5),
    mk("u-hot", "unknown", 80, 4),
    mk("out", "outside", 99, 9),
  ];
  const ids = pickWeekly(list, 10, 70).map((v) => v.youtube_id);
  assert.equal(ids.length, 10);
  assert.ok(ids.includes("a-hot") && ids.includes("u-hot"));
  assert.ok(!ids.includes("a-mild") && !ids.includes("out"));
  // Virality first: a core video below 1.5x its channel's usual views is not shown.
  assert.ok(!ids.includes("c-flat"));
  assert.equal(ids.filter((id) => id.startsWith("c")).length, 8);
});
test("100 channel jobs are persisted as resumable steps; cache-only research never calls YouTube", async () => {
  const channels = Array.from({ length: 100 }, (_, i) => ({
    id: `row${i}`,
    url: `https://youtube.com/@c${i}`,
    enabled: true,
    youtube_channel_id: "UC" + "a".repeat(22),
  }));
  let started;
  const settings = {
    channels: [],
    keywords: [],
    mode: "channels",
    published_after: "2026-10-01",
    published_before: "2026-11-08",
    result_limit: 10,
  };
  const repo = { settings: async () => settings, history: async () => [] };
  const personal = {
    channels: async () => channels,
    start: async (s, t) => {
      started = { settings: s, tasks: t };
      return started;
    },
  };
  await startResearchJob(repo, personal, { kind: "refresh" });
  assert.equal(started.tasks.length, 101);
  assert.equal(started.tasks[0].type, "channel");
  const job = {
    id: "job",
    status: "running",
    criteria_version: null,
    settings: { ...settings, query: "" },
    tasks: [{ type: "evaluate" }],
    cursor: 0,
    api_units: 0,
  };
  let committed;
  Object.assign(personal, {
    claim: async () => job,
    cache: async () => [
      {
        data: video("Khoa học"),
        sources: ["Kênh: Example"],
        collected_at: "2026-11-08T00:00:00Z",
      },
    ],
    memories: async () => [],
    profile: async () => null,
    commit: async (_job, result) => {
      committed = result;
      return { ...job, status: "completed" };
    },
  });
  const result = await stepResearchJob(
    repo,
    personal,
    "job",
    {},
    {
      now: Date.parse("2026-11-08T01:00:00Z"),
      fetcher: async () => {
        throw new Error("Network must not be used");
      },
    },
  );
  assert.equal(result.status, "completed");
  assert.equal(committed.items.length, 1);
  assert.equal(committed.items[0].cache_evaluation, true);
  assert.equal(committed.items[0].analysis.ranking_engine, "rules");
});
test("each channel request reads at most one playlist page and resumes from the persisted page token after restart", async () => {
  const row = {
    id: "channel-row",
    url: "https://youtube.com/@example",
    enabled: true,
    last_video_at: null,
  };
  let job = {
    id: "job",
    status: "running",
    api_units: 0,
    cursor: 0,
    tasks: [
      {
        type: "channel",
        row_id: row.id,
        pages: 0,
        page_token: null,
        watermark: null,
      },
      { type: "evaluate" },
    ],
  };
  const requests = [];
  const personal = {
    claim: async () => JSON.parse(JSON.stringify(job)),
    channel: async () => row,
    channels: async () => [row],
    commit: async (_job, result) => {
      if (result.channel)
        Object.assign(row, {
          youtube_channel_id: result.channel.id,
          uploads: result.channel.uploads,
          title: result.channel.title,
        });
      job.api_units += result.units || 0;
      if (result.done === false) job.tasks[0] = result.task;
      else job.cursor++;
      return job;
    },
  };
  const fetcher = async (input) => {
    const u = new URL(input);
    requests.push(u);
    const endpoint = u.pathname.split("/").pop();
    if (endpoint === "channels")
      return Response.json({
        items: [
          {
            id: "UC" + "a".repeat(22),
            snippet: { title: "Example" },
            contentDetails: { relatedPlaylists: { uploads: "UU-example" } },
          },
        ],
      });
    if (endpoint === "playlistItems")
      return Response.json({
        items: [{ contentDetails: { videoId: "video000000" } }],
        ...(u.searchParams.get("pageToken")
          ? {}
          : { nextPageToken: "checkpoint-page-two" }),
      });
    return Response.json({
      items: [
        {
          id: "video000000",
          snippet: {
            title: "Test",
            description: "",
            channelId: "UC" + "a".repeat(22),
            channelTitle: "Example",
            categoryId: "27",
            publishedAt: "2026-11-08T00:00:00Z",
          },
          statistics: { viewCount: "100" },
          contentDetails: { duration: "PT10M" },
        },
      ],
    });
  };
  await stepResearchJob(
    {},
    personal,
    "job",
    { youtubeKey: "server-key" },
    { fetcher },
  );
  assert.equal(job.cursor, 0);
  assert.equal(job.tasks[0].page_token, "checkpoint-page-two");
  assert.equal(
    requests.filter((u) => u.pathname.endsWith("playlistItems")).length,
    1,
  );
  job = JSON.parse(JSON.stringify(job));
  await stepResearchJob(
    {},
    personal,
    "job",
    { youtubeKey: "server-key" },
    { fetcher },
  );
  assert.equal(job.cursor, 1);
  assert.equal(
    requests.filter((u) => u.pathname.endsWith("channels")).length,
    1,
  );
  assert.equal(
    requests
      .filter((u) => u.pathname.endsWith("playlistItems"))[1]
      .searchParams.get("pageToken"),
    "checkpoint-page-two",
  );
  job.cursor = 0;
  job.tasks[0] = {
    type: "channel",
    row_id: row.id,
    pages: 0,
    page_token: null,
    watermark: "2026-11-08T00:00:00+00:00",
  };
  await stepResearchJob(
    {},
    personal,
    "job",
    { youtubeKey: "server-key" },
    { fetcher },
  );
  assert.equal(
    job.cursor,
    1,
    "An equal PostgreSQL +00:00 watermark stops paging even though YouTube uses Z",
  );
});
