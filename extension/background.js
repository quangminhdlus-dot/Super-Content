// Super Content – Thu video YouTube: phần nền của tiện ích.
// Giữ hàng đợi video trong máy, gửi theo lô về máy chủ Super Content, tự gửi lại khi máy chủ
// đang ngủ, đếm số liệu trong ngày cho bảng bên và đổi màu biểu tượng khi có trục trặc.
const BATCH = 200,
  QUEUE_MAX = 3000,
  RECENT_MAX = 40,
  STARRED_MAX = 1000;

// Every change to the stored queue goes through one line, so two pages sending at the
// same moment never overwrite each other.
let chain = Promise.resolve();
const serial = (fn) => {
  const next = chain.then(fn, fn);
  chain = next.catch(() => {});
  return next;
};
const today = () => new Date().toLocaleDateString("sv-SE");
const get = (keys) => chrome.storage.local.get(keys);
const set = (values) => chrome.storage.local.set(values);

// Connection code made in Super Content (Cài đặt > Tiện ích Chrome): "SC1." + base64url JSON.
function decodeCode(code) {
  const m = String(code || "").trim().match(/^SC1\.([A-Za-z0-9_-]+)$/);
  if (!m) return null;
  try {
    const json = JSON.parse(atob(m[1].replace(/-/g, "+").replace(/_/g, "/")));
    const api = new URL(json.u);
    if (api.protocol !== "https:" && !["127.0.0.1", "localhost"].includes(api.hostname)) return null;
    if (typeof json.t !== "string" || !/^[A-Za-z0-9_-]{8,80}\.[A-Za-z0-9_-]{43}$/.test(json.t)) return null;
    return { api: api.href.replace(/\/$/, ""), token: json.t };
  } catch {
    return null;
  }
}

async function stats() {
  const { stats: s } = await get("stats");
  return s?.day === today() ? s : { day: today(), seen: 0, sent: 0, starred: 0 };
}

async function call(path, body) {
  const { connection, account } = await get(["connection", "account"]);
  if (!connection) throw Object.assign(new Error("Chưa có mã kết nối."), { code: "NO_CODE" });
  const response = await fetch(`${connection.api}${path}`, {
    method: "POST",
    headers: { Authorization: `Extension ${connection.token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ account: account || "", ...body }),
    signal: AbortSignal.timeout(90000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(result.error || `Máy chủ trả lỗi ${response.status}.`), { code: result.code });
  return result;
}

let flushing = null;
async function flush() {
  if (flushing) return flushing;
  flushing = (async () => {
    const { queue = [], connection } = await get(["queue", "connection"]);
    if (!queue.length || !connection) return;
    const part = queue.slice(0, BATCH);
    try {
      await call("/api/extension/videos", { videos: part });
      const more = await serial(async () => {
        const latest = (await get("queue")).queue || [];
        const s = await stats();
        s.sent += part.length;
        await set({ queue: latest.slice(part.length), stats: s, lastSent: Date.now(), lastError: null });
        return latest.length > part.length;
      });
      if (more) setTimeout(flush, 500);
    } catch (error) {
      // Kept in the queue; the next alarm (each minute) tries again.
      await set({ lastError: { message: error.message, code: error.code || null, at: Date.now() } });
    } finally {
      badge();
    }
  })();
  try {
    await flushing;
  } finally {
    flushing = null;
  }
}

function enqueue(item) {
  return serial(() => store(item));
}
async function store(item) {
  const data = await get(["queue", "recent", "starredIds"]),
    queue = data.queue || [],
    recent = data.recent || [],
    starredIds = data.starredIds || [],
    s = await stats();
  queue.push({ id: item.id, title: item.title || "", channel: item.channel || "", surface: item.surface || "", starred: !!item.starred });
  s.seen++;
  if (item.starred) {
    s.starred++;
    if (!starredIds.includes(item.id)) starredIds.push(item.id);
  }
  recent.unshift({ id: item.id, title: item.title || "", channel: item.channel || "", surface: item.surface, starred: !!item.starred, at: Date.now() });
  await set({
    queue: queue.slice(-QUEUE_MAX),
    recent: recent.slice(0, RECENT_MAX),
    starredIds: starredIds.slice(-STARRED_MAX),
    stats: s,
  });
  if (item.starred || queue.length >= 50) flush();
  else badge();
}

async function badge() {
  const { connection, health, lastError, lastSent, queue = [], settings } = await get(["connection", "health", "lastError", "lastSent", "queue", "settings"]);
  const s = await stats();
  let text = s.seen ? String(s.seen > 999 ? "999+" : s.seen) : "",
    color = "#5f6368",
    title = `Super Content: hôm nay đã thu ${s.seen} video, ${queue.length} video chờ gửi.`;
  if (!connection) {
    text = "?";
    color = "#b7791f";
    title = "Super Content: chưa có mã kết nối. Bấm vào biểu tượng để dán mã.";
  } else if (health && !health.ok) {
    text = "!";
    color = "#c5221f";
    title = "Super Content: không đọc được video trên trang chủ YouTube. Có thể YouTube vừa đổi giao diện.";
  } else if (lastError && queue.length && Date.now() - (lastSent || 0) > 10 * 60000) {
    text = "!";
    color = "#c5221f";
    title = `Super Content: chưa gửi được video (${lastError.message}).`;
  } else if (settings?.paused) {
    text = "II";
    title = "Super Content: đang tạm dừng thu.";
  }
  await chrome.action.setBadgeText({ text });
  await chrome.action.setBadgeBackgroundColor({ color });
  await chrome.action.setTitle({ title });
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create("flush", { periodInMinutes: 1 });
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  badge();
});
chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create("flush", { periodInMinutes: 1 });
  badge();
});
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "flush") flush();
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "star-video") return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id && tab.url?.startsWith("https://www.youtube.com/"))
    chrome.tabs.sendMessage(tab.id, { type: "star-shortcut" }).catch(() => {});
});

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  (async () => {
    switch (message?.type) {
      case "seen":
        await enqueue(message.item);
        return { ok: true };
      case "health":
        await set({ health: { ok: message.ok, at: Date.now(), links: message.links, read: message.read } });
        await badge();
        return { ok: true };
      case "subscriptions":
        try {
          const result = await call("/api/extension/subscriptions", { channels: message.channels.slice(0, 2000) });
          await set({ subscriptions: { count: message.channels.length, at: Date.now() } });
          return result;
        } catch (error) {
          return { error: error.message };
        }
      case "save-code": {
        const connection = decodeCode(message.code);
        if (!connection) return { error: "Mã kết nối không đúng dạng. Tạo mã mới trong Cài đặt của Super Content rồi dán lại." };
        await set({ connection, lastError: null });
        try {
          const status = await call("/api/extension/status", {});
          await badge();
          flush();
          return { ok: true, status };
        } catch (error) {
          await badge();
          return { ok: true, warning: error.message };
        }
      }
      case "save-account":
        await set({ account: String(message.account || "").slice(0, 40) });
        return { ok: true };
      case "save-settings":
        await set({ settings: message.settings });
        await badge();
        return { ok: true };
      case "flush":
        await flush();
        return { ok: true };
      case "check":
        try {
          return { ok: true, status: await call("/api/extension/status", {}) };
        } catch (error) {
          return { error: error.message };
        }
      case "state": {
        const data = await get(["connection", "account", "settings", "queue", "recent", "lastSent", "lastError", "health", "subscriptions"]);
        return {
          connected: !!data.connection,
          server: data.connection?.api || null,
          account: data.account || "",
          settings: data.settings || null,
          queued: (data.queue || []).length,
          recent: data.recent || [],
          lastSent: data.lastSent || null,
          lastError: data.lastError || null,
          health: data.health || null,
          subscriptions: data.subscriptions || null,
          stats: await stats(),
          version: chrome.runtime.getManifest().version,
        };
      }
      default:
        return { error: "unknown" };
    }
  })().then(reply, (error) => reply({ error: error.message }));
  return true;
});
