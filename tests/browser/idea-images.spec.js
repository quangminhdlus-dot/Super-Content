import { test, expect } from "@playwright/test";

// Dán ảnh bằng một ClipboardEvent thật mang tệp PNG, như khi anh bấm Ctrl+V sau khi chụp màn hình.
async function pasteImage(page, color = "#c2410c") {
  await page.evaluate(async (fill) => {
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 200;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, 320, 200);
    const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
    const data = new DataTransfer();
    data.items.add(new File([blob], "chup-man-hinh.png", { type: "image/png" }));
    const target = document.activeElement || document.body;
    target.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  }, color);
}

test("dán ảnh khi thêm ý tưởng và trong màn ý tưởng, ảnh còn sau khi tải lại, nút sao chép toàn bộ chép đủ nội dung", async ({ page, context, browserName }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("./");
  await page.getByRole("button", { name: "Thêm ý tưởng", exact: true }).click();
  await page.locator("#new-idea-title").fill("Học hỏi nhưng đừng hạ thấp giá trị bản thân");
  await page.locator("#new-idea-content").fill("Quá dễ dãi với người khác là đang đối xử tệ với bản thân mình.");
  await page.locator("#app .image-paste-zone, dialog[open] .image-paste-zone").click();
  await pasteImage(page);
  await expect(page.locator("#new-idea-images img")).toHaveCount(1);
  // Dán vào khung ảnh không được chen chữ vào ô nội dung.
  await expect(page.locator("#new-idea-content")).toHaveValue("Quá dễ dãi với người khác là đang đối xử tệ với bản thân mình.");
  await page.getByRole("button", { name: "Lưu ý tưởng" }).click();

  await page.locator(".video-main").first().click();
  await expect(page.locator("#editor-images img")).toHaveCount(1);
  await page.locator("#app .image-paste-zone, dialog[open] .image-paste-zone").click();
  await pasteImage(page, "#1d4ed8");
  await expect(page.locator("#editor-images img")).toHaveCount(2);

  await page.reload();
  await page.locator(".video-main").first().click();
  await expect(page.locator("#editor-images img")).toHaveCount(2);
  // Ảnh nạp không đồng bộ (loading="lazy", nằm dưới ô viết): chờ ảnh tải xong rồi mới đo kích thước gốc.
  await expect
    .poll(() => page.locator("#editor-images img").first().evaluate((img) => img.naturalWidth))
    .toBe(320);

  await page.getByRole("button", { name: "Sao chép toàn bộ" }).click();
  await expect(page.locator(".copy-all")).toContainText("Đã sao chép");
  const copied = await page.evaluate(async () => {
    const [item] = await navigator.clipboard.read();
    const text = await (await item.getType("text/plain")).text();
    const html = item.types.includes("text/html") ? await (await item.getType("text/html")).text() : "";
    return { text, images: (html.match(/<img /g) || []).length };
  });
  expect(copied.text).toBe(
    "Tiêu đề:\nHọc hỏi nhưng đừng hạ thấp giá trị bản thân\n\nNội dung ý tưởng:\nQuá dễ dãi với người khác là đang đối xử tệ với bản thân mình.\n\nẢnh đính kèm: 2 ảnh",
  );
  expect(copied.images).toBe(2);

  // Nút trên ảnh là biểu tượng, không có chữ.
  await expect(page.locator(".idea-image figcaption button").first()).toHaveText("");
  await page.locator('[data-action="image-copy"]').first().click();
  await expect(page.locator("#toast")).toContainText("Đã chép ảnh");
  const pastedType = await page.evaluate(async () => (await navigator.clipboard.read())[0].types.join(","));
  expect(pastedType).toContain("image/png");

  page.once("dialog", (d) => d.accept());
  await page.locator('[data-action="image-remove"]').first().click();
  await expect(page.locator("#editor-images img")).toHaveCount(1);
});

test("màn hình hẹp: khung ảnh và nút sao chép không làm tràn ngang", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Thêm ý tưởng", exact: true }).click();
  await page.locator("#new-idea-title").fill("Ý tưởng có ảnh");
  await page.getByRole("button", { name: "Lưu ý tưởng" }).click();
  await page.locator(".video-main").first().click();
  await pasteImage(page);
  await expect(page.locator("#editor-images img")).toHaveCount(1);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await expect(page.getByRole("button", { name: "Sao chép toàn bộ" })).toBeVisible();
});

test("dán ảnh vào ô nội dung khi AI chưa dùng được: chữ giữ nguyên, ảnh được giữ ở khung ảnh", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Thêm ý tưởng", exact: true }).click();
  await page.locator("#new-idea-title").fill("Ý tưởng dán vào nội dung");
  await page.getByRole("button", { name: "Lưu ý tưởng" }).click();
  await page.locator(".video-main").first().click();
  await page.locator("#idea-content").fill("Dòng có sẵn");
  await page.locator("#idea-content").focus();
  await pasteImage(page);
  await expect(page.locator("#editor-images img")).toHaveCount(1);
  await expect(page.locator("#idea-content")).toHaveValue("Dòng có sẵn");
  await expect(page.locator("#toast")).toContainText("Ảnh được giữ ở khung Ảnh đính kèm");
});
