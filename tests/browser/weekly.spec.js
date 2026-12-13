import { test, expect } from "@playwright/test";
async function seedWeekly(page) {
  await page.evaluate(async () => {
    const request = indexedDB.open("super-content-v1", 1);
    await new Promise((resolve, reject) => {
      request.onsuccess = resolve;
      request.onerror = reject;
    });
    const db = request.result;
    const tx = db.transaction("videos", "readwrite");
    const topicA = {
      id: "t1",
      title: "Kỷ luật khi không có động lực",
      why: "Ba kênh lớn cùng có video vượt trội về chủ đề này trong 30 ngày.",
      pillar: "Hành động",
    };
    const topicB = {
      id: "t2",
      title: "Đứng dậy sau thất bại",
      why: "",
      pillar: "Vượt qua",
    };
    const make = (i, topic, source, ratio) => ({
      youtube_id: `weekly0000${i}`,
      status: "suggested",
      collected_at: "2026-12-13T11:00:00Z",
      sources: [source],
      data: {
        title: `Video bằng chứng ${i}`,
        channel: `Kênh ${i}`,
        published_at: "2026-12-01T00:00:00Z",
        url: `https://www.youtube.com/watch?v=weekly0000${i}`,
        thumbnail: "",
        views: 250000 + i,
        likes: null,
        comments: null,
      },
      analysis: {
        score: 80 - i,
        view_ratio: ratio,
        reasons: [],
        topic,
        ...(i === 1
          ? {
              circle: "core",
              comment_rate: 6.4,
              debate:
                "Người xem tranh luận kỷ luật đến từ thói quen hay từ ý chí.",
              title_frame: "Why ___ is more important than motivation",
              champion_titles: ["Vì sao kỷ luật quan trọng hơn cảm hứng"],
            }
          : {}),
        weekly_run: "run-weekly",
        weekly_at: new Date().toISOString(),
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
          make(1, topicA, "Kênh: Kênh 1", 4.2),
          make(2, topicA, "Từ khóa: discipline", null),
          make(3, topicB, "Kênh: Kênh 3", 3.1),
        ],
        runs: [],
      },
    });
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = reject;
    });
    db.close();
  });
}
test("weekly topics open by default, go to the idea bank as one idea with evidence, and ideas filter by origin", async ({
  page,
}, info) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./");
  await page.getByRole("button", { name: "Thêm ý tưởng" }).first().waitFor();
  await seedWeekly(page);
  await page.locator(".research-shortcut").click();
  await expect(
    page.getByRole("heading", { name: "Đề xuất tuần", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".topic-card")).toHaveCount(2);
  await expect(page.locator(".weekly-cost")).toContainText("vidIQ: 0 tín dụng");
  const first = page.locator(".topic-card").first();
  await expect(first).toContainText("Kỷ luật khi không có động lực");
  await expect(first.locator(".pillar-tag")).toHaveText("Hành động");
  await expect(first.locator(".source-tag")).toHaveText([
    "Kênh theo dõi",
    "Từ khóa",
  ]);
  await expect(first.locator(".evidence > li")).toHaveCount(2);
  await expect(first.locator(".ratio")).toHaveText("×4.2");
  // The three answers: circle, what the audience argues about, and title ideas for Champion.
  await expect(first.locator(".circle-tag")).toHaveText("Vòng lõi");
  await expect(first).toContainText("6.4 bình luận / 1.000 lượt xem");
  await expect(first).toContainText("Khán giả bàn luận: Người xem tranh luận");
  await expect(first.locator(".title-ideas li")).toHaveText([
    "Vì sao kỷ luật quan trọng hơn cảm hứng",
  ]);
  await page.screenshot({
    path: `test-results/${info.project.name}-weekly.png`,
    fullPage: true,
  });
  await first.getByRole("button", { name: "Đưa vào Kho ý tưởng" }).click();
  await expect(page.locator("#research-status")).toContainText("Đã đưa");
  await expect(page.locator(".topic-card")).toHaveCount(1);
  await page
    .locator(".topic-card")
    .getByRole("button", { name: "Bỏ qua" })
    .click();
  await expect(page.locator(".topic-card")).toHaveCount(0);
  await expect(page.locator(".panel.empty")).toContainText("Đã xử lý hết");
  await page
    .locator(".sidebar [data-view=ideas], .mobile-nav [data-view=ideas]")
    .locator("visible=true")
    .first()
    .click();
  await page.getByRole("button", { name: /Từ nghiên cứu/ }).click();
  await expect(page.locator(".video-row")).toHaveCount(1);
  await expect(page.locator(".video-row")).toContainText(
    "Kỷ luật khi không có động lực",
  );
  await expect(page.locator(".video-row .origin-tag")).toHaveText("Nghiên cứu");
  await page.getByRole("button", { name: /Cá nhân/ }).click();
  await expect(
    page.locator(".video-row", { hasText: "Kỷ luật khi" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: /Từ nghiên cứu/ }).click();
  await page.locator(".video-row .video-main").click();
  await expect(page.locator("body")).toContainText("Video bằng chứng:");
  await expect(page.locator("body")).toContainText(
    "Gợi ý cho Champion: Vì sao kỷ luật",
  );
  expect(errors).toEqual([]);
});
