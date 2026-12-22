// Gom toàn bộ một ý tưởng (hoặc kịch bản) thành một khối chữ để chép sang nơi khác.
import { referenceLines } from "./reference-links.js";

const section = (heading, body) => {
  const text = String(body ?? "").trim();
  return text ? `${heading}\n${text}` : "";
};

export function ideaPlainText(video, imageCount = 0) {
  const isIdea = (video.stage || "ideas") === "ideas";
  const parts = [
    section("Tiêu đề:", video.title),
    isIdea
      ? section("Nội dung ý tưởng:", video.notes)
      : section("Nội dung kịch bản:", video.script),
    isIdea
      ? section("Kịch bản đã soạn:", video.script)
      : section("Ghi chú ý tưởng:", video.notes),
    section("Nguồn tham khảo:", referenceLines(video.source_url).join("\n")),
    section("Ghi chú hậu kỳ:", video.postproduction_notes),
    imageCount ? `Ảnh đính kèm: ${imageCount} ảnh` : "",
  ];
  return parts.filter(Boolean).join("\n\n");
}

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Bản HTML để dán vào Word, Google Docs, Notion: giữ đoạn và kèm ảnh (data URL).
export function ideaHtml(text, imageDataUrls = []) {
  const blocks = text
    .split(/\n{2,}/)
    .map((b) => `<p>${escapeHtml(b).replace(/\n/g, "<br>")}</p>`)
    .join("");
  const images = imageDataUrls
    .map((src) => `<p><img src="${escapeHtml(src)}" style="max-width:100%"></p>`)
    .join("");
  return `<div>${blocks}${images}</div>`;
}
