import { test, expect } from "@playwright/test";

// Giao diện mới (React + TypeScript) ở đường dẫn moi/: đăng nhập bắt buộc, nút sáng tối có nhớ.
const shots = process.env.SCREENSHOT_DIR;
const user = {
  id: "00000000-0000-0000-0000-000000000001",
  email: "anh@example.com",
  aud: "authenticated",
  role: "authenticated",
  app_metadata: {},
  user_metadata: {},
  created_at: new Date().toISOString(),
};
const PASSWORD = "dung-mat-khau";

async function mockSupabase(page) {
  await page.route("https://content-test.supabase.co/**", async (route) => {
    const request = route.request(),
      url = request.url();
    const headers = { "access-control-allow-origin": "*" };
    if (url.includes("/auth/v1/token")) {
      if (request.postDataJSON()?.password !== PASSWORD)
        return route.fulfill({
          status: 400,
          headers,
          json: {
            error: "invalid_grant",
            error_description: "Invalid login credentials",
            code: "invalid_credentials",
            msg: "Invalid login credentials",
          },
        });
      const token = [
        "eyJhbGciOiJIUzI1NiJ9",
        Buffer.from(
          JSON.stringify({ sub: user.id, exp: Math.floor(Date.now() / 1000) + 3600 }),
        ).toString("base64url"),
        "signature",
      ].join(".");
      return route.fulfill({
        headers,
        json: {
          access_token: token,
          refresh_token: "test-refresh",
          expires_in: 3600,
          token_type: "bearer",
          user,
        },
      });
    }
    if (url.includes("/auth/v1/user")) return route.fulfill({ headers, json: user });
    if (url.includes("/auth/v1/logout")) return route.fulfill({ status: 204, headers, body: "" });
    return route.fulfill({ headers, json: [] });
  });
}

async function login(page, password = PASSWORD) {
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Mật khẩu").fill(password);
  await page.getByRole("button", { name: "Đăng nhập" }).click();
}

async function noHorizontalOverflow(page) {
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  const viewport = page.viewportSize().width;
  expect(width).toBeLessThanOrEqual(viewport);
}

test.describe("giao diện mới, máy tính 1440 × 900", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("chưa đăng nhập chỉ thấy màn hình đăng nhập, không có kho trống giả", async ({ page }) => {
    await mockSupabase(page);
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("moi/");
    await expect(page.getByRole("heading", { name: "Super Content" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Các màn hình" })).toHaveCount(0);
    await expect(page.getByText(/trải nghiệm/i)).toHaveCount(0);
    if (shots) await page.screenshot({ path: `${shots}/may-tinh-1-dang-nhap-sang.png` });
  });

  test("sai mật khẩu thì báo lỗi tiếng Việt", async ({ page }) => {
    await mockSupabase(page);
    await page.goto("moi/");
    await login(page, "sai-mat-khau");
    await expect(page.getByRole("alert")).toHaveText("Email hoặc mật khẩu chưa đúng.");
  });

  test("đăng nhập, đi qua các màn hình, chuyển sáng tối và nhớ lựa chọn", async ({ page }) => {
    await mockSupabase(page);
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("moi/");
    await login(page);
    await expect(page.getByRole("heading", { level: 1, name: "Bản tin tuần" })).toBeVisible();
    await expect(page.getByText(user.email)).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "sang");
    await noHorizontalOverflow(page);
    if (shots) await page.screenshot({ path: `${shots}/may-tinh-2-ban-tin-sang.png` });

    await page.getByRole("link", { name: "Kho ý tưởng" }).click();
    await expect(page).toHaveURL(/#\/kho-y-tuong$/);
    await expect(page.getByRole("heading", { level: 1, name: "Kho ý tưởng" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Kho ý tưởng" })).toHaveAttribute("aria-current", "page");

    await page.getByRole("button", { name: /Chuyển sang kiểu tối/ }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "toi");
    const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(background).toBe("rgb(15, 18, 22)");
    if (shots) await page.screenshot({ path: `${shots}/may-tinh-3-kho-y-tuong-toi.png` });

    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "Kho ý tưởng" })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "toi");

    await page.getByRole("button", { name: /Chuyển sang kiểu sáng/ }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "sang");

    await page.getByRole("button", { name: "Đăng xuất" }).click();
    await expect(page.getByLabel("Mật khẩu")).toBeVisible();
  });
});

test.describe("giao diện mới, điện thoại 390 × 844", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("đọc và bấm được trên điện thoại", async ({ page }) => {
    await mockSupabase(page);
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("moi/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "toi");
    await noHorizontalOverflow(page);
    if (shots) await page.screenshot({ path: `${shots}/dien-thoai-1-dang-nhap-toi.png` });
    await login(page);
    await expect(page.getByRole("heading", { level: 1, name: "Bản tin tuần" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Radar video vượt trội" })).toBeHidden();
    await noHorizontalOverflow(page);
    if (shots) await page.screenshot({ path: `${shots}/dien-thoai-2-ban-tin-toi.png` });

    await page.getByRole("button", { name: "Mục lục" }).tap();
    await expect(page.getByRole("link", { name: "Radar video vượt trội" })).toBeVisible();
    if (shots) await page.screenshot({ path: `${shots}/dien-thoai-3-muc-luc-mo.png` });
    await page.getByRole("link", { name: "Radar video vượt trội" }).tap();
    await expect(page.getByRole("heading", { level: 1, name: "Radar video vượt trội" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Mục lục" })).toHaveAttribute("aria-expanded", "false");
    await noHorizontalOverflow(page);
    if (shots) await page.screenshot({ path: `${shots}/dien-thoai-4-radar-toi.png` });
  });
});
