// Bảng bên của tiện ích. Phần chính: phân tích video đang xem. Phần nhỏ thu gọn ở cuối:
// thu video ngầm (số liệu hôm nay, nơi thu, video vừa thu, mã kết nối).
const $ = (id) => document.getElementById(id);
const DEFAULTS = { paused: false, surfaces: { home: true, next: true, shorts: true, search: true, subs: false } };
const SURFACE = { home: "Trang chủ", next: "Tiếp theo", shorts: "Shorts", search: "Tìm kiếm", subs: "Kênh đăng ký", star: "Đang xem" };
const ask = (message) => chrome.runtime.sendMessage(message);
const time = (ms) => new Date(ms).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
let settings = DEFAULTS,
  connected = false;

function li(v) {
  const item = document.createElement("li"),
    a = document.createElement("a"),
    small = document.createElement("small");
  a.href = `https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}`;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.textContent = v.title || v.id;
  if (v.starred) {
    const s = document.createElement("span");
    s.className = "star";
    s.textContent = "★ ";
    item.append(s);
  }
  small.textContent = [v.channel, SURFACE[v.surface] || "", time(v.at)].filter(Boolean).join(" · ");
  item.append(a, small);
  return item;
}

async function render() {
  const s = await ask({ type: "state" });
  if (!s || s.error) return;
  settings = { ...DEFAULTS, ...(s.settings || {}), surfaces: { ...DEFAULTS.surfaces, ...(s.settings?.surfaces || {}) } };
  $("seen").textContent = s.stats.seen;
  $("queued").textContent = s.queued;
  $("starred").textContent = s.stats.starred;
  $("pause").textContent = settings.paused ? "Tiếp tục thu" : "Tạm dừng thu";
  for (const box of document.querySelectorAll("[data-surface]")) box.checked = settings.surfaces[box.dataset.surface] !== false;
  if (document.activeElement !== $("account")) $("account").value = s.account;
  $("status").textContent = settings.paused
    ? "Đang tạm dừng: tiện ích không ghi video nào cho tới khi anh bấm Tiếp tục thu."
    : s.lastSent
      ? `Lần gửi cuối: ${time(s.lastSent)}. Đã gửi hôm nay: ${s.stats.sent} video.`
      : "Chưa gửi lần nào hôm nay.";
  const problems = [];
  if (!s.connected) problems.push("Chưa có mã kết nối. Dán mã ở mục Kết nối bên dưới.");
  if (s.health && !s.health.ok)
    problems.push("Không đọc được video trên trang chủ YouTube. Có thể YouTube vừa đổi giao diện; báo em để sửa tiện ích.");
  if (s.lastError && s.queued) problems.push(`Chưa gửi được: ${s.lastError.message} Tiện ích tự thử lại mỗi phút.`);
  // The collector runs in the background; only its one-line summary shows unless opened.
  const line = $("collector-line");
  line.classList.toggle("bad", problems.length > 0);
  line.textContent = problems.length
    ? `Thu video ngầm: cần xem lại (${problems.length} vấn đề). Bấm để mở.`
    : settings.paused
      ? "Thu video ngầm: đang tạm dừng. Bấm để mở."
      : `Thu video ngầm: hôm nay ${s.stats.seen} video, ${s.queued} đang chờ gửi, đang chạy bình thường.`;
  if (!s.connected) $("collector").open = true;
  $("alert").hidden = !problems.length || !$("collector").open;
  $("alert").textContent = problems.join(" ");
  connected = s.connected;
  $("connection").textContent = s.connected
    ? `Đã có mã kết nối tới ${new URL(s.server).hostname}.${s.subscriptions ? ` Đã gửi ${s.subscriptions.count} kênh đăng ký lúc ${time(s.subscriptions.at)}.` : ""}`
    : "Chưa có mã kết nối.";
  $("recent").replaceChildren(...s.recent.slice(0, 20).map(li));
  if (!s.recent.length) $("recent").textContent = "Chưa có video nào. Mở trang chủ YouTube và lướt như bình thường.";
  $("version").textContent = `Phiên bản ${s.version}`;
}

$("flush").onclick = async () => {
  $("flush").disabled = true;
  await ask({ type: "flush" });
  $("flush").disabled = false;
  render();
};
$("pause").onclick = async () => {
  await ask({ type: "save-settings", settings: { ...settings, paused: !settings.paused } });
  render();
};
for (const box of document.querySelectorAll("[data-surface]"))
  box.onchange = async () => {
    await ask({ type: "save-settings", settings: { ...settings, surfaces: { ...settings.surfaces, [box.dataset.surface]: box.checked } } });
    render();
  };
$("save-code").onclick = async () => {
  $("connection").textContent = "Đang kiểm tra mã… (máy chủ miễn phí có thể mất khoảng một phút để thức dậy)";
  const r = await ask({ type: "save-code", code: $("code").value });
  $("code").value = "";
  await render();
  $("connection").textContent = r.error
    ? r.error
    : r.warning
      ? `Đã lưu mã, nhưng chưa kiểm tra được máy chủ: ${r.warning}`
      : "Đã lưu mã và kết nối thành công.";
};
$("save-account").onclick = async () => {
  await ask({ type: "save-account", account: $("account").value.trim() });
  $("connection").textContent = "Đã lưu tên tài khoản.";
};
$("check").onclick = async () => {
  $("connection").textContent = "Đang kiểm tra… (có thể mất khoảng một phút nếu máy chủ đang ngủ)";
  const r = await ask({ type: "check" });
  $("connection").textContent = r.error
    ? `Chưa kết nối được: ${r.error}`
    : `Kết nối tốt.${r.status?.last_seen ? ` Super Content nhận video gần nhất lúc ${new Date(r.status.last_seen).toLocaleString("vi-VN")}.` : ""}`;
};
$("collector").addEventListener("toggle", render);
chrome.storage.onChanged.addListener((changes) => {
  if (!changes.briefs) render();
});
render();

// ---------- Phân tích video đang xem ----------
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return node;
};
const clockOf = (seconds) => {
  const s = Math.max(0, Math.floor(seconds || 0)),
    h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
};
const count = (n) => (n == null ? "?" : Number(n).toLocaleString("vi-VN"));
const ago = (iso) => {
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86400000);
  return days < 1 ? "hôm nay" : days < 30 ? `${days} ngày trước` : days < 365 ? `${Math.floor(days / 30)} tháng trước` : `${Math.floor(days / 365)} năm trước`;
};
const FIT = {
  core: "Hợp vòng lõi của Champion",
  adjacent: "Thuộc vòng lân cận: chỉ đáng làm nếu video bùng nổ",
  outside: "Nằm ngoài định vị Champion",
};
const BRIEF_MS = 30 * 86400000;
let tabId = null,
  video = null,
  brief = null,
  busy = false;

// Kiểm thử mở bảng này như một thẻ (?tab=youtube): khi đó theo thẻ YouTube đang mở.
const FOLLOW_YOUTUBE = new URLSearchParams(location.search).get("tab") === "youtube";
async function activeTab() {
  if (FOLLOW_YOUTUBE) {
    const tabs = await chrome.tabs.query({ url: "https://www.youtube.com/*" });
    return tabs.sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0))[0] || null;
  }
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return tab || null;
}
async function cachedBrief(id) {
  const { briefs = {} } = await chrome.storage.local.get("briefs");
  const b = briefs[id];
  return b && Date.now() - b.saved < BRIEF_MS ? b.data : null;
}
async function keepBrief(id, data) {
  const { briefs = {} } = await chrome.storage.local.get("briefs");
  briefs[id] = { saved: Date.now(), data };
  const kept = Object.entries(briefs)
    .filter(([, b]) => Date.now() - b.saved < BRIEF_MS)
    .sort((a, b) => b[1].saved - a[1].saved)
    .slice(0, 60);
  await chrome.storage.local.set({ briefs: Object.fromEntries(kept) });
}
// The panel calls the server itself: it stays open while the AI works (up to a minute),
// which a background service worker does not promise.
async function api(path, body) {
  const { connection, account } = await chrome.storage.local.get(["connection", "account"]);
  if (!connection) throw new Error("Chưa có mã kết nối. Mở mục Thu video ngầm ở cuối bảng và dán mã.");
  let response;
  try {
    response = await fetch(`${connection.api}${path}`, {
      method: "POST",
      headers: { Authorization: `Extension ${connection.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ account: account || "", ...body }),
      signal: AbortSignal.timeout(150000),
    });
  } catch {
    throw new Error("Không kết nối được máy chủ Super Content. Kiểm tra mạng rồi bấm lại.");
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || `Máy chủ trả lỗi ${response.status}.`);
  return result;
}

function showVideo(info, data) {
  $("video").hidden = !info;
  $("empty").hidden = !!info;
  $("analyze").hidden = !info || !!data;
  if (!info) return;
  const v = data?.video;
  $("video-title").textContent = v?.title || info.title || "Video đang xem";
  $("video-meta").textContent = v
    ? [v.channel, `${count(v.views)} lượt xem`, ago(v.published_at), v.duration_seconds ? clockOf(v.duration_seconds) : ""].filter(Boolean).join(" · ")
    : info.channel || "";
  const tags = [];
  if (v?.subscribers && v.views) {
    const ratio = v.views / v.subscribers;
    tags.push(`Lượt xem gấp ${ratio >= 10 ? Math.round(ratio) : ratio.toFixed(1).replace(".", ",")} lần số người đăng ký`);
  }
  if (v?.comments != null) tags.push(`${count(v.comments)} bình luận`);
  $("video-tags").replaceChildren(...tags.map((t) => el("span", { className: "tag", textContent: t })));
}

function showBrief(data) {
  $("result").hidden = !data;
  if (!data) return;
  $("summary").replaceChildren(
    ...data.summary.map((s) =>
      el(
        "li",
        {},
        el("button", {
          className: "ts",
          type: "button",
          textContent: clockOf(s.t),
          title: "Tua video tới đoạn này",
          onclick: () => tabId && chrome.tabs.sendMessage(tabId, { type: "seek", t: s.t }).catch(() => {}),
        }),
        s.point,
      ),
    ),
  );
  if (!data.summary.length) $("summary").replaceChildren(el("li", { textContent: "Chưa rút được ý chính." }));
  $("debates").replaceChildren(
    ...data.debates.map((d, i) =>
      el(
        "div",
        { className: "debate" },
        el("b", { textContent: `${i + 1}. ${d.topic}` }),
        el(
          "div",
          { className: "sides" },
          el("div", {}, el("b", { textContent: d.side_a }), d.view_a),
          el("div", {}, el("b", { textContent: d.side_b }), d.view_b),
        ),
        el("div", { className: "bar" }, el("i", { style: `width:${d.share_a}%` })),
        el("small", { className: "muted", textContent: `Khoảng ${d.share_a}% nghiêng về phía "${d.side_a}"` }),
        d.quote ? el("p", { className: "quote", textContent: `“${d.quote}”` }) : null,
      ),
    ),
  );
  if (!data.debates.length)
    $("debates").replaceChildren(el("p", { className: "muted", textContent: "Video này chưa có bình luận để phân tích (có thể đã tắt bình luận)." }));
  $("fit").textContent = `${FIT[data.champion.fit] || ""}${data.champion.pillar ? ` · Trụ cột: ${data.champion.pillar}` : ""}`;
  $("angle").textContent = data.champion.angle;
  $("titles").replaceChildren(...data.champion.titles.map((t) => el("li", { textContent: t })));
  const src = data.sources || {};
  $("sources").textContent = [
    src.transcript === "full"
      ? "Dựa trên bản chép lời đầy đủ"
      : src.transcript === "sampled"
        ? "Video dài: dựa trên bản chép lời lấy mẫu đều từ đầu đến cuối"
        : "Video không có bản chép lời: nội dung chính chỉ dựa trên tiêu đề và mô tả",
    `${src.comments || 0} bình luận được thích nhiều nhất`,
    data.analyzed_at ? `phân tích lúc ${new Date(data.analyzed_at).toLocaleString("vi-VN")}` : "",
  ]
    .filter(Boolean)
    .join(", ") + ".";
  showVerdict(data.verdict);
}

function showVerdict(verdict, idea) {
  $("save").disabled = verdict === "save";
  $("skip").disabled = verdict === "skip";
  $("verdict-status").textContent =
    verdict === "save"
      ? idea?.existed
        ? "Video này đã có trong Kho ý tưởng từ trước."
        : "Đã lưu vào Kho ý tưởng. Mở Super Content, mục Kho ý tưởng để xem."
      : verdict === "skip"
        ? "Đã đánh dấu Không đáng làm. Lượt nghiên cứu tuần sẽ bỏ qua video này."
        : "";
}

async function refreshVideo() {
  if (busy) return;
  const tab = await activeTab();
  tabId = tab?.id ?? null;
  let info = null;
  if (tab?.id && /^https:\/\/www\.youtube\.com\/(watch|shorts\/)/.test(tab.url || ""))
    info = await chrome.tabs.sendMessage(tab.id, { type: "video-info" }).catch(() => null);
  if (!info && tab?.url && /^https:\/\/www\.youtube\.com\/(watch|shorts\/)/.test(tab.url))
    $("progress").textContent = "Tải lại trang YouTube này (phím F5) để tiện ích bắt đầu đọc được video.";
  else if (info?.id !== video?.id) $("progress").textContent = "";
  if (info?.id === video?.id && info) return;
  video = info;
  brief = info ? await cachedBrief(info.id) : null;
  showVideo(video, brief);
  showBrief(brief);
}

async function analyze(force = false) {
  if (!video || busy) return;
  busy = true;
  const target = video;
  $("analyze").disabled = true;
  $("again").disabled = true;
  const started = Date.now();
  try {
    $("progress").textContent = "Đang đọc bản chép lời trên trang…";
    const read = await chrome.tabs.sendMessage(tabId, { type: "transcript", id: target.id }).catch(() => null);
    if (read?.error) throw new Error(read.error);
    const segments = read?.segments || [];
    $("progress").textContent = `${segments.length ? `Đã đọc ${segments.length} đoạn chép lời. ` : "Video này không có bản chép lời. "}Đang lấy bình luận và nhờ AI phân tích, thường mất 15 đến 40 giây…`;
    const data = await api("/api/extension/analyze", {
      id: target.id,
      title: target.title,
      channel: target.channel,
      transcript: segments,
      force,
    });
    await keepBrief(target.id, data);
    if (video?.id === target.id) {
      brief = data;
      showVideo(video, brief);
      showBrief(brief);
      $("progress").textContent = data.cached
        ? "Video này đã được phân tích trước đó, đây là bản đã lưu."
        : `Đã phân tích xong sau ${Math.round((Date.now() - started) / 1000)} giây.`;
    }
  } catch (error) {
    $("progress").textContent = error.message || "Chưa phân tích được. Bấm lại sau ít phút.";
  } finally {
    busy = false;
    $("analyze").disabled = false;
    $("again").disabled = false;
  }
}

async function decide(verdict) {
  if (!video || !brief) return;
  const target = video.id;
  $("save").disabled = $("skip").disabled = true;
  $("verdict-status").textContent = "Đang lưu…";
  try {
    const result = await api("/api/extension/decide", { id: target, verdict });
    brief = { ...brief, verdict };
    await keepBrief(target, brief);
    if (video?.id === target) showVerdict(verdict, result.idea);
  } catch (error) {
    showVerdict(brief.verdict);
    $("verdict-status").textContent = error.message;
  }
}

$("analyze").onclick = () => analyze(false);
$("again").onclick = () => analyze(true);
$("save").onclick = () => decide("save");
$("skip").onclick = () => decide("skip");
chrome.tabs.onActivated.addListener(() => setTimeout(refreshVideo, 150));
chrome.tabs.onUpdated.addListener((id, change) => {
  if (change.url || change.status === "complete" || change.title) setTimeout(refreshVideo, 400);
});
chrome.windows?.onFocusChanged?.addListener(() => setTimeout(refreshVideo, 150));
refreshVideo();
