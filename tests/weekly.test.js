import { evaluateTwoSteps } from "./helpers/two-steps.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  defaultCriteria,
  validateCriteria,
  exclusionTerms,
  excludedBy,
  PILLARS,
} from "../shared/personalization.js";
import { startResearchJob, stepResearchJob } from "../server/jobs.js";
import { weeklyTick, secretMatches } from "../server/weekly.js";
import { groupTopics } from "../server/weekly-topics.js";
import { createResearchServer } from "../server/index.js";

const channelId = "UC" + "a".repeat(22);
const video = (title, id) => ({
  youtube_id: id,
  title,
  description: "",
  channel_id: channelId,
  channel: "Example",
  category_id: "27",
  duration_seconds: 600,
  published_at: "2026-11-01T00:00:00Z",
  views: 1000,
  likes: null,
  comments: null,
});

test("default criteria carry the five pillars 25/25/20/20/10 and an editable exclusion list", () => {
  const c = defaultCriteria();
  assert.deepEqual(
    PILLARS.map((p) => c.pillars[p.id]),
    [25, 25, 20, 20, 10],
  );
  const saved = validateCriteria({ ...c, exclude: "crypto" });
  assert.equal(saved.exclude, "crypto");
  assert.deepEqual(
    validateCriteria({ ...c, exclude: undefined }).exclude,
    c.exclude,
  );
  assert.throws(() => validateCriteria({ ...c, pillars: { tu_tin: 500 } }));
});

test("exclusion matches whole words only, skips headings, and covers Hindi script", () => {
  const terms = exclusionTerms("# Tôn giáo\nprayer\nlucky\nभगवान");
  assert.deepEqual(terms, ["prayer", "lucky", "भगवान"]);
  assert.equal(
    excludedBy({ title: "Morning Prayer for Success" }, terms),
    "prayer",
  );
  assert.equal(
    excludedBy({ title: "Unlucky streak? Build discipline" }, terms),
    null,
  );
  assert.equal(excludedBy({ title: "भगवान पर भरोसा" }, terms), "भगवान");
  assert.equal(
    excludedBy({ title: "x", description: "", tags: ["LUCKY charm"] }, terms),
    "lucky",
  );
});

test("weekly job reads every followed channel for the last 30 days, then discovers by search phrases", async () => {
  let started;
  const channels = [
    { id: "a", url: "https://youtube.com/@a", enabled: true },
    { id: "b", url: "https://youtube.com/@b", enabled: false },
    { id: "c", url: "https://youtube.com/@c", enabled: true },
  ];
  const repo = {
    settings: async () => ({
      channels: [],
      keywords: ["mental toughness"],
      mode: "channels",
      published_after: "2020-01-01",
      published_before: "2020-02-01",
      result_limit: 3,
    }),
  };
  const personal = {
    channels: async () => channels,
    start: async (settings, tasks) => (started = { settings, tasks }),
  };
  await startResearchJob(repo, personal, { kind: "weekly" });
  assert.equal(started.settings.kind, "weekly");
  assert.equal(started.settings.mode, "channels");
  assert.equal(started.settings.result_limit, 12);
  // Saved keywords come first, then rotating phrases of the circles (24 searches a week).
  assert.equal(started.settings.discovery[0], "mental toughness");
  assert.equal(started.settings.discovery.length, 24);
  const types = started.tasks.map((t) => t.type);
  assert.deepEqual(types.slice(0, 2), ["channel", "channel"]);
  assert.equal(types.filter((t) => t === "discover").length, 24);
  // Unknown channels are judged by subscribers read with the search: no baselines step.
  assert.deepEqual(types.slice(-1), ["evaluate"]);
  assert.ok(!types.includes("baselines"));
  assert.equal(
    (Date.parse(started.settings.published_before) -
      Date.parse(started.settings.discovery_after)) /
      86400000,
    14,
  );
  const days =
    (Date.parse(started.settings.published_before) -
      Date.parse(started.settings.published_after)) /
    86400000;
  assert.equal(days, 30);
  await startResearchJob(repo, personal, {
    kind: "refresh",
    channel_ids: ["c"],
  });
  assert.deepEqual(
    started.tasks.filter((t) => t.type === "channel").map((t) => t.row_id),
    ["c"],
  );
});

test("a channel handle that YouTube cannot find is recorded and skipped, not a stalled job", async () => {
  const row = { id: "row", url: "https://youtube.com/@wrong", enabled: true };
  const job = {
    id: "job",
    status: "running",
    api_units: 0,
    cursor: 0,
    tasks: [{ type: "channel", row_id: "row", pages: 0, page_token: null }],
  };
  let committed;
  const personal = {
    claim: async () => job,
    channel: async () => row,
    commit: async (_job, result) => {
      committed = result;
      return { ...job, status: "completed" };
    },
  };
  const result = await stepResearchJob(
    {},
    personal,
    "job",
    { youtubeKey: "k" },
    {
      fetcher: async () => Response.json({ items: [] }),
    },
  );
  assert.equal(result.status, "completed");
  assert.equal(committed.error, undefined);
  assert.deepEqual(committed.channel, {
    row_id: "row",
    id: null,
    title: "",
    uploads: null,
  });
});

test("weekly evaluation drops excluded noise by code before AI, then tags picks with a topic and run", async () => {
  const settings = {
    channels: [],
    keywords: [],
    mode: "channels",
    published_after: "2026-10-01",
    published_before: "2026-11-08",
    result_limit: 12,
    query: "",
    kind: "weekly",
  };
  const job = {
    id: "job",
    run_id: "run-1",
    created_at: "2026-11-08T11:00:00Z",
    status: "running",
    criteria_version: null,
    settings,
    tasks: [{ type: "evaluate" }],
    cursor: 0,
    api_units: 0,
  };
  let committed;
  const cache = [
    video("How to build mental toughness", "keep0000001"),
    video("Powerful Morning Affirmations", "drop0000001"),
  ].map((data) => ({
    data,
    sources: ["Kênh: Example"],
    collected_at: "2026-11-08T00:00:00Z",
  }));
  const personal = {
    claim: async () => job,
    cache: async () => cache,
    memories: async () => [],
    // The exclusion list is empty by default since 13/12/2026; anh can still add terms.
    profile: async () => ({
      id: "v1",
      content: { ...defaultCriteria(), exclude: "# Noise\naffirmations" },
    }),
    channels: async () => [{ enabled: true, youtube_channel_id: channelId }],
    commit: async () => ({ ...job, status: "completed" }),
  };
  committed = await evaluateTwoSteps(
    { history: async () => [] },
    personal,
    {},
    {
      now: Date.parse("2026-11-08T12:00:00Z"),
      fetcher: async () => {
        throw new Error("Network must not be used without a key");
      },
    },
  );
  const byId = Object.fromEntries(
    committed.items.map((i) => [i.youtube_id, i]),
  );
  assert.equal(byId.drop0000001.proposed, false);
  assert.equal(byId.drop0000001.analysis.excluded, "affirmations");
  assert.equal(byId.keep0000001.proposed, true);
  assert.equal(byId.keep0000001.analysis.weekly_run, "run-1");
  assert.equal(
    byId.keep0000001.analysis.topic.title,
    "How to build mental toughness",
  );
});

test("topic grouping uses one AI call and keeps every video in exactly one topic", async () => {
  let calls = 0;
  const videos = [
    { ...video("A", "a0000000001"), analysis: {} },
    { ...video("B", "b0000000001"), analysis: {} },
    { ...video("C", "c0000000001"), analysis: {} },
  ];
  const { topics, warning } = await groupTopics(
    videos,
    {},
    {
      key: "test",
      fetcher: async () => {
        calls++;
        return Response.json({
          output: [
            {
              content: [
                {
                  type: "output_text",
                  text: JSON.stringify({
                    topics: [
                      {
                        title: "Kỷ luật buổi sáng",
                        why: "Nhiều kênh cùng làm.",
                        pillar: "Hành động",
                        video_ids: ["a0000000001", "b0000000001", "zzz"],
                      },
                    ],
                  }),
                },
              ],
            },
          ],
        });
      },
    },
  );
  assert.equal(calls, 1);
  assert.equal(warning, null);
  assert.equal(topics.get("a0000000001").title, "Kỷ luật buổi sáng");
  assert.equal(topics.get("b0000000001").id, "t1");
  assert.equal(topics.get("c0000000001").title, "C");
});

test("weekly tick starts once, advances until done, skips a recent run and replaces a stale manual job", async () => {
  const log = [];
  const base = {
    users: ["u"],
    cancelJob: async (u, id) => log.push(`cancel ${id}`),
    start: async () => {
      log.push("start");
      return { id: "w", status: "pending", cursor: 0, tasks: [1, 2] };
    },
    step: async (_u, id) => {
      log.push(`step ${id}`);
      return { id, status: "completed", cursor: 2, tasks: [1, 2] };
    },
    now: Date.parse("2026-12-13T11:00:00Z"),
  };
  let r = await weeklyTick({ ...base, jobsOf: async () => [] });
  assert.equal(r.done, true);
  assert.deepEqual(log, ["start", "step w"]);
  log.length = 0;
  r = await weeklyTick({
    ...base,
    jobsOf: async () => [
      {
        id: "old",
        status: "completed",
        settings: { kind: "weekly" },
        created_at: "2026-12-12T11:00:00Z",
      },
    ],
  });
  assert.equal(r.results[0].skipped, true);
  assert.deepEqual(log, []);
  r = await weeklyTick({
    ...base,
    jobsOf: async () => [
      {
        id: "manual",
        status: "paused",
        settings: { kind: "research" },
        updated_at: "2026-12-12T11:00:00Z",
      },
    ],
  });
  assert.deepEqual(log, ["cancel manual", "start", "step w"]);
  log.length = 0;
  r = await weeklyTick({
    ...base,
    jobsOf: async () => [
      {
        id: "manual",
        status: "running",
        settings: { kind: "research" },
        updated_at: "2026-12-13T10:59:00Z",
      },
    ],
  });
  assert.equal(r.done, false);
  assert.equal(r.results[0].state, "busy");
  assert.deepEqual(log, []);
});

test("weekly endpoint needs the server secret and never accepts a user token", async () => {
  let runs = 0;
  const server = createResearchServer({
    authenticate: async () => ({ id: "user" }),
    weekly: {
      secret: "s3cret-value",
      run: async ({ force }) => {
        runs++;
        return { done: true, force };
      },
    },
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}/api/research/weekly`;
  try {
    assert.equal(
      (
        await fetch(url, {
          method: "POST",
          headers: { Authorization: "Bearer x" },
        })
      ).status,
      401,
    );
    assert.equal(
      (
        await fetch(url, {
          method: "POST",
          headers: { "x-cron-secret": "wrong" },
        })
      ).status,
      401,
    );
    const ok = await fetch(url, {
      method: "POST",
      headers: { "x-cron-secret": "s3cret-value" },
      body: JSON.stringify({ force: true }),
    });
    assert.deepEqual(await ok.json(), { done: true, force: true });
    assert.equal(runs, 1);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
  assert.equal(secretMatches("a", ""), false);
  assert.equal(secretMatches("", "a"), false);
  const unset = createResearchServer({ authenticate: async () => ({}) });
  await new Promise((resolve) => unset.listen(0, "127.0.0.1", resolve));
  try {
    const r = await fetch(
      `http://127.0.0.1:${unset.address().port}/api/research/weekly`,
      { method: "POST", headers: { "x-cron-secret": "x" } },
    );
    assert.equal(r.status, 503);
  } finally {
    await new Promise((resolve) => unset.close(resolve));
  }
});

test("weekly AI reads only the videos that can be shown (at most 15), never the whole cache", async () => {
  const job = {
    id: "job",
    run_id: "run-2",
    created_at: "2026-11-08T11:00:00Z",
    status: "running",
    criteria_version: null,
    settings: {
      channels: [],
      keywords: [],
      mode: "channels",
      published_after: "2026-10-01",
      published_before: "2026-11-08",
      result_limit: 12,
      query: "",
      kind: "weekly",
    },
    tasks: [{ type: "evaluate" }],
    cursor: 0,
    api_units: 0,
  };
  const cache = Array.from({ length: 40 }, (_, i) =>
    video(`How to stop overthinking ${i}`, `vid${String(i).padStart(8, "0")}`),
  ).map((data) => ({
    data,
    sources: ["Kênh: Example"],
    collected_at: "2026-11-08T00:00:00Z",
  }));
  let aiCalls = 0;
  await evaluateTwoSteps(
    { history: async () => [] },
    {
      claim: async () => job,
      cache: async () => cache,
      memories: async () => [],
      profile: async () => null,
      channels: async () => [{ enabled: true, youtube_channel_id: channelId }],
      commit: async () => ({ ...job, status: "completed" }),
    },
    { openaiKey: "server-only", youtubeKey: "test" },
    {
      now: Date.parse("2026-11-08T12:00:00Z"),
      fetcher: async (url) => {
        if (String(url).includes("googleapis"))
          return Response.json({ items: [] });
        aiCalls++;
        return Response.json({ output: [] });
      },
    },
  );
  // One call sorts all 40 titles into circles, then 15 detailed readings out of 40 cached
  // videos. All 40 sit at their channel's usual level (1x), so none is shown and no
  // topic-grouping call follows.
  assert.equal(aiCalls, 16);
});
