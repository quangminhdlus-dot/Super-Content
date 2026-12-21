import { test } from "node:test";
import assert from "node:assert/strict";
import { ideaPlainText, ideaHtml } from "../src/idea-copy.js";
import { createVideo, transition } from "../src/model.js";

test("sao chép toàn bộ ý tưởng gồm tiêu đề, nội dung, nguồn, ghi chú hậu kỳ và số ảnh", () => {
  const v = {
    ...createVideo("Học hỏi nhưng đừng hạ thấp giá trị bản thân"),
    notes: "Dòng một\nDòng hai",
    source_url: "https://youtu.be/abc\nhttps://example.com/x",
    postproduction_notes: "Cắt nhanh",
  };
  assert.equal(
    ideaPlainText(v, 2),
    "Tiêu đề:\nHọc hỏi nhưng đừng hạ thấp giá trị bản thân\n\nNội dung ý tưởng:\nDòng một\nDòng hai\n\nNguồn tham khảo:\nhttps://youtu.be/abc\nhttps://example.com/x\n\nGhi chú hậu kỳ:\nCắt nhanh\n\nẢnh đính kèm: 2 ảnh",
  );
});

test("ở công đoạn kịch bản, kịch bản đứng trước ghi chú ý tưởng; mục trống bị bỏ", () => {
  const v = { ...transition({ ...createVideo("T"), notes: "Ý" }, "script"), notes: "Ghi chú" };
  assert.equal(ideaPlainText(v), "Tiêu đề:\nT\n\nNội dung kịch bản:\nÝ\n\nGhi chú ý tưởng:\nGhi chú");
  assert.equal(ideaPlainText(createVideo("")), "");
});

test("bản HTML thoát ký tự đặc biệt và kèm ảnh", () => {
  const html = ideaHtml("A <b>\n\nB & C", ["data:image/png;base64,xx"]);
  assert.equal(html, '<div><p>A &lt;b&gt;</p><p>B &amp; C</p><p><img src="data:image/png;base64,xx" style="max-width:100%"></p></div>');
});
