import { test, expect } from "@playwright/test";

// Dữ liệu mẫu giống thật: ý tưởng ở đủ bốn công đoạn và một chủ đề trong bản tin tuần.
async function seed(page) {
  await page.goto("./");
  await page.locator("#home-title").waitFor();
  await page.evaluate(async () => {
    const request = indexedDB.open("super-content-v1", 1);
    await new Promise((resolve, reject) => {
      request.onsuccess = resolve;
      request.onerror = reject;
    });
    const db = request.result;
    const tx = db.transaction("videos", "readwrite");
    const store = tx.objectStore("videos");
    const day = (n) => new Date(Date.now() - n * 86400000).toISOString();
    const make = (i, stage, title, notes, script = "", sourceUrl = "") => ({
      id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
      user_id: null,
      title,
      stage,
      source_url: sourceUrl,
      notes,
      script,
      postproduction_notes: "",
      draft_url: "",
      youtube_url: "",
      created_at: day(i),
      updated_at: day(i / 2),
      published_at: stage === "published" ? day(i / 3) : null,
      archived_at: null,
      deleted_at: null,
      purged_at: null,
      revision: 0,
    });
    const videos = [
      make(
        1,
        "ideas",
        "Vì sao người kỷ luật không cần động lực",
        "Nguồn: Kênh Better Ideas · 4,2× mức thường\nVòng: Vòng lõi\nKhán giả tranh luận kỷ luật đến từ thói quen hay từ ý chí.",
        "",
        "https://www.youtube.com/watch?v=abcdefghijk",
      ),
      make(
        2,
        "ideas",
        "Giữ lời hứa với chính mình là gốc của tự tin",
        "Người ta mất tự tin vì phá vỡ những lời hứa nhỏ với chính mình.",
      ),
      make(
        3,
        "script",
        "Bạn không lười, bạn đang sợ thất bại",
        "",
        "Có một sự thật mà ít ai dám nói với bạn: bạn không lười.",
      ),
      make(
        4,
        "editing",
        "Thói quen buổi sáng của người vững vàng",
        "",
        "Kịch bản đã quay xong.",
      ),
      make(
        5,
        "published",
        "Hành động trước, tự tin theo sau",
        "",
        "Bản đã đăng.",
      ),
    ];
    for (const video of videos)
      store.put({
        key: `demo:${video.id}`,
        scope: "demo",
        video,
        dirty: false,
        token: video.id,
      });
    const topic = {
      id: "t1",
      title: "Kỷ luật khi không có động lực",
      why: "Ba kênh lớn cùng có video vượt trội về chủ đề này.",
      pillar: "Hành động",
    };
    const proposal = (i, ratio, channel, championTitle) => ({
      youtube_id: `weekly0000${i}`,
      status: "suggested",
      collected_at: day(2),
      sources: [`Kênh: ${channel}`],
      data: {
        title: `Why Discipline Beats Motivation ${i}`,
        channel,
        published_at: day(9),
        url: `https://www.youtube.com/watch?v=weekly0000${i}`,
        thumbnail: "",
        views: 500000,
        likes: null,
        comments: 900,
      },
      analysis: {
        score: 80,
        view_ratio: ratio,
        reasons: [],
        topic,
        circle: "core",
        comment_rate: 5,
        title_frame: "Why ___ is more important than motivation",
        champion_titles: [championTitle],
        weekly_run: "run-weekly",
        weekly_at: day(1),
      },
    });
    store.put({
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
          proposal(
            1,
            4.2,
            "Better Ideas",
            "Kỷ luật quan trọng hơn động lực, và đây là lý do",
          ),
          proposal(
            2,
            3.4,
            "Clark Kegley",
            "Động lực đến sau, kỷ luật đến trước",
          ),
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
  await page.reload();
  await page.locator("#home-title").waitFor();
}
const nav = (page, view) => page.locator(`[data-view="${view}"]:visible`);

test("opens on Today: weekly issue, next action and pipeline lead straight to the real screens", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await seed(page);
  await expect(page.locator("#home-title")).toHaveText("Tuần này làm gì?");
  await expect(page.locator(".home-issue")).toContainText(/Số \d+/);
  await expect(page.locator(".home-topic")).toHaveCount(1);
  await expect(page.locator(".home-topic h3")).toHaveText(
    "Kỷ luật khi không có động lực",
  );
  await expect(page.locator(".home-ratio")).toContainText("4,2");
  // Mượn khung mở bằng khung thật mới nhất trong kho, có video gốc làm bằng chứng, và bản tin ghi ngày của lượt nghiên cứu.
  await expect(page.locator(".remix-frame")).toHaveText(
    "Why ___ is more important than motivation",
  );
  await expect(page.locator(".remix-source")).toContainText("Khung thật");
  await expect(page.locator(".remix-source")).toContainText(
    "Better Ideas · ×4,2 mức thường · gặp ở 2 video",
  );
  await expect(page.locator(".remix-pool")).toHaveText(
    /^1 khung thật trong kho, gom từ 2 video được đề xuất, mới nhất ngày \d{1,2}\/\d{1,2}\.$/,
  );
  await expect(page.locator(".home-run")).toHaveText(
    /^Từ lượt nghiên cứu ngày \d{1,2}\/\d{1,2}\.$/,
  );
  await expect(page.locator(".pipeline-count")).toHaveText([
    "2",
    "1",
    "1",
    "1",
  ]);

  // Việc nên làm tiếp: đã chọn chủ đề tuần này, nên app mời viết tiếp kịch bản mới nhất.
  await page.locator(".home-next").click();
  await expect(page.locator("#script")).toBeVisible();
  await expect(page.locator("#video-title")).toHaveValue(
    "Bạn không lười, bạn đang sợ thất bại",
  );
  await expect(page.locator("#speak-time")).toHaveText("dưới 1 phút nói");

  await nav(page, "home").click();
  await page.locator(".pipeline-stop.stage-ideas").click();
  await expect(page.locator(".page-heading h1")).toContainText("Kho ý tưởng");
  await expect(page.locator(".video-row")).toHaveCount(2);
  expect(errors).toEqual([]);
});

test("Spark and title remix turn into prefilled ideas", async ({ page }) => {
  await seed(page);
  const spark = page.locator(".spark-text");
  const first = await spark.textContent();
  await page.locator('[data-action="spark-next"]').click();
  await expect(spark).not.toHaveText(first);

  await page.locator('[data-action="spark-write"]').click();
  const content = page.locator("#new-idea-content");
  await expect(content).toHaveValue(
    /^Tia lửa · (Vững vàng|Vượt qua|Hành động|Trở thành|Tự tin): /,
  );
  await expect(content).toHaveValue(/\nTrụ cột: /);
  await page.locator("#dialog [data-action=close]").first().click();

  // Khung thật lưu thành ý tưởng: tiêu đề viết cho Champion, khung gốc, video gốc và link tham khảo.
  await expect(page.locator(".remix-source")).toContainText("Khung thật");
  const real = (await page.locator(".remix-title").textContent()).trim();
  expect([
    "Kỷ luật quan trọng hơn động lực, và đây là lý do",
    "Động lực đến sau, kỷ luật đến trước",
  ]).toContain(real);
  await page.locator('[data-action="remix-save"]').click();
  await expect(page.locator("#new-idea-title")).toHaveValue(real);
  await expect(content).toHaveValue(
    "Khung gốc: Why ___ is more important than motivation\nVideo gốc: Why Discipline Beats Motivation 1 (Better Ideas, gấp 4,2 lần mức thường của kênh): https://www.youtube.com/watch?v=weekly00001\n\n",
  );
  await page.getByRole("button", { name: "Lưu ý tưởng" }).click();
  await page.locator(".video-main strong", { hasText: real }).click();
  await expect(page.locator(".reference-links a").first()).toHaveAttribute(
    "href",
    "https://www.youtube.com/watch?v=weekly00001",
  );
  await nav(page, "home").click();

  // Kho mới có một khung thật nên lượt quay kế tiếp là khung mẫu, vẫn lưu được thành ý tưởng.
  // Số ngẫu nhiên cố định: khung mẫu ngẫu nhiên có lúc ra đúng tiêu đề kịch bản đã có
  // ("Bạn không lười, bạn đang sợ thất bại"), app hỏi xác nhận trùng và bài kiểm lúc đạt lúc trượt.
  await page.evaluate(() => {
    Math.random = () => 0.5;
  });
  await page.locator('[data-action="remix-next"]').click();
  const title = page.locator(".remix-title");
  await expect(page.locator(".remix-stage")).toHaveClass(
    /is-landed|^remix-stage$/,
  );
  await expect(title).toHaveText(
    "Lý do thật khiến bạn bị người khác coi thường",
  );
  await expect(page.locator(".remix-source")).toContainText("Khung mẫu");
  const remixed = (await title.textContent()).trim();
  await page.locator('[data-action="remix-save"]').click();
  await expect(page.locator("#new-idea-title")).toHaveValue(remixed);
  await expect(content).toHaveValue(/^Khung gốc: /);
  await page.getByRole("button", { name: "Lưu ý tưởng" }).click();
  await nav(page, "ideas").click();
  await expect(
    page.locator(".video-main strong", { hasText: remixed }),
  ).toHaveCount(1);
});

test("command palette finds ideas without diacritics and runs screen commands", async ({
  page,
}, info) => {
  await seed(page);
  const palette = page.locator("#palette");
  if (info.project.name === "mobile") {
    await page.locator(".palette-button").click();
  } else {
    await page.keyboard.press("Control+K");
  }
  await expect(palette).toBeVisible();
  await expect(page.locator("#palette-input")).toBeFocused();
  await page.keyboard.type("ky luat");
  await expect(page.locator("#palette [role=option]").first()).toContainText(
    "Vì sao người kỷ luật không cần động lực",
  );
  await page.keyboard.press("Enter");
  await expect(palette).toBeHidden();
  await expect(page.locator("#video-title")).toHaveValue(
    "Vì sao người kỷ luật không cần động lực",
  );

  await page.locator("[data-action=back]").click();
  if (info.project.name === "mobile")
    await page.locator(".palette-button").click();
  else await page.keyboard.press("Control+K");
  await page.keyboard.type("bang cong doan");
  await page.keyboard.press("Enter");
  await expect(page.locator(".board")).toBeVisible();
  await expect(page.locator(".board-column")).toHaveCount(4);

  if (info.project.name !== "mobile") {
    await page.keyboard.press("/");
    await expect(palette).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(palette).toBeHidden();
    await expect(page.locator("#palette [role=option]")).toHaveCount(0);
  }
});

test("focus mode leaves only the page, and Escape brings the studio back", async ({
  page,
}, info) => {
  await seed(page);
  await nav(page, "ideas").click();
  await page.locator(".video-main").first().click();
  await page.locator('[data-action="focus"]').click();
  await expect(page.locator("html")).toHaveClass(/focus-mode/);
  await expect(page.locator(".topbar")).toBeHidden();
  await expect(
    page.locator(info.project.name === "mobile" ? ".mobile-nav" : ".sidebar"),
  ).toBeHidden();
  await expect(page.locator("#idea-content")).toBeVisible();
  await expect(page.locator('[data-action="focus"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.locator("html")).not.toHaveClass(/focus-mode/);
  await expect(page.locator(".topbar")).toBeVisible();
});

test("board cards drag to the next stage and the list keeps its scroll when coming back", async ({
  page,
}, info) => {
  test.skip(
    info.project.name === "mobile",
    "Kéo thả bằng chuột chỉ có trên máy tính.",
  );
  await seed(page);
  await nav(page, "board").click();
  const card = page
    .locator('.board-lane[data-drop="ideas"] .board-card')
    .first();
  const title = (await card.locator("strong").textContent()).trim();
  await card.dragTo(page.locator('.board-lane[data-drop="script"]'));
  await expect(page.locator("#toast")).toContainText(
    `Đã chuyển “${title}” sang Lên kịch bản`,
  );
  await expect(
    page.locator('.board-lane[data-drop="script"] .board-card strong', {
      hasText: title,
    }),
  ).toHaveCount(1);

  await page.getByRole("button", { name: "Thêm ý tưởng", exact: true }).click();
  await page.locator(".bulk-idea summary").click();
  await page
    .locator("[name=titles]")
    .fill(
      Array.from({ length: 30 }, (_, i) => `Ý tưởng cuộn ${i + 1}`).join("\n"),
    );
  await page.getByRole("button", { name: "Thêm vào kho ý tưởng" }).click();
  await expect(page.locator(".video-row")).toHaveCount(31);
  await page.evaluate(() => window.scrollTo(0, 900));
  await expect.poll(() => page.evaluate(() => Math.round(scrollY))).toBe(900);
  await page.locator(".video-row").nth(12).locator(".video-main").click();
  await expect(page.locator("#video-title")).toBeVisible();
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await page.locator("[data-action=back]").click();
  await expect.poll(() => page.evaluate(() => Math.round(scrollY))).toBe(900);
});

test("iPhone 16 Pro Max: every main screen fits 440×956 inside the safe areas", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "mobile", "Chỉ đo trên cấu hình điện thoại.");
  await page.setViewportSize({ width: 440, height: 956 });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setSafeAreaInsetsOverride", {
    insets: {
      top: 62,
      topMax: 62,
      bottom: 34,
      bottomMax: 34,
      left: 0,
      leftMax: 0,
      right: 0,
      rightMax: 0,
    },
  });
  await seed(page);
  const H = 956;
  const fits = async (label) => {
    const m = await page.evaluate(() => {
      const box = (s) =>
        document.querySelector(s)?.getBoundingClientRect().toJSON() || null;
      return {
        overflow: document.documentElement.scrollWidth - innerWidth,
        mark: box(".topbar-mark"),
        nav: box(".mobile-nav"),
        items: [...document.querySelectorAll(".mobile-nav .nav-item")].map(
          (b) => b.getBoundingClientRect().toJSON(),
        ),
        icons: [
          ...document.querySelectorAll(".topbar > button, .topbar summary"),
        ]
          .filter((b) => b.offsetParent)
          .map((b) => b.getBoundingClientRect().toJSON()),
      };
    });
    expect(m.overflow, `${label}: tràn ngang`).toBeLessThanOrEqual(0);
    expect(m.mark, `${label}: có thanh trên`).toBeTruthy();
    expect(
      m.mark.y,
      `${label}: thanh trên nằm dưới tai thỏ`,
    ).toBeGreaterThanOrEqual(62);
    // Thanh menu sát viền dưới màn hình, còn các nút nằm trên vạch vuốt về màn hình chính.
    expect(
      Math.abs(m.nav.y + m.nav.height - H),
      `${label}: thanh dưới sát viền dưới`,
    ).toBeLessThanOrEqual(1);
    expect(m.nav.x, `${label}: thanh dưới sát mép trái`).toBeLessThanOrEqual(0);
    expect(
      m.nav.x + m.nav.width,
      `${label}: thanh dưới sát mép phải`,
    ).toBeGreaterThanOrEqual(440);
    expect(m.items).toHaveLength(6);
    for (const item of m.items) {
      expect(
        item.y + item.height,
        `${label}: nút thanh dưới tránh vạch vuốt`,
      ).toBeLessThanOrEqual(H - 34);
      expect(item.height, `${label}: ô chạm thanh dưới`).toBeGreaterThanOrEqual(
        44,
      );
      expect(item.width, `${label}: ô chạm thanh dưới`).toBeGreaterThanOrEqual(
        44,
      );
    }
    for (const icon of m.icons)
      expect(icon.height, `${label}: nút trên cùng`).toBeGreaterThanOrEqual(44);
    return m;
  };

  const home = await fits("Hôm nay");
  const fab = await page
    .getByRole("button", { name: "Ghi ý tưởng nhanh" })
    .boundingBox();
  expect(fab.y + fab.height).toBeLessThanOrEqual(home.nav.y);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const lastCard = await page.locator(".home-studio > *").last().boundingBox();
  expect(
    lastCard.y + lastCard.height,
    "cuối trang Hôm nay không bị thanh dưới che",
  ).toBeLessThanOrEqual(home.nav.y);

  await nav(page, "ideas").click();
  const ideas = await fits("Kho ý tưởng");
  await page.locator(".row-check").first().check();
  const bar = await page.locator(".selection-bar").boundingBox();
  const del = await page
    .locator(".selection-bar [data-action=delete]")
    .boundingBox();
  expect(
    bar.y + bar.height,
    "thanh chọn nằm trên thanh dưới",
  ).toBeLessThanOrEqual(ideas.nav.y);
  expect(del.y + del.height, "nút Xóa không bị cắt").toBeLessThanOrEqual(
    bar.y + bar.height,
  );
  await page.locator(".selection-bar [data-action=deselect]").click();

  await page.locator(".video-main").first().click();
  await fits("Trình soạn ý tưởng");
  await nav(page, "script").click();
  await fits("Lên kịch bản");
  await page.locator(".research-shortcut").click();
  await expect(page.locator("#content > .research-tabs")).toBeVisible();
  await fits("Nghiên cứu");

  await page.getByRole("button", { name: "Cài đặt", exact: true }).click();
  const dialog = await page.locator("#dialog").boundingBox();
  expect(dialog.y).toBeGreaterThanOrEqual(62);
  expect(dialog.y + dialog.height).toBeLessThanOrEqual(H - 34);
  await page.locator("#dialog [data-action=close]").first().click();

  await page.locator(".palette-button").click();
  const palette = await page.locator("#palette").boundingBox();
  expect(palette.y).toBeGreaterThanOrEqual(62);
  expect(palette.x).toBeGreaterThanOrEqual(0);
  expect(palette.x + palette.width).toBeLessThanOrEqual(440);
});

test("reduced motion: screens change without animation", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await seed(page);
  const animations = () =>
    page.evaluate(() =>
      document
        .getAnimations()
        .map(
          (a) =>
            `${a.animationName || a.transitionProperty} @ ${a.effect?.target?.className} ${a.effect?.pseudoElement || ""}`,
        ),
    );
  // Không chỉ "không chạy": hiệu ứng không được tạo ra, nên kiểm ngay, không cần chờ.
  expect(await animations()).toEqual([]);
  for (const view of ["ideas", "board", "home"]) {
    if (view === "board" && !(await nav(page, view).count())) continue;
    await nav(page, view).click();
    await expect(page.locator("#content")).toHaveAttribute(
      "data-view-name",
      view,
    );
    expect(
      await page.locator("#content").getAttribute("data-enter"),
    ).toBeNull();
    expect(await animations()).toEqual([]);
  }
});
