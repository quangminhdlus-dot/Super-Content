import Anthropic from "@anthropic-ai/sdk";
import { ResearchError } from "./validation.js";
import { CLAUDE_MODELS } from "./llm.js";
// AI đọc ảnh anh dán vào ô nội dung ý tưởng và trả lại chữ để chèn vào ô.
// Khóa chỉ nằm trên máy chủ Render; trình duyệt chỉ gửi ảnh kèm phiên đăng nhập.

export const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
export const MAX_IMAGE_TEXT = 20000;
const TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

export const IMAGE_TEXT_PROMPT = [
  "Bạn chép lại chữ trong ảnh để dán vào ô ghi chú ý tưởng video.",
  "Chép nguyên văn mọi chữ đọc được, giữ đúng ngôn ngữ gốc, dấu tiếng Việt, thứ tự và chỗ xuống dòng. Không dịch, không tóm tắt, không thêm lời bình.",
  "Bảng thì chép thành bảng Markdown (| cột | cột |, có dòng --- dưới hàng tiêu đề), giữ đủ hàng và cột.",
  "Danh sách thì giữ gạch đầu dòng hoặc số thứ tự.",
  "Bỏ qua chữ của giao diện xung quanh như thanh menu, nút bấm, thanh tác vụ, trừ khi đó là nội dung chính của ảnh.",
  "Nếu ảnh không có chữ, viết một câu tiếng Việt bắt đầu bằng \"Ảnh: \" mô tả ảnh.",
  "Chỉ trả về phần chữ, không bọc trong khối mã.",
].join("\n");

export function validateImage(bytes, contentType) {
  const type = String(contentType || "").split(";")[0].trim().toLowerCase();
  if (!TYPES.has(type))
    throw new ResearchError("IMAGE_TYPE", "Chỉ đọc được ảnh PNG, JPEG, WebP hoặc GIF.", 415);
  if (!bytes?.length) throw new ResearchError("IMAGE_EMPTY", "Ảnh trống.", 400);
  if (bytes.length > MAX_IMAGE_BYTES)
    throw new ResearchError("BODY_LIMIT", "Ảnh lớn hơn 6 MB.", 413);
  return type;
}

const clean = (text) =>
  String(text || "")
    .replace(/^```[a-z]*\n?/i, "")
    .replace(/\n?```\s*$/, "")
    .trim()
    .slice(0, MAX_IMAGE_TEXT);

// provider: "claude" khi AI_PROVIDER=claude và có khóa Claude, nếu không dùng OpenAI.
export function createImageReader({ provider, openaiKey, openaiModel, anthropicKey, fetcher = fetch }) {
  const configured = provider === "claude" ? Boolean(anthropicKey) : Boolean(openaiKey);
  return {
    configured,
    async read(bytes, contentType, signal) {
      if (!configured)
        throw new ResearchError("IMAGE_AI_CONFIG", "Máy chủ chưa bật AI đọc ảnh.", 503);
      const type = validateImage(bytes, contentType);
      const base64 = Buffer.from(bytes).toString("base64");
      const timeout = AbortSignal.timeout(60000);
      const abort = signal ? AbortSignal.any([signal, timeout]) : timeout;
      let text;
      try {
        if (provider === "claude") {
          const client = new Anthropic({ apiKey: anthropicKey, fetch: fetcher, maxRetries: 1, timeout: 60000 });
          const response = await client.messages.create(
            {
              model: CLAUDE_MODELS.smart,
              max_tokens: 12000,
              system: IMAGE_TEXT_PROMPT,
              output_config: { effort: "low" },
              messages: [
                {
                  role: "user",
                  content: [
                    { type: "image", source: { type: "base64", media_type: type, data: base64 } },
                    { type: "text", text: "Chép lại chữ trong ảnh này." },
                  ],
                },
              ],
            },
            { signal: abort },
          );
          if (response.stop_reason === "refusal") throw new Error("AI_REFUSAL");
          text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("\n");
        } else {
          const response = await fetcher("https://api.openai.com/v1/responses", {
            method: "POST",
            headers: { Authorization: `Bearer ${openaiKey}`, "Content-Type": "application/json" },
            signal: abort,
            body: JSON.stringify({
              model: openaiModel || "gpt-4.1-mini",
              max_output_tokens: 8000,
              instructions: IMAGE_TEXT_PROMPT,
              input: [
                {
                  role: "user",
                  content: [
                    { type: "input_text", text: "Chép lại chữ trong ảnh này." },
                    { type: "input_image", image_url: `data:${type};base64,${base64}`, detail: "high" },
                  ],
                },
              ],
            }),
          });
          if (!response.ok) throw new Error("AI_API " + response.status);
          const body = await response.json();
          text = body.output
            ?.flatMap((o) => o.content || [])
            .filter((x) => x.type === "output_text")
            .map((x) => x.text)
            .join("\n");
        }
      } catch (error) {
        if (signal?.aborted) throw error;
        throw new ResearchError("IMAGE_AI_FAILED", "AI chưa đọc được ảnh. Thử lại sau.", 503);
      }
      const result = clean(text);
      if (!result) throw new ResearchError("IMAGE_AI_EMPTY", "AI không đọc ra chữ nào trong ảnh.", 422);
      return { text: result };
    },
  };
}
