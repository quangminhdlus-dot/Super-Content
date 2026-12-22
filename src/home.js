// Màn "Hôm nay": mở ra là biết tuần này làm gì và vì sao (tài liệu 06, phần 3).
// Chỉ dựng HTML từ dữ liệu sẵn có; mọi thao tác đi qua nút data-go, data-open, data-action
// mà app.js đã xử lý, nên không thêm đường ghi dữ liệu mới. Nút chuyển màn ở đây dùng data-go
// (không dùng data-view) để thanh điều hướng vẫn là nơi duy nhất mang data-view.
import { STAGES, displayStage, visible, fromResearch } from "./model.js";

const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export const STAGE_NAMES = {
  ideas: "Ý tưởng",
  script: "Kịch bản",
  editing: "Hoàn thiện",
  published: "Đã đăng",
};

// Số tuần theo ISO 8601: bản tin mỗi tuần là một "số" như tạp chí.
export function isoWeek(date = new Date()) {
  const d = new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()),
  );
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
}
export function weekRange(date = new Date()) {
  const monday = new Date(date);
  monday.setHours(12, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const dm = (d) => `${d.getDate()}/${d.getMonth() + 1}`;
  return monday.getMonth() === sunday.getMonth()
    ? `${monday.getDate()}–${dm(sunday)}`
    : `${dm(monday)}–${dm(sunday)}`;
}
export function greeting(date = new Date()) {
  const h = date.getHours();
  if (h >= 4 && h < 11) return "Chào buổi sáng";
  if (h >= 11 && h < 13) return "Chào buổi trưa";
  if (h >= 13 && h < 18) return "Chào buổi chiều";
  return "Chào buổi tối";
}
// Lượt tuần cũ hơn 8 ngày nghĩa là lịch Chủ nhật đã lỡ. Cùng ngưỡng với màn Nghiên cứu
// (weekly-ui.js), để hai màn không nói hai điều khác nhau về cùng một lượt.
const STALE_MS = 8 * 86400000;
export function weeklyStale(weekly = {}, now = Date.now()) {
  const at = Date.parse(weekly.runAt || "");
  return Number.isFinite(at) && now - at > STALE_MS;
}
const rtf =
  typeof Intl !== "undefined" && Intl.RelativeTimeFormat
    ? new Intl.RelativeTimeFormat("vi", { numeric: "auto" })
    : null;
export function relativeTime(iso, now = Date.now()) {
  if (!iso) return "";
  const diff = (Date.parse(iso) - now) / 1000;
  const units = [
    ["year", 31536000],
    ["month", 2592000],
    ["week", 604800],
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
  ];
  for (const [unit, sec] of units)
    if (Math.abs(diff) >= sec)
      return rtf ? rtf.format(Math.round(diff / sec), unit) : "";
  return "vừa xong";
}
export const wordCount = (t) => (t?.trim() ? t.trim().split(/\s+/).length : 0);
// Ước lượng thời lượng nói: khoảng 160 chữ mỗi phút với giọng kể chậm rãi.
export function speakingTime(words) {
  if (!words) return "";
  const minutes = words / 160;
  return minutes < 1
    ? "dưới 1 phút nói"
    : `khoảng ${Math.round(minutes)} phút nói`;
}
// Bỏ các dòng ghi máy (Nguồn:, Vòng:, Trụ cột:…) để đoạn trích đọc như lời người.
const META =
  /^(Nguồn|Vòng|Trụ cột|Nghiên cứu|Video bằng chứng|Tia lửa|Khung gốc)\b[^:\n]{0,40}:/;
export function snippet(text, length = 150) {
  const clean = String(text || "")
    .split("\n")
    .filter(
      (l) => !META.test(l.trim()) && !/^\s+(Gợi ý|Khán giả|Khung)/.test(l),
    )
    .join(" ")
    .replace(/\*\*/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return clean.length > length
    ? `${clean.slice(0, length).replace(/\s+\S*$/, "")}…`
    : clean;
}
// Đọc các dòng ghi máy của ý tưởng từ nghiên cứu: kênh nguồn và hệ số vượt trội.
export function researchMeta(v) {
  const first = String(v?.notes || "").split("\n")[0] || "";
  const m = /^Nguồn:\s*(.+)$/.exec(first);
  if (!m) return null;
  const ratio = /(\d+(?:[.,]\d+)?)\s*×/.exec(m[1]);
  return {
    source: m[1].replace(/\s*·.*$/, "").replace(/^Kênh\s+/, ""),
    ratio: ratio ? ratio[1] : null,
  };
}

export function pipeline(videos, now = Date.now()) {
  const counts = Object.fromEntries(
    STAGES.map((s) => [s, videos.filter((v) => visible(v, s)).length]),
  );
  const month = videos.filter(
    (v) =>
      visible(v, "published") &&
      v.published_at &&
      now - Date.parse(v.published_at) < 30 * 86400000,
  ).length;
  return { counts, month };
}
export function continueItem(videos) {
  return (
    videos
      .filter((v) => ["ideas", "script", "editing"].some((s) => visible(v, s)))
      .sort((a, b) =>
        String(b.updated_at || b.created_at).localeCompare(
          String(a.updated_at || a.created_at),
        ),
      )[0] || null
  );
}
// Một việc nên làm tiếp, theo thứ tự tài liệu 06: chọn chủ đề, viết kịch bản, rồi ý tưởng.
export function nextAction({ videos, topics = [], now = Date.now() }) {
  const live = (s) => videos.filter((v) => visible(v, s));
  const weekStart = now - 7 * 86400000;
  const pickedThisWeek = live("ideas")
    .concat(live("script"))
    .some((v) => fromResearch(v) && Date.parse(v.created_at) > weekStart);
  if (topics.length && !pickedThisWeek)
    return {
      text: `Bản tin tuần có ${topics.length} chủ đề mới. Đọc khoảng 15 phút rồi chọn 2 đến 3 chủ đề đáng làm.`,
      label: "Đọc bản tin tuần",
      attrs: 'data-go="research"',
    };
  const scripts = live("script");
  if (scripts.length) {
    const latest = continueItem(scripts);
    return {
      text: `Có ${scripts.length} kịch bản đang viết. Hoàn thành một kịch bản là một video tiến gần tới ngày đăng.`,
      label: "Viết tiếp kịch bản",
      attrs: `data-open="${esc(latest.id)}" data-stage="script"`,
    };
  }
  const ideas = live("ideas");
  if (ideas.length)
    return {
      text: `${ideas.length} ý tưởng đang chờ. Chọn một ý tưởng đủ chín và chuyển sang kịch bản.`,
      label: "Mở Kho ý tưởng",
      attrs: 'data-go="ideas"',
    };
  return {
    text: "Bắt đầu bằng một ý tưởng: bấm micro và nói điều anh đang nghĩ, AI sẽ gợi ý tiêu đề.",
    label: "",
    attrs: "",
  };
}

// Chủ đề tuần rút gọn cho màn Hôm nay.
export function topicSummary(group) {
  const vids = group.videos || [];
  const ratios = vids
    .map((v) => Number(v.analysis?.view_ratio))
    .filter((n) => Number.isFinite(n) && n > 0);
  const tally = { core: 0, adjacent: 0 };
  for (const v of vids)
    if (v.analysis?.circle in tally) tally[v.analysis.circle]++;
  const circle =
    tally.core || tally.adjacent
      ? tally.core >= tally.adjacent
        ? "core"
        : "adjacent"
      : null;
  const lead = vids[0];
  return {
    title: group.topic?.title || lead?.data?.title || "Chủ đề tuần",
    why: group.topic?.why || "",
    pillar: group.topic?.pillar || "",
    evidence: vids.length,
    best: ratios.length ? Math.max(...ratios) : null,
    circle,
    channels: [
      ...new Set(vids.map((v) => v.data?.channel).filter(Boolean)),
    ].slice(0, 3),
  };
}
const num = (n, d = 1) =>
  Number(n).toLocaleString("vi-VN", { maximumFractionDigits: d });
const icon = (d) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const ARROW = "M5 12h14 M14 7l5 5-5 5";
const SHUFFLE = "M16 3h5v5 M4 20L21 3 M21 16v5h-5 M15 15l6 6 M4 4l5 5";
const FLAME =
  "M12 22c4.4 0 7-3 7-7 0-3.2-2-5.4-3.2-7.2C15 9.6 14 10.6 13 10.6 13 7.4 11.6 4.4 8.8 2c0 4.2-3.8 6.4-3.8 13 0 4 3 7 7 7z M12 22c-1.7 0-3-1.3-3-3.2 0-2 1.6-3 3-4.8 1.4 1.8 3 2.8 3 4.8 0 1.9-1.3 3.2-3 3.2z";
const CIRCLE = { core: "Vòng lõi", adjacent: "Vòng lân cận" };

export function topicCards(state, now = Date.now()) {
  if (state.status === "loading")
    return `<div class="home-topics is-loading" aria-busy="true">${[1, 2, 3]
      .map(
        () =>
          '<article class="home-topic skeleton" aria-hidden="true"><i></i><i></i><i></i></article>',
      )
      .join("")}</div>`;
  const topics = (state.topics || []).slice(0, 3).map(topicSummary);
  if (!topics.length) {
    const when = state.next
      ? state.next.toLocaleString("vi-VN", {
          weekday: "long",
          hour: "2-digit",
          minute: "2-digit",
          day: "numeric",
          month: "numeric",
        })
      : "Chủ nhật";
    return `<div class="home-empty-topics"><span class="home-empty-mark">${icon(FLAME)}</span><div><h3>Bản tin tuần chưa có chủ đề mới</h3><p>${
      state.status === "error"
        ? "Chưa tải được dữ liệu nghiên cứu. Kiểm tra mạng rồi mở lại màn Nghiên cứu."
        : `Lượt nghiên cứu tuần tự chạy ${esc(when)}. Trong lúc chờ, anh có thể tự nghiên cứu một chủ đề.`
    }</p><button type="button" data-go="research">Mở Nghiên cứu ${icon(ARROW)}</button></div></div>`;
  }
  // Ghi rõ chủ đề lấy từ lượt ngày nào: lịch Chủ nhật lỡ thì anh không tưởng lầm chủ đề cũ là của tuần này.
  const runAt = new Date(state.runAt || "");
  const runDay = Number.isNaN(runAt.getTime())
    ? ""
    : `${runAt.getDate()}/${runAt.getMonth() + 1}`;
  const runNote = !runDay
    ? ""
    : weeklyStale(state, now)
      ? `<p class="home-run is-stale">Đây là chủ đề của lượt nghiên cứu ngày ${runDay}. Đã hơn 8 ngày chưa có lượt tuần mới, anh mở màn Nghiên cứu để chạy lượt tuần hoặc xem lịch chạy.</p>`
      : `<p class="home-run">Từ lượt nghiên cứu ngày ${runDay}.</p>`;
  return `${runNote}<ol class="home-topics">${topics
    .map(
      (t, i) =>
        `<li class="home-topic" style="--i:${i}"><button type="button" class="home-topic-hit" data-go="research" aria-label="Xem bằng chứng chủ đề ${esc(t.title)}"></button><div class="home-topic-top"><span class="home-topic-no">${String(i + 1).padStart(2, "0")}</span>${t.pillar ? `<span class="home-chip home-chip-pillar">${esc(t.pillar)}</span>` : ""}${t.circle ? `<span class="home-chip home-chip-${t.circle}">${CIRCLE[t.circle]}</span>` : ""}</div><h3>${esc(t.title)}</h3>${t.why ? `<p>${esc(t.why)}</p>` : ""}<div class="home-topic-meta"><span><b>${t.evidence}</b> video bằng chứng</span>${t.best ? `<span class="home-ratio">×${num(t.best)} <small>mức thường</small></span>` : ""}</div>${t.channels.length ? `<div class="home-topic-channels">${t.channels.map((c) => `<span>${esc(c)}</span>`).join("")}</div>` : ""}<span class="home-topic-go" aria-hidden="true">Xem bằng chứng ${icon(ARROW)}</span></li>`,
    )
    .join(
      "",
    )}</ol>${(state.topics || []).length > 3 ? `<button type="button" class="home-more" data-go="research">Xem đủ ${state.topics.length} chủ đề ${icon(ARROW)}</button>` : ""}`;
}

export function pipelineHTML({ counts, month }) {
  const total = STAGES.reduce((n, s) => n + counts[s], 0) || 1;
  return `<section class="home-card home-pipeline" aria-labelledby="pipeline-title"><header><h2 id="pipeline-title">Dây chuyền sản xuất</h2><span class="muted">${month ? `${month} video đăng trong 30 ngày` : "Chưa có video đăng trong 30 ngày"}</span></header><ol class="pipeline-track">${STAGES.map(
    (s, i) =>
      `<li style="--i:${i};--share:${Math.round((counts[s] / total) * 100)}%"><button type="button" class="pipeline-stop stage-${s}" data-go="${s}"><span class="pipeline-count" data-count="${counts[s]}">${counts[s]}</span><span class="pipeline-label">${STAGE_NAMES[s]}</span></button></li>`,
  ).join("")}</ol></section>`;
}

export function continueHTML(item, now = Date.now()) {
  if (!item)
    return `<section class="home-card home-continue is-empty"><header><h2>Làm tiếp</h2></header><p class="muted">Chưa có ý tưởng nào đang làm. Ý tưởng đầu tiên sẽ hiện ở đây để anh mở lại bằng một chạm.</p></section>`;
  const stage = displayStage(item.stage);
  const text = stage === "ideas" ? item.notes : item.script || item.notes;
  const words = wordCount(stage === "ideas" ? item.notes : item.script);
  return `<section class="home-card home-continue" aria-labelledby="continue-title"><header><h2 id="continue-title">Làm tiếp</h2><span class="home-chip stage-chip stage-${stage}">${STAGE_NAMES[stage]}</span></header><h3>${esc(item.title || "Ý tưởng chưa có tiêu đề")}</h3><p>${esc(snippet(text, 160) || "Chưa có nội dung.")}</p><div class="continue-meta"><span>Sửa ${esc(relativeTime(item.updated_at || item.created_at, now))}</span>${words ? `<span>${words.toLocaleString("vi-VN")} chữ${stage !== "ideas" ? ` · ${speakingTime(words)}` : ""}</span>` : ""}</div><button type="button" class="primary-soft" data-open="${esc(item.id)}" data-stage="${stage}">Mở tiếp ${icon(ARROW)}</button></section>`;
}

export function sparkHTML(spark) {
  return `<section class="home-card spark-card" aria-labelledby="spark-title"><header><h2 id="spark-title"><span class="spark-flame">${icon(FLAME)}</span>Tia lửa hôm nay</h2><span class="home-chip home-chip-pillar">${esc(spark.pillar)}</span></header><blockquote class="spark-text" aria-live="polite">${esc(spark.text)}</blockquote><p class="muted">Một câu chuyện thật của anh là nguyên liệu tốt nhất cho video Champion.</p><div class="card-actions"><button type="button" data-action="spark-next">${icon(SHUFFLE)} Câu khác</button><button type="button" class="primary-soft" data-action="spark-write">Trả lời thành ý tưởng ${icon(ARROW)}</button></div></section>`;
}

// Dòng nguồn dưới tiêu đề: khung thật ghi video gốc làm bằng chứng, khung mẫu ghi rõ là mẫu.
export function remixSourceHTML(remix) {
  if (!remix?.real)
    return `<small class="remix-source"><span class="remix-kind">Khung mẫu</span> Có sẵn trong app, chưa lấy từ lượt nghiên cứu.</small>`;
  const s = remix.source || {};
  const parts = [];
  if (s.title)
    parts.push(
      s.url
        ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">“${esc(s.title)}”</a>`
        : `“${esc(s.title)}”`,
    );
  if (s.channel) parts.push(esc(s.channel));
  if (s.ratio) parts.push(`×${num(s.ratio)} mức thường`);
  if (remix.count > 1) parts.push(`gặp ở ${remix.count} video`);
  return `<small class="remix-source"><span class="remix-kind is-real">Khung thật</span> ${parts.join(" · ")}</small>`;
}
// Kho khung thật lớn dần qua mỗi lượt nghiên cứu tuần; chưa tải xong thì chưa nói gì.
export function remixPoolHTML(pool) {
  if (!pool) return "";
  if (!pool.frames.length)
    return `<p class="remix-pool">Chưa có khung thật. Mỗi lượt nghiên cứu tuần sẽ tự gom thêm khung vào đây.</p>`;
  const at = new Date(pool.latest || "");
  const when = Number.isNaN(at.getTime())
    ? ""
    : `, mới nhất ngày ${at.getDate()}/${at.getMonth() + 1}`;
  return `<p class="remix-pool"><b>${pool.frames.length}</b> khung thật trong kho, gom từ ${pool.videos} video được đề xuất${when}.</p>`;
}
export function remixHTML(remix, pool = null) {
  return `<section class="home-card remix-card" aria-labelledby="remix-title"><header><h2 id="remix-title">Mượn khung tiêu đề</h2><span class="muted">Khung đang chạy ở kênh nước ngoài, viết lại cho Champion</span></header><div class="remix-stage" aria-live="polite"><span class="remix-frame">${esc(remix.frame)}</span><strong class="remix-title">${esc(remix.title)}</strong>${remixSourceHTML(remix)}</div>${remixPoolHTML(
    pool,
  )}<div class="card-actions"><button type="button" data-action="remix-next">${icon(SHUFFLE)} Quay khung khác</button><button type="button" class="primary-soft" data-action="remix-save">Lưu thành ý tưởng ${icon(ARROW)}</button></div></section>`;
}

// Lời dẫn và nút hành động của phần mở đầu: dựng riêng để cập nhật khi bản tin tuần vừa tải xong.
export function homeBriefHTML(ctx) {
  const now = ctx.now || new Date();
  // Lượt tuần đã lỡ thì chủ đề không còn "mới": lời dẫn chuyển sang kịch bản hay ý tưởng đang chờ.
  const action = nextAction({
    videos: ctx.videos,
    topics: weeklyStale(ctx.weekly, now.getTime())
      ? []
      : ctx.weekly.topics || [],
    now: now.getTime(),
  });
  return `<p class="home-lead">${esc(action.text)}</p>
  <div class="home-actions"><button class="primary" data-action="add"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 5v14 M5 12h14"/></svg> Thêm ý tưởng</button>${action.label ? `<button type="button" class="home-next" ${action.attrs}>${esc(action.label)} ${icon(ARROW)}</button>` : ""}</div>`;
}
export function homeHTML(ctx) {
  const now = ctx.now || new Date();
  return `<section class="home" aria-labelledby="home-title">
<header class="home-hero" style="--i:0">
  <span class="home-hero-mark" aria-hidden="true">${isoWeek(now)}</span>
  <p class="home-issue"><span>Số ${isoWeek(now)}</span><span>Tuần ${weekRange(now)}</span><span class="home-issue-brand">Xưởng nội dung Champion</span></p>
  <p class="home-greeting">${greeting(now)}.</p>
  <h1 id="home-title">Tuần này làm gì?</h1>
  <div id="home-brief">${homeBriefHTML(ctx)}</div>
</header>
<div class="home-grid" style="--i:1">
  <section class="home-weekly" aria-labelledby="weekly-title"><header class="home-section-head"><h2 id="weekly-title">Bản tin tuần</h2><button type="button" class="link-button" data-go="research">Mở Nghiên cứu ${icon(ARROW)}</button></header><div id="home-weekly">${topicCards(ctx.weekly, now.getTime())}</div></section>
  <div class="home-side">${continueHTML(ctx.current, now.getTime())}${pipelineHTML(pipeline(ctx.videos, now.getTime()))}${ctx.balance || ""}</div>
</div>
<header class="home-section-head home-studio-head" style="--i:2"><h2>Xưởng sáng tạo</h2><span class="muted">Chạy ngay trên máy, không tốn hạn mức AI</span></header>
<div class="home-studio" style="--i:3">${sparkHTML(ctx.spark)}${remixHTML(ctx.remix, ctx.weekly.status === "ready" ? ctx.weekly.pool : null)}</div>
</section>`;
}
