// "Đề xuất tuần": the Sunday run's picks, grouped into topics with evidence videos.
const e = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const views = (n) =>
  n == null ? "chưa công khai" : Number(n).toLocaleString("vi-VN");
const day = (value) =>
  value
    ? new Date(value).toLocaleString("vi-VN", {
        weekday: "long",
        day: "numeric",
        month: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";
export const ACTIONS_URL =
  "https://github.com/quangminhdlus-dot/super-content/actions/workflows/weekly-research.yml";
// Latest weekly run present in the proposals (tagged by the server at evaluation time).
export function latestWeekly(proposals) {
  let best = null;
  for (const p of proposals)
    if (
      p.analysis?.weekly_run &&
      (!best || String(p.analysis.weekly_at) > String(best.at))
    )
      best = { id: p.analysis.weekly_run, at: p.analysis.weekly_at };
  return best;
}
export function sourceKinds(videos) {
  const kinds = new Set();
  for (const v of videos)
    for (const s of v.sources || [])
      if (s === "Anh chọn") kinds.add("Anh chọn");
      else if (s === "Trang chủ YouTube") kinds.add("Trang chủ YouTube");
      else if (s.startsWith("Khám phá")) kinds.add("Khám phá kênh mới");
      else if (s.startsWith("Từ khóa")) kinds.add("Từ khóa");
      else if (s.startsWith("Kênh")) kinds.add("Kênh theo dõi");
  return [...kinds];
}
export function weeklyTopics(proposals, run) {
  if (!run) return [];
  const groups = new Map();
  for (const p of proposals) {
    if (p.analysis?.weekly_run !== run.id || p.status !== "suggested") continue;
    const t = p.analysis.topic || {
      id: p.youtube_id,
      title: p.data.title,
      why: "",
      pillar: null,
    };
    const key = `${t.id}`;
    if (!groups.has(key)) groups.set(key, { topic: t, videos: [] });
    groups.get(key).videos.push(p);
  }
  const score = (p) => Number(p.analysis?.score) || 0;
  return [...groups.values()]
    .map((g) => ({
      ...g,
      videos: g.videos.sort((a, b) => score(b) - score(a)),
    }))
    .sort((a, b) => score(b.videos[0]) - score(a.videos[0]));
}
// Next Sunday 18:00 in Vietnam (UTC+7), i.e. 11:00 UTC.
export function nextRun(now = new Date()) {
  const d = new Date(now);
  d.setUTCHours(11, 0, 0, 0);
  const add = (7 - d.getUTCDay()) % 7;
  d.setUTCDate(d.getUTCDate() + add);
  if (d <= now) d.setUTCDate(d.getUTCDate() + 7);
  return d;
}
export function topicNotes(topic, videos) {
  const lines = [
    `Nguồn: ${videos[0]?.data.channel || "Nghiên cứu YouTube"}`,
    `Nghiên cứu: ${topic.why || "Chủ đề từ lượt nghiên cứu tuần."}`,
  ];
  if (topic.pillar) lines.push(`Trụ cột: ${topic.pillar}`);
  // The topic's circle is the one most of its videos belong to; it feeds the idea bank balance bar.
  const tally = { core: 0, adjacent: 0 };
  for (const v of videos)
    if (v.analysis?.circle in tally) tally[v.analysis.circle]++;
  const circle =
    tally.core || tally.adjacent
      ? tally.core >= tally.adjacent
        ? "core"
        : "adjacent"
      : null;
  lines.push("Video bằng chứng:");
  for (const v of videos) {
    const r = v.analysis?.view_ratio;
    lines.push(
      `- ${v.data.title} (${v.data.channel}, ${views(v.data.views)} lượt xem${r ? `, gấp ${Number(r).toFixed(1)} lần trung vị kênh` : ""}): ${v.data.url || `https://www.youtube.com/watch?v=${v.youtube_id}`}`,
    );
    const a = v.analysis || {};
    if (a.debate) lines.push(`  Khán giả bàn luận: ${a.debate}`);
    if (a.title_frame) lines.push(`  Khung tiêu đề: ${a.title_frame}`);
    for (const t of a.champion_titles || [])
      lines.push(`  Gợi ý cho Champion: ${t}`);
  }
  if (circle) lines.push(`Vòng: ${CIRCLES[circle]}`);
  return lines.join("\n");
}
const CIRCLES = { core: "Vòng lõi", adjacent: "Vòng lân cận" };
// The three answers for one video: circle, audience debate, and title ideas for Champion.
export function evidenceDetail(a = {}) {
  const rate = a.comment_rate;
  const rows = [
    `<span class="evidence-tags">${CIRCLES[a.circle] ? `<span class="tag circle-tag circle-${a.circle}">${CIRCLES[a.circle]}</span>` : ""}${rate != null ? `<span class="tag">${Number(rate).toFixed(1)} bình luận / 1.000 lượt xem</span>` : ""}</span>`,
  ];
  if (a.debate)
    rows.push(
      `<span class="evidence-line"><b>Khán giả bàn luận:</b> ${e(a.debate)}</span>`,
    );
  if (a.title_frame)
    rows.push(
      `<span class="evidence-line"><b>Khung tiêu đề:</b> ${e(a.title_frame)}</span>`,
    );
  if (a.champion_titles?.length)
    rows.push(
      `<span class="evidence-line"><b>Gợi ý cho Champion:</b></span><ul class="title-ideas">${a.champion_titles.map((t) => `<li>${e(t)}</li>`).join("")}</ul>`,
    );
  return `<div class="evidence-detail">${rows.join("")}</div>`;
}
export function weeklyHTML({
  proposals,
  jobs = [],
  running,
  canRun,
  now = new Date(),
}) {
  const run = latestWeekly(proposals),
    topics = weeklyTopics(proposals, run),
    job = jobs.find((j) => j.settings?.kind === "weekly"),
    active = job && ["pending", "running", "paused"].includes(job.status),
    stale = !run || now - new Date(run.at) > 8 * 86400000;
  const strip = `<div class="weekly-strip"><div><strong>${run ? `Lượt gần nhất: ${e(day(run.at))}` : "Chưa có lượt tuần nào"}</strong><span>Lượt tới: ${e(day(nextRun(now)))}</span></div><div class="weekly-cost" aria-label="Chi phí lượt tuần"><span>YouTube API: ${job?.api_units ?? 0} đơn vị (miễn phí)</span><span>Tìm kiếm YouTube: ${(job?.settings?.discovery?.length ?? 24) * 2} lần (miễn phí)</span><span>AI: chấm tối đa 15 video, gom chủ đề 1 lượt</span><span>vidIQ: 0 tín dụng</span></div><button class="primary" data-weekly="run" ${running || !canRun ? "disabled" : ""}>${running ? "Đang chạy…" : active ? "Tiếp tục lượt tuần" : "Chạy lượt tuần ngay"}</button></div>`;
  const warn = stale
    ? `<p class="warning weekly-stale">${run ? "Đã hơn 8 ngày chưa có lượt tuần mới." : "Lượt đầu tiên sẽ chạy Chủ nhật 18:00."} Nếu lịch bị lỡ, anh bấm Chạy lượt tuần ngay hoặc xem <a href="${ACTIONS_URL}" target="_blank" rel="noopener noreferrer">lịch chạy trên GitHub</a>.</p>`
    : "";
  const card = ({ topic, videos }) => {
    const kinds = sourceKinds(videos);
    return `<article class="panel topic-card${topic.format === "short" ? " short-card" : ""}" data-topic="${e(topic.id)}"><div class="topic-head"><h3>${e(topic.title)}</h3><div class="topic-tags">${topic.format === "short" ? '<span class="tag">Shorts</span>' : ""}${topic.pillar ? `<span class="tag pillar-tag">${e(topic.pillar)}</span>` : ""}${kinds.map((k) => `<span class="tag source-tag">${e(k)}</span>`).join("")}</div></div>${topic.why ? `<p class="topic-why">${e(topic.why)}</p>` : ""}<ul class="evidence">${videos
      .map((v) => {
        const r = v.analysis?.view_ratio,
          subs = v.analysis?.channel_subscribers;
        return `<li><a href="https://www.youtube.com/watch?v=${encodeURIComponent(v.youtube_id)}" target="_blank" rel="noopener noreferrer">${e(v.data.title)}</a><small>${v.analysis?.starred ? '<b class="starred-tag">★ Anh chọn</b> · ' : ""}${e(v.data.channel)}${subs != null && ["discovery", "home"].includes(v.analysis?.source_kind) ? ` (${e(Number(subs).toLocaleString("vi-VN"))} người đăng ký)` : ""} · ${views(v.data.views)} lượt xem${r ? ` · <b class="ratio">×${Number(r).toFixed(1)}</b> mức thường của kênh` : " · chưa đủ mẫu để so mức thường"}</small>${evidenceDetail(v.analysis)}</li>`;
      })
      .join(
        "",
      )}</ul><div class="topic-actions"><button class="primary" data-weekly="accept" data-topic-id="${e(topic.id)}">Đưa vào Kho ý tưởng</button><button data-weekly="ignore" data-topic-id="${e(topic.id)}">Bỏ qua</button></div></article>`;
  };
  const isShort = (t) => t.topic.format === "short",
    longTopics = topics.filter((t) => !isShort(t)),
    shortTopics = topics.filter(isShort);
  const cards = topics.length
    ? longTopics.map(card).join("") +
      (shortTopics.length
        ? `<h2 class="shorts-heading">Shorts nổi bật <span class="heading-count">${shortTopics.length}</span></h2><p class="muted">Video ngắn được xếp hạng riêng, chỉ so với Shorts của chính kênh đó.</p>${shortTopics.map(card).join("")}`
        : "")
    : `<div class="panel empty"><h3>${run ? "Đã xử lý hết đề xuất của tuần này" : "Chưa có đề xuất tuần"}</h3><p>${run ? "Chủ đề anh đưa vào kho nằm ở Kho ý tưởng với nhãn Nghiên cứu. Lượt tới sẽ có đề xuất mới." : "Mỗi Chủ nhật, máy chủ đọc video 30 ngày gần nhất của các kênh theo dõi và tìm thêm video dài nhiều lượt xem nhất hai tuần qua theo các cụm từ trong Tiêu chuẩn, chấm theo ba câu hỏi (vượt trội, khán giả bàn luận, nằm trong nhóm khán giả), rồi gom thành chủ đề để anh chọn."}</p></div>`;
  return `<section class="page-heading"><div><h1>Đề xuất tuần</h1><p>Tự chạy mỗi Chủ nhật 18:00 từ kênh theo dõi và tìm kiếm kênh mới. Anh chọn chủ đề nào thì chủ đề đó vào Kho ý tưởng.</p></div></section><p id="research-status" role="status" class="muted"></p>${strip}${warn}<div class="topic-list">${cards}</div>`;
}
