// Chuyển động có chừng mực: chỉ khi chuyển màn hoặc khi anh bấm, không bao giờ khi
// dữ liệu tự đồng bộ ở nền; tắt hẳn khi máy đặt "Giảm chuyển động".
const reduce =
  typeof matchMedia === "function"
    ? matchMedia("(prefers-reduced-motion: reduce)")
    : null;
export const motionOK = () => !reduce?.matches;

// Chuyển màn bằng View Transitions (Safari 18+, Chrome 111+, Firefox 144+); trình duyệt cũ
// hơn thì đổi màn ngay như trước.
export function withTransition(update) {
  if (
    !motionOK() ||
    typeof document.startViewTransition !== "function" ||
    document.hidden
  ) {
    update();
    return;
  }
  try {
    document.startViewTransition(update);
  } catch {
    update();
  }
}

// Số đếm tăng dần (dây chuyền sản xuất trên màn Hôm nay).
export function countUp(elements, duration = 700) {
  if (!motionOK()) return;
  const items = [...elements]
    .map((el) => ({ el, to: Number(el.dataset.count) || 0 }))
    .filter((x) => x.to > 0);
  if (!items.length) return;
  const start = performance.now();
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  for (const x of items) x.el.textContent = "0";
  const step = (now) => {
    const t = Math.min(1, (now - start) / duration);
    for (const x of items)
      if (x.el.isConnected)
        x.el.textContent = String(Math.round(ease(t) * x.to));
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
