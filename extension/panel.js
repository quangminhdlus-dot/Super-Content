// Bảng bên của tiện ích: số liệu hôm nay, nơi thu, video vừa thu, mã kết nối.
const $ = (id) => document.getElementById(id);
const DEFAULTS = { paused: false, surfaces: { home: true, next: true, shorts: true, search: true, subs: false } };
const SURFACE = { home: "Trang chủ", next: "Tiếp theo", shorts: "Shorts", search: "Tìm kiếm", subs: "Kênh đăng ký", star: "Đang xem" };
const ask = (message) => chrome.runtime.sendMessage(message);
const time = (ms) => new Date(ms).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
let settings = DEFAULTS;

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
  $("alert").hidden = !problems.length;
  $("alert").textContent = problems.join(" ");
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
chrome.storage.onChanged.addListener(() => render());
render();
