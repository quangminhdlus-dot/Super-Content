import { test, expect } from "@playwright/test";
test("idea bank shows the core/adjacent balance against 70/30 and ideas can be tagged with a circle", async ({
  page,
}, info) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./");
  await page.getByRole("button", { name: "Thêm ý tưởng" }).first().waitFor();
  await page.evaluate(async () => {
    const req = indexedDB.open("super-content-v1", 1);
    await new Promise((r, j) => {
      req.onsuccess = r;
      req.onerror = j;
    });
    const db = req.result,
      tx = db.transaction("videos", "readwrite"),
      s = tx.objectStore("videos");
    const make = (i, circle) => {
      const id = `balance-${i}`;
      const notes = circle ? `Ghi chú ${i}\nVòng: ${circle}` : `Ghi chú ${i}`;
      s.put({
        key: `demo:${id}`,
        scope: "demo",
        dirty: false,
        token: id,
        video: {
          id,
          user_id: null,
          title: `Ý tưởng cân bằng ${i}`,
          stage: "ideas",
          source_url: "",
          notes,
          script: "",
          postproduction_notes: "",
          draft_url: "",
          youtube_url: "",
          created_at: `2026-12-0${i}T00:00:00Z`,
          updated_at: `2026-12-0${i}T00:00:00Z`,
          published_at: null,
          archived_at: null,
          deleted_at: null,
          purged_at: null,
          revision: 0,
        },
      });
    };
    make(1, "Vòng lõi");
    make(2, "Vòng lân cận");
    make(3, "Vòng lân cận");
    make(4, null);
    await new Promise((r) => (tx.oncomplete = r));
    db.close();
  });
  await page.reload();
  // Mở app vào màn Hôm nay; thanh cân bằng nằm ở Kho ý tưởng.
  await page.locator('[data-view="ideas"]:visible').click();
  const panel = page.locator(".balance-panel");
  await expect(panel).toContainText("mục tiêu 70/30");
  await expect(panel.locator(".balance-legend")).toContainText("Vòng lõi 1 (33%)");
  await expect(panel.locator(".balance-legend")).toContainText("Chưa gắn vòng 1");
  await expect(panel.locator(".balance-advice")).toContainText("cần thêm 4 ý tưởng vòng lõi");
  await page.screenshot({ path: `test-results/${info.project.name}-balance.png`, fullPage: true });
  await page.getByLabel("Chọn Ý tưởng cân bằng 4").check();
  await page.locator(".circle-actions").getByRole("button", { name: "Vòng lõi" }).click();
  await expect(panel.locator(".balance-legend")).toContainText("Vòng lõi 2 (50%)");
  await expect(panel.locator(".balance-legend")).toContainText("Chưa gắn vòng 0");
  await expect(
    page.locator(".video-row", { hasText: "Ý tưởng cân bằng 4" }).locator(".circle-tag"),
  ).toHaveText("Vòng lõi");
  await page.reload();
  await expect(page.locator(".balance-legend")).toContainText("Vòng lõi 2 (50%)");
  expect(errors).toEqual([]);
});
