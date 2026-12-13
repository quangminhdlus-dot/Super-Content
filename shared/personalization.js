import { parseChannel } from "../server/validation.js";
// The three boxes shown on the criteria screen (anh chốt 13/12/2026): positioning, core circle, adjacent circle.
export const FIELDS = {
  positioning: "Định vị kênh",
  core: "Vòng lõi (ưu tiên)",
  adjacent: "Vòng lân cận (chỉ lấy video bùng nổ)",
};
// Older boxes stay in the saved data (the database function still checks them) but are no longer shown.
export const LEGACY_FIELDS = {
  audience: "Khán giả mục tiêu",
  topics: "Chủ đề muốn phát triển",
  worthwhile: "Điều kiện đáng làm",
  avoid: "Nội dung không muốn",
  examples: "Video mẫu tốt/không tốt và lý do",
};
export const WEIGHTS = {
  growth: "Tăng trưởng",
  engagement: "Tương tác",
  relevance: "Phù hợp",
  novelty: "Tính mới",
  potential: "Tiềm năng khai thác",
};
// How a video is scored now: outperformance, audience debate, circle fit.
export const SCORE_PARTS = { outlier: 50, debate: 25, fit: 25 };
// Default share of weekly picks reserved for the core circle; the rest goes to adjacent videos.
export const CORE_SHARE = 70;
// An adjacent-circle video must beat its own channel's median by at least this much.
export const ADJACENT_MIN_RATIO = 3;
// A core-circle video must at least clearly beat its channel's usual level (virality first).
export const CORE_MIN_RATIO = 1.5;
// Five Champion pillars and target share of the content mix (public, from the approved SPEC).
export const PILLARS = [
  { id: "vung_vang", name: "Vững vàng", target: 25 },
  { id: "vuot_qua", name: "Vượt qua", target: 25 },
  { id: "hanh_dong", name: "Hành động", target: 20 },
  { id: "tro_thanh", name: "Trở thành", target: 20 },
  { id: "tu_tin", name: "Tự tin", target: 10 },
];
// Noise that the code removes before any AI call (one term per line, editable in the app).
export const DEFAULT_EXCLUDE = [
  "# Dạy tiếng Anh",
  "learn english",
  "english speaking",
  "spoken english",
  "english lesson",
  "ielts",
  "toefl",
  "# Hút may mắn, manifest",
  "manifest",
  "manifestation",
  "law of attraction",
  "lucky",
  "good luck",
  "# Affirmation, subliminal",
  "affirmation",
  "affirmations",
  "subliminal",
  "# Tôn giáo",
  "prayer",
  "bible",
  "jesus",
  "allah",
  "quran",
  "bhagwan",
  "krishna",
  "mahadev",
  "hanuman",
  "भगवान",
  "# Thao túng",
  "dark psychology",
  "manipulation",
  "manipulate",
  "seduce",
  "# Làm giàu nhanh",
  "get rich quick",
  "passive income",
  "make money online",
].join("\n");
// English phrases people actually type on YouTube (checked against YouTube search suggestions, 13/12/2026).
export const STARTER_CORE = [
  "how to be mentally strong, mentally unbreakable, mental toughness, inner strength",
  "how to stop caring what people think, stop people pleasing, let them theory",
  "how to control your emotions, stop overthinking, calm mind, stoicism",
  "how to stay strong in tough times, overcome adversity, never give up, resilience",
  "how to start over in life, start over with nothing, rock bottom, comeback story",
  "how to deal with rejection, failure, setbacks, difficult people, toxic people",
  "how to overcome fear, self doubt, fear of failure",
  "how to stop procrastinating, how to stop being lazy, take action",
  "how to be disciplined and consistent, self discipline, habits, morning routine",
  "dopamine detox, phone addiction, break bad habits, focus",
  "how to change your life, take control of your life, reinvent yourself",
  "how to become the best version of yourself, identity, future self",
  "how to find your purpose, feeling lost in life, meaning",
  "self confidence, self worth, self respect, self trust, believe in yourself",
  "psychology of, human behavior, how your brain works, emotions, mindset",
  "hard truths, life lessons, things nobody tells you, advice, regrets",
].join("\n");
export const STARTER_ADJACENT = [
  "money mindset, why the rich get richer, rich vs poor, wealth, millionaire habits",
  "personal finance, saving money, spending habits, financial freedom",
  "productivity, deep work, time management, work ethic",
  "health, sleep, fitness, longevity, energy",
  "relationships, loneliness, friendship, dating, family",
  "success stories, entrepreneurs, biography, how they made it",
  "communication, charisma, social skills, body language",
].join("\n");
// Kept for older imports; the topics box is now the core circle.
export const STARTER_TOPICS = STARTER_CORE;
const LEGACY_EMPTY = () =>
  Object.fromEntries(Object.keys(LEGACY_FIELDS).map((k) => [k, ""]));
export const defaultCriteria = () => ({
  positioning: "",
  core: STARTER_CORE,
  adjacent: STARTER_ADJACENT,
  core_share: CORE_SHARE,
  ...LEGACY_EMPTY(),
  exclude: "",
  pillars: Object.fromEntries(PILLARS.map((p) => [p.id, p.target])),
  weights: {
    growth: 20,
    engagement: 10,
    relevance: 40,
    novelty: 15,
    potential: 15,
  },
});
// Fills the new boxes for versions saved before 13/12/2026 (core comes from the old topics box).
export function normalizeCriteria(content = {}) {
  const base = defaultCriteria(),
    c = { ...base, ...content };
  for (const k of Object.keys(LEGACY_FIELDS))
    if (typeof c[k] !== "string") c[k] = "";
  if (typeof content.core !== "string")
    c.core = content.topics?.trim() ? content.topics : STARTER_CORE;
  if (typeof content.adjacent !== "string") c.adjacent = STARTER_ADJACENT;
  const share = Number(content.core_share);
  c.core_share = Number.isFinite(share) ? share : CORE_SHARE;
  c.weights = { ...base.weights, ...(content.weights || {}) };
  return c;
}
export function validateCriteria(input) {
  input = normalizeCriteria(input);
  const result = {};
  for (const key of [...Object.keys(FIELDS), ...Object.keys(LEGACY_FIELDS)]) {
    if (typeof input[key] !== "string" || input[key].length > 12000)
      throw new Error("Mỗi phần tiêu chuẩn tối đa 12.000 ký tự.");
    result[key] = input[key];
  }
  const share = Number(input.core_share);
  if (!Number.isFinite(share) || share < 0 || share > 100)
    throw new Error("Tỷ lệ vòng lõi từ 0 đến 100.");
  result.core_share = share;
  result.weights = {};
  for (const key of Object.keys(WEIGHTS)) {
    const v = Number(input.weights?.[key]);
    if (!Number.isFinite(v) || v < 0 || v > 100)
      throw new Error("Trọng số từ 0 đến 100.");
    result.weights[key] = v;
  }
  if (!Object.values(result.weights).some((v) => v > 0))
    throw new Error("Ít nhất một trọng số phải lớn hơn 0.");
  const exclude = input.exclude ?? "";
  if (typeof exclude !== "string" || exclude.length > 6000)
    throw new Error("Danh sách loại trừ tối đa 6.000 ký tự.");
  result.exclude = exclude;
  result.pillars = {};
  for (const p of PILLARS) {
    const v = Number(input.pillars?.[p.id] ?? p.target);
    if (!Number.isFinite(v) || v < 0 || v > 100)
      throw new Error("Tỷ lệ trụ cột từ 0 đến 100.");
    result.pillars[p.id] = v;
  }
  return result;
}
export function channelKey(channel) {
  const p = parseChannel(channel.url);
  return (
    channel.youtube_channel_id ||
    p.id ||
    p.url.toLocaleLowerCase("vi").normalize("NFC")
  );
}
export function importChannels(text, existing = [], group = "") {
  // A resolved handle must remain recognizable by both its URL and channel ID.
  const keys = (channel) => [
    channelKey(channel),
    channelKey({ url: channel.url }),
  ];
  const seen = new Set(existing.flatMap(keys)),
    added = [],
    duplicates = [],
    invalid = [];
  for (const line of text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)) {
    try {
      const p = parseChannel(line),
        aliases = keys(p);
      if (aliases.some((key) => seen.has(key))) {
        duplicates.push(line);
        continue;
      }
      if (existing.length + added.length >= 500)
        throw new Error("Tối đa 500 kênh.");
      aliases.forEach((key) => seen.add(key));
      added.push({
        ...p,
        canonical_url: p.url,
        topic_group: group.slice(0, 100),
        enabled: true,
        title: "",
        youtube_channel_id: p.id || null,
        updated_at: new Date().toISOString(),
      });
    } catch (error) {
      invalid.push({ url: line, error: error.message });
    }
  }
  return { added, duplicates, invalid };
}
const stop = new Set(
  "va cua cho voi nhung mot cac la de toi ban nay khong duoc co ve trong theo tu cung den hay thi khi video noi dung".split(
    " ",
  ),
);
export function tokens(text) {
  return [...new Set(normalizeText(text).match(/[a-z0-9]{3,}/g) || [])].filter(
    (x) => !stop.has(x),
  );
}
export function normalizeText(text) {
  return String(text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
}
export function similarity(a, b) {
  const aa = tokens(a),
    bb = new Set(tokens(b));
  return aa.length
    ? aa.filter((t) => bb.has(t)).length /
        Math.sqrt(aa.length * Math.max(bb.size, 1))
    : 0;
}
export function retrieveMemories(video, memories) {
  const text = `${video.title} ${video.description || ""}`;
  return memories
    .filter((m) => m.confirmed === true)
    .map((m) => ({
      ...m,
      similarity: similarity(text, `${m.video_title || ""} ${m.text}`),
    }))
    .filter((m) => m.similarity > 0)
    .sort(
      (a, b) =>
        b.similarity - a.similarity ||
        String(b.updated_at).localeCompare(String(a.updated_at)),
    )
    .slice(0, 6);
}
const ENGLISH_STOP = new Set(
  "how to the a an and or of for in on at with your you my me is are be do does what why when who which this that it its from as by not no so if into about than then them they their our we us".split(
    " ",
  ),
);
// Phrases from a circle box: one per comma or line, each reduced to its key words.
export function circlePhrases(text) {
  return String(text || "")
    .split(/\r?\n|,/)
    .map((p) =>
      (normalizeText(p).match(/[a-z0-9]+/g) || []).filter(
        (w) => !ENGLISH_STOP.has(w),
      ),
    )
    .filter((words) => words.length);
}
// Phrases whose key words all appear in the video's title, description or tags.
export function circleMatches(video, text) {
  const hay = new Set(
    normalizeText(
      `${video.title || ""} ${video.description || ""} ${(video.tags || []).join(" ")}`,
    ).match(/[a-z0-9]+/g) || [],
  );
  const stem = (w) =>
    hay.has(w) || hay.has(`${w}s`) || hay.has(w.replace(/s$/, ""));
  return circlePhrases(text)
    .filter((words) => words.every(stem))
    .map((words) => words.join(" "));
}
// Comments per 1,000 views: how much the audience talks back, good or bad.
export function commentRate(video) {
  if (video.comments == null || !video.views) return null;
  return (video.comments / video.views) * 1000;
}
const FIT = { core: 1, adjacent: 0.6, unknown: 0.3, outside: 0 };
// "bonus" carries points outside the weighted parts (a video YouTube re-recommended to anh).
function combine(parts) {
  const total = Object.values(SCORE_PARTS).reduce((a, b) => a + b, 0);
  return Math.round(
    (Object.entries(SCORE_PARTS).reduce((s, [k, w]) => s + parts[k] * w, 0) /
      total) *
      100,
  ) + (Number(parts.bonus) || 0);
}
export function personalScore(
  video,
  base,
  criteria = defaultCriteria(),
  memories = [],
) {
  criteria = normalizeCriteria(criteria);
  const core = circleMatches(video, criteria.core),
    adjacent = core.length ? [] : circleMatches(video, criteria.adjacent),
    circle = core.length ? "core" : adjacent.length ? "adjacent" : "unknown",
    rate = commentRate(video);
  const components = {
    outlier: Math.min(
      1,
      Math.max((base.view_ratio || 0) / 5, (base.growth_ratio || 0) / 3),
    ),
    debate: rate == null ? 0 : Math.min(1, rate / 4),
    fit: FIT[circle],
  };
  return {
    ...base,
    score: combine(components),
    components,
    circle,
    circle_matches: [...core, ...adjacent].slice(0, 5),
    comment_rate: rate,
    group: base.eligible ? "growth" : "strategic",
    ranking_engine: "rules",
    used_memory_ids: [],
    personal_reasons: [
      circle === "core"
        ? `Vòng lõi: khớp “${core.slice(0, 3).join("”, “")}”.`
        : circle === "adjacent"
          ? `Vòng lân cận: khớp “${adjacent.slice(0, 3).join("”, “")}”.`
          : "Chưa khớp cụm nào của vòng lõi hay vòng lân cận theo từ ngữ.",
      rate == null
        ? "Kênh ẩn số bình luận."
        : `${rate.toFixed(1)} bình luận trên 1.000 lượt xem.`,
    ],
    data_access: [
      "Tiêu đề YouTube",
      "Mô tả công khai (rút gọn)",
      "Thống kê API",
    ],
    note:
      base.note +
      " Chấm theo ba câu: vượt trội so với kênh, khán giả bàn luận, nằm trong nhóm khán giả quan tâm.",
  };
}
const clip = (s, n) => String(s ?? "").slice(0, n);
// AI answers the three questions; it decides the circle and suggests Champion titles.
export function applyAI(personal, ai) {
  if (!["core", "adjacent", "outside"].includes(ai.circle))
    throw new Error("AI_SCORE_FORMAT");
  if (
    typeof ai.title_frame !== "string" ||
    !Array.isArray(ai.champion_titles) ||
    typeof ai.debate !== "string" ||
    typeof ai.reason !== "string"
  )
    throw new Error("AI_TEXT_FORMAT");
  const components = { ...personal.components, fit: FIT[ai.circle] };
  const titles = ai.champion_titles
    .filter((t) => typeof t === "string" && t.trim())
    .slice(0, 3)
    .map((t) => clip(t, 200));
  return {
    ...personal,
    components,
    circle: ai.circle,
    score: combine(components),
    ranking_engine: "ai",
    title_frame: clip(ai.title_frame, 200),
    champion_titles: titles,
    debate: clip(ai.debate, 600),
    personal_reasons: [...personal.personal_reasons, clip(ai.reason, 1000)],
    angle: titles.join("\n"),
    angle_source: "ai",
  };
}
// "Tự nghiên cứu" keeps its own AI answer (fit to the current need); it reuses outperformance and debate.
export function applyMissionAI(personal, ai) {
  for (const key of ["relevance", "novelty", "potential"])
    if (typeof ai[key] !== "number" || ai[key] < 0 || ai[key] > 1)
      throw new Error("AI_SCORE_FORMAT");
  if (typeof ai.explanation !== "string" || typeof ai.angle !== "string")
    throw new Error("AI_TEXT_FORMAT");
  const c = personal.components || {},
    components = {
      ...c,
      relevance: ai.relevance,
      novelty: ai.novelty,
      potential: ai.potential,
    };
  return {
    ...personal,
    components,
    score: Math.round(
      (c.outlier || 0) * 35 +
        (c.debate || 0) * 15 +
        ai.relevance * 30 +
        ai.novelty * 10 +
        ai.potential * 10,
    ),
    ranking_engine: "ai",
    personal_reasons: [
      ...personal.personal_reasons,
      clip(ai.explanation, 2000),
    ],
    angle: clip(ai.angle, 2000),
    angle_source: "ai",
  };
}
// Weekly picks: the core share first, then adjacent videos that truly exploded, then fill the rest.
export function pickWeekly(candidates, limit, share = CORE_SHARE) {
  const sorted = candidates
      .filter((v) => v.analysis?.circle !== "outside")
      .sort((a, b) => b.analysis.score - a.analysis.score),
    coreSlots = Math.round((limit * share) / 100),
    lift = (v) =>
      Math.max(v.analysis.view_ratio || 0, v.analysis.growth_ratio || 0),
    // Without enough channel history the ratio is unknown: a core video is then not held back.
    unmeasured = (v) =>
      v.analysis.view_ratio == null && v.analysis.growth_ratio == null,
    core = sorted.filter(
      (v) =>
        v.analysis.circle === "core" &&
        (unmeasured(v) || lift(v) >= CORE_MIN_RATIO),
    ),
    adjacent = sorted.filter(
      (v) => v.analysis.circle !== "core" && lift(v) >= ADJACENT_MIN_RATIO,
    );
  const picks = core.slice(0, coreSlots);
  for (const v of adjacent) {
    if (picks.length >= limit) break;
    if (!picks.includes(v)) picks.push(v);
  }
  for (const v of core) {
    if (picks.length >= limit) break;
    if (!picks.includes(v)) picks.push(v);
  }
  return picks.sort((a, b) => b.analysis.score - a.analysis.score);
}
// Terms from the exclusion list; lines starting with # are headings.
export function exclusionTerms(text = DEFAULT_EXCLUDE) {
  return [
    ...new Set(
      String(text ?? "")
        .split(/\r?\n|,/)
        .map((t) => normalizeText(t).trim())
        .filter((t) => t && !t.startsWith("#") && t.length <= 80),
    ),
  ];
}
// Returns the first excluded term found in the title, description or tags, or null.
export function excludedBy(video, terms) {
  const hay = ` ${normalizeText(
    `${video.title || ""} ${video.description || ""} ${(video.tags || []).join(" ")}`,
  ).replace(/[^\p{L}\p{N}]+/gu, " ")} `;
  for (const term of terms) {
    const t = term.replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    if (t && hay.includes(` ${t} `)) return term;
  }
  return null;
}
// Search phrases for weekly discovery: each comma phrase of the circles is a query as people type it.
// About 70% from the core circle, the rest from the adjacent circle, rotating each week
// so every phrase gets searched over a few weeks without spending the daily search bucket.
export const DISCOVERY_QUERIES = 24;
export function discoveryQueries(
  criteria,
  extra = [],
  week = 0,
  max = DISCOVERY_QUERIES,
) {
  const c = normalizeCriteria(criteria),
    phrases = (text) => [
      ...new Set(
        String(text || "")
          .split(/\r?\n|,/)
          .map((p) => p.trim().replace(/\s+/g, " "))
          .filter((p) => {
            const words = normalizeText(p).match(/[a-z0-9]+/g) || [];
            return (
              p.length >= 4 &&
              p.length <= 100 &&
              words.some((w) => !ENGLISH_STOP.has(w)) &&
              !ENGLISH_STOP.has(words.at(-1))
            );
          }),
      ),
    ],
    rotate = (list, n) => {
      if (!list.length || n <= 0) return [];
      const start = (week * n) % list.length;
      return [...list.slice(start), ...list.slice(0, start)].slice(
        0,
        Math.min(n, list.length),
      );
    };
  const own = [...new Set(extra.map((k) => String(k).trim()).filter(Boolean))],
    room = Math.max(0, max - own.length),
    core = phrases(c.core),
    // A single broad word from a neighbouring field ("health", "wealth") brings mostly
    // unrelated videos and spends a search; adjacent phrases need two words or more.
    adjacent = phrases(c.adjacent).filter(
      (p) => p.trim().split(/\s+/).length >= 2,
    ),
    coreCount = adjacent.length
      ? Math.round((room * c.core_share) / 100)
      : room,
    picked = [
      ...own,
      ...rotate(core, coreCount),
      ...rotate(adjacent, room - Math.min(coreCount, core.length)),
    ];
  return [...new Set(picked)].slice(0, max);
}
export const weekNumber = (date = new Date()) =>
  Math.floor(Date.parse(date) / (7 * 86400000));
// Discovery keeps English-speaking videos: the declared audio language when YouTube has it,
// otherwise a title written mostly in Latin letters.
export function looksEnglish(video) {
  const lang = String(video.language || "").toLowerCase();
  if (lang) return lang.startsWith("en");
  const letters = String(video.title || "").match(/\p{L}/gu) || [],
    latin = letters.filter((ch) => /[a-z]/i.test(ch));
  return letters.length > 0 && latin.length / letters.length >= 0.8;
}
// The fast AI sorts titles into circles before scoring; the score follows the new circle.
export function applyCircle(personal, circle) {
  if (!["core", "adjacent", "outside"].includes(circle)) return personal;
  const components = { ...personal.components, fit: FIT[circle] };
  return {
    ...personal,
    circle,
    circle_source: "ai-triage",
    components,
    score: combine(components),
  };
}
