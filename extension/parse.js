// Super Content – Thu video YouTube: đọc thẻ video trên trang YouTube đang mở.
// Chỉ đọc những gì trang đã hiện cho anh, không gửi yêu cầu nào tới YouTube.
// Tệp này dùng chung cho tiện ích (content.js) và cho kiểm thử.
(function (root) {
  const ID = /^[A-Za-z0-9_-]{11}$/;
  const CARD = [
    "ytd-rich-item-renderer",
    "yt-lockup-view-model",
    "ytm-shorts-lockup-view-model",
    "ytm-shorts-lockup-view-model-v2",
    "ytd-compact-video-renderer",
    "ytd-video-renderer",
    "ytd-reel-item-renderer",
    "ytd-grid-video-renderer",
    "ytd-playlist-video-renderer",
  ].join(",");
  const AD = "ytd-ad-slot-renderer,ytd-in-feed-ad-layout-renderer,ytd-promoted-sparkles-web-renderer,ytd-display-ad-renderer,[is-ad]";

  function surfaceOf(loc) {
    const p = loc.pathname;
    if (p === "/" || p === "/feed/recommended") return "home";
    if (p === "/watch") return "next";
    if (p.startsWith("/shorts/")) return "shorts";
    if (p === "/results") return "search";
    if (p === "/feed/subscriptions") return "subs";
    return null;
  }

  function idFromHref(href) {
    if (!href) return null;
    let u;
    try {
      u = new URL(href, "https://www.youtube.com");
    } catch {
      return null;
    }
    if (!/(^|\.)youtube\.com$/.test(u.hostname)) return null;
    // Mix and radio playlists are made for the viewer, not a video to study.
    if (/^RD/.test(u.searchParams.get("list") || "") || u.searchParams.has("start_radio")) return null;
    if (u.pathname === "/watch") {
      const v = u.searchParams.get("v");
      return ID.test(v || "") ? v : null;
    }
    const s = u.pathname.match(/^\/shorts\/([A-Za-z0-9_-]{11})/);
    return s ? s[1] : null;
  }

  const text = (el) => (el ? (el.getAttribute("title") || el.textContent || "").replace(/\s+/g, " ").trim() : "");

  function titleOf(card, link) {
    const pick = [
      "#video-title",
      "a#video-title-link",
      // YouTube renames these classes now and then (kebab-case in 2025, camelCase in 2026),
      // so match the stable part of the name.
      '[class*="LockupMetadataViewModelTitle"]',
      '[class*="lockup-metadata-view-model__title"]',
      '[class*="lockup-metadata-view-model-wiz__title"]',
      "h3 a",
      "h3",
      '[class*="shortsLockupViewModelHostMetadataTitle"]',
      '[class*="shortsLockupViewModelHostOutsideMetadataTitle"]',
    ];
    for (const sel of pick) {
      const t = text(card.querySelector(sel));
      if (t) return t;
    }
    return text(link) || (link.getAttribute("aria-label") || "").trim();
  }

  function channelOf(card) {
    const a = card.querySelector('ytd-channel-name a, a[href^="/@"], a[href^="/channel/"], a[href^="/c/"]');
    if (a && text(a)) return text(a);
    const row = card.querySelector(
      '[class*="ContentMetadataViewModelMetadataRow"], [class*="content-metadata-view-model__metadata-row"], [class*="content-metadata-view-model-wiz__metadata-row"], ytd-channel-name',
    );
    return row ? text(row).split(" • ")[0].split(" · ")[0] : "";
  }

  // Live broadcasts and ads are skipped; a card is read once its link and title are known.
  function readCard(card) {
    if (card.closest(AD)) return null;
    const badge = text(
      card.querySelector('.badge-style-type-live-now-alternate, .badge-style-type-live-now, [class*="badge-shape--thumbnail-live"], [class*="BadgeShapeThumbnailLive"]'),
    );
    if (badge) return null;
    const links = card.querySelectorAll('a[href*="/watch?"], a[href^="/shorts/"], a[href*="youtube.com/shorts/"]');
    for (const link of links) {
      const id = idFromHref(link.getAttribute("href"));
      if (!id) continue;
      return { id, title: titleOf(card, link).slice(0, 300), channel: channelOf(card).slice(0, 200) };
    }
    return null;
  }

  // On a watch page the cards beside the player are YouTube's "Tiếp theo"; the player itself
  // is the video anh chose, not a recommendation.
  function cards(doc, surface) {
    const scope =
      surface === "next"
        ? doc.querySelector("#secondary, ytd-watch-next-secondary-results-renderer") || doc
        : doc.querySelector("ytd-page-manager") || doc;
    const out = [];
    for (const el of scope.querySelectorAll(CARD)) {
      // Nested cards (a lockup inside a rich item) count once: keep the outermost.
      const outer = el.parentElement?.closest(CARD);
      if (outer && scope.contains(outer)) continue;
      out.push(el);
    }
    return out;
  }

  function currentShort(doc, loc) {
    const m = loc.pathname.match(/^\/shorts\/([A-Za-z0-9_-]{11})/);
    if (!m) return null;
    const active = doc.querySelector("ytd-reel-video-renderer[is-active], ytd-reel-video-renderer");
    const title = text(active?.querySelector("h2, .ytShortsVideoTitleViewModelShortsVideoTitle, yt-shorts-video-title-view-model")) || doc.title.replace(/ - YouTube$/, "");
    const channel = text(active?.querySelector('a[href^="/@"], ytd-channel-name a, .ytReelChannelBarViewModelChannelName'));
    return { id: m[1], title: title.slice(0, 300), channel: channel.slice(0, 200) };
  }

  function currentWatch(doc, loc) {
    if (loc.pathname !== "/watch") return null;
    const id = new URLSearchParams(loc.search).get("v");
    if (!ID.test(id || "")) return null;
    const title = text(doc.querySelector("ytd-watch-metadata h1, h1.ytd-watch-metadata, #title h1")) || doc.title.replace(/ - YouTube$/, "");
    const channel = text(doc.querySelector("ytd-watch-metadata ytd-channel-name a, #owner ytd-channel-name a"));
    return { id, title: title.slice(0, 300), channel: channel.slice(0, 200) };
  }

  // "Bản chép lời" khung bên phải trang xem video (khi anh bấm Phân tích video này).
  // YouTube 2026: transcript-segment-view-model; bản cũ: ytd-transcript-segment-renderer.
  const SEGMENT = "transcript-segment-view-model, ytd-transcript-segment-renderer";
  function seconds(stamp) {
    const parts = String(stamp || "").trim().split(":").map(Number);
    if (!parts.length || parts.some((n) => !Number.isFinite(n))) return null;
    return parts.reduce((total, n) => total * 60 + n, 0);
  }
  function transcript(doc) {
    const out = [];
    for (const seg of doc.querySelectorAll(SEGMENT)) {
      const stamp = text(seg.querySelector('[class*="TranscriptSegmentViewModelTimestamp"], .segment-timestamp'));
      const words = text(seg.querySelector('span[class*="ytAttributedString"], .segment-text, yt-formatted-string'));
      const t = seconds(stamp.match(/\d+(?::\d+)+/)?.[0]);
      if (t === null || !words) continue;
      out.push({ t, text: words.slice(0, 600) });
    }
    return out;
  }

  // "Kênh đăng ký" page: every channel anh subscribes to.
  function subscriptions(doc) {
    const out = [],
      seen = new Set();
    for (const el of doc.querySelectorAll("ytd-channel-renderer, yt-lockup-view-model")) {
      const a = el.querySelector('a#main-link, a.channel-link, a[href^="/@"], a[href^="/channel/"]');
      const href = a?.getAttribute("href");
      if (!href || !/^\/(@|channel\/|c\/|user\/)/.test(href)) continue;
      const url = "https://www.youtube.com" + href.split(/[?#]/)[0].replace(/\/(videos|featured|shorts|streams)$/, "");
      if (seen.has(url)) continue;
      seen.add(url);
      // A selector list matches in page order, so try the precise names one by one.
      const name = ["#channel-title yt-formatted-string#text", "yt-formatted-string#text", "#channel-title", "h3"]
        .map((sel) => text(el.querySelector(sel)))
        .find(Boolean);
      out.push({ url, title: (name || "").slice(0, 200) });
    }
    return out;
  }

  root.SuperContentParse = { surfaceOf, idFromHref, readCard, cards, currentShort, currentWatch, subscriptions, transcript, seconds, SEGMENT, CARD };
})(typeof window !== "undefined" ? window : globalThis);
