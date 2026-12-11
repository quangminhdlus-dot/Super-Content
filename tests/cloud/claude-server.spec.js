import { test, expect } from "@playwright/test";
import { once } from "node:events";
import { createResearchServer } from "../../server/index.js";
import { createVoiceService } from "../../server/voice.js";
import { isClaude, claudeReply, claudeRequest } from "../claude-mock.js";

// The browser talks to the REAL Super Content server code; only the AI providers are mocked.
test("title suggestions go through the real server to Claude Haiku and land in the editor", async ({ page }) => {
  const providerCalls = [];
  const voice = createVoiceService({
    key: "openai-test-only",
    claudeKey: "claude-test-only",
    fetcher: async (url, options) => {
      providerCalls.push(String(url));
      if (!isClaude(url)) return new Response("unexpected", { status: 500 });
      const request = claudeRequest(options);
      expect(request.model).toBe("claude-haiku-5-5");
      expect(request.input.idea).toContain("Đừng chờ động lực");
      return claudeReply({
        title: "Vì sao chờ động lực khiến bạn không hành động?",
        alternatives: [
          "Hành động trước, động lực sẽ đến sau",
          "Cái giá của việc đợi đến khi có hứng thú",
        ],
        framework: "Nghịch lý",
        explanation: "Đảo ngược kỳ vọng về động lực và hành động.",
      });
    },
  });
  const server = createResearchServer({
    voice,
    allowedOrigins: ["http://127.0.0.1:4175"],
    authenticate: async (token) => {
      if (!token) throw new Error("no token");
      return { id: "00000000-0000-0000-0000-000000000001" };
    },
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const local = `http://127.0.0.1:${server.address().port}`;
  try {
    const rows = new Map();
    const user = {
      id: "00000000-0000-0000-0000-000000000001",
      email: "editor@example.com",
      aud: "authenticated", role: "authenticated",
      app_metadata: {}, user_metadata: {},
      created_at: new Date().toISOString(),
    };
    await page.route("https://content-test.supabase.co/**", (route) => {
      const request = route.request(), url = request.url();
      const reply = (data) => route.fulfill({ json: data, headers: { "access-control-allow-origin": "*" } });
      if (url.includes("/auth/v1/token")) {
        const jwt = [
          "eyJhbGciOiJIUzI1NiJ9",
          Buffer.from(JSON.stringify({ sub: user.id, exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url"),
          "signature",
        ].join(".");
        return reply({ access_token: jwt, refresh_token: "refresh", expires_in: 3600, token_type: "bearer", user });
      }
      if (url.includes("/auth/v1/user")) return reply(user);
      if (url.includes("/rpc/save_content_video")) {
        const { payload, expected_revision } = request.postDataJSON();
        const updated = { ...payload, revision: expected_revision + 1 };
        rows.set(updated.id, updated);
        return reply([updated]);
      }
      if (url.includes("/rest/v1/content_videos")) return reply([...rows.values()]);
      return reply({});
    });
    await page.route("https://research-api.example/**", async (route) => {
      const target = route.request().url().replace("https://research-api.example", local);
      const response = await route.fetch({ url: target });
      return route.fulfill({ response });
    });
    await page.goto("./");
    await page.getByRole("button", { name: "Cài đặt", exact: true }).click();
    await page.locator("[name=email]").fill("editor@example.com");
    await page.locator("[name=password]").fill("password123");
    await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
    await expect(page.locator("dialog")).not.toBeVisible();
    await page.getByRole("button", { name: "Thêm ý tưởng", exact: true }).click();
    await page.locator("#new-idea-title").fill("Tiêu đề ban đầu");
    await page.locator("#new-idea-content").fill("Đừng chờ động lực mới hành động. Hãy làm ngay.");
    await page.getByRole("button", { name: "Lưu ý tưởng" }).click();
    await page.locator(".video-main").first().click();
    await page.getByRole("button", { name: "Nghiên cứu & gợi ý 3 tiêu đề" }).click();
    await expect(page.locator(".title-option")).toHaveCount(3);
    await expect(page.locator(".title-option").first()).toContainText("Vì sao chờ động lực");
    expect(providerCalls).toEqual(["https://api.anthropic.com/v1/messages"]);
    if (process.env.SHOT_DIR) {
      await page.locator(".title-option").first().scrollIntoViewIfNeeded();
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.screenshot({ path: `${process.env.SHOT_DIR}/tieu-de-claude-1440x900.png` });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator(".title-option").first().scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${process.env.SHOT_DIR}/tieu-de-claude-390x844.png` });
    }
    await page.getByRole("button", { name: "Dùng tiêu đề 2" }).click();
    await expect(page.locator("#video-title")).toHaveValue("Hành động trước, động lực sẽ đến sau");
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
