// A make-believe YouTube and AI at the size of the real weekly run. Every answer is computed
// from the id, so the same question always gets the same answer and nothing is stored.
// It carries the traps that stopped real runs on 13/12/2026: half emoji and NUL in texts,
// a search bucket that runs out, about a thousand unknown channels, and search noise
// (kids songs, films, games, other languages) with very high view counts.
const DAY = 86400000;
const hash = (text) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 15;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  return h >>> 0;
};
const unit = (text) => hash(text) / 4294967296;
const pad = (n) => String(n).padStart(4, "0");
const TITLES = {
  core: [
    "How to Build Unshakable Self Discipline",
    "The Psychology of Real Self Confidence",
    "Mental Toughness: Stop Being Weak",
    "Why You Keep Procrastinating and How to Stop",
    "Become Who You Want to Be in 6 Months",
  ],
  adjacent: [
    "How I Saved Money on a Small Salary",
    "7 Money Habits That Keep You Poor",
    "Deep Work Productivity System That Works",
    "Morning Routine for Better Health and Energy",
  ],
  kids: ["Wheels on the Bus Nursery Rhymes", "Baby Shark Kids Songs"],
  film: ["Latest Telugu Full Movie", "Action Movie Trailer Official"],
  game: ["Minecraft Survival Gameplay", "GTA Funny Moments Gaming"],
  hindi: ["भक्ति भजन संग्रह", "हनुमान चालीसा पाठ"],
  lesson: ["Learn English Speaking Practice"],
};
const OUTSIDE =
  /nursery|kids songs|movie|trailer|gameplay|gaming|learn english|[ऀ-ॿ]/i;
const ADJACENT = /money|productivity|routine|health|salary/i;
// What a careful reader would answer; the make-believe AI answers with it.
export const circleOfTitle = (title) =>
  OUTSIDE.test(title) ? "outside" : ADJACENT.test(title) ? "adjacent" : "core";
// The detailed reading is stricter than the quick sort of titles: about half of what the
// quick sort kept is put outside (real run 13/12/2026: 8 of 15).
const strictCircle = (title) =>
  hash(`strict:${title}`) % 2 === 0 ? "outside" : circleOfTitle(title);
// About a third of real search results were not in English and well over half were noise.
const UNKNOWN_GENRES = [
  "kids",
  "film",
  "game",
  "hindi",
  "hindi",
  "film",
  "lesson",
  "core",
  "core",
  "adjacent",
];
export function createWorld({
  now = Date.now(),
  followed = 44,
  unknown = 1100,
  searchQuota = Infinity,
  aiDelay = 0,
} = {}) {
  const calls = {},
    ai = { calls: 0, byName: {}, running: 0, maxRunning: 0, maxTitles: 0 },
    state = { searches: 0, searchQuota, aiDelay };
  const channel = (kind, n) => {
    const key = `${kind}${pad(n)}`,
      r = (salt) => unit(`${key}:${salt}`),
      median = Math.round(Math.exp(Math.log(2000) + r("m") * Math.log(200))),
      genre =
        kind === "F"
          ? n % 4 === 3
            ? "adjacent"
            : "core"
          : UNKNOWN_GENRES[n % 10];
    return {
      kind,
      n,
      key,
      id: `UC${key}`.padEnd(24, "x"),
      uploads: `UU${key}`.padEnd(24, "x"),
      title: `${kind === "F" ? "Kênh theo dõi" : "Kênh lạ"} ${n} ${n % 9 === 0 ? "🚀" : ""}`,
      genre,
      median,
      // Days between uploads: followed channels vary; channels found by search post often.
      interval: kind === "F" ? 0.3 + r("i") * 2.5 : 0.3 + r("i") * 1.2,
      total:
        kind === "F"
          ? 60 + Math.floor(r("t") * 360)
          : 20 + Math.floor(r("t") * 180),
      shorts: r("s") < 0.3 ? 0.4 : 0,
      // Followed channels are big; channels found by "most viewed" search are often small
      // with one video far above their subscribers (real run 14/12/2026: 4 to 214 times).
      subscribers:
        n % 17 === 0
          ? null
          : kind === "F"
            ? Math.round(2000 + r("u") * 40 * 20000)
            : Math.round(median * (0.3 + r("u") * 3)),
    };
  };
  const channelOf = (id) => {
    const m = /^U[CU]([FU])(\d{4})x+$/.exec(id);
    if (!m) return null;
    const n = Number(m[2]);
    return n < (m[1] === "F" ? followed : unknown) ? channel(m[1], n) : null;
  };
  const video = (c, i) => {
    const id = `${c.key}-v${pad(i)}`,
      r = (salt) => unit(`${id}:${salt}`),
      // The newest uploads of a searched channel are long videos, as search asks for.
      short = !(c.kind === "U" && i < 8) && r("f") < c.shorts,
      hit = hash(`${id}:h`) % 23 === 0 ? 4 + r("x") * 56 : 1,
      age = (i + 0.3 + r("a") * 0.4) * c.interval,
      views = Math.max(
        50,
        Math.round(
          c.median *
            Math.exp((r("v") - 0.5) * 1.2) *
            hit *
            (c.genre === "kids" || c.genre === "film" ? 6 : 1),
        ),
      ),
      list = TITLES[c.genre],
      base = `${list[hash(`${id}:t`) % list.length]} ${i}`;
    let title = base,
      description = `Mô tả ${id}. `;
    // Traps seen in real data: a title ending in half an emoji, NUL, and a long description
    // whose cut at 800 characters falls in the middle of an emoji.
    if (i % 11 === 0) title = `${base} \ud83d`;
    if (i % 13 === 0) description += "\u0000";
    if (i % 7 === 0) description += "x" + "🔥".repeat(600);
    return {
      id,
      snippet: {
        title,
        description,
        channelId: c.id,
        channelTitle: c.title,
        categoryId: "22",
        publishedAt: new Date(now - age * DAY).toISOString(),
        ...(c.genre === "hindi"
          ? { defaultAudioLanguage: "hi" }
          : c.genre === "film"
            ? i % 2
              ? { defaultAudioLanguage: "te" }
              : {}
            : i % 3
              ? { defaultAudioLanguage: "en" }
              : {}),
      },
      contentDetails: {
        duration: short
          ? `PT${20 + Math.floor(r("d") * 38)}S`
          : `PT${5 + Math.floor(r("d") * 45)}M`,
      },
      statistics: {
        viewCount: String(views),
        likeCount: String(Math.round(views * 0.03)),
        ...(c.n % 13 === 0
          ? {}
          : { commentCount: String(Math.round(views * 0.002)) }),
      },
    };
  };
  const videoOf = (id) => {
    const m = /^([FU])(\d{4})-v(\d{4})$/.exec(id);
    if (!m) return null;
    const c = channel(m[1], Number(m[2])),
      i = Number(m[3]);
    return Number(m[2]) < (m[1] === "F" ? followed : unknown) && i < c.total
      ? video(c, i)
      : null;
  };
  const json = (body, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    });
  function youtube(url) {
    const resource = url.pathname.split("/").pop(),
      p = url.searchParams;
    calls[resource] = (calls[resource] || 0) + 1;
    if (resource === "channels") {
      const handle = p.get("forHandle"),
        found = handle
          ? /^@?champ(\d+)$/.test(handle)
            ? [channel("F", Number(/(\d+)$/.exec(handle)[1]))]
            : []
          : (p.get("id") || "").split(",").map(channelOf).filter(Boolean);
      return json({
        items: found
          .filter((c) => c.kind !== "F" || c.n < followed)
          .map((c) => ({
            id: c.id,
            snippet: { title: c.title },
            contentDetails: { relatedPlaylists: { uploads: c.uploads } },
            statistics:
              c.subscribers === null
                ? { hiddenSubscriberCount: true }
                : { subscriberCount: String(c.subscribers) },
          })),
      });
    }
    if (resource === "playlistItems") {
      const c = channelOf(p.get("playlistId")),
        size = Number(p.get("maxResults")) || 5,
        from = Number(p.get("pageToken")) || 0;
      if (!c) return json({ error: { errors: [{ reason: "notFound" }] } }, 404);
      const items = [];
      for (let i = from; i < Math.min(c.total, from + size); i++)
        items.push({ contentDetails: { videoId: `${c.key}-v${pad(i)}` } });
      return json({
        items,
        ...(from + size < c.total
          ? { nextPageToken: String(from + size) }
          : {}),
      });
    }
    if (resource === "videos")
      return json({
        items: (p.get("id") || "").split(",").map(videoOf).filter(Boolean),
      });
    if (resource === "search") {
      state.searches++;
      if (state.searches > state.searchQuota)
        return json(
          { error: { errors: [{ reason: "rateLimitExceeded" }] } },
          403,
        );
      const q = `${p.get("q")}|${p.get("videoDuration")}`,
        size = Number(p.get("maxResults")) || 5,
        items = [];
      for (let r = 0; r < size; r++) {
        const h = hash(`${q}|${r}`),
          // Now and then search returns a video of a channel anh already follows.
          c =
            r % 12 === 11
              ? channel("F", h % followed)
              : channel("U", h % unknown);
        // Search is asked for the most viewed: it returns the channel's biggest recent video.
        const best = [0, 1, 2, 3, 4, 5].reduce((a, i) =>
          Number(video(c, i).statistics.viewCount) >
          Number(video(c, a).statistics.viewCount)
            ? i
            : a,
        );
        items.push({ id: { videoId: `${c.key}-v${pad(best)}` } });
      }
      return json({ items });
    }
    if (resource === "commentThreads") {
      const v = videoOf(p.get("videoId"));
      if (!v?.statistics.commentCount)
        return json(
          { error: { errors: [{ reason: "commentsDisabled" }] } },
          403,
        );
      return json({
        items: Array.from({ length: 5 }, (_, i) => ({
          snippet: {
            topLevelComment: {
              snippet: { textDisplay: `Bình luận ${i} 🙌`, likeCount: 10 - i },
            },
          },
        })),
      });
    }
    return json({ error: { errors: [{ reason: "unknown" }] } }, 400);
  }
  function answer(input, name) {
    if (
      name === "circles" ||
      (!name && input.videos && "core_circle" in input)
    ) {
      ai.maxTitles = Math.max(ai.maxTitles, input.videos.length);
      return [
        "circles",
        {
          items: input.videos.map((v) => ({
            id: v.id,
            circle: circleOfTitle(v.title),
          })),
        },
      ];
    }
    if (name === "weekly_topics" || (!name && input.pillars))
      return [
        "weekly_topics",
        {
          topics: [0, 1, 2]
            .map((k) => ({
              title: `Chủ đề ${k + 1}`,
              why: "Đang được xem nhiều.",
              pillar: input.pillars[k],
              video_ids: input.videos
                .filter((_, i) => i % 3 === k)
                .map((v) => v.id),
            }))
            .filter((t) => t.video_ids.length),
        },
      ];
    return [
      "champion_evaluation",
      {
        circle: strictCircle(input.video.title),
        debate: "Khán giả tranh luận về cách áp dụng.",
        title_frame: "Why ___ Keeps You Stuck",
        champion_titles: ["Vì sao bạn mãi chưa thay đổi"],
        reason: "Vượt xa mức thường của kênh.",
      },
    ];
  }
  async function model(url, init) {
    const body = JSON.parse(init.body),
      claude = url.hostname === "api.anthropic.com",
      input = JSON.parse(claude ? body.messages[0].content : body.input),
      [name, result] = answer(input, claude ? null : body.text?.format?.name);
    ai.calls++;
    ai.byName[name] = (ai.byName[name] || 0) + 1;
    ai.running++;
    ai.maxRunning = Math.max(ai.maxRunning, ai.running);
    try {
      await new Promise((done, fail) => {
        const timer = setTimeout(done, state.aiDelay);
        init.signal?.addEventListener("abort", () => {
          clearTimeout(timer);
          fail(new Error("aborted"));
        });
      });
    } finally {
      ai.running--;
    }
    let text = JSON.stringify(result);
    // A real model stops at its output limit and the JSON arrives cut off.
    const limit = claude ? body.max_tokens - 4000 : body.max_output_tokens;
    if (text.length / 3 > limit) text = text.slice(0, limit * 3);
    const usage = {
      input_tokens: Math.ceil(init.body.length / 4),
      output_tokens: Math.ceil(text.length / 3),
    };
    return claude
      ? json({
          id: "msg_1",
          type: "message",
          role: "assistant",
          model: body.model,
          stop_reason: "end_turn",
          content: [{ type: "text", text }],
          usage,
        })
      : json({ output: [{ content: [{ type: "output_text", text }] }], usage });
  }
  return {
    now,
    calls,
    ai,
    state,
    followedUrls: Array.from(
      { length: followed },
      (_, n) => `https://www.youtube.com/@champ${n}`,
    ),
    channel,
    videoOf,
    // What the Chrome extension sends in a week of anh scrolling YouTube: mostly unknown
    // channels (with the same noise as search: kids songs, films, Hindi), some followed
    // channels, uploads up to about a year old, a few videos starred by anh.
    homeFeed(size = 600, starred = 3) {
      const surfaces = ["home", "next", "shorts", "search"],
        items = [];
      for (let k = 0; k < size; k++) {
        const h = hash(`home|${k}`),
          c =
            k % 5 === 4
              ? channel("F", h % followed)
              : channel("U", h % unknown),
          i = (h >>> 8) % Math.min(c.total, 80);
        items.push({
          id: `${c.key}-v${pad(i)}`,
          title: "",
          channel: c.title,
          surface: surfaces[k % 4],
          // Two Chrome profiles, two YouTube accounts, one Super Content.
          account: k % 3 === 0 ? "Tài khoản cá nhân" : "Tài khoản nghiên cứu",
          starred: k < starred,
        });
      }
      return items;
    },
    // Every upload of followed channels inside the weekly window that the run should score:
    // at most 3 pages of 50 are read per channel.
    followedInWindow(days = 30) {
      const ids = [];
      for (let n = 0; n < followed; n++) {
        const c = channel("F", n);
        for (let i = 0; i < Math.min(c.total, 150); i++)
          if (now - Date.parse(video(c, i).snippet.publishedAt) < days * DAY)
            ids.push(`${c.key}-v${pad(i)}`);
      }
      return ids;
    },
    fetcher: async (input, init = {}) => {
      const url = new URL(String(input));
      if (url.hostname === "www.googleapis.com") return youtube(url);
      if (/^api\.(openai|anthropic)\.com$/.test(url.hostname))
        return model(url, init);
      throw new Error(`Diễn tập không gọi ra ngoài: ${url.hostname}`);
    },
  };
}
