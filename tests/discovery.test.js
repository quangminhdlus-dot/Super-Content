import { evaluateTwoSteps } from "./helpers/two-steps.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  discoveryQueries,
  looksEnglish,
  defaultCriteria,
} from "../shared/personalization.js";
import { scoreVideo } from "../server/scoring.js";
import { stepResearchJob } from "../server/jobs.js";
import { askJSON, aiFrom, usageCost } from "../server/llm.js";
import { triageCircles } from "../server/personal-ai.js";
import { personalScore } from "../shared/personalization.js";

const NOW = Date.parse("2026-12-13T00:00:00Z");
const DAY = 86400000;
const clip = (id, channel, ageDays, views, seconds = 900, extra = {}) => ({
  youtube_id: id,
  title: `Video ${id}`,
  description: "",
  channel_id: channel,
  channel: channel,
  category_id: "22",
  duration_seconds: seconds,
  published_at: new Date(NOW - ageDays * DAY).toISOString(),
  views,
  likes: null,
  comments: null,
  sources: [`Kênh: ${channel}`],
  collected_at: new Date(NOW - 3600000).toISOString(),
  ...extra,
});

test("a weekly-posting channel is still measured: older uploads stand in when same-age peers are missing", () => {
  // One long video a week: only one other upload is 5-20 days old, so the old method gave no ratio.
  const pool = [
    clip("new", "c", 10, 120000),
    ...Array.from({ length: 8 }, (_, i) =>
      clip(`old${i}`, "c", 20 + i * 7, 20000),
    ),
  ];
  const r = scoreVideo(pool[0], pool, [], [], NOW);
  assert.equal(r.peer_method, "older-uploads");
  assert.equal(r.format, "long");
  assert.equal(Math.round(r.view_ratio), 6);
});

test("Shorts and long videos are never compared with each other", () => {
  const pool = [
    clip("long", "c", 10, 50000),
    ...Array.from({ length: 10 }, (_, i) =>
      clip(`s${i}`, "c", 9 + i, 500000, 45),
    ),
  ];
  const r = scoreVideo(pool[0], pool, [], [], NOW);
  assert.equal(r.view_ratio, null);
  const short = scoreVideo(pool[1], pool, [], [], NOW);
  assert.equal(short.format, "short");
  assert.ok(short.view_ratio > 0.5 && short.view_ratio < 2);
});

test("discovery phrases come from both circles, about 70/30, and rotate week by week", () => {
  const c = defaultCriteria();
  const week0 = discoveryQueries(c, [], 0),
    week1 = discoveryQueries(c, [], 1);
  assert.equal(week0.length, 24);
  assert.notDeepEqual(week0, week1);
  const adjacent = new Set(c.adjacent.split(/\n|,/).map((p) => p.trim()));
  assert.equal(week0.filter((q) => adjacent.has(q)).length, 7);
  // A phrase ending in a filler word ("psychology of") is not a search people type.
  assert.ok(!discoveryQueries(c, [], 3, 200).includes("psychology of"));
});

test("discovery keeps English videos only", () => {
  assert.equal(
    looksEnglish({ title: "Why you feel lost", language: null }),
    true,
  );
  assert.equal(
    looksEnglish({ title: "Why you feel lost", language: "hi" }),
    false,
  );
  assert.equal(looksEnglish({ title: "मन को कैसे शांत करें" }), false);
  assert.equal(looksEnglish({ title: "Anything", language: "en-US" }), true);
});

const job = (tasks, extra = {}) => ({
  id: "job",
  run_id: "run",
  created_at: new Date(NOW - 3600000).toISOString(),
  status: "running",
  criteria_version: null,
  settings: {
    channels: [],
    keywords: [],
    mode: "channels",
    published_after: "2026-11-13",
    published_before: "2026-12-13",
    discovery_after: "2026-11-29",
    discovery: ["mental toughness"],
    result_limit: 12,
    query: "",
    kind: "weekly",
    ...extra,
  },
  tasks,
  cursor: 0,
  api_units: 0,
});

test("discovery search asks YouTube for the most viewed long videos of two weeks, in English, 1 unit each", async () => {
  const calls = [];
  let committed;
  await stepResearchJob(
    {},
    {
      claim: async () => job([{ type: "discover", query: "mental toughness" }]),
      commit: async (_j, r) => (committed = r),
    },
    "job",
    { youtubeKey: "test" },
    {
      now: NOW,
      fetcher: async (url) => {
        const u = new URL(url);
        calls.push(u);
        if (u.pathname.endsWith("/search"))
          return Response.json({
            items: [
              { id: { videoId: `v-${u.searchParams.get("videoDuration")}` } },
            ],
          });
        return Response.json({ items: [] });
      },
    },
  );
  const searches = calls.filter((u) => u.pathname.endsWith("/search"));
  assert.deepEqual(
    searches.map((u) => u.searchParams.get("videoDuration")),
    ["medium", "long"],
  );
  for (const u of searches) {
    assert.equal(u.searchParams.get("order"), "viewCount");
    assert.equal(u.searchParams.get("relevanceLanguage"), "en");
    assert.equal(u.searchParams.get("publishedAfter"), "2026-11-29T00:00:00Z");
  }
  assert.equal(committed.units, 3);
});

test("unknown channels found by discovery get their recent uploads read once, followed channels never", async () => {
  const cache = [
    {
      data: clip("d1", "UCnew", 5, 300000),
      sources: ["Khám phá: mental toughness"],
      collected_at: new Date(NOW - 600000).toISOString(),
    },
    {
      data: clip("d2", "UCfollowed", 5, 300000),
      sources: ["Khám phá: mental toughness"],
      collected_at: new Date(NOW - 600000).toISOString(),
    },
    {
      data: clip("d3", "UChindi", 5, 300000, 900, { language: "hi" }),
      sources: ["Khám phá: mental toughness"],
      collected_at: new Date(NOW - 600000).toISOString(),
    },
    {
      data: clip("d4", "UCshort", 5, 300000, 40),
      sources: ["Khám phá: mental toughness"],
      collected_at: new Date(NOW - 600000).toISOString(),
    },
  ];
  const asked = [];
  let committed;
  await stepResearchJob(
    {},
    {
      claim: async () => job([{ type: "baselines", done: [] }]),
      cache: async () => cache,
      channels: async () => [
        { youtube_channel_id: "UCfollowed", enabled: true },
      ],
      commit: async (_j, r) => (committed = r),
    },
    "job",
    { youtubeKey: "test" },
    {
      now: NOW,
      fetcher: async (url) => {
        const u = new URL(url);
        asked.push(u);
        if (u.pathname.endsWith("/channels"))
          return Response.json({
            items: [
              {
                id: "UCnew",
                snippet: { title: "New" },
                contentDetails: { relatedPlaylists: { uploads: "UUnew" } },
                statistics: { subscriberCount: "18000" },
              },
            ],
          });
        if (u.pathname.endsWith("/playlistItems"))
          return Response.json({
            items: [{ contentDetails: { videoId: "b1" } }],
          });
        return Response.json({
          items: [
            {
              id: "b1",
              snippet: {
                title: "Older",
                channelId: "UCnew",
                channelTitle: "New",
                publishedAt: "2026-10-01T00:00:00Z",
              },
              contentDetails: { duration: "PT12M" },
              statistics: { viewCount: "9000" },
            },
          ],
        });
      },
    },
  );
  const channelCall = asked.find((u) => u.pathname.endsWith("/channels"));
  assert.equal(channelCall.searchParams.get("id"), "UCnew");
  assert.equal(committed.items.length, 1);
  assert.equal(committed.items[0].channel_subscribers, 18000);
  assert.deepEqual(committed.items[0].sources, ["Đối chiếu: New"]);
  assert.equal(committed.done, true);
});

test("weekly picks: long videos and up to 3 Shorts ranked apart; a discovered outlier channel is suggested", async () => {
  const fresh = new Date(NOW - 3600000).toISOString();
  const row = (v, sources) => ({
    data: { ...v, sources },
    sources,
    collected_at: fresh,
  });
  const cache = [
    // A followed channel: 6 Shorts that beat their own Shorts, plus enough Shorts history.
    ...Array.from({ length: 6 }, (_, i) =>
      row(
        clip(`fs${i}`, "UCf", 3 + i, 90000, 40, {
          title: `How to stop overthinking ${i}`,
        }),
        ["Kênh: F"],
      ),
    ),
    ...Array.from({ length: 8 }, (_, i) =>
      row(clip(`fsold${i}`, "UCf", 40 + i * 5, 10000, 40), ["Kênh: F"]),
    ),
    // A channel nobody follows yet, found by discovery: one video far above its usual level.
    row(
      clip("star", "UCnew", 6, 400000, 900, {
        title: "How to be mentally strong when life breaks you",
      }),
      ["Khám phá: mental toughness"],
    ),
    ...Array.from({ length: 8 }, (_, i) =>
      row(
        clip(`base${i}`, "UCnew", 20 + i * 6, 20000, 900, {
          channel_subscribers: 18000,
        }),
        ["Đối chiếu: New"],
      ),
    ),
  ];
  let cacheSince;
  const committed = await evaluateTwoSteps(
    { history: async () => [] },
    {
      claim: async () => job([{ type: "evaluate" }]),
      cache: async (since) => {
        cacheSince = since;
        return cache;
      },
      memories: async () => [],
      profile: async () => null,
      channels: async () => [{ enabled: true, youtube_channel_id: "UCf" }],
      commit: async () => job([{ type: "evaluate" }]),
    },
    { youtubeKey: "test" },
    { now: NOW, fetcher: async () => Response.json({ items: [] }) },
  );
  const shown = committed.items.filter((i) => i.proposed);
  assert.equal(shown.filter((i) => i.duration_seconds <= 180).length, 3);
  const star = committed.items.find((i) => i.youtube_id === "star");
  assert.equal(star.proposed, true);
  assert.equal(star.analysis.source_kind, "discovery");
  assert.equal(star.analysis.channel_subscribers, 18000);
  assert.equal(star.analysis.suggest_channel, true);
  const short = shown.find((i) => i.duration_seconds <= 180);
  assert.equal(short.analysis.topic.format, "short");
  // A weekly run reads only rows refreshed in the last 26 hours, with no 2,000-row cut
  // that could push the followed channels out (bug of 13/12/2026).
  assert.equal(NOW - cacheSince, 26 * 3600000);
  // Base uploads are for comparison only, never candidates.
  assert.ok(!committed.items.some((i) => i.youtube_id.startsWith("base")));
});

test("with Claude, the strong model writes the answer through structured output, and cost is counted", async () => {
  let body, url;
  const ai = aiFrom(
    { aiProvider: "claude", anthropicKey: "server-only" },
    {
      fetcher: async (u, init) => {
        url = String(u);
        body = JSON.parse(init.body);
        return Response.json({
          id: "msg_1",
          type: "message",
          role: "assistant",
          model: "claude-opus-5-5",
          stop_reason: "end_turn",
          content: [
            { type: "thinking", thinking: "", signature: "x" },
            { type: "text", text: '{"ok":true}' },
          ],
          usage: { input_tokens: 2000, output_tokens: 1000 },
        });
      },
    },
  );
  const answer = await askJSON(ai, {
    system: "s",
    input: "i",
    name: "n",
    schema: {
      type: "object",
      properties: { ok: { type: "boolean" } },
      required: ["ok"],
      additionalProperties: false,
    },
  });
  assert.deepEqual(answer, { ok: true });
  assert.match(url, /api\.anthropic\.com\/v1\/messages/);
  assert.equal(body.model, "claude-opus-5-5");
  assert.equal(body.output_config.format.type, "json_schema");
  assert.equal(body.thinking, undefined);
  assert.equal(usageCost(ai.usage), 0.028);
});

test("the fast Claude model sorts titles into circles in one call per hundred titles", async () => {
  const videos = Array.from({ length: 3 }, (_, i) => {
    const v = clip(`t${i}`, "c", 5, 1000);
    v.analysis = personalScore(
      v,
      { view_ratio: 2, growth_ratio: null, note: "" },
      defaultCriteria(),
    );
    return v;
  });
  let model,
    calls = 0;
  const ai = aiFrom(
    { aiProvider: "claude", anthropicKey: "k" },
    {
      fetcher: async (_u, init) => {
        calls++;
        model = JSON.parse(init.body).model;
        return Response.json({
          id: "m",
          type: "message",
          role: "assistant",
          model,
          stop_reason: "end_turn",
          content: [
            {
              type: "text",
              text: JSON.stringify({
                items: [
                  { id: "t0", circle: "core" },
                  { id: "t1", circle: "outside" },
                  { id: "t2", circle: "adjacent" },
                ],
              }),
            },
          ],
          usage: { input_tokens: 10, output_tokens: 10 },
        });
      },
    },
  );
  const warnings = await triageCircles(
    videos,
    { content: defaultCriteria() },
    ai,
  );
  assert.deepEqual(warnings, []);
  assert.equal(calls, 1);
  assert.equal(model, "claude-haiku-5-5");
  assert.deepEqual(
    videos.map((v) => v.analysis.circle),
    ["core", "outside", "adjacent"],
  );
  // Without any AI key the word-matching circle stays and no call is made.
  assert.deepEqual(await triageCircles(videos, {}, aiFrom({})), []);
});

test("titles and descriptions are cleaned so the database never rejects a batch (half emoji, NUL)", async () => {
  const { cleanText } = await import("../server/youtube.js");
  assert.equal(cleanText("ab😀cd", 3), "ab");
  assert.equal(cleanText("x\u0000y\ud83d"), "xy");
  assert.equal(cleanText("ok 😀"), "ok 😀");
  assert.doesNotThrow(() =>
    JSON.parse(JSON.stringify(cleanText("😀".repeat(800), 1500))),
  );
});

test("when YouTube's daily searches run out, the week goes on instead of stopping", async () => {
  let committed;
  await stepResearchJob(
    {},
    {
      claim: async () => job([{ type: "discover", query: "time management" }]),
      commit: async (_j, r) => (committed = r),
    },
    "job",
    { youtubeKey: "test" },
    {
      now: NOW,
      fetcher: async () =>
        Response.json(
          { error: { errors: [{ reason: "searchQuotaExceeded" }] } },
          { status: 403 },
        ),
    },
  );
  assert.equal(committed.error, undefined);
  assert.deepEqual(committed.items ?? [], []);
});

test("unknown channels are read at most 30 per run, even after earlier ones become measured", async () => {
  const fresh = new Date(NOW - 600000).toISOString();
  const cache = Array.from({ length: 5 }, (_, i) => ({
    data: clip(`n${i}`, `UCnew${i}`, 5, 100000 + i),
    sources: ["Khám phá: mental toughness"],
    collected_at: fresh,
  }));
  let calls = 0,
    committed;
  await stepResearchJob(
    {},
    {
      claim: async () =>
        job([
          {
            type: "baselines",
            done: Array.from({ length: 30 }, (_, i) => `UCread${i}`),
          },
        ]),
      cache: async () => cache,
      channels: async () => [],
      commit: async (_j, r) => (committed = r),
    },
    "job",
    { youtubeKey: "test" },
    {
      now: NOW,
      fetcher: async () => {
        calls++;
        return Response.json({ items: [] });
      },
    },
  );
  assert.equal(calls, 0);
  assert.equal(committed.items, undefined);
});
