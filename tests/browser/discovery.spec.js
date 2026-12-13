import { test, expect } from "@playwright/test";
// Seeds one weekly run with a long topic found by discovery and one Short, plus a suggested channel.
async function seed(page) {
  await page.evaluate(async () => {
    const request = indexedDB.open("super-content-v1", 1);
    await new Promise((resolve, reject) => {
      request.onsuccess = resolve;
      request.onerror = reject;
    });
    const db = request.result;
    const tx = db.transaction("videos", "readwrite");
    const at = new Date().toISOString();
    const item = (id, topic, source, extra = {}) => ({
      youtube_id: id,
      status: "suggested",
      collected_at: at,
      sources: [source],
      data: {
        title: `Video ${id}`,
        channel: extra.channel || "Kênh lớn",
        published_at: "2026-12-05T00:00:00Z",
        url: `https://www.youtube.com/watch?v=${id}`,
        thumbnail: "",
        views: 400000,
        likes: null,
        comments: null,
      },
      analysis: {
        score: extra.score || 70,
        view_ratio: 6.2,
        reasons: [],
        topic,
        source_kind: extra.kind || "followed",
        channel_subscribers: extra.subs ?? null,
        weekly_run: "run-d",
        weekly_at: at,
      },
    });
    tx.objectStore("videos").put({
      key: "research:demo:settings",
      scope: "research:demo",
      id: "settings",
      value: {
        settings: {
          channels: [],
          keywords: [],
          mode: "channels",
          published_after: "2026-11-13",
          published_before: "2026-12-13",
          result_limit: 12,
        },
        proposals: [
          item(
            "disc0000001",
            {
              id: "t1",
              title: "Mạnh mẽ khi cuộc sống sụp đổ",
              why: "",
              pillar: "Vững vàng",
            },
            "Khám phá: mental toughness",
            {
              kind: "discovery",
              subs: 18000,
              channel: "Kênh nhỏ đang lên",
              score: 80,
            },
          ),
          item(
            "short000001",
            {
              id: "short000001",
              title: "Video short000001",
              why: "",
              pillar: null,
              format: "short",
            },
            "Kênh: Kênh lớn",
          ),
        ],
        runs: [],
      },
    });
    tx.objectStore("videos").put({
      key: "personal:demo:workspace",
      scope: "personal:demo",
      id: "workspace",
      value: {
        channels: [],
        versions: [],
        feedback: [],
        memories: [],
        evaluations: [],
        jobs: [],
        legacy_imported: true,
        suggestions: [
          {
            youtube_id: "disc0000001",
            data: {
              channel_id: "UCsmallrising0000000000a",
              channel: "Kênh nhỏ đang lên",
              title: "How to be mentally strong when life breaks you",
              views: 400000,
            },
            analysis: { view_ratio: 6.2, channel_subscribers: 18000 },
          },
        ],
      },
    });
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = reject;
    });
    db.close();
  });
}
test("weekly shows Shorts apart, marks discovered channels, and a suggested channel can be followed in one click", async ({
  page,
}, info) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./");
  await page.getByRole("button", { name: "Thêm ý tưởng" }).first().waitFor();
  await seed(page);
  await page.locator(".research-shortcut").click();
  await expect(page.locator(".topic-card")).toHaveCount(2);
  const first = page.locator(".topic-card").first();
  await expect(first.locator(".source-tag")).toHaveText(["Khám phá kênh mới"]);
  await expect(first).toContainText("Kênh nhỏ đang lên (18.000 người đăng ký)");
  await expect(page.locator(".shorts-heading")).toContainText("Shorts nổi bật");
  await expect(page.locator(".short-card")).toHaveCount(1);
  await page.screenshot({
    path: info.outputPath("de-xuat-tuan-shorts.png"),
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Kênh theo dõi", exact: true })
    .click();
  const box = page.locator(".suggest-channels");
  await expect(box).toContainText("Kênh gợi ý theo dõi");
  await expect(box.locator("li")).toHaveCount(1);
  await expect(box).toContainText("18.000 người đăng ký");
  await expect(box).toContainText("×6.2");
  await page.screenshot({
    path: info.outputPath("kenh-goi-y.png"),
    fullPage: true,
  });
  await box.getByRole("button", { name: "Theo dõi kênh này" }).click();
  await expect(page.locator("#personal-status")).toContainText(
    "Đã theo dõi Kênh nhỏ đang lên",
  );
  await expect(page.locator(".channel-row")).toHaveCount(1);
  await expect(page.locator(".suggest-channels")).toHaveCount(0);
  expect(errors).toEqual([]);
});
