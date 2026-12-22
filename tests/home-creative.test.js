import { test } from "node:test";
import assert from "node:assert/strict";
import {
  fold,
  matches,
  dailySpark,
  dayIndex,
  remixTitle,
  framePool,
  realRemix,
  remixDeck,
  remixNotes,
  frameKey,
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
  homeHTML,
  homeBriefHTML,
  topicCards,
  remixSourceHTML,
  remixPoolHTML,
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

// Đề xuất của lượt nghiên cứu, rút gọn đúng những trường Mượn khung đọc.
const proposal = (id, at, analysis = {}, data = {}) => ({
  youtube_id: id,
  proposed_at: at,
  data: {
    title: `Video ${id}`,
    channel: `Kênh ${id}`,
    url: `https://www.youtube.com/watch?v=${id}`,
    ...data,
  },
  analysis: { weekly_at: at, ...analysis },
});

test("frame pool gathers real frames from every research run once each, newest first, without extra AI", () => {
  const pool = framePool([
    proposal("old", "2026-12-07T11:20:00Z", {
      title_frame: "Why ___ beats ___",
      champion_titles: ["Vì sao kỷ luật thắng động lực"],
      view_ratio: 2.1,
    }),
    proposal("new", "2026-12-14T11:20:00Z", {
      title_frame: "The real reason you ___",
      champion_titles: [" Lý do thật khiến bạn  trì hoãn ", ""],
      view_ratio: 3,
    }),
    // Cùng khung với "old", khác hoa thường, khoảng trắng và số gạch dưới: gộp làm một.
    proposal("same", "2026-12-14T11:10:00Z", {
      title_frame: "why  _____ BEATS __ ",
      champion_titles: [
        "Vì sao kỷ luật thắng động lực",
        "Vì sao giữ lời hứa thắng cảm hứng",
      ],
      view_ratio: 5.5,
    }),
    // Thiếu khung hoặc thiếu tiêu đề viết lại cho Champion thì bỏ qua.
    proposal("noframe", "2026-12-15T11:20:00Z", {
      champion_titles: ["Không có khung"],
    }),
    proposal("notitle", "2026-12-15T11:20:00Z", {
      title_frame: "Stop ___ now",
      champion_titles: [],
    }),
    { youtube_id: "bare", data: {} },
  ]);
  assert.deepEqual(
    pool.frames.map((f) => f.frame),
    ["The real reason you ___", "why ___ BEATS ___"],
  );
  assert.equal(pool.videos, 3);
  assert.equal(pool.latest, "2026-12-14T11:20:00Z");
  const [fresh, shared] = pool.frames;
  assert.deepEqual(fresh.titles, ["Lý do thật khiến bạn trì hoãn"]);
  assert.equal(shared.count, 2);
  assert.deepEqual(shared.titles, [
    "Vì sao kỷ luật thắng động lực",
    "Vì sao giữ lời hứa thắng cảm hứng",
  ]);
  // Bằng chứng là video vượt mức thường nhiều nhất trong các video cùng khung.
  assert.deepEqual(shared.source, {
    title: "Video same",
    channel: "Kênh same",
    url: "https://www.youtube.com/watch?v=same",
    ratio: 5.5,
  });
  assert.deepEqual(framePool([]), { frames: [], videos: 0, latest: "" });
});

test("frame pool never keeps a non-https link and turns one frame into a Champion title", () => {
  const pool = framePool([
    proposal(
      "x",
      "2026-12-14T11:20:00Z",
      {
        title_frame: "If you're ___, watch this",
        champion_titles: ["nếu bạn đang mất phương hướng, hãy xem"],
      },
      { url: "javascript:alert(1)" },
    ),
  ]);
  assert.equal(pool.frames[0].source.url, "");
  const item = realRemix(pool.frames[0], () => 0);
  assert.equal(item.real, true);
  assert.equal(item.frame, "If you're ___, watch this");
  assert.equal(item.title, "Nếu bạn đang mất phương hướng, hãy xem");
  assert.equal(remixTitle(() => 0.5).real, false);
});

test("spin deck shows every real frame once before repeating and pads a small pool with sample frames", () => {
  const random = () => 0.42;
  const big = remixDeck(8, 3, random);
  assert.equal(big.length, 7);
  assert.deepEqual(
    [...big].sort((a, b) => a - b),
    [0, 1, 2, 4, 5, 6, 7],
  );
  const small = remixDeck(2, 0, random);
  assert.equal(small.length, 5);
  assert.deepEqual(
    small.filter((i) => i != null),
    [1],
  );
  assert.equal(
    remixDeck(0, -1, random).every((i) => i === null),
    true,
  );
  // Khung mẫu trùng một khung thật không hiện lại dưới nhãn "Khung mẫu".
  const skip = new Set([
    frameKey("I tried  _____ for 30 days"),
    frameKey("WHY ___ BEATS ___"),
  ]);
  for (let k = 0; k < 40; k++) {
    const sample = remixTitle(() => k / 40, skip);
    assert.ok(!skip.has(frameKey(sample.frame)), sample.frame);
  }
});

test("saving a frame keeps the frame and, for a real frame, the source video as evidence", () => {
  assert.equal(
    remixNotes({ frame: "Why ___ beats ___", title: "x", real: false }),
    "Khung gốc: Why ___ beats ___\n\n",
  );
  assert.equal(
    remixNotes({
      frame: "Why ___ is more important than motivation",
      title: "Vì sao kỷ luật quan trọng hơn động lực",
      real: true,
      source: {
        title: "Why Discipline Beats Motivation",
        channel: "Better Ideas",
        url: "https://www.youtube.com/watch?v=abc",
        ratio: 4.25,
      },
    }),
    "Khung gốc: Why ___ is more important than motivation\nVideo gốc: Why Discipline Beats Motivation (Better Ideas, gấp 4,3 lần mức thường của kênh): https://www.youtube.com/watch?v=abc\n\n",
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

test("remix card names where a frame comes from and how big the real frame pool has grown", () => {
  assert.match(remixSourceHTML(remixTitle(() => 0.1)), /Khung mẫu/);
  const real = remixSourceHTML({
    frame: "Why ___ beats ___",
    title: "Vì sao kỷ luật thắng động lực",
    real: true,
    count: 2,
    source: {
      title: 'Why <b>Discipline</b> "Wins"',
      channel: "Better Ideas",
      url: "https://www.youtube.com/watch?v=abc",
      ratio: 4.2,
    },
  });
  assert.match(real, /Khung thật/);
  assert.match(
    real,
    /href="https:\/\/www\.youtube\.com\/watch\?v=abc" target="_blank" rel="noopener"/,
  );
  assert.match(real, /Better Ideas · ×4,2 mức thường · gặp ở 2 video/);
  assert.ok(!real.includes("<b>Discipline"), "video titles are escaped");
  const unlinked = remixSourceHTML({
    frame: "f",
    title: "t",
    real: true,
    count: 1,
    source: { title: "Video", channel: "", url: "", ratio: null },
  });
  assert.ok(!unlinked.includes("<a "));
  assert.ok(!unlinked.includes("gặp ở"));

  assert.equal(remixPoolHTML(null), "");
  assert.match(
    remixPoolHTML({ frames: [], videos: 0, latest: "" }),
    /Chưa có khung thật/,
  );
  const pool = remixPoolHTML({
    frames: [{}, {}, {}],
    videos: 7,
    latest: "2026-12-14T11:20:00Z",
  });
  assert.match(
    pool,
    /<b>3<\/b> khung thật trong kho, gom từ 7 video được đề xuất, mới nhất ngày 14\/12\./,
  );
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
