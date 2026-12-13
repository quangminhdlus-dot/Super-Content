import * as store from "./personal-client.js";
import {
  FIELDS,
  ADJACENT_MIN_RATIO,
  normalizeCriteria,
} from "../../shared/personalization.js";
const HINTS = {
  positioning: "Câu định vị Champion bằng tiếng Anh, để AI hiểu nhóm khán giả.",
  core: "Phát triển bản thân, tâm lý học, thay đổi con người. Cụm từ tiếng Anh người xem hay gõ, cách nhau bằng dấu phẩy hoặc xuống dòng.",
  adjacent: `Lĩnh vực khán giả cũng quan tâm như tiền bạc, sức khỏe, quan hệ. Chỉ lấy video vượt trội từ ${ADJACENT_MIN_RATIO} lần mức thường của kênh trở lên, để mượn khung tiêu đề.`,
};
// Channels anh chose to skip stay hidden on this device.
const DISMISSED = "sc-dismissed-channels";
function dismissedChannels() {
  try {
    return JSON.parse(localStorage.getItem(DISMISSED) || "[]");
  } catch {
    return [];
  }
}
function dismissChannel(id) {
  const list = [...new Set([...dismissedChannels(), id])].slice(-500);
  localStorage.setItem(DISMISSED, JSON.stringify(list));
}
// Channel status shown in the list: resolved, waiting, not found, duplicate or paused.
function channelStatus(c) {
  if (c.duplicate_of) return ["dup", "Trùng, đã tắt"];
  if (!c.youtube_channel_id)
    return c.last_checked_at
      ? ["bad", "Không tìm thấy kênh"]
      : ["wait", "Chưa nhận diện"];
  return c.enabled ? ["ok", "Đang theo dõi"] : ["off", "Đã tắt"];
}
const e = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const when = (s) => (s ? new Date(s).toLocaleString("vi-VN") : "Chưa cập nhật");
const decisions = {
  chosen: "Chọn làm video",
  later: "Xem xét sau",
  rejected: "Không phù hợp",
  excellent: "Đặc biệt xuất sắc",
};
export async function personalView(
  target,
  tab,
  user,
  { navigate, refreshChannels },
) {
  let data;
  target.innerHTML = '<p class="muted">Đang tải không gian cá nhân…</p>';
  try {
    data = await store.loadPersonal(user);
  } catch (error) {
    target.innerHTML = `<p class="warning">${e(error.message)}</p>`;
    return;
  }
  if (!target.isConnected) return;
  // Suggestions are extra: a failure here never blocks the channel list.
  let suggestions = [],
    subscriptions = [];
  try {
    suggestions = tab === "channels" ? await store.loadSuggestions(user) : [];
  } catch {
    suggestions = [];
  }
  try {
    subscriptions =
      tab === "channels" && store.loadSubscriptions
        ? await store.loadSubscriptions(user)
        : [];
  } catch {
    subscriptions = [];
  }
  let search = "",
    group = "",
    notice = "",
    memoryOpen = false;
  const current = () =>
    data.versions.slice().sort((a, b) => b.revision - a.revision)[0] || {
      revision: 0,
      content: store.defaultCriteria(),
    };
  async function reload() {
    data = await store.loadPersonal(user);
    draw();
  }
  function draw() {
    if (!target.isConnected) return;
    target.innerHTML = `<p class="muted">${user ? "Dữ liệu riêng theo tài khoản." : "Trải nghiệm cục bộ · Chưa đồng bộ giữa các thiết bị."}</p><p id="personal-status" role="status">${e(notice)}</p>${tab === "channels" ? channelsHTML() : tab === "criteria" ? criteriaHTML() + `<details class="memory-wrap"${memoryOpen ? " open" : ""}><summary>Bộ nhớ học hỏi và lịch sử lựa chọn (Tự nghiên cứu)</summary>${memoryHTML()}</details>` : memoryHTML()}`;
    target.onclick = handle;
    target
      .querySelector(".memory-wrap")
      ?.addEventListener("toggle", (ev) => (memoryOpen = ev.target.open));
    target.oninput = (ev) => {
      if (ev.target.id === "channel-search") {
        search = ev.target.value;
        renderChannelRows();
      }
    };
    target.onchange = (ev) => {
      if (ev.target.id === "channel-group-filter") {
        group = ev.target.value;
        renderChannelRows();
      }
    };
    if (tab === "channels") renderChannelRows();
    target
      .querySelector("#criteria-form")
      ?.addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const f = ev.currentTarget,
          // Hidden parts (old boxes, weights, pillars) are carried over unchanged.
          content = { ...normalizeCriteria(current().content) };
        for (const k of Object.keys(FIELDS)) content[k] = f.elements[k].value;
        content.core_share = Number(f.elements.core_share.value);
        try {
          await store.saveCriteria(user, content, current().revision);
          notice =
            "Đã lưu phiên bản tiêu chuẩn mới. Các phiên bản trước được giữ nguyên.";
          await reload();
        } catch (error) {
          status(error.message);
        }
      });
  }
  function status(text) {
    notice = text;
    const output = target.querySelector("#personal-status");
    if (output) output.textContent = text;
  }
  function channelsHTML() {
    const groups = [
        ...new Set(data.channels.map((c) => c.topic_group).filter(Boolean)),
      ],
      states = data.channels.map((c) => channelStatus(c)[0]),
      followed = states.filter((x) => x === "ok").length,
      waiting = states.filter((x) => x === "wait" || x === "bad").length;
    return `<section class="panel personal-panel channels-panel"><div class="personal-heading"><div><h2>Kênh theo dõi <span class="heading-count">${data.channels.length}/500</span></h2><p class="muted channel-summary">${followed} kênh đang theo dõi${waiting ? ` · <b class="warn-text">${waiting} kênh chưa nhận diện</b>` : ""}. Mỗi Chủ nhật lượt tuần đọc video mới của các kênh đang theo dõi.</p></div><button data-personal="refresh" ${!user ? "disabled" : ""}>Cập nhật tất cả kênh</button></div><div class="add-channels"><div class="add-channels-body"><label class="field">Dán đường dẫn kênh, mỗi dòng một kênh<textarea id="bulk-channels" rows="2" placeholder="https://www.youtube.com/@tenkenh"></textarea></label><label class="field">Nhóm (không bắt buộc)<input id="bulk-group" maxlength="100" placeholder="Ví dụ: Kênh lớn"></label><button class="primary" data-personal="import">Thêm kênh</button></div></div><div class="channel-filters"><label class="field">Tìm kênh<input id="channel-search" type="search" value="${e(search)}"></label><label class="field">Nhóm<select id="channel-group-filter"><option value="">Tất cả nhóm</option>${groups.map((g) => `<option ${g === group ? "selected" : ""}>${e(g)}</option>`).join("")}</select></label></div>${subscriptionsHTML()}${suggestionsHTML()}<div id="channel-rows" class="channel-list"></div></section>`;
  }
  function renderChannelRows() {
    target.querySelector("#channel-rows").innerHTML =
      data.channels
        .filter(
          (c) =>
            (!group || c.topic_group === group) &&
            `${c.title} ${c.url} ${c.youtube_channel_id || ""}`
              .toLocaleLowerCase("vi")
              .includes(search.toLocaleLowerCase("vi")),
        )
        .sort(
          (a, b) =>
            ["bad", "wait", "ok", "off", "dup"].indexOf(channelStatus(a)[0]) -
            ["bad", "wait", "ok", "off", "dup"].indexOf(channelStatus(b)[0]),
        )
        .map((c) => {
          const [state, label] = channelStatus(c);
          return `<article class="channel-row"><label class="channel-enable"><input type="checkbox" data-channel-toggle="${c.id}" ${c.enabled ? "checked" : ""} ${c.duplicate_of ? "disabled" : ""} aria-label="Theo dõi ${e(c.title || c.url)}"></label><div class="channel-name"><a href="${e(c.url)}" target="_blank" rel="noopener noreferrer"><strong>${e(c.title || c.url.replace(/^https:\/\/(www\.)?youtube\.com\//, ""))}</strong></a><small>${state === "bad" ? "YouTube không trả về kênh này. Kiểm tra lại đường dẫn @tên kênh." : state === "wait" ? "Chưa đọc lần nào. Bấm Thử lại để nhận diện." : `Đọc lần cuối: ${when(c.last_checked_at)}`}</small></div><span class="channel-status status-${state}">${label}</span>${state === "bad" || state === "wait" ? `<button data-retry-channel="${c.id}" ${!user ? "disabled" : ""}>Thử lại</button>` : "<span></span>"}<label class="field channel-group"><span class="sr-only">Nhóm</span><input data-channel-group="${c.id}" maxlength="100" value="${e(c.topic_group)}" placeholder="Nhóm" aria-label="Nhóm của ${e(c.title || c.url)}"></label><button data-save-channel="${c.id}">Lưu nhóm</button><button class="danger" data-remove-personal-channel="${c.id}">Xóa kênh</button></article>`;
        })
        .join("") || '<p class="muted">Không có kênh phù hợp.</p>';
    target.querySelectorAll("[data-channel-toggle]").forEach(
      (input) =>
        (input.onchange = async () => {
          const c = data.channels.find(
            (c) => c.id === input.dataset.channelToggle,
          );
          try {
            await store.saveChannels(user, [{ ...c, enabled: input.checked }]);
            notice = "Đã cập nhật theo dõi.";
            await reload();
          } catch (error) {
            status(error.message);
            input.checked = !input.checked;
          }
        }),
    );
  }
  function criteriaHTML() {
    const c = current(),
      content = normalizeCriteria(c.content);
    return `<section class="panel personal-panel"><h2>Tiêu chuẩn tìm video</h2><p class="muted">Phiên bản hiện tại: ${c.revision || "Chưa lưu (đang hiện bản điền sẵn)"}. Lượt tuần và Tự nghiên cứu đều dùng bộ này.</p><div class="criteria-rules"><p><b>Mỗi video được chấm bằng ba câu hỏi:</b></p><ol><li>Video có vượt trội so với mức thường của chính kênh đó không?</li><li>Khán giả có bàn luận, tranh luận nhiều không, và tranh luận về điều gì?</li><li>Video có nằm trong nhóm khán giả của Champion không, và khung tiêu đề có chuyển được sang Champion không? AI gợi ý luôn tiêu đề biến tấu.</li></ol></div><form id="criteria-form">${Object.entries(
      FIELDS,
    )
      .map(
        ([k, label]) =>
          `<label class="field">${label}${HINTS[k] ? `<small class="field-hint">${HINTS[k]}</small>` : ""}<textarea name="${k}" rows="${k === "positioning" ? 4 : 8}" maxlength="12000">${e(content[k])}</textarea></label>`,
      )
      .join(
        "",
      )}<label class="field share-field">Tỷ lệ vòng lõi trong đề xuất tuần (%)<small class="field-hint">Phần còn lại dành cho video bùng nổ của vòng lân cận.</small><input name="core_share" type="number" min="0" max="100" value="${e(content.core_share)}" required></label><button class="primary" type="submit">Lưu tiêu chuẩn mới</button></form><h3 class="section-spacer">Lịch sử thay đổi</h3>${
      data.versions
        .map((v) => {
          const vc = normalizeCriteria(v.content);
          return `<details class="history-item"><summary>Phiên bản ${v.revision} · ${when(v.created_at)}</summary>${Object.entries(
            FIELDS,
          )
            .map(([k, label]) => `<p><b>${label}</b><br>${e(vc[k])}</p>`)
            .join(
              "",
            )}<p><b>Tỷ lệ vòng lõi</b><br>${e(vc.core_share)}%</p><button data-restore-criteria="${v.id}">Dùng nội dung này làm phiên bản mới</button></details>`;
        })
        .join("") || "<p>Chưa có lịch sử.</p>"
    }</section>`;
  }
  function memoryHTML() {
    return `<section class="panel personal-panel memory-panel"><h2>Bộ nhớ học hỏi</h2><p class="muted">Chỉ những ghi nhớ đã xác nhận được dùng cho lần đánh giá tiếp theo. Không huấn luyện lại mô hình, không tự thay đổi tiêu chuẩn. Xóa ghi nhớ dừng việc truy xuất nó; lịch sử quyết định/đánh giá vẫn được giữ.</p><h3>Ghi nhớ đã lưu</h3>${data.memories.map((m) => `<article class="memory-item"><strong>${e(m.video_title || "Ghi nhớ cá nhân")}</strong><label class="field">Nội dung ghi nhớ<textarea data-memory-text="${m.id}" rows="3" maxlength="2000">${e(m.text)}</textarea></label><label class="field">Xu hướng<select data-memory-preference="${m.id}"><option value="positive" ${m.preference === "positive" ? "selected" : ""}>Ưu tiên</option><option value="negative" ${m.preference === "negative" ? "selected" : ""}>Thường loại</option></select></label><label><input type="checkbox" data-memory-confirmed="${m.id}" ${m.confirmed ? "checked" : ""}> Tôi xác nhận dùng ghi nhớ này</label><div class="research-buttons"><button data-save-memory="${m.id}">Lưu ghi nhớ</button><button class="danger" data-delete-memory="${m.id}">Xóa ghi nhớ</button></div></article>`).join("") || '<p class="muted">Chưa có ghi nhớ được xác nhận.</p>'}<h3 class="section-spacer">Lịch sử lựa chọn</h3>${
      data.feedback
        .map(
          (f) =>
            `<article class="history-item"><b>${e(decisions[f.decision])} · ${e(f.video_snapshot?.title || f.youtube_id)}</b><p>${e(f.reason || "Không ghi lý do")}</p><small>${when(f.created_at)} · Tiêu chuẩn lúc lựa chọn: ${e(data.versions.find((v) => v.id === f.criteria_version)?.revision || "Chưa có")} · Bản đánh giá: ${e(f.evaluated_version || "Chưa cá nhân hóa")}</small><p class="muted">Nhiệm vụ: ${e(f.research_context?.mission?.name || f.research_context?.mission?.description || "Chưa gắn nhiệm vụ")}</p><label class="field">Sửa lựa chọn<select data-edit-decision="${f.id}">${Object.entries(
              decisions,
            )
              .map(
                ([v, l]) =>
                  `<option value="${v}" ${f.decision === v ? "selected" : ""}>${l}</option>`,
              )
              .join(
                "",
              )}</select></label><label class="field">Sửa lý do<textarea data-edit-reason="${f.id}" maxlength="2000">${e(f.reason)}</textarea></label><button data-edit-feedback="${f.id}">Lưu phản hồi đã sửa</button><button class="danger" data-delete-feedback="${f.id}">Xóa phản hồi</button>${f.decision !== "later" && !data.memories.some((m) => m.feedback_id === f.id) ? `<button data-learn-feedback="${f.id}">Xác nhận ghi nhớ từ lựa chọn này</button>` : ""}</article>`,
        )
        .join("") ||
      '<p class="muted">Đánh giá các video trong Đề xuất để xây dựng lịch sử.</p>'
    }<h3 class="section-spacer">Lịch sử đánh giá và giải thích</h3>${
      data.evaluations
        .slice(0, 50)
        .map(
          (v) =>
            `<details class="history-item"><summary>${e(v.youtube_id)} · ${when(v.created_at)} · ${e(v.explanation.ranking_engine || "rules")}</summary><p>${e((v.explanation.personal_reasons || []).join("\n"))}</p><p>Tiêu chuẩn: ${e(v.criteria_version || "Mặc định")}</p><p>Nguồn đã truy cập: ${e((v.explanation.data_access || []).join(", "))}</p></details>`,
        )
        .join("") ||
      '<p class="muted">Có lịch sử sau khi chạy đánh giá từ máy chủ.</p>'
    }</section>`;
  }
  function subscriptionsHTML() {
    if (!subscriptions.length || !store.unfollowedSubscriptions) return "";
    let missing = [];
    try {
      missing = store.unfollowedSubscriptions(subscriptions, data.channels);
    } catch {
      missing = [];
    }
    if (!missing.length) return "";
    const shown = missing.slice(0, 20);
    return `<section class="suggest-channels subscriptions-sync" aria-label="Kênh đã đăng ký trên YouTube"><h3>Kênh anh đăng ký trên YouTube nhưng chưa theo dõi <span class="heading-count">${missing.length}</span></h3><p class="muted">Tiện ích Chrome đọc danh sách này khi anh mở trang Kênh đăng ký của YouTube (${subscriptions.length} kênh).</p><p>${shown.map((c) => `<a href="${e(c.url)}" target="_blank" rel="noopener noreferrer">${e(c.title || c.url.replace("https://www.youtube.com/", ""))}</a>`).join(" · ")}${missing.length > shown.length ? ` · và ${missing.length - shown.length} kênh khác` : ""}</p><button class="primary" data-personal="import-subscriptions">Theo dõi cả ${missing.length} kênh</button></section>`;
  }
  function suggestionsHTML() {
    const followed = data.channels
        .map((c) => c.youtube_channel_id)
        .filter(Boolean),
      list = store
        .suggestionGroups(
          suggestions.flatMap((g) =>
            g.videos.map((v) => ({
              youtube_id: v.youtube_id,
              data: {
                channel_id: g.channel_id,
                channel: g.title,
                title: v.title,
                views: v.views,
              },
              analysis: {
                view_ratio: v.view_ratio,
                channel_subscribers: g.subscribers,
              },
            })),
          ),
          followed,
          dismissedChannels(),
        )
        .slice(0, 12);
    if (!list.length) return "";
    const n = (x) => Number(x).toLocaleString("vi-VN");
    return `<section class="suggest-channels" aria-label="Kênh gợi ý theo dõi"><h3>Kênh gợi ý theo dõi <span class="heading-count">${list.length}</span></h3><p class="muted">Kênh anh chưa theo dõi, tìm được qua tìm kiếm tuần hoặc trang YouTube anh lướt, có video vượt từ ${ADJACENT_MIN_RATIO} lần mức thường của chính kênh đó và nằm trong nhóm khán giả quan tâm.</p><ul>${list
      .map((g) => {
        const v = g.videos[0];
        return `<li><div><a href="https://www.youtube.com/channel/${encodeURIComponent(g.channel_id)}" target="_blank" rel="noopener noreferrer"><strong>${e(g.title)}</strong></a><small>${g.subscribers != null ? `${n(g.subscribers)} người đăng ký` : "Ẩn số người đăng ký"}</small><a class="suggest-video" href="https://www.youtube.com/watch?v=${encodeURIComponent(v.youtube_id)}" target="_blank" rel="noopener noreferrer">${e(v.title)}</a><small>${v.views != null ? `${n(v.views)} lượt xem` : ""}${v.view_ratio ? ` · <b class="ratio">×${Number(v.view_ratio).toFixed(1)}</b> mức thường của kênh` : ""}${g.videos.length > 1 ? ` · thêm ${g.videos.length - 1} video vượt trội` : ""}</small></div><div class="suggest-actions"><button class="primary" data-suggest-follow="${e(g.channel_id)}" data-suggest-title="${e(g.title)}">Theo dõi kênh này</button><button data-suggest-dismiss="${e(g.channel_id)}">Bỏ qua</button></div></li>`;
      })
      .join("")}</ul></section>`;
  }
  async function handle(ev) {
    const b = ev.target.closest("button");
    if (!b) return;
    try {
      if (b.dataset.suggestFollow) {
        const result = store.importChannels(
          `https://www.youtube.com/channel/${b.dataset.suggestFollow}`,
          data.channels,
          "Gợi ý từ khám phá",
        );
        await store.saveChannels(
          user,
          result.added.map((c) => ({ ...c, title: b.dataset.suggestTitle })),
        );
        notice = result.added.length
          ? `Đã theo dõi ${b.dataset.suggestTitle}. Lượt tuần tới sẽ đọc video của kênh này.`
          : `${b.dataset.suggestTitle} đã có trong danh sách.`;
        await reload();
        return;
      }
      if (b.dataset.suggestDismiss) {
        dismissChannel(b.dataset.suggestDismiss);
        draw();
        return;
      }
      if (b.dataset.editFeedback || b.dataset.deleteFeedback) {
        const id = b.dataset.editFeedback || b.dataset.deleteFeedback;
        if (
          b.dataset.deleteFeedback &&
          !confirm("Xóa phản hồi và ghi nhớ gắn với phản hồi này?")
        )
          return;
        await store.editFeedback(
          user,
          id,
          target.querySelector(`[data-edit-decision="${id}"]`).value,
          target.querySelector(`[data-edit-reason="${id}"]`).value,
          !!b.dataset.deleteFeedback,
        );
        notice =
          "Đã cập nhật phản hồi. Ghi nhớ liên quan cần được xác nhận lại.";
        await reload();
        return;
      }
      if (b.dataset.personal === "import") {
        const result = store.importChannels(
          target.querySelector("#bulk-channels").value,
          data.channels,
          target.querySelector("#bulk-group").value,
        );
        await store.saveChannels(user, result.added);
        notice = `Đã thêm ${result.added.length} kênh; bỏ ${result.duplicates.length} kênh trùng; ${result.invalid.length} dòng lỗi.${
          result.invalid.length
            ? " " +
              result.invalid
                .slice(0, 3)
                .map((i) => i.error)
                .join(" ")
            : ""
        }`;
        await reload();
      }
      if (b.dataset.personal === "import-subscriptions") {
        const added = store.unfollowedSubscriptions(subscriptions, data.channels);
        await store.saveChannels(user, added);
        notice = `Đã theo dõi thêm ${added.length} kênh anh đăng ký trên YouTube. Bấm "Cập nhật tất cả kênh" để nhận diện ngay, hoặc chờ lượt tuần.`;
        await reload();
        return;
      }
      if (b.dataset.personal === "refresh") await refreshChannels();
      if (b.dataset.retryChannel)
        await refreshChannels([b.dataset.retryChannel]);
      if (b.dataset.saveChannel) {
        const c = data.channels.find((c) => c.id === b.dataset.saveChannel);
        await store.saveChannels(user, [
          {
            ...c,
            topic_group: target.querySelector(`[data-channel-group="${c.id}"]`)
              .value,
          },
        ]);
        notice = "Đã lưu nhóm.";
        await reload();
      }
      if (b.dataset.removePersonalChannel) {
        await store.removeChannel(user, b.dataset.removePersonalChannel);
        notice = "Đã xóa kênh theo dõi; video đã thu thập vẫn được giữ.";
        await reload();
      }
      if (b.dataset.restoreCriteria) {
        const version = data.versions.find(
          (v) => v.id === b.dataset.restoreCriteria,
        );
        if (confirm("Lưu nội dung phiên bản này thành phiên bản mới?")) {
          await store.saveCriteria(user, version.content, current().revision);
          notice = "Đã tạo phiên bản mới từ lịch sử.";
          await reload();
        }
      }
      if (b.dataset.learnFeedback) {
        const f = data.feedback.find((f) => f.id === b.dataset.learnFeedback);
        if (
          !confirm(
            "Xác nhận dùng lựa chọn và lý do này làm ghi nhớ cho các đề xuất sau?",
          )
        )
          return;
        await store.saveMemory(user, {
          feedback_id: f.id,
          text:
            f.reason || `${decisions[f.decision]}: ${f.video_snapshot?.title}`,
          video_title: f.video_snapshot?.title || "",
          preference: f.decision === "rejected" ? "negative" : "positive",
          confirmed: true,
        });
        notice = "Đã xác nhận ghi nhớ.";
        await reload();
      }
      if (b.dataset.saveMemory) {
        const m = data.memories.find((m) => m.id === b.dataset.saveMemory);
        await store.saveMemory(user, {
          ...m,
          text: target.querySelector(`[data-memory-text="${m.id}"]`).value,
          preference: target.querySelector(`[data-memory-preference="${m.id}"]`)
            .value,
          confirmed: target.querySelector(`[data-memory-confirmed="${m.id}"]`)
            .checked,
        });
        notice = "Đã cập nhật ghi nhớ.";
        await reload();
      }
      if (b.dataset.deleteMemory) {
        if (!confirm("Xóa ghi nhớ này khỏi các lần xếp hạng tiếp theo?"))
          return;
        await store.deleteMemory(user, b.dataset.deleteMemory);
        notice = "Đã xóa ghi nhớ.";
        await reload();
      }
    } catch (error) {
      status(error.message);
    }
  }
  draw();
}
