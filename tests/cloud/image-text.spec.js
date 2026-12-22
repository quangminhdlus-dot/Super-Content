import { test, expect } from "@playwright/test";

// Đăng nhập giả lập rồi dán ảnh vào ô nội dung: AI (giả lập) đọc ra bảng và chèn đúng chỗ con trỏ.
test("dán ảnh vào ô nội dung: AI đọc thành chữ, bảng thành bảng, chèn tại con trỏ", async ({ page }) => {
  const id = "00000000-0000-0000-0000-000000000001";
  const user = { id, email: "a@example.com", aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
  const rows = new Map();
  await page.route("https://content-test.supabase.co/**", async (route) => {
    const request = route.request(), url = request.url();
    const reply = (data) => route.fulfill({ json: data, headers: { "access-control-allow-origin": "*" } });
    if (url.includes("/auth/v1/token")) {
      const token = ["eyJhbGciOiJIUzI1NiJ9", Buffer.from(JSON.stringify({ sub: id, exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url"), "signature"].join(".");
      return reply({ access_token: token, refresh_token: "r", expires_in: 3600, token_type: "bearer", user });
    }
    if (url.includes("/auth/v1/user")) return reply(user);
    if (url.includes("/rpc/save_content_video")) {
      const { payload, expected_revision } = request.postDataJSON();
      const next = { ...payload, revision: expected_revision + 1 };
      rows.set(next.id, next);
      return reply([next]);
    }
    if (url.includes("/rest/v1/content_videos")) return reply([...rows.values()]);
    if (url.includes("/storage/v1/object/list/")) return reply([]);
    return reply({});
  });
  let received;
  await page.route("https://research-api.example/api/image/text", async (route) => {
    received = { type: route.request().headers()["content-type"], auth: route.request().headers().authorization, bytes: route.request().postDataBuffer()?.length };
    await new Promise((r) => setTimeout(r, 300));
    return route.fulfill({ json: { text: "| Việc | Giờ |\n| --- | --- |\n| Đọc sách | 6:00 |" }, headers: { "access-control-allow-origin": "*" } });
  });
  await page.goto("./");
  await page.getByRole("button", { name: "Cài đặt", exact: true }).click();
  await page.locator("[name=email]").fill("a@example.com");
  await page.locator("[name=password]").fill("example-password");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page.locator("dialog")).not.toBeVisible();

  await page.getByRole("button", { name: "Thêm ý tưởng", exact: true }).click();
  await page.locator("#new-idea-title").fill("Ý tưởng có bảng");
  await page.locator("#new-idea-content").fill("Mở đầu\nKết");
  await page.locator("#new-idea-content").evaluate((el) => el.setSelectionRange(6, 6));
  await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 200;
    canvas.height = 100;
    canvas.getContext("2d").fillRect(0, 0, 200, 100);
    const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
    const data = new DataTransfer();
    data.items.add(new File([blob], "bang.png", { type: "image/png" }));
    document.activeElement.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(page.locator("#new-idea-content")).toHaveValue(/AI đang đọc ảnh/);
  // Bấm lưu ngay khi AI còn đang đọc: ý tưởng chờ AI xong rồi mới lưu, không dính chữ chờ.
  await page.getByRole("button", { name: "Lưu ý tưởng" }).click();
  await expect.poll(() => [...rows.values()][0]?.notes).toBe("Mở đầu\n| Việc | Giờ |\n| --- | --- |\n| Đọc sách | 6:00 |\nKết");
  expect(received.auth).toMatch(/^Bearer /);
  expect(received.type).toMatch(/^image\//);
  expect(received.bytes).toBeGreaterThan(0);
  await expect(page.locator("#new-idea-images img")).toHaveCount(0);
});
