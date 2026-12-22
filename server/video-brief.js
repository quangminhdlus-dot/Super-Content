// "Phân tích video này" trong tiện ích Chrome: nội dung chính của video và những điểm khán
// giả tranh luận nhiều nhất trong bình luận, viết bằng tiếng Việt cho anh.
// - Bản chép lời: tiện ích đọc từ khung "Bản chép lời" trên chính trang anh đang xem, khi anh
//   bấm nút (YouTube API chỉ cho chủ video tải phụ đề).
// - Số liệu và bình luận: YouTube Data API chính thức, khoảng 4 đơn vị mỗi video.
// - Kết quả lưu cùng dòng video trong content_home_inbox, tự xóa sau 30 ngày như dòng đó
//   (chính sách YouTube không cho lưu dữ liệu API quá 30 ngày).
import { ResearchError } from "./validation.js";
import { askJSON, usageCost } from "./llm.js";
import { cleanText } from "./youtube.js";
import { normalizeCriteria, PILLARS } from "../shared/personalization.js";

const ID = /^[A-Za-z0-9_-]{11}$/;
export const MAX_SEGMENTS = 6000;
// About 15.000 tokens of transcript: a 90-minute talk fits whole; longer ones are sampled evenly.
export const TRANSCRIPT_CHARS = 60000;
export const COMMENT_PAGES = 2;
export const BRIEF_DAYS = 30;

const clean = (value, max) =>
  String(value ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

export function parseAnalyzeInput(input) {
  if (!input || typeof input !== "object" || !ID.test(input.id || ""))
    throw new ResearchError("BRIEF_INPUT", "Thiếu mã video.");
  const segments = Array.isArray(input.transcript) ? input.transcript : [];
  if (segments.length > MAX_SEGMENTS)
    throw new ResearchError("BRIEF_INPUT", "Bản chép lời quá dài.");
  const transcript = [];
  for (const s of segments) {
    const t = Number(s?.t),
      text = clean(s?.text, 600);
    if (!Number.isFinite(t) || t < 0 || t > 86400 || !text) continue;
    transcript.push({ t: Math.floor(t), text });
  }
  return {
    id: input.id,
    title: clean(input.title, 300),
    channel: clean(input.channel, 200),
    force: input.force === true,
    transcript,
  };
}

export const clock = (seconds) => {
  const s = Math.max(0, Math.floor(seconds)),
    h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
};

// Lines of about 30 seconds, each with its start time, so the AI can point at moments.
export function transcriptText(segments, cap = TRANSCRIPT_CHARS) {
  const lines = [];
  let start = null,
    words = [];
  for (const s of segments) {
    // A new line once 30 seconds have passed, so each line starts at a real moment.
    if (start !== null && s.t - start >= 30) {
      lines.push(`[${clock(start)}] ${words.join(" ")}`);
      start = null;
      words = [];
    }
    if (start === null) start = s.t;
    words.push(s.text);
  }
  if (words.length) lines.push(`[${clock(start)}] ${words.join(" ")}`);
  const total = lines.reduce((n, l) => n + l.length + 1, 0);
  if (total <= cap) return { text: lines.join("\n"), sampled: false };
  // Keep the whole span of a long talk: evenly spread lines, always the first and the last.
  const keep = (cap / total) * 0.95,
    out = lines.filter(
      (_, i) =>
        i === 0 ||
        i === lines.length - 1 ||
        Math.floor(i * keep) > Math.floor((i - 1) * keep),
    );
  return { text: out.join("\n").slice(0, cap), sampled: true };
}

// Most relevant comment threads with a few replies each (1 unit per page of 100).
export async function commentThreads(youtube, videoId, pages = COMMENT_PAGES) {
  const result = [];
  let pageToken = "";
  try {
    for (let page = 0; page < pages; page++) {
      const body = await youtube.get("commentThreads", {
        part: "snippet,replies",
        videoId,
        order: "relevance",
        textFormat: "plainText",
        maxResults: "100",
        ...(pageToken ? { pageToken } : {}),
      });
      for (const item of body.items || []) {
        const top = item.snippet?.topLevelComment?.snippet;
        if (!top) continue;
        result.push({
          text: cleanText(top.textDisplay, 400),
          likes: Number(top.likeCount) || 0,
          replies: Number(item.snippet?.totalReplyCount) || 0,
          answers: (item.replies?.comments || [])
            .slice(0, 3)
            .map((r) => cleanText(r.snippet?.textDisplay, 200))
            .filter(Boolean),
        });
      }
      pageToken = body.nextPageToken;
      if (!pageToken) break;
    }
  } catch (error) {
    // Comments turned off (403) or quota: the brief still covers the content.
    if (!result.length && error?.code === "YOUTUBE_QUOTA") throw error;
  }
  return result;
}

const str = { type: "string" },
  int = { type: "integer" },
  object = (properties) => ({
    type: "object",
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  });
export const briefSchema = object({
  summary: { type: "array", items: object({ t: int, point: str }) },
  debates: {
    type: "array",
    items: object({
      topic: str,
      side_a: str,
      view_a: str,
      side_b: str,
      view_b: str,
      share_a: int,
      quote: str,
    }),
  },
  champion: object({
    fit: { type: "string", enum: ["core", "adjacent", "outside"] },
    pillar: str,
    angle: str,
    titles: { type: "array", items: str },
  }),
});

const SYSTEM = `Bạn là biên tập viên nghiên cứu nội dung cho kênh YouTube Champion (tiếng Việt, phát triển bản thân). Người đọc là anh Quang Minh, chủ kênh. Anh muốn biết nhanh một video nước ngoài nói gì, khán giả tranh luận gì, và video đó có đáng để Champion làm lại theo cách của mình không.
Viết toàn bộ bằng tiếng Việt, câu đủ ý, dễ hiểu, không dùng thuật ngữ khi không cần. Không bịa: chỉ dựa trên bản chép lời, mô tả và bình luận được đưa.
- summary: 5 đến 7 ý chính theo thứ tự trong video. "t" là số giây nơi ý đó bắt đầu, lấy từ mốc [phút:giây] gần nhất trong bản chép lời. Nếu không có bản chép lời thì t = 0 và chỉ tóm từ tiêu đề, mô tả.
- debates: 2 đến 5 điểm khán giả tranh luận, bàn tán hoặc kể chuyện nhiều nhất, xếp từ nhiều đến ít. Mỗi điểm: topic là câu hỏi tranh luận; side_a, side_b là tên ngắn hai phía; view_a, view_b là một câu nói rõ lập luận mỗi phía; share_a là ước lượng phần trăm bình luận nghiêng về phía A (0 đến 100) dựa trên số bình luận và lượt thích; quote là một bình luận tiêu biểu dịch sang tiếng Việt. Nếu mọi người chủ yếu đồng tình thì vẫn nêu điều họ nói nhiều nhất, side_b ghi "Ý kiến khác" và share_a cao. Không có bình luận thì để mảng rỗng.
- champion: fit là core nếu chủ đề nằm trong vòng lõi, adjacent nếu thuộc vòng lân cận, outside nếu không hợp định vị; pillar là một trong các trụ cột: ${PILLARS.map((p) => p.name).join(", ")}; angle là một hoặc hai câu về góc Champion nên khai thác; titles là 2 tiêu đề tiếng Việt gợi ý cho Champion.`;

export async function analyzeVideo({ youtube, ai, store, profile }, rawInput) {
  const input = parseAnalyzeInput(rawInput);
  if (!input.force) {
    const cached = await store.brief(input.id);
    if (cached?.brief)
      return { ...cached.brief, cached: true, verdict: cached.verdict || null };
  }
  const [video] = await youtube.details([input.id]);
  if (!video)
    throw new ResearchError(
      "BRIEF_VIDEO",
      "Không đọc được video này (có thể là video riêng tư hoặc đã gỡ).",
      404,
    );
  const [channel] = video.channel_id
    ? await youtube.channelsInfo([video.channel_id])
    : [];
  const comments = await commentThreads(youtube, input.id);
  if (!ai?.provider)
    throw new ResearchError(
      "BRIEF_AI",
      "Máy chủ chưa có khóa AI để phân tích.",
      503,
    );
  const transcript = transcriptText(input.transcript);
  const criteria = normalizeCriteria(profile?.content || {});
  const commentText = comments
    .map(
      (c, i) =>
        `${i + 1}. (${c.likes} thích, ${c.replies} phản hồi) ${c.text}${c.answers.length ? `\n   ↳ ${c.answers.join("\n   ↳ ")}` : ""}`,
    )
    .join("\n");
  let data;
  try {
    data = await askJSON(ai, {
      name: "video_brief",
      tier: "fast",
      maxTokens: 2500,
      timeout: 60000,
      schema: briefSchema,
      system: SYSTEM,
      input: [
        `Định vị Champion: ${criteria.positioning || "Champion giúp xây dựng nội lực mạnh mẽ, vững vàng để vượt qua mọi hoàn cảnh, tự tin vào bản thân và hành động để trở thành con người mình muốn trở thành."}`,
        `Vòng lõi: ${criteria.core}`,
        `Vòng lân cận: ${criteria.adjacent}`,
        "",
        `Video: ${video.title}`,
        `Kênh: ${video.channel}`,
        `Mô tả: ${video.description}`,
        "",
        transcript.text
          ? `Bản chép lời${transcript.sampled ? " (video dài, đã lấy mẫu đều từ đầu đến cuối)" : ""}:\n${transcript.text}`
          : "Không có bản chép lời.",
        "",
        comments.length
          ? `Bình luận được thích nhiều nhất:\n${commentText}`
          : "Không có bình luận (có thể video tắt bình luận).",
      ].join("\n"),
    });
  } catch (error) {
    console.warn(
      JSON.stringify({
        event: "brief_ai_failed",
        reason: String(error?.message || "").slice(0, 80),
      }),
    );
    throw new ResearchError(
      "BRIEF_AI",
      "AI chưa phân tích được video này. Bấm Phân tích lại sau ít phút.",
      502,
    );
  }
  const duration = video.duration_seconds || 0;
  const brief = {
    video: {
      id: video.youtube_id,
      title: video.title,
      channel: video.channel,
      published_at: video.published_at,
      duration_seconds: duration,
      views: video.views,
      likes: video.likes,
      comments: video.comments,
      subscribers: channel?.subscribers ?? null,
    },
    summary: (data.summary || []).slice(0, 8).map((s) => ({
      t: Math.max(0, Math.min(duration || 86400, Number(s.t) || 0)),
      point: clean(s.point, 500),
    })),
    debates: (data.debates || []).slice(0, 5).map((d) => ({
      topic: clean(d.topic, 200),
      side_a: clean(d.side_a, 60),
      view_a: clean(d.view_a, 300),
      side_b: clean(d.side_b, 60),
      view_b: clean(d.view_b, 300),
      share_a: Math.max(0, Math.min(100, Math.round(Number(d.share_a) || 0))),
      quote: clean(d.quote, 400),
    })),
    champion: {
      fit: ["core", "adjacent", "outside"].includes(data.champion?.fit)
        ? data.champion.fit
        : "outside",
      pillar: clean(data.champion?.pillar, 40),
      angle: clean(data.champion?.angle, 500),
      titles: (data.champion?.titles || [])
        .slice(0, 3)
        .map((t) => clean(t, 150)),
    },
    sources: {
      transcript: input.transcript.length
        ? transcript.sampled
          ? "sampled"
          : "full"
        : "none",
      comments: comments.length,
    },
    cost_usd: usageCost(ai.usage),
    analyzed_at: new Date().toISOString(),
  };
  await store.saveBrief(input.id, brief);
  return { ...brief, cached: false, verdict: null };
}

// Lưu vào Kho ý tưởng: a new idea in content_videos, the same shape the app makes, so it shows
// in "Kho ý tưởng" as "Từ nghiên cứu" (notes begin with "Nguồn: " and keep the YouTube link).
export function ideaFromBrief(brief, userId, now = new Date()) {
  const v = brief.video,
    at = now.toISOString(),
    lines = [
      `Nguồn: ${v.channel}`,
      `Video gốc: ${v.title}`,
      "",
      "Nội dung chính:",
      ...brief.summary.map((s) => `- [${clock(s.t)}] ${s.point}`),
      "",
      "Khán giả tranh luận:",
      ...brief.debates.map(
        (d) =>
          `- ${d.topic} ${d.side_a}: ${d.view_a} ${d.side_b}: ${d.view_b} (khoảng ${d.share_a}% nghiêng về "${d.side_a}")`,
      ),
      "",
      `Góc cho Champion: ${brief.champion.angle}`,
      ...brief.champion.titles.map((t) => `- ${t}`),
    ];
  return {
    id: crypto.randomUUID(),
    user_id: userId,
    title: brief.champion.titles[0] || v.title,
    stage: "ideas",
    source_url: `https://www.youtube.com/watch?v=${v.id}`,
    notes: lines.join("\n").slice(0, 12000),
    script: "",
    postproduction_notes: "",
    draft_url: "",
    youtube_url: "",
    created_at: at,
    updated_at: at,
    published_at: null,
    archived_at: null,
    deleted_at: null,
    purged_at: null,
    revision: 1,
  };
}

export function briefStore(admin, userId) {
  const failed = (code) =>
    new ResearchError(
      code,
      "Chưa lưu được bản phân tích. Kiểm tra tệp SQL 009.",
      503,
    );
  return {
    async brief(id) {
      const { data, error } = await admin
        .from("content_home_inbox")
        .select("brief, verdict, brief_at")
        .eq("user_id", userId)
        .eq("youtube_id", id)
        .maybeSingle();
      if (error) throw failed("BRIEF_READ");
      if (
        !data?.brief ||
        Date.now() - Date.parse(data.brief_at) > BRIEF_DAYS * 86400000
      )
        return null;
      return data;
    },
    async saveBrief(id, brief) {
      const now = new Date().toISOString();
      const { error } = await admin.rpc("record_video_brief", {
        p_user_id: userId,
        p_youtube_id: id,
        p_title: brief.video.title,
        p_channel: brief.video.channel,
        p_brief: brief,
      });
      if (error) throw failed("BRIEF_SAVE");
      return now;
    },
    async verdict(id, verdict) {
      const { data, error } = await admin
        .from("content_home_inbox")
        .update({ verdict })
        .eq("user_id", userId)
        .eq("youtube_id", id)
        .select("brief")
        .maybeSingle();
      if (error) throw failed("BRIEF_VERDICT");
      return data;
    },
    async saveIdea(brief) {
      const source = `https://www.youtube.com/watch?v=${brief.video.id}`;
      const { data: existing, error: readError } = await admin
        .from("content_videos")
        .select("id")
        .eq("user_id", userId)
        .eq("source_url", source)
        .is("purged_at", null)
        .limit(1);
      if (readError) throw failed("BRIEF_IDEA");
      if (existing?.length) return { id: existing[0].id, existed: true };
      const idea = ideaFromBrief(brief, userId);
      const { error } = await admin.from("content_videos").insert(idea);
      if (error) throw failed("BRIEF_IDEA");
      return { id: idea.id, existed: false };
    },
  };
}

// verdict: "save" puts the brief into Kho ý tưởng; "skip" tells the weekly run to leave it out.
export async function decideVideo(store, input) {
  if (!ID.test(input?.id || "") || !["save", "skip"].includes(input?.verdict))
    throw new ResearchError("BRIEF_INPUT", "Lựa chọn không hợp lệ.");
  const row = await store.verdict(input.id, input.verdict);
  if (!row)
    throw new ResearchError(
      "BRIEF_MISSING",
      "Phân tích video này trước rồi mới chọn.",
      404,
    );
  if (input.verdict === "skip") return { verdict: "skip" };
  if (!row.brief)
    throw new ResearchError(
      "BRIEF_MISSING",
      "Phân tích video này trước rồi mới chọn.",
      404,
    );
  return { verdict: "save", idea: await store.saveIdea(row.brief) };
}
