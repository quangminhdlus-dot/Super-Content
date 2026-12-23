import "@fontsource/be-vietnam-pro/vietnamese-400.css";
import "@fontsource/be-vietnam-pro/vietnamese-700.css";
import "@fontsource/be-vietnam-pro/latin-400.css";
import "@fontsource/be-vietnam-pro/latin-700.css";
import "@fontsource/be-vietnam-pro/vietnamese-500.css";
import "@fontsource/be-vietnam-pro/latin-500.css";
import "@fontsource/be-vietnam-pro/vietnamese-600.css";
import "@fontsource/be-vietnam-pro/latin-600.css";
import "@fontsource/newsreader/vietnamese-600.css";
import "@fontsource/newsreader/latin-600.css";
import "@fontsource/newsreader/vietnamese-400.css";
import "@fontsource/newsreader/latin-400.css";
import "@fontsource/newsreader/vietnamese-400-italic.css";
import "@fontsource/newsreader/latin-400-italic.css";
import "./app.css";
import {
  STAGES,
  displayStage,
  LABELS,
  createVideo,
  parseTitles,
  transition,
  visible,
  fromResearch,
  circleOf,
  setCircle,
  circleBalance,
  CIRCLE_LABEL,
} from "./model.js";
import { coreShare } from "./research/personal-client.js";
import { CORE_SHARE } from "../shared/personalization.js";
import * as db from "./storage.js";
import { cloud, fetchVideos, saveVideo } from "./cloud.js";
import { initResearch, showResearch, resetResearch } from "./research/ui.js";
import { provenance, extensionCode, apiConfigured, loadResearch } from "./research/client.js";
import { latestWeekly, weeklyTopics, nextRun } from "./research/weekly-ui.js";
import { homeHTML, homeBriefHTML, topicCards, sparkHTML, remixSourceHTML, remixPoolHTML, continueItem, STAGE_NAMES, relativeTime, snippet, researchMeta, wordCount, speakingTime } from "./home.js";
import { dailySpark, remixTitle, framePool, realRemix, remixDeck, remixNotes } from "./creative.js";
import { createPalette } from "./palette.js";
import { motionOK, withTransition, countUp } from "./motion.js";
import { extensionLastSeen } from "./research/personal-client.js";
import { initVoice } from "./voice.js";
import { voiceRequest, readImageText } from "./voice-client.js";
import { collapseTitleChoices, revealTitleChoices } from "./title-choices.js";
import { parseReferenceLinks, referenceKind, addReferenceLinks, removeReferenceLink } from "./reference-links.js";
import { mergeCloudVideo, sameVideoContent } from "./sync-merge.js";
import { imageStore, imageFiles, toPng, compressImage } from "./idea-images.js";
import { ideaPlainText, ideaHtml } from "./idea-copy.js";
const app = document.querySelector("#app"),
  dialog = document.querySelector("#dialog");
const paths = {
  ideas: "M9 18h6 M10 22h4 M8 14a7 7 0 1 1 8 0l-1 4H9z",
  script: "M5 3h14v18H5z M8 8h8 M8 12h8 M8 16h5",
  filming: "M3 6h12v12H3z M15 10l6-4v12l-6-4",
  editing: "M4 4h16v16H4z M4 9h16 M9 9v11 M8 4v5 M16 4v5",
  published: "M9 8l7 4-7 4z M3 5h18v14H3z",
  archive: "M3 4h18v5H3z M5 9v12h14V9 M10 13h4",
  trash: "M3 6h18 M9 6V3h6v3 M5 6l1 15h12l1-15 M10 10v7 M14 10v7",
  search: "M21 21l-6-6 M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0",
  plus: "M12 5v14 M5 12h14",
  settings: "M4 7h16 M7 4v6 M4 17h16 M16 14v6",
  arrow: "M5 12h14 M14 7l5 5-5 5",
  back: "M19 12H5 M10 7l-5 5 5 5",
  check: "M5 12l4 4L19 6",
  close: "M6 6l12 12 M6 18L18 6",
  utilities: "M4 6h16v12H4z M4 10h16 M10 14h4",
  board: "M4 4h4v16H4z M10 4h4v10h-4z M16 4h4v13h-4z",
  sun: "M12 4V2 M12 22v-2 M4 12H2 M22 12h-2 M5.6 5.6 4.2 4.2 M19.8 19.8l-1.4-1.4 M5.6 18.4l-1.4 1.4 M19.8 4.2l-1.4 1.4 M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
  moon: "M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z",
  mic: "M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3z M5 11a7 7 0 0 0 14 0 M12 18v4 M8 22h8",
  external: "M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1.7 1.7 M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1.7-1.7",
  document: "M6 2h8l4 4v16H6z M14 2v5h5 M9 12h6 M9 16h6",
  copy: "M9 9h11v11H9z M5 15H4V4h11v1",
  scantext: "M4 8V4h4 M16 4h4v4 M20 16v4h-4 M8 20H4v-4 M8 9h8 M8 12h8 M8 15h5",
  image: "M3 5h18v14H3z M3 16l5-5 4 4 3-3 6 6 M15.5 9.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0",
  home: "M3 10.5 12 3l9 7.5 M5 9v12h14V9 M10 21v-6h4v6",
  radar: "M21 12a9 9 0 1 1-9-9 M17 12a5 5 0 1 1-5-5 M12 12l6.5-6.5 M12.9 12a.9.9 0 1 1-1.8 0 .9.9 0 0 1 1.8 0",
  focus: "M4 9V4h5 M15 4h5v5 M20 15v5h-5 M9 20H4v-5",
  unfocus: "M9 4v5H4 M20 9h-5V4 M15 20v-5h5 M4 15h5v5",
  flame: "M12 22c4.4 0 7-3 7-7 0-3.2-2-5.4-3.2-7.2C15 9.6 14 10.6 13 10.6 13 7.4 11.6 4.4 8.8 2c0 4.2-3.8 6.4-3.8 13 0 4 3 7 7 7z M12 22c-1.7 0-3-1.3-3-3.2 0-2 1.6-3 3-4.8 1.4 1.8 3 2.8 3 4.8 0 1.9-1.3 3.2-3 3.2z",
  shuffle: "M16 3h5v5 M4 20L21 3 M21 16v5h-5 M15 15l6 6 M4 4l5 5",
};
const icon = (n) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[n] || paths.script}"/></svg>`;
const e = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
// A stable recording target outside #app prevents background sync from detaching it.
const quickIdeaBuffer = document.createElement("textarea");
quickIdeaBuffer.id = "quick-idea-content";
quickIdeaBuffer.className = "quick-idea-buffer";
quickIdeaBuffer.setAttribute("aria-hidden", "true");
quickIdeaBuffer.tabIndex = -1;
quickIdeaBuffer.dataset.voiceBound = "true";
document.body.append(quickIdeaBuffer);

const voice = initVoice({
  onInserted: ({ target }) => {
    // Recording in other fields still uses the AI dialog. Live dictation
    // inside the idea editor does not submit the form automatically.
    if (target.id === "idea-content") void suggestTitleForIdea();
  },
  onQuickTranscript: async (text) => saveQuickRecordedIdea(text),
  onQuickPolished: async (id, original, polished) => {
    if (original !== polished) {
      await enqueue(id, (v) => v.notes === original ? { ...v, notes: polished } : v);
      scheduleSync();
    }
    // onQuickClosed schedules the title from the final persisted text once.
  },
  onQuickClosed: (id) => {
    if (!id) return;
    editing = null;
    selected.clear();
    search = "";
    view = "ideas";
    render();
    const saved = videos().find((v) => v.id === id);
    if (saved && !saved.title && saved.notes.trim()) void suggestNewIdeaTitle(id, saved.notes);
  },
  onQuickOpen: async (id, stage) => {
    if (stage === "script") {
      await enqueue(id, (v) => transition(v, "script"));
      scheduleSync();
    }
    editing = id;
    view = stage === "script" ? "script" : "ideas";
    search = "";
    selected.clear();
    render();
    const saved = videos().find((v) => v.id === id);
    if (saved && !saved.title) void suggestNewIdeaTitle(id, saved.notes);
  },
});
let editorImages = { id: null, store: null, items: [], loading: false, error: "" },
  pendingImages = [];
// Màn mở đầu là "Hôm nay"; tải lại trang thì giữ màn đang xem (theo thẻ trình duyệt).
const VIEWS = ["home", ...STAGES, "video", "board", "research", "archive", "trash"];
function initialView() {
  try {
    const saved = sessionStorage.getItem("sc-view");
    if (VIEWS.includes(saved)) return saved;
  } catch {}
  return "home";
}
let user = null,
  scope = "demo",
  records = [],
  view = initialView(),
  enterNext = true,
  focusMode = false,
  sparkOffset = 0,
  remix = remixTitle(),
  // Mượn khung: anh đã tự quay thì bản tin tải xong không đổi khung đang xem; túi xáo giữ thứ tự quay.
  remixSpun = false,
  remixBag = [],
  remixAt = -1,
  homeWeekly = { scope: null, status: "idle", topics: [], next: nextRun(), at: 0 },
  homeLoad = 0,
  selected = new Set(),
  search = "",
  origin = "",
  coreTarget = CORE_SHARE,
  editing = null,
  working = false,
  syncMessage = "",
  writeChain = Promise.resolve(),
  generation = 0;
const rowVideo = (r) => r.video;
const videos = () => records.map(rowVideo);
const rows = () =>
  videos()
    .filter(
      (v) =>
        visible(v, view) &&
        (view !== "ideas" ||
          !origin ||
          (origin === "research") === fromResearch(v)) &&
        `${v.title} ${v.notes} ${view === "script" ? v.script ?? "" : ""}`
          .toLocaleLowerCase("vi")
          .includes(search.toLocaleLowerCase("vi")),
    )
    .sort(
      (a, b) =>
        (view === "script" ? (b.updated_at || b.created_at).localeCompare(a.updated_at || a.created_at) : 0) ||
        b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id),
    );
const count = (v) => videos().filter((x) => visible(x, v)).length;
const date = (s) => (s ? new Date(s).toLocaleDateString("vi-VN") : "—");
function toast(message) {
  const t = document.querySelector("#toast");
  t.textContent = message;
  t.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove("show"), 4500);
}
function setScale(value) {
  try {
    localStorage.setItem("sc-font", value);
  } catch {}
  document.documentElement.dataset.size = value;
}
try {
  setScale(localStorage.getItem("sc-font") || "medium");
} catch {
  setScale("medium");
}
function currentTheme() {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}
function setTheme(value) {
  const theme = value === "dark" ? "dark" : "light";
  try {
    localStorage.setItem("sc-theme", theme);
  } catch {}
  document.documentElement.dataset.theme = theme;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", theme === "dark" ? "#17150F" : "#F6F3EE");
  document
    .querySelectorAll("[data-theme-choice]")
    .forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.themeChoice === theme)));
}
try {
  setTheme(localStorage.getItem("sc-theme") || "light");
} catch {
  setTheme("light");
}
const themeSwitch = () =>
  `<div class="theme-switch" role="group" aria-label="Kiểu giao diện">${[
    ["light", "Sáng", "sun"],
    ["dark", "Tối", "moon"],
  ]
    .map(
      ([k, label, ic]) =>
        `<button type="button" data-theme-choice="${k}" aria-pressed="${currentTheme() === k}">${icon(ic)}<span>${label}</span></button>`,
    )
    .join("")}</div>`;
let closeLibrary;
// Một mục điều hướng; mục đang mở có "viên" nền riêng để hiệu ứng chuyển màn trượt nó sang mục mới.
function navItem(target, label, ic, badge = "") {
  const on = view === target;
  return `<button class="nav-item ${on ? "active" : ""}" data-view="${target}" ${on ? 'aria-current="page"' : ""}>${on ? '<i class="nav-pill" aria-hidden="true"></i>' : ""}${icon(ic)}<span>${label}</span>${badge}</button>`;
}
function nav(mobile = false) {
  return (
    (mobile ? navItem("home", "Hôm nay", "home") : "") +
    STAGES.map((s, i) => navItem(s, ["Ý tưởng", "Kịch bản", "Hoàn thiện", "Đã đăng"][i], s, `<b>${count(s)}</b>`)).join("") +
    navItem("video", "Video", "filming")
  );
}
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || "");
const MOD = isMac ? "⌘" : "Ctrl";
const SECTION = {
  home: "Hôm nay",
  ideas: "Kho ý tưởng",
  script: "Lên kịch bản",
  editing: "Hoàn thiện",
  published: "Đã xuất bản",
  video: "Kho Video",
  board: "Bảng công đoạn",
  research: "Nghiên cứu",
  archive: "Lưu trữ",
  trash: "Thùng rác",
};
function status() {
  const dirty = records.filter((r) => r.dirty).length,
    conflicts = records.filter((r) => r.conflict).length;
  return !user
    ? "Trải nghiệm · Chỉ lưu trên thiết bị"
    : conflicts
      ? `${conflicts} xung đột cần xử lý`
      : syncMessage || (dirty ? `${dirty} thay đổi chờ đồng bộ` : "Đã đồng bộ");
}
function updateStatus() {
  const message = status();
  document
    .querySelectorAll("[data-status]")
    .forEach((el) => (el.textContent = message));
  const notice = document.querySelector(".local-notice");
  if (notice) {
    const hasConflict = records.some((r) => r.conflict);
    const failed = syncMessage.startsWith("Chưa đồng bộ");
    notice.hidden = !user || (!hasConflict && !failed);
    const action = notice.querySelector("button");
    if (action) {
      action.dataset.action = hasConflict ? "conflicts" : "sync";
      action.textContent = hasConflict ? "Xem chi tiết" : "Thử lại";
    }
  }
}
initResearch({
  getUser: () => user,
  // Rewrites an idea just accepted from a weekly topic (title and evidence notes), then syncs.
  updateIdea: async (id, change) => {
    if (!records.some((r) => r.video.id === id)) await reload();
    if (!records.some((r) => r.video.id === id)) return false;
    await enqueue(id, (old) => ({ ...old, ...change(old) }));
    scheduleSync();
    return true;
  },
  onImported: async () => {
    await sync();
    await reload();
    homeWeekly.at = 0;
    document.querySelector(".sidebar nav").innerHTML = nav();
    document.querySelector(".mobile-nav").innerHTML = nav(true);
  },
});
function render() {
  closeLibrary?.();
  closeLibrary = undefined;
  try {
    sessionStorage.setItem("sc-view", view);
  } catch {}
  // Máy bật giảm chuyển động thì không tạo hiệu ứng vào màn nào, kể cả loại rút còn 0,01 ms.
  const entering = enterNext && motionOK();
  enterNext = false;
  if (!editing && focusMode) setFocus(false);
  app.innerHTML = `<aside class="sidebar"><a class="brand" href="./"><span class="brand-mark">${icon(publishedIcon())}</span><span class="brand-text"><span class="brand-name">Super Content</span><span class="brand-sub">Xưởng nội dung Champion</span></span></a><button type="button" class="side-command" data-action="palette" aria-label="Tìm nhanh hoặc ra lệnh" aria-keyshortcuts="${isMac ? "Meta+K" : "Control+K"}">${icon("search")}<span>Tìm nhanh…</span><kbd>${MOD} K</kbd></button><div class="side-home">${navItem("home", "Hôm nay", "home")}</div><div class="nav-caption">Mỗi tuần</div><div class="side-weekly">${navItem("research", "Nghiên cứu YouTube", "radar")}</div><div class="nav-caption">Sản xuất</div><div class="side-board">${navItem("board", "Bảng công đoạn", "board")}</div><nav aria-label="Công đoạn sản xuất">${nav()}</nav><div class="nav-caption">Lưu giữ</div><div class="side-extra">${navItem("archive", "Lưu trữ", "archive", `<b>${count("archive")}</b>`)}${navItem("trash", "Thùng rác", "trash", `<b>${count("trash")}</b>`)}</div><div class="side-theme">${themeSwitch()}</div><div class="side-bottom"><span class="avatar">${user ? "SC" : "T"}</span><div><strong>${user ? "Tài khoản của bạn" : "Không gian trải nghiệm"}</strong><small>${e(user?.email || "Dữ liệu trên thiết bị này")}</small></div></div></aside><main><header class="topbar"><button type="button" class="topbar-mark" data-go="home" aria-label="Về màn Hôm nay">${icon(publishedIcon())}</button><span class="breadcrumb">Super Content</span><span class="crumb-current" aria-hidden="true">${SECTION[view] || ""}</span><div class="workspace-sync"><span class="status-dot" aria-hidden="true"></span><span data-status>${e(status())}</span></div><button type="button" class="palette-button" data-action="palette" aria-label="Tìm nhanh" aria-keyshortcuts="${isMac ? "Meta+K" : "Control+K"}">${icon("search")}<span>Tìm nhanh</span><kbd>${MOD} K</kbd></button><button class="research-shortcut" data-view="research" aria-label="Nghiên cứu" ${view === "research" ? 'aria-current="page"' : ""}>${icon("radar")}<span>Nghiên cứu</span></button><details class="utility-dropdown"><summary aria-label="Lưu trữ và Thùng rác" title="Lưu trữ và Thùng rác">${icon("utilities")}</summary><div class="utility-popover"><button type="button" data-view="archive">${icon("archive")}<span>Lưu trữ</span><b>${count("archive")}</b></button><button type="button" data-view="trash">${icon("trash")}<span>Thùng rác</span><b>${count("trash")}</b></button></div></details><button class="icon-button" data-action="settings" aria-label="Cài đặt">${icon("settings")}</button></header><div class="local-notice" role="status" hidden><span data-status>${e(status())}</span><button type="button" data-action="sync">Thử đồng bộ lại</button></div><div id="content" data-view-name="${view}"${entering ? " data-enter" : ""}>${["research", "video"].includes(view) ? "" : editing ? editorHTML() : view === "home" ? homeContent() : view === "board" ? boardHTML() : listHTML()}</div></main><button class="quick-record-button" type="button" data-action="quick-record" aria-label="Ghi ý tưởng nhanh" title="Ghi ý tưởng nhanh">${icon("mic")}</button><nav class="mobile-nav" aria-label="Công đoạn sản xuất">${nav(true)}</nav><div id="selection"></div>`;
  if (view === "research") showResearch(document.querySelector("#content"));
  else if (view === "video") {
    const host = document.querySelector("#content");
    const owner = scope;
    host.textContent = "Đang mở Kho Video…";
    void import("./video-library.js").then(({mountVideoLibrary}) => {
      if (host.isConnected && owner === scope) {
        closeLibrary = mountVideoLibrary(host, owner, Object.fromEntries(videos().map(item => [item.id, item.title])));
      }
    }).catch(() => { if (host.isConnected) host.textContent = "Không mở được Kho Video."; });
  }
  else if (editing) {
    bindEditor();
    showProvenance();
    if (editorImages.id === editing && editorImages.store) renderEditorImages();
    else void loadEditorImages();
  } else if (view === "home") mountHome(entering);
  else if (view !== "board") renderRows();
  if (!editing && editorImages.store) {
    editorImages.store.release();
    editorImages = { id: null, store: null, items: [], loading: false, error: "" };
  }
  renderSelection();
  updateStatus();
}
// ---------- Màn Hôm nay ----------
function homeContext() {
  return {
    now: new Date(),
    videos: videos(),
    weekly: homeWeekly.scope === scope ? homeWeekly : { status: "loading", topics: [], next: nextRun() },
    current: continueItem(videos()),
    spark: dailySpark(new Date(), sparkOffset),
    remix,
    balance: homeBalanceHTML(),
  };
}
function homeContent() {
  return homeHTML(homeContext());
}
function homeBalanceHTML() {
  const b = circleBalance(videos(), coreTarget);
  if (!b.total) return "";
  const tagged = b.core + b.adjacent,
    pct = tagged ? b.corePct : 0;
  const advice = !tagged
    ? "Chưa ý tưởng nào được gắn vòng khán giả."
    : b.need
      ? `Cần thêm ${b.need.count} ý tưởng ${CIRCLE_LABEL[b.need.circle].toLowerCase()} để về ${b.target}/${100 - b.target}.`
      : "Đang đúng tỷ lệ mục tiêu.";
  return `<section class="home-card home-balance" aria-labelledby="home-balance-title"><header><h2 id="home-balance-title">Vòng khán giả</h2><span class="muted">lõi ${tagged ? pct : 0}% · mục tiêu ${b.target}%</span></header><div class="meter" role="img" aria-label="Vòng lõi ${pct}%, mục tiêu ${b.target}%"><span class="meter-core" style="--w:${pct}%"></span><i class="meter-target" style="left:${b.target}%"></i></div><p class="${b.need ? "warn-text" : "muted"}">${advice}</p><button type="button" class="link-button" data-go="ideas">Cân lại trong Kho ý tưởng ${icon("arrow")}</button></section>`;
}
function mountHome(entering) {
  if (entering) countUp(document.querySelectorAll(".pipeline-count"));
  void loadHomeWeekly();
}
async function loadHomeWeekly() {
  const owner = scope;
  const fresh = homeWeekly.scope === owner && homeWeekly.status === "ready" && Date.now() - homeWeekly.at < 300000;
  if (fresh) return;
  if (homeWeekly.scope !== owner) homeWeekly = { scope: owner, status: "loading", topics: [], next: nextRun(), at: 0 };
  const token = ++homeLoad;
  let repaint = false;
  try {
    const data = await loadResearch(user);
    if (token !== homeLoad || scope !== owner) return;
    const proposals = data.proposals || [];
    const run = latestWeekly(proposals);
    homeWeekly = { scope: owner, status: "ready", topics: weeklyTopics(proposals, run), runAt: run?.at || null, pool: framePool(proposals), next: nextRun(), at: Date.now() };
    remixBag = [];
    // Anh chưa tự quay thì thẻ đứng ở khung thật mới nhất; đang đứng sẵn ở khung đó thì giữ nguyên tiêu đề.
    if (!remixSpun) {
      const newest = homeWeekly.pool.frames[0];
      remixAt = newest ? 0 : -1;
      if (newest ? !remix.real || remix.frame !== newest.frame : remix.real) {
        remix = newest ? realRemix(newest) : remixTitle();
        repaint = true;
      }
    }
  } catch {
    if (token !== homeLoad || scope !== owner) return;
    homeWeekly = { ...homeWeekly, scope: owner, status: "error", next: nextRun(), at: Date.now() };
  }
  if (view !== "home" || editing) return;
  const weekly = document.querySelector("#home-weekly"),
    brief = document.querySelector("#home-brief");
  if (weekly) weekly.innerHTML = topicCards(homeWeekly);
  if (brief && !brief.contains(document.activeElement)) brief.innerHTML = homeBriefHTML(homeContext());
  // Thẻ Mượn khung dựng trước khi bản tin tải xong: thay khung và dòng kho tại chỗ, không đụng nút đang bấm.
  const stage = document.querySelector(".remix-card .remix-stage");
  if (stage) {
    if (repaint && !remixSpun) paintRemix(stage, remix);
    stage.parentElement.querySelector(".remix-pool")?.remove();
    stage.insertAdjacentHTML("afterend", remixPoolHTML(homeWeekly.status === "ready" ? homeWeekly.pool : null));
  }
}
function paintRemix(stage, item) {
  stage.querySelector(".remix-frame").textContent = item.frame;
  stage.querySelector(".remix-title").textContent = item.title;
  stage.querySelector(".remix-source")?.remove();
  stage.insertAdjacentHTML("beforeend", remixSourceHTML(item));
}
// Lượt quay kế tiếp: khung thật theo túi xáo; kho chưa có khung thật thì dùng khung mẫu.
function drawRemix() {
  const frames = (homeWeekly.scope === scope && homeWeekly.pool?.frames) || [];
  if (!frames.length) {
    remixAt = -1;
    return remixTitle();
  }
  if (!remixBag.length) remixBag = remixDeck(frames.length, remixAt);
  const i = remixBag.shift();
  remixAt = i ?? -1;
  return i == null ? remixTitle(Math.random, new Set(frames.map((f) => f.key))) : realRemix(frames[i]);
}
// Khung lướt qua lúc quay: lấy ngẫu nhiên trong kho thật nếu có, để hiệu ứng quay cũng là khung thật.
function remixDraft() {
  const frames = (homeWeekly.scope === scope && homeWeekly.pool?.frames) || [];
  return frames.length ? realRemix(frames[Math.floor(Math.random() * frames.length)]) : remixTitle();
}
// Tia lửa: đổi câu hỏi tại chỗ, không dựng lại cả màn.
function nextSpark() {
  sparkOffset++;
  const card = document.querySelector(".spark-card");
  if (!card) return;
  const holder = document.createElement("div");
  holder.innerHTML = sparkHTML(dailySpark(new Date(), sparkOffset));
  const fresh = holder.firstElementChild;
  fresh.classList.add("is-new");
  card.replaceWith(fresh);
  fresh.querySelector('[data-action="spark-next"]')?.focus();
}
// Mượn khung: quay nhanh vài khung như máy đánh chữ rồi dừng ở khung mới.
let remixTimer;
function nextRemix() {
  remixSpun = true;
  remix = drawRemix();
  const stage = document.querySelector(".remix-stage");
  if (!stage) return;
  const frame = stage.querySelector(".remix-frame"),
    title = stage.querySelector(".remix-title");
  clearInterval(remixTimer);
  if (!motionOK()) {
    paintRemix(stage, remix);
    return;
  }
  let spins = 0;
  stage.classList.remove("is-landed");
  stage.classList.add("is-rolling");
  remixTimer = setInterval(() => {
    if (++spins < 9 && stage.isConnected) {
      const draft = remixDraft();
      frame.textContent = draft.frame;
      title.textContent = draft.title;
      return;
    }
    clearInterval(remixTimer);
    paintRemix(stage, remix);
    stage.classList.remove("is-rolling");
    void stage.offsetWidth;
    stage.classList.add("is-landed");
  }, 55);
}
// Chế độ tập trung khi viết: ẩn mọi thứ trừ trang viết.
// Chuyển màn: dựng màn mới trong một lần chuyển cảnh rồi đưa về đầu trang
// (hoặc về đúng chỗ cũ khi quay lại danh sách), để không mở ra giữa chừng.
let listScroll = { view: "", y: 0 };
function navigate(y = 0) {
  enterNext = true;
  withTransition(() => {
    render();
    window.scrollTo({ top: y, behavior: "instant" });
  });
}

function setFocus(on) {
  focusMode = on;
  document.documentElement.classList.toggle("focus-mode", on);
  const button = document.querySelector('[data-action="focus"]');
  if (button) {
    button.setAttribute("aria-pressed", String(on));
    button.innerHTML = `${icon(on ? "unfocus" : "focus")}<span>${on ? "Thoát tập trung" : "Tập trung"}</span>`;
  }
}
function publishedIcon() {
  return "published";
}
function boardHTML() {
  const cards = (stage) =>
    videos()
      .filter((v) => visible(v, stage))
      .sort((a, b) => (b.updated_at || b.created_at).localeCompare(a.updated_at || a.created_at));
  const columns = STAGES.map((stage, i) => {
    const list = cards(stage);
    const label = ["Ý tưởng", "Kịch bản", "Hoàn thiện", "Đã đăng"][i];
    const shown = list.slice(0, 12);
    const words = (t) => (t?.trim() ? t.trim().split(/\s+/).length : 0);
    return `<section class="board-column stage-${stage}" aria-label="${label}"><header class="board-column-head"><h2>${label}</h2><span class="board-count">${list.length}</span><button type="button" class="board-list-link" data-go="${stage}" aria-label="Xem danh sách ${label}">Danh sách ${icon("arrow")}</button></header><div class="board-lane" data-drop="${stage}">${
      shown.length
        ? shown
            .map(
              (v) =>
                `<button type="button" class="board-card" data-open="${v.id}" data-stage="${stage}" draggable="true"><strong>${e(v.title || "Ý tưởng chưa có tiêu đề")}</strong><span class="board-snippet">${e(snippet(v.notes || v.script, 140) || "Chưa có nội dung")}</span><span class="board-meta">${v.script?.trim() ? `<span class="tag ready">${words(v.script).toLocaleString("vi-VN")} chữ kịch bản</span>` : ""}${stage === "ideas" && circleOf(v) ? `<span class="tag circle-tag circle-${circleOf(v)}">${CIRCLE_LABEL[circleOf(v)]}</span>` : ""}<span>${e(relativeTime(v.updated_at || v.created_at))}</span></span></button>`,
            )
            .join("") + (list.length > shown.length ? `<button type="button" class="board-more" data-go="${stage}">Xem thêm ${list.length - shown.length} mục</button>` : "")
        : `<p class="board-empty">${stage === "ideas" ? "Chưa có ý tưởng. Bấm Thêm ý tưởng hoặc nút micro để ghi nhanh." : stage === "published" ? "Video đã đăng sẽ hiện ở đây." : "Chưa có mục nào ở công đoạn này."}</p>`
    }</div></section>`;
  }).join("");
  return `<section class="page-heading production-heading board-heading"><div><span class="eyebrow">Sản xuất</span><h1>Bảng công đoạn</h1><p>Mọi ý tưởng từ lúc có đến lúc đăng, nhìn trên một màn hình. Kéo thẻ sang cột khác để chuyển công đoạn, bấm vào thẻ để mở.</p></div><button class="primary" data-action="add">${icon("plus")} Thêm ý tưởng</button></section><div class="board">${columns}</div>`;
}
function listHTML() {
  const i = STAGES.indexOf(view);
  const title = LABELS[i] || (view === "archive" ? "Lưu trữ" : "Thùng rác");
  return `<section class="page-heading production-heading"><div><h1>${title}<span class="heading-count">${count(view)}</span></h1></div>${view === "ideas" ? `<button class="primary" data-action="add">${icon("plus")} Thêm ý tưởng</button>` : ""}</section>${view === "ideas" ? balanceHTML() : ""}<section class="panel list-panel"><div class="list-toolbar"><label class="search">${icon("search")}<input id="search" placeholder="Tìm kiếm tiêu đề, ghi chú…" aria-label="Tìm kiếm" value="${e(search)}"></label>${view === "ideas" ? originFilter() : ""}<span class="sort-label">Mới nhất trước</span></div><div class="list-caption"><label><input type="checkbox" id="select-all"> <span>Chọn tất cả</span></label><span id="result-count"></span></div><div id="rows"></div></section>`;
}
function balanceHTML() {
  const b = circleBalance(videos(), coreTarget);
  if (!b.total) return "";
  const tagged = b.core + b.adjacent,
    adjPct = b.corePct == null ? null : 100 - b.corePct;
  const advice = !tagged
    ? "Chưa ý tưởng nào được gắn vòng. Chọn ý tưởng trong danh sách rồi bấm Vòng lõi hoặc Vòng lân cận."
    : b.need
      ? `Đang lệch: cần thêm ${b.need.count} ý tưởng ${CIRCLE_LABEL[b.need.circle].toLowerCase()} để về đúng ${b.target}/${100 - b.target}.`
      : "Đang đúng tỷ lệ mục tiêu.";
  return `<section class="panel balance-panel" aria-label="Cân bằng vòng khán giả"><div class="balance-head"><h2>Cân bằng vòng khán giả</h2><span class="muted">${b.total} ý tưởng và video gần nhất · mục tiêu ${b.target}/${100 - b.target}</span></div><div class="balance-bar" role="img" aria-label="Vòng lõi ${b.corePct ?? 0}%, mục tiêu ${b.target}%"><span class="balance-core" style="width:${tagged ? b.corePct : 0}%"></span><span class="balance-adjacent" style="width:${tagged ? adjPct : 0}%"></span><i class="balance-target" style="left:${b.target}%" title="Mục tiêu ${b.target}%"></i></div><div class="balance-legend"><span><b class="dot dot-core"></b>Vòng lõi ${b.core}${tagged ? ` (${b.corePct}%)` : ""}</span><span><b class="dot dot-adjacent"></b>Vòng lân cận ${b.adjacent}${tagged ? ` (${adjPct}%)` : ""}</span><span><b class="dot dot-none"></b>Chưa gắn vòng ${b.untagged}</span></div><p class="balance-advice ${b.need ? "warn-text" : ""}">${advice}</p></section>`;
}
async function loadTarget() {
  const share = await coreShare(user);
  if (share !== coreTarget) {
    coreTarget = share;
    if (view === "ideas" && !editing) render();
  }
}
async function tagCircle(circle) {
  const ids = [...selected];
  for (const id of ids) await enqueue(id, (v) => setCircle(v, circle));
  selected.clear();
  scheduleSync();
  render();
  toast(
    circle
      ? `Đã gắn ${CIRCLE_LABEL[circle]} cho ${ids.length} ý tưởng.`
      : `Đã bỏ vòng của ${ids.length} ý tưởng.`,
  );
}
function originFilter() {
  const ideas = videos().filter((v) => visible(v, "ideas")),
    research = ideas.filter(fromResearch).length;
  return `<div class="origin-filter" role="group" aria-label="Nguồn ý tưởng">${[
    ["", "Tất cả", ideas.length],
    ["personal", "Cá nhân", ideas.length - research],
    ["research", "Từ nghiên cứu", research],
  ]
    .map(
      ([v, l, n]) =>
        `<button type="button" data-origin="${v}" aria-pressed="${origin === v}">${l} <b>${n}</b></button>`,
    )
    .join("")}</div>`;
}
function renderRows() {
  const list = rows(),
    container = document.querySelector("#rows");
  if (!container) return;
  const now = Date.now();
  const stageList = STAGES.includes(view);
  container.innerHTML = list.length
    ? list
        .map((v, i) => {
          const stage = displayStage(v.stage),
            text = stage === "ideas" ? v.notes : v.script || v.notes,
            words = wordCount(stage === "ideas" ? v.notes : v.script),
            source = fromResearch(v) ? researchMeta(v) : null,
            meta = [
              `<time datetime="${e(v.updated_at || v.created_at)}">${e(relativeTime(v.updated_at || v.created_at, now))}</time>`,
              words ? `<span>${words.toLocaleString("vi-VN")} chữ${stage !== "ideas" ? ` · ${speakingTime(words)}` : ""}</span>` : "",
              source?.source ? `<span class="row-source">${e(source.source)}</span>` : "",
            ].filter(Boolean).join("");
          const tags = [
            view === "ideas" && circleOf(v) ? `<span class="tag circle-tag circle-${circleOf(v)}">${CIRCLE_LABEL[circleOf(v)]}</span>` : "",
            view === "ideas" && fromResearch(v) ? '<span class="tag origin-tag">Nghiên cứu</span>' : "",
            view === "script" ? `<span class="tag status-tag ${v.script ? "ready" : ""}">${v.script ? "Đang viết" : "Chưa viết"}</span>` : "",
            !stageList ? `<span class="tag stage-tag stage-${stage}">${e(LABELS[STAGES.indexOf(stage)])}</span>` : "",
          ].join("");
          return `<article class="video-row stage-${stage} ${selected.has(v.id) ? "selected" : ""}" style="--i:${Math.min(i, 14)}"><label class="row-selector"><input type="checkbox" class="row-check" data-id="${v.id}" aria-label="Chọn ${e(v.title)}" ${selected.has(v.id) ? "checked" : ""}></label><button class="video-main" data-open="${v.id}"><strong>${e(v.title || "Ý tưởng chưa có tiêu đề")}</strong><span class="row-snippet">${e(snippet(text, 160) || "Chưa có nội dung")}</span><span class="row-meta">${meta}</span></button>${tags ? `<span class="row-tags">${tags}</span>` : ""}</article>`;
        })
        .join("")
    : `<div class="empty"><span class="empty-icon">${icon(view)}</span><h2>${search ? "Không tìm thấy nội dung" : "Chưa có video ở đây"}</h2><p>${search ? "Thử tìm bằng từ khóa khác." : view === "ideas" ? "Ghi lại nội dung ý tưởng; AI có thể gợi ý tiêu đề sau." : "Video sẽ xuất hiện khi bạn chuyển đến công đoạn này."}</p>${view === "ideas" && !search ? '<button class="primary" data-action="add">+ Thêm ý tưởng đầu tiên</button>' : ""}</div>`;
  document.querySelector("#result-count").textContent = `${list.length} video`;
  const all = document.querySelector("#select-all");
  all.checked = list.length > 0 && list.every((v) => selected.has(v.id));
  all.indeterminate = list.some((v) => selected.has(v.id)) && !all.checked;
}
function renderSelection() {
  const bar = document.querySelector("#selection");
  if (!bar) return;
  const n = selected.size,
    i = STAGES.indexOf(view);
  const quickButton = document.querySelector(".quick-record-button");
  if (quickButton) quickButton.hidden = !["home", "ideas"].includes(view) || !!editing || n > 0;
  bar.innerHTML =
    n && !editing && view !== "research"
      ? `<div class="selection-bar"><span><b>${n}</b> đã chọn</span><button data-action="deselect">Bỏ chọn</button><div class="selection-actions">${view === "ideas" ? `<span class="circle-actions" role="group" aria-label="Gắn vòng khán giả"><button data-circle="core">Vòng lõi</button><button data-circle="adjacent">Vòng lân cận</button><button data-circle="">Bỏ vòng</button></span>` : ""}${i > 0 ? `<button data-move="${STAGES[i - 1]}" aria-label="Về ${LABELS[i - 1]}">${icon("back")} ${LABELS[i - 1]}</button>` : ""}${i >= 0 && i < STAGES.length - 1 ? `<button class="primary" data-move="${STAGES[i + 1]}">${`Chuyển sang ${LABELS[i + 1]}`} ${icon("arrow")}</button>` : ""}${view === "archive" || view === "trash" ? '<button class="primary" data-action="restore">Khôi phục</button>' : `<button data-action="archive">${icon("archive")} Lưu trữ</button>`}${view === "trash" ? '<button class="danger" data-action="purge">Xóa vĩnh viễn</button>' : `<button class="danger" data-action="delete">${icon("trash")} Xóa</button>`}</div></div>`
      : "";
}
async function reload() {
  records = await db.all(scope);
}
function enqueue(id, change) {
  const activeScope = scope;
  writeChain = writeChain
    .catch(() => {})
    .then(async () => {
      const saved = await db.mutate(activeScope, id, (old) => {
        const video =
          typeof change === "function"
            ? change(old?.video)
            : { ...old.video, ...change };
        return {
          ...old,
          video: { ...video, updated_at: new Date().toISOString() },
          dirty: activeScope !== "demo",
          token: crypto.randomUUID(),
        };
      });
      if (scope === activeScope) {
        const index = records.findIndex((r) => r.video.id === id);
        if (index < 0) records.push(saved);
        else records[index] = saved;
        updateStatus();
      }
    });
  return writeChain;
}
function busy() {
  app.querySelectorAll("button,input").forEach((el) => (el.disabled = true));
}
async function batch(action) {
  const ids = [...selected],
    now = new Date().toISOString();
  if (
    action === "purge" &&
    !confirm(
      `Xóa vĩnh viễn ${ids.length} video? Không thể khôi phục nội dung sau thao tác này.`,
    )
  )
    return;
  if (
    action === "delete" &&
    !confirm(`Chuyển ${ids.length} video vào thùng rác?`)
  )
    return;
  busy();
  try {
    if (action === "purge") {
      const store = imageStore(scope, user);
      for (const id of ids)
        void store.list(id).then((items) => Promise.all(items.map((x) => store.remove(id, x.name)))).catch(() => {});
    }
    for (const id of ids)
      await enqueue(id, (v) =>
        action === "archive"
          ? { ...v, archived_at: now }
          : action === "delete"
            ? { ...v, deleted_at: now }
            : action === "restore"
              ? { ...v, deleted_at: null, archived_at: null }
              : {
                  ...v,
                  title: "",
                  notes: "",
                  script: "",
                  source_url: "",
                  postproduction_notes: "",
                  draft_url: "",
                  youtube_url: "",
                  purged_at: now,
                },
      );
    selected.clear();
    render();
    scheduleSync();
    toast("Đã lưu thay đổi trên thiết bị");
  } catch {
    toast("Không thể lưu. Nội dung vẫn đang mở; hãy sao lưu và thử lại.");
    render();
  }
}
// Advance only the open idea, preserving its text and opening that same record
// in the script editor. Wait for all in-flight autosaves before changing stage.
async function moveCurrentIdeaToScript(button) {
  const id = editing;
  if (!id) return;
  // Finish interim dictation and enqueue the currently visible text.
  if (button) button.disabled = true;
  try {
    await voice.stopInline();
    await writeChain;
    const latest = videos().find((v) => v.id === id);
    if (!latest || latest.stage !== "ideas") {
      toast("Ý tưởng này đã chuyển công đoạn hoặc không còn tồn tại.");
      if (button?.isConnected) button.disabled = false;
      return;
    }
    await enqueue(id, (v) => v.stage === "ideas" ? transition(v, "script") : v);
    selected.clear();
    view = "script";
    editing = id;
    render();
    scheduleSync();
    toast("Đã chuyển sang Kịch bản.");
  } catch {
    toast("Không thể chuyển công đoạn. Ý tưởng đang viết vẫn được giữ.");
    if (button?.isConnected) button.disabled = false;
  }
}
async function move(stage) {
  const ids = [...selected];
  busy();
  try {
    for (const id of ids) await enqueue(id, (v) => transition(v, stage));
    selected.clear();
    render();
    scheduleSync();
    toast("Đã chuyển công đoạn");
  } catch {
    toast("Không thể lưu thay đổi. Vui lòng thử lại.");
    render();
  }
}
function modal(html) {
  dialog.innerHTML = `<div class="dialog-heading"><h2 id="dialog-title">${html.title}</h2><button class="icon-button" data-action="close" aria-label="Đóng">${icon("close")}</button></div>${html.body}`;
  dialog.setAttribute("aria-labelledby", "dialog-title");
  if (!dialog.open) dialog.showModal();
}
function addModal(prefill = {}) {
  modal({
    title: "Thêm ý tưởng",
    body: [
      '<form id="add-form" class="idea-create-form">',
      '<label class="field" for="new-idea-title">Tiêu đề video',
      '<input id="new-idea-title" name="title" type="text" autofocus placeholder="Nhập tiêu đề (có thể để trống)"></label>',
      '<label class="field" for="new-idea-content">Nội dung ý tưởng',
      '<textarea id="new-idea-content" name="content" rows="7" aria-label="Nội dung ý tưởng" placeholder="Viết ý tưởng hoặc bấm biểu tượng micro để ghi âm…"></textarea></label>',
      '<div class="idea-images new-idea-images"><div class="idea-images-head"><span>Ảnh đính kèm</span></div>',
      pasteZone(),
      '<div class="idea-images-grid" id="new-idea-images"></div></div>',
      '<p class="muted">Có thể chỉ nhập nội dung; AI sẽ thử gợi ý tiêu đề khi lưu.</p>',
      '<div class="dialog-footer"><button type="button" data-action="close">Hủy</button><button class="primary" type="submit">Lưu ý tưởng ',
      icon("plus"),
      '</button></div></form>',
      '<details class="bulk-idea"><summary>Thêm nhiều tiêu đề cùng lúc</summary><form id="bulk-add-form">',
      '<label class="field">Danh sách tiêu đề (mỗi dòng một ý tưởng)',
      '<textarea name="titles" rows="6" required placeholder="Một ý tưởng mới…&#10;Một câu chuyện đáng kể…"></textarea></label>',
      '<div id="duplicates"></div><div class="dialog-footer"><button class="primary" type="submit">',
      'Thêm vào kho ý tưởng ', icon("plus"), '</button></div></form></details>',
    ].join(""),
  });

  pendingImages.forEach((x) => URL.revokeObjectURL(x.url));
  pendingImages = [];
  renderPendingImages();
  // Ý tưởng mở từ Tia lửa hoặc Mượn khung: điền sẵn, đặt con trỏ ở cuối để anh nói hoặc viết tiếp.
  if (prefill.title || prefill.content) {
    const form = dialog.querySelector("#add-form");
    form.elements.title.value = prefill.title || "";
    const content = form.elements.content;
    content.value = prefill.content || "";
    const target = prefill.focus === "title" ? form.elements.title : content;
    target.focus();
    target.setSelectionRange(target.value.length, target.value.length);
  }
  dialog.querySelector("#add-form").onsubmit = async (ev) => {
    ev.preventDefault();
    // Preserve the currently visible interim words before saving the new idea.
    await voice.stopInline();
    const form = ev.currentTarget;
    if (imageReads.size) {
      toast("Đang chờ AI đọc xong ảnh…");
      await Promise.allSettled([...imageReads]);
    }
    const title = form.elements.title.value.trim();
    const content = form.elements.content.value.trim();
    if (!title && !content && !pendingImages.length) {
      form.elements.content.focus();
      toast("Hãy nhập tiêu đề hoặc nội dung ý tưởng.");
      return;
    }
    if (title && parseTitles(title, videos())[0]?.duplicate &&
        !confirm("Tiêu đề này đã tồn tại. Vẫn thêm ý tưởng mới?")) return;
    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true;
    const video = { ...createVideo(title, user?.id), notes: content };
    // Ý tưởng từ khung thật giữ link video gốc ở ô Tham khảo, bấm mở được.
    if (prefill.source_url) video.source_url = prefill.source_url;
    try {
      await enqueue(video.id, () => video);
      const attach = pendingImages.splice(0);
      dialog.close();
      if (attach.length) void attachPendingImages(video.id, attach);
      view = "ideas";
      editing = null;
      render();
      scheduleSync();
      toast("Đã thêm ý tưởng");
      if (!title && content) void suggestNewIdeaTitle(video.id, content);
    } catch {
      toast("Không thể lưu ý tưởng. Hãy giữ nội dung đang nhập và thử lại.");
      submit.disabled = false;
    }
  };

  let reviewed = false;
  dialog.querySelector("#bulk-add-form").onsubmit = async (ev) => {
    ev.preventDefault();
    const form = ev.currentTarget;
    const parsed = parseTitles(form.elements.titles.value, videos());
    if (!parsed.length) return;
    const duplicates = parsed.filter((x) => x.duplicate);
    if (duplicates.length && !reviewed) {
      dialog.querySelector("#duplicates").innerHTML =
        '<div class="warning">Có ' + duplicates.length +
        ' tiêu đề trùng. Tích chọn những tiêu đề trùng bạn muốn giữ; bỏ tích để bỏ qua.</div>' +
        parsed.map((p, i) => (p.duplicate
          ? '<label class="duplicate"><input type="checkbox" name="keep" value="' +
            i + '"> ' + e(p.title) + '</label>'
          : '')).join('');
      reviewed = true;
      form.elements.titles.oninput = () => {
        reviewed = false;
        dialog.querySelector("#duplicates").innerHTML = "";
      };
      return;
    }
    const keeps = new Set(
      [...form.querySelectorAll("[name=keep]:checked")].map((x) => +x.value),
    );
    form.querySelector("[type=submit]").disabled = true;
    let added = 0;
    try {
      for (const [i, p] of parsed.entries()) {
        if (p.duplicate && !keeps.has(i)) continue;
        const video = createVideo(p.title, user?.id);
        await enqueue(video.id, () => video);
        added++;
      }
      dialog.close();
      view = "ideas";
      editing = null;
      render();
      scheduleSync();
      toast("Đã thêm " + added + " ý tưởng");
    } catch {
      toast("Không thể lưu tất cả tiêu đề. Hãy kiểm tra bộ nhớ thiết bị.");
      form.querySelector("[type=submit]").disabled = false;
    }
  };
}

// Save a voice-captured idea directly into the idea inbox after user confirmation.
async function saveQuickRecordedIdea(value) {
  const content = value.trim();
  if (!content) throw new Error("Chưa nhận dạng được nội dung để lưu.");
  const video = { ...createVideo("", user?.id), notes: content };
  // Commit to IndexedDB before returning to the voice processor.
  await enqueue(video.id, () => video);
  scheduleSync();
  return video.id;
}

// Suggest a title after saving the content; do not block the creation flow.
function fallbackIdeaTitle(content) {
  // A deterministic fallback keeps the idea navigable when the title service is unavailable.
  const sentence = content.trim().replace(/\s+/g, " ").split(/[.!?](?:\s|$)/)[0]?.trim();
  return (Array.from(sentence || content.trim()).slice(0, 80).join("").trim() || "Ý tưởng từ ghi âm")
    .replace(/[,;:\s]+$/, "");
}
async function suggestNewIdeaTitle(id, content) {
  let title;
  try {
    title = (await voiceRequest("title", content, new AbortController().signal)).trim();
  } catch {
    title = fallbackIdeaTitle(content);
  }
  if (!title) title = fallbackIdeaTitle(content);
  const current = videos().find((v) => v.id === id);
  if (!current || current.title.trim() || current.notes.trim() !== content || current.deleted_at) return;
  try {
    await enqueue(id, (v) =>
      v.title.trim() || v.notes.trim() !== content ? v : { ...v, title },
    );
    scheduleSync();
    if (!editing && !dialog.open && view === "ideas" && !voice.isActive()) render();
  } catch {
    // Content has already been saved; leave it intact if this optional update fails.
  }
}

function referenceGlyph(url) {
  const kind = referenceKind(url);
  if (kind === "youtube")
    return '<svg class="reference-youtube" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="4.5" width="20" height="15" rx="4" fill="#ff0033"/><path d="M10 8.3 16.4 12 10 15.7z" fill="#ffffff"/></svg>';
  if (kind === "video") return icon("published");
  if (kind === "document") return icon("document");
  return icon("external");
}
function referenceChips(raw) {
  return parseReferenceLinks(raw).map((url, index) => {
    const host = new URL(url).hostname.replace(/^www\./, "");
    return '<span class="reference-chip">' +
      '<a class="reference-link" href="' + e(url) +
      '" target="_blank" rel="noopener noreferrer" title="' + e(url) +
      '" aria-label="Mở nguồn tham khảo ' + (index + 1) + ': ' + e(host) + '">' +
      referenceGlyph(url) + '</a>' +
      '<button class="reference-remove" type="button" data-action="reference-remove" data-reference-index="' +
      index + '" aria-label="Xóa liên kết tham khảo ' + (index + 1) +
      '" title="Xóa liên kết">' + icon("close") + '</button></span>';
  }).join("");
}
function referenceEditor(value) {
  return '<section class="reference-section">' +
    '<div class="reference-heading"><span>Nguồn tham khảo</span>' +
    '<button type="button" class="reference-add-toggle" data-action="reference-toggle" title="Thêm nguồn tham khảo" aria-label="Thêm nguồn tham khảo" aria-expanded="false">' +
    icon("plus") + '</button></div>' +
    '<div class="reference-links" aria-label="Danh sách nguồn tham khảo">' +
    referenceChips(value) + '</div>' +
    '<div class="reference-entry" id="reference-entry" hidden>' +
    '<label class="sr-only" for="reference-input">Đường dẫn mới, mỗi dòng một liên kết</label>' +
    '<textarea id="reference-input" rows="2" placeholder="Dán liên kết; mỗi dòng một nguồn" spellcheck="false"></textarea>' +
    '<div class="reference-entry-actions"><button type="button" class="primary" data-action="reference-add">Thêm</button>' +
    '<button type="button" data-action="reference-toggle">Hủy</button></div>' +
    '<small class="reference-feedback" id="reference-feedback" role="status"></small></div>' +
    '</section>';
}
function refreshReferenceChips(value) {
  const chips = document.querySelector(".reference-links");
  if (chips) chips.innerHTML = referenceChips(value);
}
async function updateReferences(value) {
  const id = editing;
  if (!id) return;
  await enqueue(id, (video) => ({ ...video, source_url: value }));
  if (editing !== id) return;
  refreshReferenceChips(value);
  const state = document.querySelector("#save-state");
  if (state) state.textContent = user
    ? "Đã lưu trên thiết bị · Chờ đồng bộ" : "Đã lưu trên thiết bị";
  scheduleSync();
}
async function appendReferences() {
  const input = document.querySelector("#reference-input");
  const feedback = document.querySelector("#reference-feedback");
  const current = videos().find((v) => v.id === editing);
  if (!current || !input) return;
  try {
    const value = addReferenceLinks(current.source_url, input.value);
    await updateReferences(value);
    if (!input.isConnected) return;
    input.value = "";
    if (feedback) feedback.textContent = "Đã lưu nguồn tham khảo.";
    const entry = document.querySelector("#reference-entry");
    if (entry) entry.hidden = true;
    const toggle = document.querySelector(".reference-add-toggle");
    toggle?.setAttribute("aria-expanded", "false");
  } catch (error) {
    if (feedback) feedback.textContent = error.message || "Chưa thêm được liên kết.";
  }
}
async function deleteReference(index) {
  const current = videos().find((v) => v.id === editing);
  if (!current) return;
  await updateReferences(removeReferenceLink(current.source_url, index));
}

let closeRecorder;
let openingRecorder = false;
async function openRecorder(mode) {
  if (openingRecorder || closeRecorder) return;
  openingRecorder = true;
  const owner = scope, id = editing;
  let audioContext;
  try {
    if (globalThis.AudioContext) {
      try {
        audioContext = new AudioContext({latencyHint:"interactive"});
        void audioContext.resume().catch(() => {});
      } catch {}
    }
    await voice.stopInline();
    await writeChain;
    if (scope !== owner || editing !== id) return;
    const video = videos().find((item) => item.id === id);
    const script = document.querySelector("#script");
    const title = document.querySelector("#video-title");
    if (!video || !script || script.value !== video.script.replace(/\r\n?/g, "\n") ||
        title?.value !== video.title) {
      toast("Chưa xác nhận được bản lưu mới nhất. Kiểm tra kịch bản rồi thử lại.");
      return;
    }
    if (!video.script.trim()) {
      toast("Hãy viết kịch bản trước khi mở Prompter.");
      return;
    }
    const { openPrompter } = await import("./prompter.js");
    if (scope !== owner || editing !== id || videos().find((item) => item.id === id) !== video) {
      toast("Kịch bản vừa thay đổi. Hãy mở Prompter lại.");
      return;
    }
    const canComplete = displayStage(video.stage) === "script";
    closeRecorder = openPrompter(
      { id, owner, title: video.title, text: video.script, mode, canComplete },
      {
        closed: () => { closeRecorder = undefined; },
        library: () => {
          if (scope !== owner) return;
          closeRecorder?.();
          editing = null;
          view = "video";
          render();
        },
        complete: async () => {
          if (!canComplete || scope !== owner || editing !== id) return;
          await enqueue(id, (current) => {
            if (!current || current.deleted_at || current.archived_at || current.purged_at ||
                displayStage(current.stage) !== "script") throw new Error("Công đoạn đã đổi");
            return transition(current, "editing");
          });
          if (scope !== owner || editing !== id) return;
          view = "editing";
          render();
          scheduleSync();
          closeRecorder?.();
          toast("Đã chuyển sang Hoàn thiện.");
        },
      },
      audioContext,
    );
    audioContext = undefined;
  } catch {
    toast("Không thể mở Prompter. Hãy kiểm tra bản lưu rồi thử lại.");
  } finally {
    void audioContext?.close().catch(() => {});
    openingRecorder = false;
  }
}
function formatScriptBold() {
  const input = document.querySelector("#script");
  if (!input || input.selectionStart === input.selectionEnd) {
    toast("Hãy chọn đoạn muốn in đậm.");
    return;
  }
  const { selectionStart: start, selectionEnd: end, value } = input;
  const text = value.slice(start, end);
  const marked = value.slice(start - 2, start) === "**" && value.slice(end, end + 2) === "**";
  input.setRangeText(marked ? text : "**" + text + "**", marked ? start - 2 : start, marked ? end + 2 : end);
  input.focus();
  input.setSelectionRange(marked ? start - 2 : start + 2, marked ? end - 2 : end + 2);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}
function editorHTML() {
  const v = videos().find((x) => x.id === editing);
  if (!v) {
    editing = null;
    return listHTML();
  }
  const isIdea = v.stage === "ideas";
  const primaryField = isIdea ? "notes" : "script";
  const primaryId = isIdea ? "idea-content" : "script";
  const primaryText = v[primaryField] || "";
  const words = wordCount(primaryText);
  return `<section class="editor stage-${displayStage(v.stage)}"><div class="editor-top"><button data-action="back">${icon("back")} Danh sách</button><span id="save-state" role="status">Đã lưu trên thiết bị</span><button type="button" class="focus-toggle" data-action="focus" aria-pressed="${focusMode}" title="Ẩn mọi thứ trừ trang viết (Esc để thoát)">${icon(focusMode ? "unfocus" : "focus")}<span>${focusMode ? "Thoát tập trung" : "Tập trung"}</span></button></div><div class="editor-heading"><span class="eyebrow"><i class="stage-dot" aria-hidden="true"></i>${e(LABELS[STAGES.indexOf(displayStage(v.stage))])}</span><label class="sr-only" for="video-title">Tiêu đề video</label><textarea class="title-input" id="video-title" data-field="title" rows="1" data-voice-bound="true" enterkeyhint="done" placeholder="Tiêu đề (có thể để trống để AI gợi ý)">
${e(v.title)}</textarea>${isIdea ? '<div class="title-ai-tools"><button type="button" data-action="suggest-title">Nghiên cứu & gợi ý 3 tiêu đề</button><small id="title-suggestion-status" role="status"></small></div><div id="title-suggestions" class="title-suggestions" aria-live="polite"></div>' : ""}${isIdea && !primaryText.trim() && v.title.trim().length > 110 ? '<button type="button" data-action="move-title-to-content">Chuyển phần ghi nhầm ở tiêu đề xuống nội dung</button>' : ""}</div><div class="editor-grid"><div class="script-panel panel"><div class="script-toolbar"><h2>${isIdea ? "Nội dung ý tưởng" : "Nội dung kịch bản"}</h2>${isIdea ? "" : '<button type="button" data-action="script-bold" aria-label="In đậm đoạn đã chọn"><strong>B</strong></button>'}<span id="word-count">${words} từ</span><span id="speak-time">${isIdea ? "" : speakingTime(words)}</span><button type="button" class="copy-all" data-action="copy-all" title="Sao chép tiêu đề, nội dung, nguồn và ảnh của mục này">${icon("copy")} Sao chép toàn bộ</button></div>${isIdea ? "" : '<div class="prompter-actions"><button class="primary" type="button" data-action="record-prompter">Quay với Prompter</button><button type="button" data-action="read-prompter">Nhắc chữ không camera</button></div>'}<div class="${isIdea ? "idea-writing-area" : "script-writing-area"}"><textarea id="${primaryId}" data-field="${primaryField}" placeholder="${isIdea ? "Nói hoặc viết toàn bộ ý tưởng ở đây. Chạm micro góc dưới để đọc thành chữ…" : "Bắt đầu câu chuyện của bạn…"}" aria-label="${isIdea ? "Nội dung ý tưởng" : "Nội dung kịch bản"}">
${e(primaryText)}</textarea>${isIdea ? `<div class="idea-next-row"><button class="primary idea-next-stage" type="button" data-action="idea-to-script">Chuyển sang Kịch bản ${icon("arrow")}</button></div>` : ""}</div>${imagesSection()}</div><aside class="details panel"><h2>Thông tin</h2>${referenceEditor(v.source_url)}${isIdea ? (v.script?.trim() ? field("Kịch bản đã soạn", "script", v.script, "textarea") : "") : field("Ghi chú ý tưởng", "notes", v.notes, "textarea")}<details class="details-expand" ${v.postproduction_notes?.trim() ? "open" : ""}><summary>Ghi chú hậu kỳ</summary>${field("", "postproduction_notes", v.postproduction_notes, "textarea")}</details><small class="details-created">Ngày tạo: ${date(v.created_at)}</small></aside></div></section>`;
}
// ---------- Ảnh đính kèm và sao chép toàn bộ ----------
const IMAGE_HINT = "Dán ảnh vào ô nội dung thì AI đọc thành chữ (bảng thành bảng). Dán vào khung dưới đây thì giữ nguyên ảnh.";
function pasteZone() {
  return `<div class="image-paste-zone" tabindex="0" role="button" aria-label="Khung dán ảnh: bấm vào đây rồi Ctrl+V để giữ nguyên ảnh" title="${IMAGE_HINT}">${icon("image")}<span>Bấm vào đây rồi Ctrl+V để dán ảnh</span></div>`;
}
function imagesSection() {
  return `<section class="idea-images" aria-label="Ảnh đính kèm"><div class="idea-images-head"><span>Ảnh đính kèm</span></div><p class="idea-images-hint">${IMAGE_HINT}</p>${pasteZone()}<div class="idea-images-grid" id="editor-images"></div><small class="idea-images-status" id="editor-images-status" role="status"></small></section>`;
}
const iconButton = (action, index, name, label) =>
  `<button type="button" class="image-icon-button" data-action="${action}" data-image="${index}" title="${label}" aria-label="${label} (ảnh ${index + 1})">${icon(name)}</button>`;
function imageTile(item, index, pending = false) {
  return `<figure class="idea-image"><a href="${e(item.url)}" target="_blank" rel="noopener" title="Mở ảnh cỡ thật"><img src="${e(item.url)}" alt="Ảnh đính kèm ${index + 1}" loading="lazy"></a><figcaption>${iconButton(pending ? "pending-image-read" : "image-read", index, "scantext", "AI đọc ảnh thành chữ, chèn vào nội dung")}${pending ? "" : iconButton("image-copy", index, "copy", "Chép ảnh")}${iconButton(pending ? "pending-image-remove" : "image-remove", index, "trash", "Xóa ảnh")}</figcaption></figure>`;
}
function renderEditorImages() {
  const grid = document.querySelector("#editor-images");
  if (!grid) return;
  const { items, loading, error } = editorImages;
  grid.innerHTML = items.map((x, i) => imageTile(x, i)).join("");
  const status = document.querySelector("#editor-images-status");
  status.textContent = error || (loading ? "Đang tải ảnh…" : items.length ? `${items.length} ảnh` : "");
}
async function loadEditorImages() {
  const id = editing;
  if (editorImages.id !== id || !editorImages.store) {
    editorImages.store?.release();
    editorImages = { id, store: imageStore(scope, user), items: [], loading: true, error: "" };
  } else editorImages.loading = true;
  renderEditorImages();
  try {
    const items = await editorImages.store.list(id);
    if (editorImages.id !== id) return;
    editorImages.items = items;
    editorImages.error = "";
  } catch {
    if (editorImages.id !== id) return;
    editorImages.error = user
      ? "Chưa tải được ảnh. Nếu đây là lần đầu dùng ảnh, cần chạy tệp supabase/010_anh_y_tuong.sql."
      : "Chưa tải được ảnh trên thiết bị này.";
  }
  editorImages.loading = false;
  renderEditorImages();
}
async function addEditorImages(files, { quiet = false } = {}) {
  const id = editing;
  if (!id || !files.length) return;
  const store = editorImages.store || imageStore(scope, user);
  const status = document.querySelector("#editor-images-status");
  if (status) status.textContent = `Đang lưu ${files.length} ảnh…`;
  let failed = 0;
  for (const file of files) {
    try {
      await store.add(id, file);
    } catch {
      failed++;
    }
  }
  if (editing === id) await loadEditorImages();
  if (failed || !quiet) toast(failed ? `Không lưu được ${failed} ảnh. Hãy thử lại.` : `Đã thêm ${files.length} ảnh`);
}
function renderPendingImages() {
  const grid = dialog.querySelector("#new-idea-images");
  if (grid) grid.innerHTML = pendingImages.map((x, i) => imageTile(x, i, true)).join("");
}
function addPendingImages(files) {
  for (const file of files) pendingImages.push({ file, url: URL.createObjectURL(file) });
  renderPendingImages();
}
async function attachPendingImages(id, list) {
  const store = imageStore(scope, user);
  let failed = 0;
  for (const x of list) {
    try {
      await store.add(id, x.file);
    } catch {
      failed++;
    }
    URL.revokeObjectURL(x.url);
  }
  if (failed) toast(`Ý tưởng đã lưu, nhưng ${failed} ảnh chưa lưu được. Mở ý tưởng và dán lại ảnh.`);
  if (editing === id) await loadEditorImages();
}
const blobToDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
async function copyAll(button) {
  await writeChain;
  const v = videos().find((x) => x.id === editing);
  if (!v) return;
  const items = editorImages.id === v.id ? editorImages.items : [];
  const text = ideaPlainText(v, items.length);
  if (!text) return toast("Mục này chưa có nội dung để sao chép.");
  let done = false;
  try {
    const urls = [];
    for (const item of items) {
      try {
        urls.push(await blobToDataUrl(await editorImages.store.blob(v.id, item)));
      } catch {}
    }
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/plain": new Blob([text], { type: "text/plain" }),
        "text/html": new Blob([ideaHtml(text, urls)], { type: "text/html" }),
      }),
    ]);
    done = true;
  } catch {
    try {
      await navigator.clipboard.writeText(text);
      done = true;
    } catch {}
  }
  if (!done) return toast("Trình duyệt không cho chép. Hãy chọn nội dung và bấm Ctrl+C.");
  const label = button.innerHTML;
  button.innerHTML = `${icon("check")} Đã sao chép`;
  setTimeout(() => button.isConnected && (button.innerHTML = label), 2000);
  toast(items.length ? `Đã sao chép toàn bộ, kèm ${items.length} ảnh khi dán vào Word, Google Docs` : "Đã sao chép toàn bộ nội dung");
}
async function copyImage(index) {
  const item = editorImages.items[index];
  if (!item) return;
  try {
    const png = await toPng(await editorImages.store.blob(editorImages.id, item));
    await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
    toast("Đã chép ảnh, dán được vào ChatGPT, Claude, Zalo");
  } catch {
    toast("Trình duyệt không cho chép ảnh. Hãy mở ảnh rồi bấm chuột phải để chép.");
  }
}
async function removeImage(index) {
  const item = editorImages.items[index];
  if (!item || !confirm("Xóa ảnh này khỏi ý tưởng?")) return;
  try {
    await editorImages.store.remove(editorImages.id, item.name);
    await loadEditorImages();
    toast("Đã xóa ảnh");
  } catch {
    toast("Không xóa được ảnh. Hãy thử lại.");
  }
}
// ---------- AI đọc ảnh thành chữ ----------
const imageReads = new Set();
let readCounter = 0;
const TEXT_TARGETS = new Set(["idea-content", "script", "new-idea-content"]);
function contentTextarea() {
  if (dialog.open) return dialog.querySelector("#new-idea-content");
  return document.querySelector("#idea-content") || document.querySelector("#script");
}
function insertInto(textarea, text, at) {
  const value = textarea.value;
  const pos = at ?? value.length;
  const before = value.slice(0, pos), after = value.slice(pos);
  const lead = before && !before.endsWith("\n") ? "\n" : "";
  const tail = after && !after.startsWith("\n") ? "\n" : "";
  textarea.value = before + lead + text + tail + after;
  textarea.dispatchEvent(new Event("input", { bubbles: true }));
  return lead + text + tail;
}
function replaceMarker(textarea, owner, marker, text) {
  if (textarea?.isConnected && textarea.value.includes(marker)) {
    const pos = textarea.value.indexOf(marker);
    textarea.value = textarea.value.slice(0, pos) + text + textarea.value.slice(pos + marker.length);
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
    return;
  }
  // Anh đã rời màn ý tưởng trong lúc AI đọc: sửa thẳng vào bản đã lưu.
  if (owner?.id)
    void enqueue(owner.id, (v) =>
      v && (v[owner.field] || "").includes(marker)
        ? { ...v, [owner.field]: v[owner.field].replace(marker, text) }
        : v,
    ).then(() => scheduleSync()).catch(() => {});
}
// Đọc ảnh thành chữ, chèn ở vị trí con trỏ (hoặc cuối ô). Ảnh không đọc được thì giữ lại làm ảnh đính kèm.
async function readImagesIntoText(textarea, files, { keepOnFail = true } = {}) {
  if (!textarea) return;
  const owner = dialog.open ? null : { id: editing, field: textarea.dataset.field };
  let at = document.activeElement === textarea ? textarea.selectionStart : textarea.value.length;
  for (const file of files) {
    const marker = `⟦AI đang đọc ảnh ${++readCounter}…⟧`;
    const inserted = insertInto(textarea, marker, at);
    at = textarea.value.indexOf(marker) + marker.length;
    const job = (async () => {
      try {
        const blob = await compressImage(file);
        const text = await readImageText(blob);
        replaceMarker(textarea, owner, marker, text);
        toast("AI đã đọc ảnh thành chữ");
      } catch (error) {
        // Gỡ cả dòng trống đã chèn kèm, để nội dung trở lại đúng như trước.
        replaceMarker(textarea, owner, textarea.value.includes(inserted) ? inserted : marker, "");
        if (keepOnFail) {
          if (owner) await addEditorImages([file], { quiet: true });
          else addPendingImages([file]);
        }
        toast(`${error?.message || "AI chưa đọc được ảnh."}${keepOnFail ? " Ảnh được giữ ở khung Ảnh đính kèm." : ""}`);
      }
    })();
    imageReads.add(job);
    job.finally(() => imageReads.delete(job));
  }
}
async function readStoredImage(index) {
  const item = editorImages.items[index];
  const textarea = contentTextarea();
  if (!item || !textarea) return;
  try {
    const blob = await editorImages.store.blob(editorImages.id, item);
    await readImagesIntoText(textarea, [blob], { keepOnFail: false });
  } catch {
    toast("Chưa lấy được ảnh để đọc. Thử lại sau.");
  }
}
function imageTarget() {
  if (dialog.open) return dialog.querySelector("#new-idea-images") ? "dialog" : null;
  return editing && document.querySelector("#editor-images") ? "editor" : null;
}
function routeImages(files, element) {
  const target = imageTarget();
  if (!target || !files.length) return false;
  const textarea = element?.closest?.("textarea");
  if (textarea && TEXT_TARGETS.has(textarea.id)) void readImagesIntoText(textarea, files);
  else if (target === "dialog") addPendingImages(files);
  else void addEditorImages(files);
  return true;
}
document.addEventListener("paste", (ev) => {
  if (!imageTarget()) return;
  const files = imageFiles(ev.clipboardData?.files?.length ? ev.clipboardData.files : ev.clipboardData?.items);
  if (!files.length) return;
  const textarea = ev.target?.closest?.("textarea");
  // Ảnh dán vào ô chữ khác (ghi chú, nguồn) mà kèm chữ thì để chữ dán bình thường.
  if (textarea && !TEXT_TARGETS.has(textarea.id) && ev.clipboardData.getData("text/plain")) return;
  ev.preventDefault();
  routeImages(files, ev.target);
});
document.addEventListener("click", (ev) => {
  ev.target.closest?.(".image-paste-zone")?.focus();
});
document.addEventListener("dragover", (ev) => {
  if (imageTarget() && [...(ev.dataTransfer?.types || [])].includes("Files")) ev.preventDefault();
});
document.addEventListener("drop", (ev) => {
  const files = imageFiles(ev.dataTransfer?.files);
  if (!files.length || !imageTarget()) return;
  ev.preventDefault();
  routeImages(files, ev.target);
});
function field(label, key, value, type) {
  return `<label class="field">${label}${type === "textarea" ? `<textarea data-field="${key}" rows="3">${e(value)}</textarea>` : `<input data-field="${key}" type="${type}" value="${e(value)}" placeholder="${type === "url" ? "https://…" : ""}">`}</label>`;
}
// Tiêu đề là ô nhiều dòng tự giãn: tiêu đề dài trên iPhone hiện đủ, không bị cắt.
function fitTitle(el) {
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight}px`;
}
function bindEditor() {
  const title = document.querySelector("#video-title");
  if (title) {
    // Đăng ký trước bộ lưu chung để tiêu đề luôn là một dòng khi được lưu.
    title.addEventListener("input", () => {
      if (/[\r\n]/.test(title.value)) {
        const at = title.selectionStart;
        title.value = title.value.replace(/\s*[\r\n]+\s*/g, " ");
        title.setSelectionRange(Math.min(at, title.value.length), Math.min(at, title.value.length));
      }
      fitTitle(title);
    });
    title.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" || event.isComposing) return;
      event.preventDefault();
      document.querySelector("#idea-content, #script")?.focus();
    });
    fitTitle(title);
    requestAnimationFrame(() => title.isConnected && fitTitle(title));
  }
  const referenceInput = document.querySelector("#reference-input");
  referenceInput?.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      document.querySelector('[data-action="reference-add"]')?.click();
    }
  });
  app.querySelectorAll("[data-field]").forEach((input) =>
    input.addEventListener("input", () => {
      const id = editing,
        key = input.dataset.field,
        value = input.value;
      document.querySelector("#save-state").textContent = "Đang lưu…";
      if (input.id === "script" || input.id === "idea-content") {
        const n = wordCount(value);
        document.querySelector("#word-count").textContent = `${n} từ`;
        const speak = document.querySelector("#speak-time");
        if (speak && input.id === "script") speak.textContent = speakingTime(n);
      }
      enqueue(id, {
        [key]:
          key === "published_at"
            ? value
              ? new Date(`${value}T12:00:00`).toISOString()
              : null
            : value,
      })
        .then(() => {
          if (editing === id)
            document.querySelector("#save-state").textContent = user
              ? "Đã lưu trên thiết bị · Chờ đồng bộ"
              : "Đã lưu trên thiết bị";
          scheduleSync();
        })
        .catch(() => {
          document.querySelector("#save-state").textContent =
            "Lưu thất bại — giữ màn hình này và sao chép nội dung";
          toast(
            "Không thể lưu. Đừng đóng trang; hãy sao chép kịch bản để bảo toàn nội dung.",
          );
        });
    }),
  );
}
function moveAccidentalTitleToContent() {
  const title = document.querySelector("#video-title");
  const content = document.querySelector("#idea-content");
  if (!title?.value.trim() || !content || content.value.trim()) return;
  if (!window.confirm("Chuyển toàn bộ tiêu đề hiện tại xuống Nội dung ý tưởng, rồi để AI gợi ý một tiêu đề ngắn hơn?")) return;
  content.value = title.value.trim();
  title.value = "";
  title.dispatchEvent(new Event("input", { bubbles: true }));
  content.dispatchEvent(new Event("input", { bubbles: true }));
  void suggestTitleForIdea();
}

let titleSuggestionSequence = 0;
function renderTitleEvidence(result, id, sourceContent) {
  const surface = document.querySelector("#title-suggestions");
  if (!surface || editing !== id) return;
  surface.replaceChildren();
  const addText = (parent, text, className) => {
    const element = document.createElement("p");
    if (className) element.className = className;
    element.textContent = text;
    parent.append(element);
    return element;
  };
  const framework = result.framework || "Góc nhìn thu hút";
  addText(surface, "Mô thức: " + framework + (result.explanation ? " · " + result.explanation : ""), "title-pattern");
  const options = [result.title, ...(result.alternatives || [])].filter(Boolean);
  const group = document.createElement("div");
  group.className = "title-option-list";
  const showAgain = document.createElement("button");
  showAgain.type = "button";
  showAgain.className = "title-choice-reopen";
  showAgain.hidden = true;
  showAgain.setAttribute("aria-expanded", "true");
  showAgain.addEventListener("click", () => {
    revealTitleChoices(group, showAgain);
    group.querySelector(".title-option.selected")?.focus();
  });
  for (const [index, option] of options.entries()) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "title-option";
    button.textContent = (index + 1) + ". " + option;
    button.setAttribute("aria-label", "Dùng tiêu đề " + (index + 1));
    button.addEventListener("click", () => {
      const input = document.querySelector("#video-title");
      const content = document.querySelector("#idea-content");
      if (editing !== id || !input || !content || content.value.trim() !== sourceContent) return;
      input.value = option;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      // Hide the other two titles as soon as one is explicitly selected.
      // Keep an unobtrusive button for re-opening the suggestions.
      collapseTitleChoices(group, button, showAgain);
    });
    group.append(button);
  }
  surface.append(group, showAgain);
  const research = result.research || {};
  if (research.status === "verified")
    addText(surface, "Đối chiếu " + research.sampledVideos + " video trong 12 tháng; có " + research.verifiedOutliers + " mẫu vượt hiệu suất tương đối của kênh (ít nhất 2×). Đây không phải tỷ lệ nhấp hay bằng chứng rằng riêng tiêu đề tạo ra lượt xem.", "title-source-note");
  else if (research.status === "sampled")
    addText(surface, "Tham khảo " + research.sampledVideos + " video trong 12 tháng; chưa có đủ mẫu để xác nhận video vượt hiệu suất kênh. Tiêu đề được chọn theo mô thức biên tập.", "title-source-note");
  else
    addText(surface, "Đề xuất theo mô thức biên tập; chưa đối chiếu được dữ liệu YouTube trực tiếp trong lượt này.", "title-source-note");
  const samples = (research.examples || []).filter((item) =>
    /^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/.test(item.url || ""));
  if (samples.length) {
    const links = document.createElement("div");
    links.className = "title-sources";
    for (const [i, source] of samples.slice(0, 3).entries()) {
      const link = document.createElement("a");
      link.href = source.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "Video tham khảo " + (i + 1) + " · " + source.channel +
        (source.relativeViewRate ? " · " + source.relativeViewRate + "×" : "");
      links.append(link);
    }
    surface.append(links);
  }
}
async function suggestTitleForIdea({ manual = false } = {}) {
  const id = editing;
  const target = document.querySelector("#idea-content");
  const titleInput = document.querySelector("#video-title");
  const status = document.querySelector("#title-suggestion-status");
  if (!id || !target || !titleInput || (!manual && titleInput.value.trim())) return;
  const content = target.value.trim();
  if (!content) {
    if (status) status.textContent = "Hãy viết hoặc ghi âm ý tưởng trước.";
    return;
  }
  const initialTitle = titleInput.value.trim();
  const sequence = ++titleSuggestionSequence;
  if (status) status.textContent = "Đang tìm mẫu YouTube và xây dựng tiêu đề…";
  try {
    const result = await voiceRequest("title", content, new AbortController().signal, { detailed: true });
    if (
      sequence !== titleSuggestionSequence ||
      editing !== id ||
      document.querySelector("#idea-content")?.value.trim() !== content ||
      titleInput !== document.querySelector("#video-title") ||
      titleInput.value.trim() !== initialTitle
    ) return;
    if (!initialTitle) {
      titleInput.value = result.title;
      titleInput.dispatchEvent(new Event("input", { bubbles: true }));
    }
    renderTitleEvidence(result, id, content);
    if (status) status.textContent = "Đã đề xuất " + (1 + (result.alternatives || []).length) + " tiêu đề; anh có thể chọn hoặc chỉnh sửa.";
  } catch {
    if (status?.isConnected && editing === id)
      status.textContent = "Chưa đề xuất được tiêu đề. Nội dung vẫn được lưu, bấm để thử lại.";
  }
}

async function showProvenance() {
  const video = videos().find((v) => v.id === editing);
  if (!video) return;
  const target = document.createElement("section");
  target.className = "research-provenance";
  document.querySelector(".details")?.append(target);
  try {
    const links = await provenance(user, video);
    if (!target.isConnected) return;
    target.innerHTML = links.length
      ? "<h3>Hồ sơ nghiên cứu gốc</h3>" +
        links
          .map((link) => {
            const snapshot = link.snapshot || { video: link };
            const proposal = snapshot.video || {},
              data = proposal.data || {},
              analysis = proposal.analysis || {};
            return `<details><summary>${e(data.title || "Nguồn YouTube")}</summary><p>${e((proposal.sources || []).join(" · "))}</p><p>${e(analysis.angle || "")}</p><pre>${e(JSON.stringify(snapshot, null, 2))}</pre></details>`;
          })
          .join("")
      : "";
  } catch {
    if (target.isConnected)
      target.textContent =
        "Chưa tải được hồ sơ nghiên cứu. Nguồn và dữ liệu trên thiết bị vẫn được giữ.";
  }
}
function settings() {
  modal({
    title: "Cài đặt",
    body: `<section class="settings-section"><h3>Kiểu giao diện</h3>${themeSwitch()}</section><section class="settings-section"><h3>Cỡ chữ</h3><div class="font-options" role="group" aria-label="Cỡ chữ">${[
      ["small", "Nhỏ"],
      ["medium", "Trung bình"],
      ["large", "Lớn"],
    ]
      .map(
        ([v, l]) =>
          `<button data-scale="${v}" aria-pressed="${document.documentElement.dataset.size === v}">${l}</button>`,
      )
      .join(
        "",
      )}</div></section><section class="settings-section"><h3>Tài khoản & đồng bộ</h3><p class="muted" data-status>${e(status())}</p>${!cloud ? "<p>Chưa kết nối Supabase. Dữ liệu trải nghiệm chỉ ở trình duyệt này, chưa đồng bộ giữa các thiết bị. Xóa dữ liệu trình duyệt sẽ xóa dữ liệu cục bộ.</p>" : user ? `<p>${e(user.email)}</p><button data-action="sync">Đồng bộ lại</button><button data-action="logout">Đăng xuất</button>` : `<form id="auth-form"><label class="field">Email<input name="email" type="email" autocomplete="email" required></label><label class="field">Mật khẩu<input name="password" type="password" minlength="8" autocomplete="current-password" required></label><div class="auth-actions"><button class="primary" type="submit">Đăng nhập</button><button type="button" data-action="signup">Tạo tài khoản</button></div><p class="muted">Không gian trải nghiệm và dữ liệu tài khoản được lưu riêng.</p></form>`}<p id="auth-status" role="status"></p></section>${user && apiConfigured ? `<section class="settings-section extension-section"><h3>Tiện ích Chrome thu video YouTube</h3><p>Tiện ích ghi lại những video YouTube đề xuất khi anh tự lướt, rồi gửi về đây để lượt tuần chấm. Cài được ở nhiều hồ sơ Chrome, mỗi hồ sơ một tài khoản YouTube, tất cả dùng chung một mã kết nối.</p><p class="muted" data-extension-seen>Đang kiểm tra lần nhận video gần nhất…</p><button type="button" data-action="extension-code">Tạo mã kết nối</button><label class="field extension-code" hidden>Mã kết nối, dán vào ô "Mã kết nối" của tiện ích<input readonly data-extension-code></label><button type="button" data-action="extension-copy" hidden>Sao chép mã</button><p class="muted" data-extension-status role="status"></p></section>` : ""}${records
      .filter((r) => r.conflict)
      .map(
        (r) =>
          `<section class="settings-section conflict-section"><h3>Xung đột: ${e(r.video.title || "Ý tưởng chưa có tiêu đề")}</h3><p>Hai bản có nội dung khác nhau. Bản trên iPhone vẫn được giữ; hãy tải bản sao trước khi chọn.</p><details class="conflict-preview"><summary>Xem hai phiên bản</summary><div class="conflict-compare"><div><strong>Trên iPhone</strong><p>${e((r.video.notes || r.video.script || "Trống").slice(0, 700))}</p></div><div><strong>Trên máy chủ</strong><p>${e((r.conflict.notes || r.conflict.script || "Trống").slice(0, 700))}</p></div></div></details><div class="conflict-actions"><button data-conflict="${r.video.id}" data-choice="local">Giữ bản thiết bị</button><button data-conflict="${r.video.id}" data-choice="remote">Dùng bản máy chủ</button></div></section>`,
      )
      .join(
        "",
      )}<section class="settings-section"><h3>Dữ liệu & ứng dụng</h3><p class="muted">Phiên bản ghi hình <code title="${e(__PROMPTER_REVISION__)}">${e(__PROMPTER_REVISION__.slice(0, 7))}</code></p><button data-action="export">Tải bản sao JSON</button><p class="muted">iPhone: mở bằng Safari → Chia sẻ → Thêm vào Màn hình chính. Cần truy cập trang qua HTTPS.</p><div class="mobile-utilities"><button data-view="archive">Lưu trữ (${count("archive")})</button><button data-view="trash">Thùng rác (${count("trash")})</button></div></section>`,
  });
  const form = dialog.querySelector("#auth-form");
  if (form)
    form.onsubmit = (ev) => {
      ev.preventDefault();
      authenticate(false);
    };
  const seen = dialog.querySelector("[data-extension-seen]");
  if (seen)
    extensionLastSeen(user).then((at) => {
      seen.textContent = extensionSeenText(at);
    });
}
// The extension stays quiet when YouTube changes its pages: after 3 days without a video,
// say so instead of failing silently.
function extensionSeenText(at, now = Date.now()) {
  if (at === undefined) return "Chưa đọc được hộp nhận video (cần chạy tệp SQL 008).";
  if (!at) return "Chưa nhận video nào từ tiện ích.";
  const days = (now - Date.parse(at)) / 86400000,
    when = new Date(at).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" });
  return days >= 3
    ? `Cảnh báo: đã ${Math.floor(days)} ngày tiện ích chưa gửi video nào (lần cuối ${when}). Kiểm tra tiện ích còn bật, còn mã kết nối, hoặc YouTube vừa đổi giao diện.`
    : `Lần cuối nhận video: ${when}.`;
}
async function authenticate(signup) {
  const f = dialog.querySelector("#auth-form");
  if (!f.reportValidity()) return;
  const label = dialog.querySelector("#auth-status");
  label.textContent = "Đang kết nối…";
  try {
    const credentials = {
      email: f.elements.email.value,
      password: f.elements.password.value,
    };
    const { error } = signup
      ? await cloud.auth.signUp(credentials)
      : await cloud.auth.signInWithPassword(credentials);
    if (error) throw error;
    label.textContent = signup
      ? "Kiểm tra email để xác nhận tài khoản (nếu được yêu cầu)."
      : "Đăng nhập thành công";
  } catch (err) {
    label.textContent = `Không thể đăng nhập/đăng ký: ${err.message}`;
  }
}
function scheduleSync() {
  clearTimeout(scheduleSync.timer);
  scheduleSync.timer = setTimeout(sync, 900);
}
async function sync() {
  if (!user || working) return;
  working = true;
  const myScope = scope;
  syncMessage = "Đang đồng bộ…";
  updateStatus();
  try {
    await writeChain;
    await reload();
    // Revisit conflicts left by older versions; auto-clear only provably safe cases.
    if (records.some((r) => r.conflict)) {
      const latest = await fetchVideos();
      for (const flagged of records.filter((r) => r.conflict)) {
        const other = latest.find((v) => v.id === flagged.video.id);
        if (!other) continue;
        await db.mutate(scope, flagged.video.id, (current) => {
          if (!current?.conflict) return current;
          const merged = mergeCloudVideo(current.video, current.base, other);
          if (!merged) return { ...current, conflict: other };
          const equal = sameVideoContent(merged, other);
          return {
            ...current,
            video: { ...merged, revision: other.revision },
            base: other,
            dirty: !equal,
            conflict: null,
            token: crypto.randomUUID(),
          };
        });
      }
      await reload();
    }
    for (const record of records.filter((r) => r.dirty && !r.conflict)) {
      const remote = await saveVideo(record.video, record.video.revision);
      if (scope !== myScope) return;
      if (!remote) {
        const remotes = await fetchVideos(),
          other = remotes.find((v) => v.id === record.video.id);
        await db.mutate(scope, record.video.id, (current) => {
          if (!current) return current;
          const serverCopy = other || {
            ...record.video,
            purged_at: new Date().toISOString(),
          };
          const merged = other && mergeCloudVideo(current.video, current.base, other);
          if (!merged) {
            // A genuine conflicting edit needs a human choice; never drop either copy.
            return { ...current, conflict: serverCopy };
          }
          const equal = sameVideoContent(merged, other);
          return {
            ...current,
            video: { ...merged, revision: other.revision },
            base: other,
            dirty: !equal,
            conflict: null,
            token: crypto.randomUUID(),
          };
        });
        continue;
      }
      await db.mutate(scope, record.video.id, (current) =>
        current.token === record.token
          ? { ...current, video: remote, base: remote, dirty: false, conflict: null }
          : {
              ...current,
              base: remote,
              video: { ...current.video, revision: remote.revision },
            },
      );
    }
    const remoteVideos = await fetchVideos();
    if (scope !== myScope) return;
    for (const video of remoteVideos)
      await db.mutate(scope, video.id, (current) =>
        current?.dirty ||
        (editing === video.id &&
          current &&
          current.video.revision !== video.revision)
          ? current
          : { video, base: video, dirty: false, conflict: null, token: crypto.randomUUID() },
      );
    await reload();
    syncMessage = "";
    if (records.some((r) => r.dirty && !r.conflict)) scheduleSync();
    // A sync may finish seconds after recording starts. Never redraw its active form.
    if (!editing && !dialog.open && !["research", "video"].includes(view) && !voice.isActive()) render();
    else updateStatus();
  } catch (err) {
    syncMessage = "Chưa đồng bộ · Bản trên thiết bị được giữ";
    updateStatus();
    console.warn("Content sync failed:", err.code || "network");
  } finally {
    working = false;
  }
}
async function changeSession(session) {
  await writeChain.catch(() => {});
  const newUser = session?.user || null;
  if (newUser?.id === user?.id && generation) return;
  // Lần đầu mở app thì giữ màn đã khôi phục; đổi tài khoản thì về màn Hôm nay.
  const firstOpen = generation === 0;
  generation++;
  closeRecorder?.();
  closeLibrary?.();
  voice.cancel();
  resetResearch();
  user = newUser;
  scope = user?.id || "demo";
  selected.clear();
  editing = null;
  search = "";
  if (!firstOpen) view = "home";
  syncMessage = "";
  homeWeekly = { scope: null, status: "idle", topics: [], next: nextRun(), at: 0 };
  remix = remixTitle();
  remixSpun = false;
  remixBag = [];
  remixAt = -1;
  await reload();
  if (dialog.open) dialog.close();
  render();
  if (user) sync();
  void loadTarget();
}
async function exportData() {
  await writeChain;
  await reload();
  const url = URL.createObjectURL(
    new Blob(
      [
        JSON.stringify(
          {
            application: "Super Content",
            exported_at: new Date().toISOString(),
            videos: videos(),
            conflicts: records
              .filter((r) => r.conflict)
              .map((r) => ({ id: r.video.id, remote: r.conflict })),
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    ),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = `super-content-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
document.addEventListener("click", async (ev) => {
  if (!ev.target.closest(".utility-dropdown"))
    document.querySelector(".utility-dropdown[open]")?.removeAttribute("open");
  const b = ev.target.closest("button");
  if (!b) return;
  try {
    if (b.dataset.origin !== undefined) {
      origin = b.dataset.origin;
      selected.clear();
      document
        .querySelectorAll("[data-origin]")
        .forEach((x) =>
          x.setAttribute("aria-pressed", String(x.dataset.origin === origin)),
        );
      renderRows();
      renderSelection();
    } else if (b.dataset.view || b.dataset.go) {
      await voice.stopInline();
      await writeChain;
      view = b.dataset.view || b.dataset.go;
      editing = null;
      selected.clear();
      search = "";
      origin = "";
      if (view === "ideas" || view === "home") void loadTarget();
      dialog.close();
      navigate();
    } else if (b.dataset.themeChoice) {
      setTheme(b.dataset.themeChoice);
    } else if (b.dataset.open) {
      await voice.stopInline();
      await writeChain;
      listScroll = { view, y: window.scrollY };
      if (b.dataset.stage) view = b.dataset.stage;
      editing = b.dataset.open;
      selected.clear();
      navigate();
    } else if (b.dataset.circle !== undefined) await tagCircle(b.dataset.circle);
    else if (b.dataset.move) await move(b.dataset.move);
    else if (b.dataset.scale) {
      setScale(b.dataset.scale);
      settings();
    } else if (b.dataset.conflict) {
      const id = b.dataset.conflict,
        choice = b.dataset.choice;
      if (
        !confirm(
          "Áp dụng phiên bản đã chọn? Nên tải bản sao JSON trước khi tiếp tục.",
        )
      )
        return;
      await db.mutate(scope, id, (r) =>
        choice === "remote"
          ? { ...r, video: r.conflict, base: r.conflict, dirty: false, conflict: null }
          : {
              ...r,
              video: { ...r.video, revision: r.conflict.revision },
              base: r.conflict,
              conflict: null,
              dirty: true,
              token: crypto.randomUUID(),
            },
      );
      await reload();
      settings();
      scheduleSync();
    } else
      switch (b.dataset.action) {
        case "add":
          addModal();
          break;
        case "palette":
          palette.open();
          break;
        case "focus":
          setFocus(!focusMode);
          break;
        case "spark-next":
          nextSpark();
          break;
        case "spark-write": {
          const spark = dailySpark(new Date(), sparkOffset);
          addModal({ content: `Tia lửa · ${spark.pillar}: ${spark.text}\nTrụ cột: ${spark.pillar}\n\n` });
          break;
        }
        case "remix-next":
          nextRemix();
          break;
        case "remix-save":
          addModal({ title: remix.title, content: remixNotes(remix), source_url: remix.real ? remix.source?.url : "", focus: "title" });
          break;
        case "quick-record": {
          if (!user) {
            settings();
            toast("Đăng nhập trong Cài đặt để ghi ý tưởng bằng AI.");
            break;
          }
          const scratch = quickIdeaBuffer;
          if (!scratch) break;
          scratch.value = "";
          voice.open(scratch, { quick: true });
          break;
        }
        case "reference-toggle": {
          const entry = document.querySelector("#reference-entry");
          if (entry) {
            entry.hidden = !entry.hidden;
            document.querySelector(".reference-add-toggle")?.setAttribute("aria-expanded", String(!entry.hidden));
            if (!entry.hidden) document.querySelector("#reference-input")?.focus();
          }
          break;
        }
        case "reference-add":
          await appendReferences();
          break;
        case "reference-remove":
          await deleteReference(Number(b.dataset.referenceIndex));
          break;
        case "suggest-title":
          await suggestTitleForIdea({ manual: true });
          break;
        case "move-title-to-content":
          moveAccidentalTitleToContent();
          break;
        case "script-bold":
          formatScriptBold();
          break;
        case "copy-all":
          await copyAll(b);
          break;
        case "image-read":
          await readStoredImage(Number(b.dataset.image));
          break;
        case "pending-image-read": {
          const x = pendingImages[Number(b.dataset.image)];
          if (x) void readImagesIntoText(dialog.querySelector("#new-idea-content"), [x.file], { keepOnFail: false });
          break;
        }
        case "image-copy":
          await copyImage(Number(b.dataset.image));
          break;
        case "image-remove":
          await removeImage(Number(b.dataset.image));
          break;
        case "pending-image-remove": {
          const [gone] = pendingImages.splice(Number(b.dataset.image), 1);
          if (gone) URL.revokeObjectURL(gone.url);
          renderPendingImages();
          break;
        }
        case "record-prompter":
          await openRecorder("record");
          break;
        case "read-prompter":
          await openRecorder("read");
          break;
        case "idea-to-script":
          await moveCurrentIdeaToScript(b);
          break;
        case "settings":
          settings();
          break;
        case "extension-code": {
          const status = dialog.querySelector("[data-extension-status]");
          status.textContent = "Đang tạo mã…";
          try {
            const code = await extensionCode();
            const input = dialog.querySelector("[data-extension-code]");
            input.value = code;
            input.closest("label").hidden = false;
            dialog.querySelector('[data-action="extension-copy"]').hidden = false;
            status.textContent = "Mã này dùng được cho mọi hồ sơ Chrome của anh. Đừng gửi mã cho người khác.";
          } catch (error) {
            status.textContent = error.message;
          }
          break;
        }
        case "extension-copy": {
          const input = dialog.querySelector("[data-extension-code]");
          await navigator.clipboard.writeText(input.value).catch(() => input.select());
          dialog.querySelector("[data-extension-status]").textContent = "Đã sao chép mã kết nối.";
          break;
        }
        case "close":
          voice.abortInline();
          dialog.close();
          break;
        case "back":
          await voice.stopInline();
          await writeChain;
          editing = null;
          navigate(listScroll.view === view ? listScroll.y : 0);
          break;
        case "deselect":
          selected.clear();
          renderRows();
          renderSelection();
          break;
        case "archive":
        case "delete":
        case "restore":
        case "purge":
          await batch(b.dataset.action);
          break;
        case "sync":
          await sync();
          toast(status());
          break;
        case "conflicts":
          settings();
          dialog.querySelector("[data-conflict]")?.closest(".settings-section")?.scrollIntoView({ block: "start" });
          break;
        case "export":
          await exportData();
          break;
        case "signup":
          await authenticate(true);
          break;
        case "logout":
          if (working) {
            toast("Đang đồng bộ, vui lòng thử lại sau.");
            break;
          }
          await writeChain;
          if (
            records.some((r) => r.dirty) &&
            !confirm(
              "Có thay đổi chưa đồng bộ. Chúng sẽ được giữ trên thiết bị cho tài khoản này. Vẫn đăng xuất?",
            )
          )
            break;
          {
            const { error } = await cloud.auth.signOut({ scope: "local" });
            if (error) throw error;
          }
          break;
      }
  } catch (err) {
    toast(`Không thể hoàn tất: ${err.message}`);
  }
});
// ---------- Bảng lệnh ----------
function paletteItems() {
  const go = (label, target, ic, hint, keywords = "") => ({ group: "Đi tới", label, icon: ic, hint, keywords: `${target} ${keywords}`, attrs: `data-view="${target}"` });
  const live = videos()
    .filter((v) => STAGES.some((s) => visible(v, s)))
    .sort((a, b) => String(b.updated_at || b.created_at).localeCompare(String(a.updated_at || a.created_at)));
  const theme = currentTheme() === "dark" ? "light" : "dark";
  return [
    { group: "Thao tác", label: "Thêm ý tưởng", icon: "plus", attrs: 'data-action="add"', keywords: "moi tao" },
    { group: "Thao tác", label: "Ghi ý tưởng bằng giọng nói", icon: "mic", attrs: 'data-action="quick-record"', keywords: "micro ghi am noi" },
    { group: "Thao tác", label: "Tia lửa: trả lời câu hỏi hôm nay thành ý tưởng", icon: "flame", attrs: 'data-action="spark-write"', keywords: "cau chuyen goi y" },
    ...(editing ? [{ group: "Thao tác", label: focusMode ? "Thoát chế độ tập trung" : "Viết ở chế độ tập trung", icon: focusMode ? "unfocus" : "focus", attrs: 'data-action="focus"', keywords: "tap trung viet" }] : []),
    { group: "Thao tác", label: theme === "dark" ? "Chuyển sang giao diện tối" : "Chuyển sang giao diện sáng", icon: theme === "dark" ? "moon" : "sun", attrs: `data-theme-choice="${theme}"`, keywords: "giao dien mau theme" },
    { group: "Thao tác", label: "Cài đặt", icon: "settings", attrs: 'data-action="settings"', keywords: "tai khoan dong bo co chu" },
    go("Hôm nay", "home", "home", "Tuần này làm gì", "trang chu ban tin"),
    go("Kho ý tưởng", "ideas", "ideas", `${count("ideas")} ý tưởng`),
    go("Lên kịch bản", "script", "script", `${count("script")} kịch bản`),
    go("Hoàn thiện", "editing", "editing", `${count("editing")} video`),
    go("Đã xuất bản", "published", "published", `${count("published")} video`),
    go("Bảng công đoạn", "board", "board", "Kéo thả giữa các công đoạn"),
    go("Nghiên cứu YouTube", "research", "radar", "Đề xuất tuần, tự nghiên cứu, kênh theo dõi"),
    go("Kho Video", "video", "filming", "Các bản quay từ Prompter"),
    go("Lưu trữ", "archive", "archive", `${count("archive")} mục`),
    go("Thùng rác", "trash", "trash", `${count("trash")} mục`),
    ...live.map((v, i) => {
      const stage = displayStage(v.stage);
      return {
        group: i < 5 ? "Gần đây" : "Ý tưởng và kịch bản",
        label: v.title || "Ý tưởng chưa có tiêu đề",
        hint: `${STAGE_NAMES[stage]} · ${relativeTime(v.updated_at || v.created_at)}`,
        icon: stage,
        keywords: `${v.notes || ""} ${v.script || ""}`,
        attrs: `data-open="${e(v.id)}" data-stage="${stage}"`,
        searchOnly: i >= 5,
      };
    }),
  ];
}
const palette = createPalette({ items: paletteItems, icon });
document.addEventListener("keydown", (ev) => {
  const typing = ev.target.closest?.("input, textarea, select, [contenteditable='true']");
  const otherModal = document.querySelector("dialog[open]:not(#palette)");
  if ((ev.metaKey || ev.ctrlKey) && !ev.altKey && !ev.shiftKey && ev.key.toLowerCase() === "k") {
    if (otherModal) return;
    ev.preventDefault();
    palette.toggle();
    return;
  }
  if (ev.key === "/" && !typing && !ev.metaKey && !ev.ctrlKey && !otherModal && !palette.isOpen()) {
    ev.preventDefault();
    palette.open();
    return;
  }
  if (ev.key !== "Escape") return;
  const menu = document.querySelector(".utility-dropdown[open]");
  if (menu) {
    menu.removeAttribute("open");
    menu.querySelector("summary")?.focus();
    return;
  }
  if (focusMode && !otherModal && !palette.isOpen()) setFocus(false);
});
// ---------- Kéo thả trên Bảng công đoạn (máy tính) ----------
const DRAG_TYPE = "application/x-super-content-id";
document.addEventListener("dragstart", (ev) => {
  const card = ev.target.closest?.(".board-card[data-open]");
  if (!card || !ev.dataTransfer) return;
  ev.dataTransfer.setData(DRAG_TYPE, card.dataset.open);
  ev.dataTransfer.effectAllowed = "move";
  card.classList.add("is-dragging");
  document.querySelector(".board")?.classList.add("is-dragging");
});
document.addEventListener("dragend", () => {
  document.querySelectorAll(".is-dragging, .is-drop-target").forEach((el) => el.classList.remove("is-dragging", "is-drop-target"));
});
document.addEventListener("dragover", (ev) => {
  const lane = ev.target.closest?.("[data-drop]");
  if (!lane || ![...(ev.dataTransfer?.types || [])].includes(DRAG_TYPE)) return;
  ev.preventDefault();
  ev.dataTransfer.dropEffect = "move";
  document.querySelectorAll(".is-drop-target").forEach((el) => el !== lane && el.classList.remove("is-drop-target"));
  lane.classList.add("is-drop-target");
});
document.addEventListener("drop", async (ev) => {
  const lane = ev.target.closest?.("[data-drop]");
  const id = ev.dataTransfer?.getData(DRAG_TYPE);
  if (!lane || !id) return;
  ev.preventDefault();
  const stage = lane.dataset.drop,
    current = videos().find((v) => v.id === id);
  if (!current || displayStage(current.stage) === stage) return render();
  try {
    await enqueue(id, (v) => transition(v, stage));
    scheduleSync();
    withTransition(render);
    toast(`Đã chuyển “${current.title || "Ý tưởng chưa có tiêu đề"}” sang ${LABELS[STAGES.indexOf(stage)]}`);
  } catch {
    toast("Không thể chuyển công đoạn. Vui lòng thử lại.");
    render();
  }
});
window.addEventListener("resize", () => {
  const title = document.querySelector("#video-title");
  if (title) fitTitle(title);
});
document.addEventListener("change", (ev) => {
  const el = ev.target;
  if (el.classList.contains("row-check")) {
    el.checked ? selected.add(el.dataset.id) : selected.delete(el.dataset.id);
    renderRows();
    renderSelection();
  }
  if (el.id === "select-all") {
    rows().forEach((v) =>
      el.checked ? selected.add(v.id) : selected.delete(v.id),
    );
    renderRows();
    renderSelection();
  }
});
document.addEventListener("input", (ev) => {
  if (ev.target.id === "search") {
    search = ev.target.value;
    selected.clear();
    renderRows();
    renderSelection();
  }
});

// Prevent accidental page zoom on touch devices while preserving normal scrolling.
if (window.matchMedia("(pointer: coarse)").matches) {
  const preventPinch = (event) => {
    if (event.cancelable) event.preventDefault();
  };
  for (const name of ["gesturestart", "gesturechange", "gestureend"]) {
    document.addEventListener(name, preventPinch, { passive: false });
  }
  document.addEventListener(
    "touchmove",
    (event) => {
      if (event.touches.length > 1 && event.cancelable) event.preventDefault();
    },
    { passive: false },
  );
}

window.addEventListener("online", sync);
setInterval(() => {
  if (user) sync();
}, 15000);
window.addEventListener("beforeunload", (ev) => {
  if (
    document.querySelector("#save-state")?.textContent.startsWith("Đang lưu") ||
    document
      .querySelector("#save-state")
      ?.textContent.startsWith("Lưu thất bại")
  ) {
    ev.preventDefault();
    ev.returnValue = "";
  }
});
try {
  await reload();
  render();
  if (cloud) {
    cloud.auth.onAuthStateChange((_event, session) => {
      setTimeout(() => changeSession(session), 0);
    });
    const { data, error } = await cloud.auth.getSession();
    if (error) throw error;
    await changeSession(data.session);
  }
} catch {
  app.innerHTML =
    '<main class="fatal"><h1>Chưa mở được dữ liệu</h1><p>Hãy cho phép trình duyệt lưu dữ liệu rồi tải lại trang. Không xóa dữ liệu trình duyệt nếu bạn đã có kịch bản.</p></main>';
}
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  const register = () =>
    navigator.serviceWorker
      .register("./sw.js")
      .catch(() => toast("Chưa bật được chế độ ngoại tuyến."));
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}
