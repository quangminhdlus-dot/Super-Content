export const STAGES = ["ideas", "script", "editing", "published"];
export const LABELS = [
  "Kho ý tưởng",
  "Lên kịch bản",
  "Hoàn thiện",
  "Đã xuất bản",
];
export function createVideo(title, userId = null) {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    user_id: userId,
    title: title.trim(),
    stage: "ideas",
    source_url: "",
    notes: "",
    script: "",
    postproduction_notes: "",
    draft_url: "",
    youtube_url: "",
    created_at: now,
    updated_at: now,
    published_at: null,
    archived_at: null,
    deleted_at: null,
    purged_at: null,
    revision: 0,
  };
}
export const normalize = (title) =>
  title.trim().normalize("NFC").toLocaleLowerCase("vi").replace(/\s+/g, " ");
export function parseTitles(text, videos) {
  const seen = new Set(
    videos.filter((v) => !v.purged_at).map((v) => normalize(v.title)),
  );
  return text
    .split(/\r?\n/)
    .map((t) => t.trim())
    .filter(Boolean)
    .map((title) => {
      const duplicate = seen.has(normalize(title));
      seen.add(normalize(title));
      return { title, duplicate };
    });
}
export function transition(video, stage) {
  if (!STAGES.includes(stage)) throw new Error("Công đoạn không hợp lệ");
  const moveIdeaText = video.stage === "ideas" && stage === "script" &&
    !video.script?.trim() && video.notes?.trim();
  return {
    ...video,
    ...(moveIdeaText ? {script: video.notes, notes: ""} : {}),
    stage,
    published_at:
      stage === "published"
        ? video.stage === "published" ? video.published_at || new Date().toISOString() : new Date().toISOString()
        : video.published_at,
  };
}
export function displayStage(stage) {
  return stage === "filming" ? "script" : stage;
}
export function visible(v, view) {
  if (v.purged_at) return false;
  if (view === "trash") return !!v.deleted_at;
  if (v.deleted_at) return false;
  if (view === "archive") return !!v.archived_at;
  return !v.archived_at && displayStage(v.stage) === view;
}
// Ideas accepted from research start their notes with "Nguồn: " and keep the YouTube link.
export const fromResearch = (v) =>
  /^Nguồn: /.test(v?.notes || "") &&
  /^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//.test(v?.source_url || "");
// Audience circle of an idea, kept as one line "Vòng: Vòng lõi" / "Vòng: Vòng lân cận" in its notes.
export const CIRCLE_LABEL = { core: "Vòng lõi", adjacent: "Vòng lân cận" };
const CIRCLE_LINE = /^Vòng: (Vòng lõi|Vòng lân cận)[ \t]*$/m;
export function circleOf(v) {
  const m = CIRCLE_LINE.exec(v?.notes || "");
  return m ? (m[1] === CIRCLE_LABEL.core ? "core" : "adjacent") : null;
}
export function setCircle(v, circle) {
  const kept = String(v.notes || "")
    .split("\n")
    .filter((line) => !CIRCLE_LINE.test(line))
    .join("\n")
    .replace(/\n+$/, "");
  const notes = CIRCLE_LABEL[circle]
    ? `${kept}${kept ? "\n" : ""}Vòng: ${CIRCLE_LABEL[circle]}`
    : kept;
  return { ...v, notes };
}
// Compares the circle mix of the 20 newest live ideas/videos with the core target share.
export function circleBalance(videos, target = 70, size = 20) {
  const recent = videos
    .filter((v) => !v.deleted_at && !v.archived_at && !v.purged_at)
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
    .slice(0, size);
  let core = 0,
    adjacent = 0;
  for (const v of recent) {
    const c = circleOf(v);
    if (c === "core") core++;
    else if (c === "adjacent") adjacent++;
  }
  const tagged = core + adjacent,
    share = Math.max(0, Math.min(100, Number(target) || 0)) / 100,
    corePct = tagged ? Math.round((core / tagged) * 100) : null;
  // Smallest number of new ideas of the short circle that brings the mix back to the target.
  let need = null;
  if (tagged && core / tagged < share - 1e-9 && share < 1)
    need = { circle: "core", count: Math.ceil((share * tagged - core) / (1 - share)) };
  else if (tagged && core / tagged > share + 1e-9 && share > 0)
    need = { circle: "adjacent", count: Math.ceil(core / share - tagged) };
  return {
    total: recent.length,
    core,
    adjacent,
    untagged: recent.length - tagged,
    corePct,
    target: Math.round(share * 100),
    need,
  };
}
