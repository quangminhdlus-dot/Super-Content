import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createResearchServer } from "../server/index.js";
import { createImageReader, validateImage, IMAGE_TEXT_PROMPT, MAX_IMAGE_BYTES } from "../server/image-text.js";

const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

test("OpenAI: gửi ảnh dạng data URL kèm lời dặn chép nguyên văn và bảng Markdown, bỏ khối mã", async () => {
  let sent;
  const reader = createImageReader({
    provider: "openai",
    openaiKey: "test-only",
    openaiModel: "gpt-4.1-mini",
    fetcher: async (url, init) => {
      sent = { url, body: JSON.parse(init.body), auth: init.headers.Authorization };
      return new Response(
        JSON.stringify({
          output: [{ content: [{ type: "output_text", text: "```markdown\n| Tên | Số |\n| --- | --- |\n| A | 1 |\n```" }] }],
        }),
      );
    },
  });
  const result = await reader.read(png, "image/png");
  assert.equal(result.text, "| Tên | Số |\n| --- | --- |\n| A | 1 |");
  assert.equal(sent.url, "https://api.openai.com/v1/responses");
  assert.equal(sent.auth, "Bearer test-only");
  assert.equal(sent.body.instructions, IMAGE_TEXT_PROMPT);
  const image = sent.body.input[0].content.find((x) => x.type === "input_image");
  assert.equal(image.image_url, "data:image/png;base64," + png.toString("base64"));
  assert.match(IMAGE_TEXT_PROMPT, /bảng Markdown/);
  assert.match(IMAGE_TEXT_PROMPT, /Không dịch/);
});

test("từ chối ảnh sai loại, ảnh trống, ảnh quá lớn và khi máy chủ chưa có khóa AI", async () => {
  assert.throws(() => validateImage(png, "application/pdf"), /PNG, JPEG/);
  assert.throws(() => validateImage(Buffer.alloc(0), "image/png"), /trống/);
  assert.throws(() => validateImage(Buffer.alloc(MAX_IMAGE_BYTES + 1), "image/png"), /6 MB/);
  const off = createImageReader({ provider: "openai" });
  assert.equal(off.configured, false);
  await assert.rejects(off.read(png, "image/png"), /chưa bật AI đọc ảnh/);
  const failing = createImageReader({ provider: "openai", openaiKey: "k", fetcher: async () => new Response("x", { status: 500 }) });
  await assert.rejects(failing.read(png, "image/png"), /AI chưa đọc được ảnh/);
});

test("đường /api/image/text cần đăng nhập, đúng nguồn, và trả chữ AI đọc được", async (t) => {
  const seen = [];
  const server = createResearchServer({
    allowedOrigins: ["https://app.example"],
    authenticate: async (token) => (token === "valid" ? { id: "a" } : null),
    imageText: {
      configured: true,
      read: async (bytes, type) => {
        seen.push([bytes.length, type]);
        return { text: "Chữ trong ảnh" };
      },
    },
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const url = `http://127.0.0.1:${server.address().port}/api/image/text`;
  const headers = { authorization: "Bearer valid", origin: "https://app.example", "content-type": "image/png" };
  assert.equal((await fetch(url, { method: "POST", headers: { ...headers, authorization: "" }, body: png })).status, 401);
  assert.equal((await fetch(url, { method: "POST", headers: { ...headers, origin: "https://evil.example" }, body: png })).status, 403);
  const ok = await fetch(url, { method: "POST", headers, body: png });
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { text: "Chữ trong ảnh" });
  assert.deepEqual(seen, [[png.length, "image/png"]]);
  const big = await fetch(url, { method: "POST", headers, body: Buffer.alloc(MAX_IMAGE_BYTES + 10) });
  assert.equal(big.status, 413);
});
