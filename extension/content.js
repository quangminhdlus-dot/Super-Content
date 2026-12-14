// Super Content – Thu video YouTube: chạy trong trang YouTube anh đang mở.
// Chỉ đọc những video đã hiện trên màn hình, không tự cuộn, không gửi yêu cầu nào tới YouTube.
// Video được chuyển cho phần nền của tiện ích (background.js) để gửi đi. Chỉ khi anh bấm
// "Phân tích video này", tiện ích mở khung "Bản chép lời" của video đang xem để đọc, rồi đóng lại.
(() => {
  const P = window.SuperContentParse;
  if (!P || window.__superContentStarted) return;
  window.__superContentStarted = true;

  const DEFAULTS = { paused: false, surfaces: { home: true, next: true, shorts: true, search: true, subs: false } };
  let settings = DEFAULTS,
    starredIds = new Set(),
    pageKey = "",
    seenThisPage = new Set(),
    readOnHome = 0,
    lastCard = null;
  const processed = new WeakSet();

  const send = (message) => {
    try {
      chrome.runtime.sendMessage(message).catch(() => {});
    } catch {
      // The extension was reloaded: this page keeps the old script until it is refreshed.
    }
  };
  const surface = () => P.surfaceOf(location);
  const enabled = (s) => !settings.paused && s && settings.surfaces?.[s] !== false;

  chrome.storage.local.get(["settings", "starredIds"]).then((data) => {
    settings = { ...DEFAULTS, ...(data.settings || {}), surfaces: { ...DEFAULTS.surfaces, ...(data.settings?.surfaces || {}) } };
    starredIds = new Set(data.starredIds || []);
    scan();
  });
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.settings) {
      const next = changes.settings.newValue || {};
      settings = { ...DEFAULTS, ...next, surfaces: { ...DEFAULTS.surfaces, ...(next.surfaces || {}) } };
    }
    if (changes.starredIds) {
      starredIds = new Set(changes.starredIds.newValue || []);
      refreshStars();
    }
  });

  function record(item, where, starred = false) {
    if (!item?.id) return;
    if (!starred && !enabled(where)) return;
    const key = `${where}:${item.id}`;
    if (!starred && seenThisPage.has(key)) return;
    seenThisPage.add(key);
    send({ type: "seen", item: { ...item, surface: where, starred } });
  }

  // A card counts once at least half of it has been on screen.
  const visible = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        visible.unobserve(entry.target);
        const where = surface(),
          item = P.readCard(entry.target);
        if (item) {
          if (where === "home") readOnHome++;
          record(item, where);
        }
      }
    },
    { threshold: 0.5 },
  );

  function starButton(item, where) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "sc-star";
    b.dataset.scId = item.id;
    b.title = "Lưu vào Super Content (Alt+Shift+S)";
    b.setAttribute("aria-label", "Lưu vào Super Content");
    paint(b);
    b.addEventListener(
      "click",
      (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        star(item, where);
      },
      true,
    );
    return b;
  }
  function paint(b) {
    const on = starredIds.has(b.dataset.scId);
    b.textContent = on ? "★" : "☆";
    b.classList.toggle("sc-star-on", on);
  }
  function refreshStars() {
    for (const b of document.querySelectorAll(".sc-star")) paint(b);
  }
  function star(item, where) {
    starredIds.add(item.id);
    refreshStars();
    record(item, where || "star", true);
    toast(`Đã lưu vào Super Content: ${item.title || item.id}`);
  }

  function toast(text) {
    let t = document.querySelector(".sc-toast");
    if (!t) {
      t = document.createElement("div");
      t.className = "sc-toast";
      t.setAttribute("role", "status");
      document.body.append(t);
    }
    t.textContent = text;
    t.classList.add("sc-toast-show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => t.classList.remove("sc-toast-show"), 2500);
  }

  function scan() {
    const where = surface();
    if (location.href !== pageKey) {
      pageKey = location.href;
      seenThisPage = new Set();
      readOnHome = 0;
      if (where === "home") setTimeout(checkHealth, 10000);
    }
    if (where === "shorts") {
      const short = P.currentShort(document, location);
      if (short) {
        record(short, "shorts");
        floatingStar(short, "shorts");
      }
    } else if (where === "next") {
      const watch = P.currentWatch(document, location);
      if (watch) floatingStar(watch, "star");
    } else removeFloating();
    if (location.pathname === "/feed/channels") collectSubscriptions();
    if (!where) return;
    for (const card of P.cards(document, where)) {
      if (processed.has(card)) continue;
      const item = P.readCard(card);
      if (!item) continue;
      processed.add(card);
      visible.observe(card);
      card.addEventListener("mouseenter", () => (lastCard = card));
      if (getComputedStyle(card).position === "static") card.style.position = "relative";
      card.append(starButton(item, where));
    }
  }

  // One small fixed button for the video or Short that is playing.
  function floatingStar(item, where) {
    let b = document.querySelector(".sc-star-floating");
    if (b && b.dataset.scId === item.id) return;
    b?.remove();
    b = starButton(item, where);
    b.classList.add("sc-star-floating");
    b.title = "Lưu video này vào Super Content (Alt+Shift+S)";
    document.body.append(b);
  }
  function removeFloating() {
    document.querySelector(".sc-star-floating")?.remove();
  }

  // YouTube changed its page and nothing can be read any more: say so (red icon).
  function checkHealth() {
    if (surface() !== "home" || settings.paused) return;
    const links = document.querySelectorAll('a[href*="/watch?v="], a[href^="/shorts/"]').length,
      ok = readOnHome > 0 || links < 8;
    send({ type: "health", ok, surface: "home", links, read: readOnHome });
  }

  let lastSubs = 0;
  function collectSubscriptions() {
    const channels = P.subscriptions(document);
    if (channels.length > lastSubs) {
      lastSubs = channels.length;
      send({ type: "subscriptions", channels });
    }
  }

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  // The panel that holds the transcript (YouTube 2026 gives it no fixed id).
  const transcriptPanel = () =>
    document.querySelector(P.SEGMENT)?.closest("ytd-engagement-panel-section-list-renderer") ||
    document.querySelector('ytd-engagement-panel-section-list-renderer[target-id*="transcript"]');
  const signature = (segs) => (segs.length ? `${segs.length}|${segs[0].text}|${segs.at(-1).text}` : "");
  let lastRead = null;
  // Opens the transcript panel the same way anh would (description → "Hiện bản chép lời"),
  // reads it once it stops growing, and closes it again if it was closed before. YouTube keeps
  // the previous video's lines in the page, so those are never taken for this video.
  async function readTranscript(id) {
    const before = P.transcript(document);
    const stale = before.length && lastRead && lastRead.id !== id && lastRead.sig === signature(before) ? lastRead.sig : null;
    const wasOpen = transcriptPanel()?.getAttribute("visibility") === "ENGAGEMENT_PANEL_VISIBILITY_EXPANDED";
    if (before.length && !stale && wasOpen) {
      lastRead = { id, sig: signature(before) };
      return { segments: before, opened: false };
    }
    let button = document.querySelector("ytd-video-description-transcript-section-renderer button");
    if (!button) {
      document.querySelector("ytd-watch-metadata #description-inline-expander #expand, ytd-text-inline-expander #expand")?.click();
      await wait(600);
      button = document.querySelector("ytd-video-description-transcript-section-renderer button");
    }
    if (!button) return { segments: [], opened: false, reason: "no-button" };
    button.click();
    let segments = [],
      last = -1;
    for (let i = 0; i < 24; i++) {
      await wait(500);
      const now = P.transcript(document);
      if (stale && signature(now) === stale) continue;
      segments = now;
      if (segments.length && segments.length === last) break;
      last = segments.length;
    }
    if (!wasOpen) transcriptPanel()?.querySelector("#visibility-button button")?.click();
    if (segments.length) lastRead = { id, sig: signature(segments) };
    return { segments, opened: !wasOpen, reason: segments.length ? null : "empty" };
  }
  const current = () =>
    surface() === "shorts" ? P.currentShort(document, location) : P.currentWatch(document, location);

  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (message?.type === "video-info") {
      const item = current();
      reply(item ? { ...item, shorts: surface() === "shorts" } : null);
      return;
    }
    if (message?.type === "transcript") {
      const item = current();
      if (!item || item.id !== message.id) {
        reply({ error: "Trang đang mở không còn là video này. Mở lại video rồi bấm Phân tích." });
        return;
      }
      if (surface() === "shorts") {
        reply({ segments: [], reason: "shorts" });
        return;
      }
      readTranscript(item.id).then(reply, () => reply({ segments: [], reason: "error" }));
      return true;
    }
    if (message?.type === "seek") {
      const video = document.querySelector("video.html5-main-video, video");
      if (video && Number.isFinite(message.t)) video.currentTime = message.t;
      reply({ ok: !!video });
      return;
    }
    if (message?.type !== "star-shortcut") return;
    const where = surface();
    const item =
      where === "shorts"
        ? P.currentShort(document, location)
        : lastCard?.matches(":hover")
          ? P.readCard(lastCard)
          : where === "next"
            ? P.currentWatch(document, location)
            : null;
    if (item) star(item, where === "next" && !lastCard?.matches(":hover") ? "star" : where);
    else toast("Trỏ chuột vào một video rồi bấm Alt+Shift+S để lưu.");
  });

  let timer = null;
  new MutationObserver(() => {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      scan();
    }, 700);
  }).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener("yt-navigate-finish", () => setTimeout(scan, 300));
})();
