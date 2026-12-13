// Tiện ích Chrome: mã kết nối, dữ liệu gửi về, hàm cộng dồn trong cơ sở dữ liệu (tệp 008)
// và đường API riêng của tiện ích.
import test from "node:test";
import assert from "node:assert/strict";
import { createResearchServer } from "../server/index.js";
import {
  extensionToken,
  verifyExtensionToken,
  parseVideos,
  parseSubscriptions,
  homeStore,
} from "../server/extension.js";
import { createStage } from "./helpers/weekly-rehearsal.js";

const USER = "00000000-0000-0000-0000-000000000001";
const SECRET = "bi-mat-may-chu";
const EXT_ORIGIN = "chrome-extension://abcdefghijklmnopabcdefghijklmnop";

test("mã kết nối chỉ đúng với máy chủ đã tạo ra nó và không sửa tay được", () => {
  const token = extensionToken(SECRET, USER);
  assert.equal(verifyExtensionToken(SECRET, `Extension ${token}`), USER);
  assert.equal(verifyExtensionToken("khoa-khac", `Extension ${token}`), null);
  const other = extensionToken(SECRET, "00000000-0000-0000-0000-000000000002");
  const forged = `${other.split(".")[0]}.${token.split(".")[1]}`;
  assert.equal(verifyExtensionToken(SECRET, `Extension ${forged}`), null);
  assert.equal(verifyExtensionToken(SECRET, `Bearer ${token}`), null);
  assert.equal(verifyExtensionToken("", `Extension ${token}`), null);
});

test("dữ liệu tiện ích gửi về được làm sạch: mã video sai, nơi lạ, chữ điều khiển", () => {
  const out = parseVideos({
    account: "Tài khoản nghiên cứu\u0000",
    videos: [
      { id: "dQw4w9WgXcQ", title: "  Hello\u0000 world ", channel: "Kênh A", surface: "home", starred: true },
      { id: "khong-hop-le", title: "x" },
      { id: "abcdefghijk", surface: "lạ" },
      null,
    ],
  });
  assert.deepEqual(out, [
    { id: "dQw4w9WgXcQ", title: "Hello world", channel: "Kênh A", surface: "home", account: "Tài khoản nghiên cứu", starred: true },
    { id: "abcdefghijk", title: "", channel: "", surface: "", account: "Tài khoản nghiên cứu", starred: false },
  ]);
  assert.throws(() => parseVideos({ videos: new Array(501).fill({}) }), /tối đa 500/);
  assert.deepEqual(
    parseSubscriptions({
      channels: [
        { url: "/@HealthyGamerGG", title: "HealthyGamerGG" },
        { url: "https://www.youtube.com/@HealthyGamerGG/videos", title: "trùng" },
        { url: "https://evil.example/@x" },
        { url: "/channel/UC1234567890123456789012", title: "Kênh mã" },
      ],
    }),
    [
      { url: "https://www.youtube.com/@HealthyGamerGG", title: "HealthyGamerGG" },
      { url: "https://www.youtube.com/channel/UC1234567890123456789012", title: "Kênh mã" },
    ],
  );
});

test("cơ sở dữ liệu cộng dồn số lần thấy, nơi thấy, tài khoản, giữ dấu sao và xóa dòng cũ hơn 30 ngày", async () => {
  const stage = await createStage({ followed: 2, unknown: 5, home: 0 }),
    store = homeStore(stage.admin, stage.userId),
    row = async (id) =>
      (await stage.db.query("select * from super_content.content_home_inbox where youtube_id=$1", [id])).rows[0];
  await store.recordVideos([{ id: "aaaaaaaaaaa", title: "Một", channel: "K", surface: "home", account: "Nghiên cứu", starred: true }]);
  await store.recordVideos([{ id: "aaaaaaaaaaa", title: "", channel: "", surface: "next", account: "Cá nhân", starred: false }]);
  let r = await row("aaaaaaaaaaa");
  assert.equal(r.seen_count, 2);
  assert.equal(r.seen_days, 1);
  assert.equal(r.starred, true);
  assert.equal(r.title, "Một");
  assert.deepEqual([...r.surfaces].sort(), ["home", "next"]);
  assert.deepEqual([...r.accounts].sort(), ["Cá nhân", "Nghiên cứu"]);
  // Seen again on another day: one more day.
  await stage.db.exec("update super_content.content_home_inbox set last_seen=last_seen-interval '2 days'");
  const result = await store.recordVideos([{ id: "aaaaaaaaaaa", surface: "home" }]);
  r = await row("aaaaaaaaaaa");
  assert.equal(r.seen_days, 2);
  assert.equal(result.received, 1);
  assert.equal(result.today, 1);
  assert.ok((await store.status()).last_seen);
  // Older than 30 days: removed on the next write.
  await stage.db.exec("update super_content.content_home_inbox set last_seen=now()-interval '31 days'");
  await store.recordVideos([{ id: "bbbbbbbbbbb", surface: "home" }]);
  assert.equal(await row("aaaaaaaaaaa"), undefined);
  // Subscriptions: the page loads as anh scrolls, so lists add up; unseen for 60 days: gone.
  assert.equal(await store.recordSubscriptions([{ url: "https://www.youtube.com/@a", title: "A" }, { url: "https://www.youtube.com/@b", title: "B" }]), 2);
  await stage.db.exec("update super_content.content_home_subscriptions set seen_at=now()-interval '61 days' where url like '%@b'");
  assert.equal(await store.recordSubscriptions([{ url: "https://www.youtube.com/@c", title: "C" }, { url: "https://www.youtube.com/@a", title: "" }]), 2);
  const subs = (await stage.db.query("select url,title from super_content.content_home_subscriptions order by url")).rows;
  assert.deepEqual(subs, [{ url: "https://www.youtube.com/@a", title: "A" }, { url: "https://www.youtube.com/@c", title: "C" }]);
});

test("đường API của tiện ích: đúng mã thì lưu, sai mã thì từ chối, không mở đường nào khác cho tiện ích", async () => {
  const saved = [];
  const server = createResearchServer({
    allowedOrigins: ["https://quangminhdlus-dot.github.io"],
    authenticate: async (token) => (token === "phien-dang-nhap" ? { id: USER } : null),
    jobs: { start: async () => ({}), step: async () => ({}) },
    extension: {
      secret: SECRET,
      store: (userId) => ({
        recordVideos: async (videos) => {
          saved.push({ userId, videos });
          return { received: videos.length, today: videos.length };
        },
        recordSubscriptions: async (channels) => channels.length,
        status: async () => ({ last_seen: "2026-12-14T00:00:00Z" }),
      }),
    },
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`,
    call = (path, { origin = EXT_ORIGIN, auth, body = {} } = {}) =>
      fetch(base + path, {
        method: "POST",
        headers: { "content-type": "application/json", ...(origin ? { origin } : {}), ...(auth ? { authorization: auth } : {}) },
        body: JSON.stringify(body),
      });
  try {
    // The app (logged in) asks for the connection code.
    const tokenResponse = await call("/api/extension/token", {
      origin: "https://quangminhdlus-dot.github.io",
      auth: "Bearer phien-dang-nhap",
    });
    assert.equal(tokenResponse.status, 200);
    const { token } = await tokenResponse.json();
    // Without login no code.
    assert.equal((await call("/api/extension/token", { origin: "https://quangminhdlus-dot.github.io" })).status, 401);
    // The extension cannot ask for a code or run research jobs.
    assert.equal((await call("/api/extension/token", { auth: "Bearer phien-dang-nhap" })).status, 403);
    assert.equal((await call("/api/research/jobs", { auth: "Bearer phien-dang-nhap" })).status, 403);
    // Wrong code.
    const wrong = await call("/api/extension/videos", { auth: "Extension abc.def", body: { videos: [] } });
    assert.equal(wrong.status, 401);
    assert.equal((await wrong.json()).code, "EXTENSION_AUTH");
    // Right code.
    const ok = await call("/api/extension/videos", {
      auth: `Extension ${token}`,
      body: { account: "Nghiên cứu", videos: [{ id: "dQw4w9WgXcQ", title: "T", channel: "C", surface: "home" }] },
    });
    assert.equal(ok.status, 200);
    assert.deepEqual(await ok.json(), { received: 1, today: 1 });
    assert.equal(saved[0].userId, USER);
    assert.equal(saved[0].videos[0].account, "Nghiên cứu");
    const status = await call("/api/extension/status", { auth: `Extension ${token}` });
    assert.equal((await status.json()).last_seen, "2026-12-14T00:00:00Z");
    const subs = await call("/api/extension/subscriptions", {
      auth: `Extension ${token}`,
      body: { channels: [{ url: "/@a", title: "A" }] },
    });
    assert.deepEqual(await subs.json(), { saved: 1 });
  } finally {
    server.close();
  }
});
