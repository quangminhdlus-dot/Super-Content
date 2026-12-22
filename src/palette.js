// Bảng lệnh (Ctrl/⌘ + K): tìm ý tưởng, kịch bản và đi tới mọi màn hình bằng bàn phím.
// Mỗi lựa chọn là một nút mang sẵn data-view / data-open / data-action, nên bộ xử lý
// bấm chung của app.js làm việc thật; bảng lệnh chỉ tìm, chọn rồi đóng.
import { matches, fold } from "./creative.js";

const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

// Xếp hạng: trùng hẳn tên > tên bắt đầu bằng từ gõ > tên chứa từ gõ > chỉ khớp nội dung.
export function rankItems(items, query, limit = 40) {
  const q = query.trim();
  if (!q) return items.filter((x) => !x.searchOnly).slice(0, limit);
  const fq = fold(q).replace(/\s+/g, " ");
  const score = (x) => {
    const label = fold(x.label).replace(/\s+/g, " ");
    if (label === fq) return 4;
    if (label.startsWith(fq)) return 3;
    return matches(x.label, q) ? 2 : 0;
  };
  return items
    .filter((x) => matches(`${x.label} ${x.keywords || ""} ${x.hint || ""}`, q))
    .map((x, i) => ({ x, i, s: score(x) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map(({ x }) => x)
    .slice(0, limit);
}

export function createPalette({ items, icon }) {
  let dialog,
    input,
    list,
    active = 0,
    shown = [];
  function build() {
    dialog = document.createElement("dialog");
    dialog.id = "palette";
    dialog.setAttribute("aria-label", "Bảng lệnh");
    dialog.innerHTML = `<div class="palette-box"><div class="palette-search">${icon("search")}<input id="palette-input" type="text" role="combobox" aria-expanded="true" aria-controls="palette-list" aria-autocomplete="list" autocomplete="off" spellcheck="false" placeholder="Tìm ý tưởng, kịch bản hoặc gõ lệnh…" aria-label="Tìm hoặc ra lệnh"><kbd>Esc</kbd></div><div id="palette-list" role="listbox" aria-label="Kết quả"></div><footer class="palette-foot"><span><kbd>↑</kbd><kbd>↓</kbd> chọn</span><span><kbd>Enter</kbd> mở</span><span><kbd>Esc</kbd> đóng</span></footer></div>`;
    document.body.append(dialog);
    input = dialog.querySelector("input");
    list = dialog.querySelector("#palette-list");
    input.addEventListener("input", draw);
    input.addEventListener("keydown", (ev) => {
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
        ev.preventDefault();
        move(ev.key === "ArrowDown" ? 1 : -1);
      } else if (ev.key === "Enter") {
        ev.preventDefault();
        list.querySelector(`[data-index="${active}"]`)?.click();
      }
    });
    list.addEventListener("pointermove", (ev) => {
      const option = ev.target.closest("[role=option]");
      if (option && Number(option.dataset.index) !== active)
        setActive(Number(option.dataset.index), false);
    });
    // Đóng trước, để bộ xử lý chung (ở document) mở màn hình mới phía sau.
    list.addEventListener("click", (ev) => {
      if (ev.target.closest("[role=option]")) close();
    });
    dialog.addEventListener("click", (ev) => {
      if (ev.target === dialog) close();
    });
    // Dọn kết quả khi đóng: nút trong bảng lệnh không nằm lại trong trang mà trùng với nút thật.
    dialog.addEventListener("close", () => {
      document.documentElement.classList.remove("palette-open");
      list.innerHTML = "";
      shown = [];
      input.removeAttribute("aria-activedescendant");
    });
  }
  function setActive(i, scroll = true) {
    active = Math.max(0, Math.min(shown.length - 1, i));
    list
      .querySelectorAll("[role=option]")
      .forEach((o) =>
        o.setAttribute(
          "aria-selected",
          String(Number(o.dataset.index) === active),
        ),
      );
    const current = list.querySelector(`[data-index="${active}"]`);
    if (current) {
      input.setAttribute("aria-activedescendant", current.id);
      if (scroll) current.scrollIntoView({ block: "nearest" });
    }
  }
  function move(step) {
    if (!shown.length) return;
    setActive((active + step + shown.length) % shown.length);
  }
  function draw() {
    shown = rankItems(items(), input.value);
    let group = "";
    list.innerHTML = shown.length
      ? shown
          .map((x, i) => {
            const head =
              x.group !== group
                ? `<div class="palette-group" role="presentation">${esc((group = x.group))}</div>`
                : "";
            return `${head}<button type="button" role="option" id="palette-option-${i}" data-index="${i}" aria-selected="false" ${x.attrs}>${icon(x.icon || "arrow")}<span class="palette-label">${esc(x.label)}${x.hint ? `<small>${esc(x.hint)}</small>` : ""}</span>${x.kbd ? `<kbd>${esc(x.kbd)}</kbd>` : ""}</button>`;
          })
          .join("")
      : `<p class="palette-empty">Không thấy kết quả cho “${esc(input.value)}”. Thử từ khóa ngắn hơn, gõ không dấu cũng được.</p>`;
    setActive(0);
  }
  function open() {
    if (!dialog) build();
    if (dialog.open) return;
    input.value = "";
    draw();
    document.documentElement.classList.add("palette-open");
    dialog.showModal();
    input.focus();
  }
  function close() {
    if (dialog?.open) dialog.close();
  }
  return {
    open,
    close,
    toggle: () => (dialog?.open ? close() : open()),
    isOpen: () => !!dialog?.open,
  };
}
