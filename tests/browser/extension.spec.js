// Tiện ích Chrome chạy thật trong Chromium: dán mã kết nối, lướt một trang YouTube giả lập
// có cấu trúc giống trang thật (ghi lại ngày 14/12/2026), bấm sao, gửi về máy chủ thật của
// Super Content nối với cơ sở dữ liệu thu nhỏ có tệp SQL 008.
import { test, expect, chromium } from "@playwright/test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createResearchServer } from "../../server/index.js";
import { extensionToken, homeStore } from "../../server/extension.js";
import { createStage } from "../helpers/weekly-rehearsal.js";
import { analyzeVideo, briefStore, decideVideo } from "../../server/video-brief.js";
import { VIDEO, fakeYouTube, fakeAI } from "../helpers/brief-fakes.js";

const EXTENSION = fileURLToPath(new URL("../../extension", import.meta.url));
const SECRET = "bi-mat-dien-tap";

const lockup = (id, title, channel, extra = "") =>
  `<ytd-rich-item-renderer><yt-lockup-view-model><div class="ytLockupViewModelHost">
    <a class="ytLockupViewModelContentImage" href="/watch?v=${id}${extra}"><img alt=""></a>
    <div class="ytLockupViewModelMetadata"><h3 class="ytLockupMetadataViewModelHeadingReset">
    <a class="ytLockupMetadataViewModelTitle" href="/watch?v=${id}${extra}"><span>${title}</span></a></h3>
    <div class="ytContentMetadataViewModelMetadataRow"><span>${channel}</span></div>
    <div class="ytContentMetadataViewModelMetadataRow"><span>1,2 Tr lượt xem • 1 tháng trước</span></div></div>
  </div></yt-lockup-view-model></ytd-rich-item-renderer>`;
const short = (id, title) =>
  `<ytd-rich-item-renderer><ytm-shorts-lockup-view-model-v2><a href="/shorts/${id}"><img alt=""></a>
    <h3 class="shortsLockupViewModelHostMetadataTitle"><a href="/shorts/${id}">${title}</a></h3>
  </ytm-shorts-lockup-view-model-v2></ytd-rich-item-renderer>`;
const page = (body) =>
  `<!doctype html><html><head><meta charset="utf-8"><title>YouTube</title><style>
    ytd-rich-item-renderer{display:block;height:180px;width:320px;margin:8px;border:1px solid #ccc}
    .spacer{height:2400px}</style></head><body><ytd-app><ytd-page-manager>${body}</ytd-page-manager></ytd-app></body></html>`;
const HOME = page(`<ytd-rich-grid-renderer>
  ${lockup("AAAAAAAAAA1", "If You're Stressed About Your Future, Watch This", "Bennett Luke")}
  ${lockup("AAAAAAAAAA2", "Why You Avoid the Things You Actually Love Doing", "UnorderedMind")}
  ${lockup("MIXMIXMIXM1", "Danh sách kết hợp – Nhạc Pop", "YouTube", "&list=RDMIXMIXMIXM1&start_radio=1")}
  <ytd-ad-slot-renderer>${lockup("ADADADADAD1", "Quảng cáo", "Nhà tài trợ")}</ytd-ad-slot-renderer>
  ${short("SHORTSHORT1", "This is why people hate on you")}
  <div class="spacer"></div>
  ${lockup("BELOWFOLD01", "Video ở cuối trang", "Kênh dưới")}
</ytd-rich-grid-renderer>`);
const CHANNELS = page(`<ytd-channel-renderer><a id="main-link" href="/@HealthyGamerGG"><div id="channel-title"><yt-formatted-string id="text">HealthyGamerGG</yt-formatted-string><span>HealthyGamerGG</span></div></a></ytd-channel-renderer>
  <ytd-channel-renderer><a id="main-link" href="/@DanMartell"><div id="channel-title"><yt-formatted-string id="text">Dan Martell</yt-formatted-string></div></a></ytd-channel-renderer>`);

// Trang xem video giả lập: khung "Bản chép lời" chỉ hiện khi bấm nút trong phần mô tả,
// giống YouTube thật ngày 14/12/2026 (transcript-segment-view-model).
const WATCH = page(`<ytd-watch-flexy><video class="html5-main-video"></video>
  <ytd-watch-metadata><div id="title"><h1><yt-formatted-string>Failure vs Quitting</yt-formatted-string></h1></div>
  <ytd-channel-name><a href="/@DryCreekWranglerSchool">Dry Creek Wrangler School</a></ytd-channel-name>
  <ytd-video-description-transcript-section-renderer><button id="open-transcript">Hiện bản chép lời</button></ytd-video-description-transcript-section-renderer>
  </ytd-watch-metadata><div id="secondary"></div></ytd-watch-flexy>
  <script>
    document.getElementById("open-transcript").addEventListener("click", () => {
      const panel = document.createElement("ytd-engagement-panel-section-list-renderer");
      panel.setAttribute("target-id", "engagement-panel-searchable-transcript");
      panel.innerHTML = '<div id="visibility-button"><button>Đóng</button></div>';
      document.body.append(panel);
      panel.querySelector("button").onclick = () => panel.remove();
      // Segments arrive a little later, like the real panel loading.
      setTimeout(() => {
        for (const [stamp, said] of [["0:00", "There are only two areas in the brain."], ["0:42", "Failure is an event, quitting is a decision."], ["12:05", "Get up one more time."]]) {
          const seg = document.createElement("transcript-segment-view-model");
          seg.innerHTML = '<div class="ytwTranscriptSegmentViewModelTimestamp">' + stamp + '</div><div>' + stamp + ' giây</div><span class="ytAttributedStringHost">' + said + '</span>';
          panel.append(seg);
        }
      }, 400);
    });
  </script>`);

test.describe("tiện ích Chrome", () => {
  test.skip(({ isMobile }) => isMobile, "Tiện ích chỉ chạy trên Chrome máy tính.");

  test("dán mã, lướt trang chủ, bấm sao, gửi về Super Content", async ({}, testInfo) => {
    const stage = await createStage({ followed: 1, unknown: 1, home: 0 });
    const prompts = [];
    const server = createResearchServer({
      allowedOrigins: [],
      authenticate: async () => null,
      extension: {
        secret: SECRET,
        store: (userId) => homeStore(stage.admin, userId),
        analyze: (userId, input) =>
          analyzeVideo({ youtube: fakeYouTube(), ai: fakeAI(prompts), store: briefStore(stage.admin, userId), profile: null }, input),
        decide: (userId, input) => decideVideo(briefStore(stage.admin, userId), input),
      },
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const api = `http://127.0.0.1:${server.address().port}`;
    const code = `SC1.${Buffer.from(JSON.stringify({ u: api, t: extensionToken(SECRET, stage.userId) })).toString("base64url")}`;
    const profile = mkdtempSync(join(tmpdir(), "sc-ext-"));
    const context = await chromium.launchPersistentContext(profile, {
      headless: false,
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined,
      args: [
        "--headless=new",
        "--no-sandbox",
        `--disable-extensions-except=${EXTENSION}`,
        `--load-extension=${EXTENSION}`,
      ],
      viewport: { width: 1280, height: 900 },
    });
    try {
      await context.route("https://www.youtube.com/**", (route) => {
        const url = new URL(route.request().url());
        if (url.pathname === "/watch") return route.fulfill({ contentType: "text/html", body: WATCH });
        if (url.pathname === "/" || url.pathname === "/feed/channels")
          return route.fulfill({ contentType: "text/html", body: url.pathname === "/" ? HOME : CHANNELS });
        return route.fulfill({ status: 204, body: "" });
      });
      const worker = context.serviceWorkers()[0] || (await context.waitForEvent("serviceworker"));
      const id = new URL(worker.url()).host;

      // 1. Paste the connection code and name this profile.
      const panel = await context.newPage();
      await panel.goto(`chrome-extension://${id}/panel.html`);
      await expect(panel.locator("#alert")).toContainText("Chưa có mã kết nối");
      await panel.fill("#code", "mã sai");
      await panel.click("#save-code");
      await expect(panel.locator("#connection")).toContainText("không đúng dạng");
      await panel.fill("#code", code);
      await panel.click("#save-code");
      await expect(panel.locator("#connection")).toContainText("kết nối thành công");
      await panel.fill("#account", "Tài khoản nghiên cứu");
      await panel.click("#save-account");

      // 2. Scroll YouTube's home page as anh would.
      const yt = await context.newPage();
      await yt.goto("https://www.youtube.com/");
      await expect(yt.locator(".sc-star")).toHaveCount(4); // two videos, one Short, one below the fold
      await expect.poll(async () => Number(await panel.locator("#seen").textContent())).toBe(3);
      // 3. Star a video.
      await yt.locator("ytd-rich-item-renderer").nth(1).hover();
      await yt.locator(".sc-star").nth(1).click();
      await expect(yt.locator(".sc-toast")).toContainText("Đã lưu vào Super Content");
      await expect(yt.locator(".sc-star").nth(1)).toHaveText("★");
      // The card below the fold counts only once it is on screen.
      await yt.mouse.wheel(0, 3000);
      await expect.poll(async () => Number(await panel.locator("#seen").textContent())).toBe(5);
      await panel.click("#flush");
      await expect.poll(async () => Number(await panel.locator("#queued").textContent())).toBe(0);

      const rows = (
        await stage.db.query(
          "select youtube_id,title,channel,surfaces,accounts,starred from super_content.content_home_inbox order by youtube_id",
        )
      ).rows;
      expect(rows.map((r) => r.youtube_id)).toEqual(["AAAAAAAAAA1", "AAAAAAAAAA2", "BELOWFOLD01", "SHORTSHORT1"]);
      const starred = rows.find((r) => r.youtube_id === "AAAAAAAAAA2");
      expect(starred.starred).toBe(true);
      expect(starred.channel).toBe("UnorderedMind");
      expect(rows[0].accounts).toEqual(["Tài khoản nghiên cứu"]);
      expect(rows.find((r) => r.youtube_id === "SHORTSHORT1").title).toBe("This is why people hate on you");

      // 4. Opening "Kênh đăng ký" sends the subscriptions.
      await yt.goto("https://www.youtube.com/feed/channels");
      await expect
        .poll(async () => (await stage.db.query("select count(*)::int as n from super_content.content_home_subscriptions")).rows[0].n)
        .toBe(2);
      const subs = (await stage.db.query("select url,title from super_content.content_home_subscriptions order by url")).rows;
      expect(subs).toEqual([
        { url: "https://www.youtube.com/@DanMartell", title: "Dan Martell" },
        { url: "https://www.youtube.com/@HealthyGamerGG", title: "HealthyGamerGG" },
      ]);

      // The collector is a small line at the bottom; its details open on demand.
      await panel.reload();
      await expect(panel.locator("#collector-line")).toContainText("hôm nay 5 video");
      await panel.click("#collector-line");
      await expect(panel.locator("#recent li").first()).toBeVisible();
      await panel.setViewportSize({ width: 420, height: 1100 });
      await panel.screenshot({ path: testInfo.outputPath("bang-ben.png"), fullPage: true });
      await yt.goto("https://www.youtube.com/");
      await yt.locator("ytd-rich-item-renderer").first().hover();
      await yt.screenshot({ path: testInfo.outputPath("nut-sao.png") });

      // 5. "Phân tích video này" on the video being watched.
      await yt.goto(`https://www.youtube.com/watch?v=${VIDEO}`);
      const side = await context.newPage();
      await side.setViewportSize({ width: 400, height: 1300 });
      await side.goto(`chrome-extension://${id}/panel.html?tab=youtube`);
      await expect(side.locator("#video-title")).toHaveText("Failure vs Quitting");
      await expect(side.locator("#collector")).not.toHaveAttribute("open", "");
      await side.click("#analyze");
      await expect(side.locator("#progress")).toContainText("Đã phân tích xong");
      expect(prompts.length).toBe(1);
      expect(prompts[0].input).toContain("[0:42] Failure is an event");
      expect(prompts[0].input).toContain("[12:05] Get up one more time.");
      await expect(yt.locator("transcript-segment-view-model")).toHaveCount(0); // panel closed again
      await expect(side.locator("#summary li")).toHaveCount(2);
      await expect(side.locator("#debates")).toContainText("Bỏ cuộc có bao giờ là đúng không?");
      await expect(side.locator("#video-tags")).toContainText("Lượt xem gấp 6,2 lần số người đăng ký");
      await expect(side.locator("#fit")).toContainText("Hợp vòng lõi");
      await side.screenshot({ path: testInfo.outputPath("phan-tich.png"), fullPage: true });
      // A timestamp moves the video to that moment.
      await side.locator("#summary .ts").first().click();
      await expect.poll(() => yt.evaluate(() => document.querySelector("video").currentTime)).toBe(42);
      await side.click("#save");
      await expect(side.locator("#verdict-status")).toContainText("Đã lưu vào Kho ý tưởng");
      const ideas = (await stage.db.query("select title, source_url from super_content.content_videos")).rows;
      expect(ideas).toEqual([{ title: "Thất bại không giết bạn", source_url: `https://www.youtube.com/watch?v=${VIDEO}` }]);
      // Coming back to the video shows the brief at once, without asking the AI again.
      await side.reload();
      await expect(side.locator("#summary li")).toHaveCount(2);
      await expect(side.locator("#analyze")).toBeHidden();
      expect(prompts.length).toBe(1);
    } finally {
      await context.close();
      server.close();
      rmSync(profile, { recursive: true, force: true });
    }
  });
});
