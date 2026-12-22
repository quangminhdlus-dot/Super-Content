import { test } from "node:test";
import assert from "node:assert/strict";
import {
  fold,
  matches,
  dailySpark,
  dayIndex,
  remixTitle,
  FRAMES,
  SPARKS,
  PILLARS,
} from "../src/creative.js";
import {
  isoWeek,
  weekRange,
  greeting,
  snippet,
  speakingTime,
  researchMeta,
  nextAction,
  weekFramesOf,
  homeHTML,
  homeBriefHTML,
  topicCards,
  remixWeekHTML,
  weeklyStale,
  continueItem,
} from "../src/home.js";
import { rankItems } from "../src/palette.js";

const day = (y, m, d, h = 12) => new Date(y, m - 1, d, h);
const video = (id, stage, extra = {}) => ({
  id,
  stage,
  title: `Video ${id}`,
  notes: "",
  script: "",
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
  ...extra,
});

test("Vietnamese search works without diacritics, so typing on any keyboard finds the idea", () => {
  assert.equal(fold("Kỷ Luật Đúng Giờ"), "ky luat dung gio");
  assert.ok(matches("Vì sao người kỷ luật không cần động lực", "ky luat"));
  assert.ok(matches("Vì sao người kỷ luật không cần động lực", "dong luc ky"));
  assert.ok(!matches("Giữ lời hứa với chính mình", "ky luat"));
  assert.ok(matches("bất kỳ", ""));
});

test("daily spark is stable within a day, changes with the shuffle offset and covers every pillar", () => {
  const a = dailySpark(day(2026, 12, 22, 7));
  const b = dailySpark(day(2026, 12, 22, 23));
  assert.deepEqual(a, b);
  assert.notEqual(dailySpark(day(2026, 12, 22), 1).index, a.index);
  assert.ok(a.index >= 0 && a.index < SPARKS.length);
  assert.ok(dailySpark(day(2026, 12, 22), -1).index >= 0);
  assert.equal(dayIndex(day(2027, 1, 1)), 1);
  assert.deepEqual(
    [...new Set(SPARKS.map((s) => s.pillar))].sort(),
    [...PILLARS].sort(),
  );
});

test("title remix fills every frame with real Vietnamese words and starts with a capital letter", () => {
  for (let i = 0; i < FRAMES.length; i++) {
    const r = (i + 0.5) / FRAMES.length;
    const { frame, title } = remixTitle(() => r);
    assert.equal(frame, FRAMES[i].source);
    assert.ok(!/undefined|\$\{/.test(title), title);
    assert.equal(title.charAt(0), title.charAt(0).toLocaleUpperCase("vi"));
  }
  const edge = remixTitle(() => 0.999999);
  assert.equal(edge.frame, FRAMES.at(-1).source);
});

test("weekly issue number and date range follow ISO weeks, including the 53-week year 2026", () => {
  assert.equal(isoWeek(day(2026, 12, 22)), 52);
  assert.equal(isoWeek(day(2027, 1, 1)), 53);
  assert.equal(isoWeek(day(2027, 1, 4)), 1);
  assert.equal(weekRange(day(2026, 12, 22)), "21–27/12");
  assert.equal(weekRange(day(2026, 12, 30)), "28/12–3/1");
  assert.equal(weekRange(day(2026, 12, 27)), "21–27/12");
});

test("greeting follows the local hour", () => {
  assert.equal(greeting(day(2026, 12, 22, 6)), "Chào buổi sáng");
  assert.equal(greeting(day(2026, 12, 22, 12)), "Chào buổi trưa");
  assert.equal(greeting(day(2026, 12, 22, 15)), "Chào buổi chiều");
  assert.equal(greeting(day(2026, 12, 22, 22)), "Chào buổi tối");
  assert.equal(greeting(day(2026, 12, 22, 2)), "Chào buổi tối");
});

test("row snippets hide machine lines and markdown, and cut at a word boundary", () => {
  const notes =
    "Nguồn: Kênh Better Ideas · 4,2× mức thường\nVòng: Vòng lõi\nKhán giả **tranh luận** kỷ luật đến từ thói quen hay từ ý chí.";
  assert.equal(
    snippet(notes),
    "Khán giả tranh luận kỷ luật đến từ thói quen hay từ ý chí.",
  );
  const cut = snippet("một hai ba bốn năm sáu bảy tám", 12);
  assert.equal(cut, "một hai ba…");
  assert.equal(snippet(""), "");
});

test("speaking time and research source are read the way the editor shows them", () => {
  assert.equal(speakingTime(0), "");
  assert.equal(speakingTime(100), "dưới 1 phút nói");
  assert.equal(speakingTime(480), "khoảng 3 phút nói");
  assert.deepEqual(
    researchMeta({
      notes: "Nguồn: Kênh Better Ideas · 4,2× mức thường\nVòng: Vòng lõi",
    }),
    {
      source: "Better Ideas",
      ratio: "4,2",
    },
  );
  assert.equal(researchMeta({ notes: "Ghi chú tay" }), null);
});

test("next action follows document 06 order: pick weekly topics, then finish scripts, then ideas", () => {
  const now = Date.parse("2026-12-22T08:00:00Z");
  const topics = [{ topic: { title: "Kỷ luật" }, videos: [] }];
  assert.equal(
    nextAction({ videos: [], topics, now }).attrs,
    'data-go="research"',
  );

  const pickedThisWeek = video("r1", "ideas", {
    notes: "Nguồn: Kênh A · 3× mức thường",
    source_url: "https://www.youtube.com/watch?v=abc",
    created_at: "2026-12-21T00:00:00Z",
  });
  const scripts = [
    video("s1", "script", { updated_at: "2026-12-10T00:00:00Z" }),
    video("s2", "filming", { updated_at: "2026-12-20T00:00:00Z" }),
  ];
  const withScripts = nextAction({
    videos: [pickedThisWeek, ...scripts],
    topics,
    now,
  });
  assert.equal(withScripts.attrs, 'data-open="s2" data-stage="script"');
  assert.match(withScripts.text, /Có 2 kịch bản/);

  const ideasOnly = nextAction({ videos: [video("i1", "ideas")], now });
  assert.equal(ideasOnly.attrs, 'data-go="ideas"');
  assert.equal(
    nextAction({
      videos: [video("d1", "ideas", { deleted_at: "2026-12-02T00:00:00Z" })],
      now,
    }).label,
    "",
  );
});

test("week frames are listed once each even when several topics share a frame", () => {
  const group = (frame, channel) => ({
    topic: { title: frame },
    videos: [{ data: { channel }, analysis: { title_frame: frame } }],
  });
  const frames = weekFramesOf([
    group("Why ___ is more important than motivation", "A"),
    group("why ___ is more important than motivation ", "B"),
    group("The real reason you ___", "C"),
    { topic: { title: "Không có khung" }, videos: [] },
  ]);
  assert.deepEqual(
    frames.map((f) => f.frame),
    ["Why ___ is more important than motivation", "The real reason you ___"],
  );
});

test("weekly brief names the run date and stops calling an old run this week's news", () => {
  const now = day(2026, 12, 22, 9).getTime();
  const group = {
    topic: { title: "Kỷ luật khi không có động lực", why: "", pillar: "" },
    videos: [
      {
        data: { channel: "A" },
        analysis: { view_ratio: 4.2, title_frame: "Why ___ beats ___" },
      },
    ],
  };
  const fresh = {
    status: "ready",
    topics: [group],
    runAt: "2026-12-20T11:20:00Z",
  };
  const old = {
    status: "ready",
    topics: [group],
    runAt: "2026-12-13T11:20:00Z",
  };
  // Ngưỡng 8 ngày giống màn Nghiên cứu; không có ngày thì không đoán là cũ.
  assert.equal(weeklyStale(fresh, now), false);
  assert.equal(weeklyStale(old, now), true);
  assert.equal(weeklyStale({ status: "ready", topics: [group] }, now), false);

  const freshCards = topicCards(fresh, now);
  assert.match(freshCards, /Từ lượt nghiên cứu ngày 20\/12\./);
  assert.ok(!freshCards.includes("is-stale"));
  const oldCards = topicCards(old, now);
  assert.match(oldCards, /home-run is-stale/);
  assert.match(oldCards, /lượt nghiên cứu ngày 13\/12/);
  assert.match(oldCards, /Kỷ luật khi không có động lực/);

  const brief = (weekly) =>
    homeBriefHTML({ now: new Date(now), videos: [], weekly });
  assert.match(brief(fresh), /Bản tin tuần có 1 chủ đề mới/);
  assert.ok(!brief(old).includes("chủ đề mới"));
});

test("week frames block is empty until the weekly brief has frames", () => {
  assert.equal(remixWeekHTML([]), "");
  const html = remixWeekHTML([
    { frame: "Why ___ beats ___", from: "A" },
    { frame: "The real reason you ___", from: "B" },
    { frame: "Third frame", from: "C" },
  ]);
  assert.match(html, /^<div class="remix-week"><span>Khung tuần này<\/span>/);
  assert.equal((html.match(/<em /g) || []).length, 2);
});

test("home page escapes user text and never adds a second navigation target", () => {
  const evil = video("x1", "ideas", {
    title: '<img src=x onerror="alert(1)">',
    notes: "<script>bad()</script>",
  });
  const html = homeHTML({
    now: day(2026, 12, 22, 15),
    videos: [evil],
    weekly: { status: "ready", topics: [], next: null },
    current: continueItem([evil]),
    spark: dailySpark(day(2026, 12, 22)),
    remix: remixTitle(() => 0.1),
    balance: "",
  });
  assert.ok(!html.includes("<img src=x"));
  assert.ok(!html.includes("<script>bad"));
  assert.ok(html.includes("&lt;img src=x"));
  assert.ok(
    !/data-view=/.test(html),
    "home buttons use data-go so the nav stays the only data-view",
  );
  assert.ok(html.includes('id="home-title"'));
});

test("command palette puts the exact screen name first and keeps long lists searchable only", () => {
  const items = [
    { label: "Tia lửa: trả lời câu hỏi hôm nay", keywords: "spark" },
    { label: "Hôm nay", keywords: "trang chu" },
    { label: "Kho ý tưởng", keywords: "ideas" },
    { label: "Vì sao người kỷ luật không cần động lực", searchOnly: true },
  ];
  assert.equal(rankItems(items, "hom nay")[0].label, "Hôm nay");
  assert.deepEqual(
    rankItems(items, "").map((x) => x.label),
    ["Tia lửa: trả lời câu hỏi hôm nay", "Hôm nay", "Kho ý tưởng"],
  );
  assert.equal(
    rankItems(items, "ky luat")[0].label,
    "Vì sao người kỷ luật không cần động lực",
  );
  assert.equal(rankItems(items, "trang chu")[0].label, "Hôm nay");
  assert.equal(rankItems(items, "khong co gi nhu vay").length, 0);
  assert.equal(rankItems(items, "", 2).length, 2);
});
