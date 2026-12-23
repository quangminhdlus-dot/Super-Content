// Công cụ khơi ý tưởng chạy ngay trên máy, không gọi AI, không tốn hạn mức.
// Nội dung bám năm trụ cột Champion; mọi câu hỏi kéo ra trải nghiệm thật của anh,
// vì nội dung Champion luôn bằng góc nhìn và câu chuyện của chính anh.

export const PILLARS = [
  "Vững vàng",
  "Vượt qua",
  "Hành động",
  "Trở thành",
  "Tự tin",
];

// "Tia lửa": câu hỏi gợi một câu chuyện có thật để kể thành video.
export const SPARKS = [
  {
    pillar: "Vững vàng",
    text: "Lần gần nhất mọi thứ xung quanh rối tung mà anh vẫn giữ được bình tĩnh là khi nào? Điều gì giữ anh đứng vững lúc đó?",
  },
  {
    pillar: "Vững vàng",
    text: "Một nguyên tắc anh không bao giờ phá, kể cả khi không ai nhìn thấy. Nó bắt đầu từ chuyện gì?",
  },
  {
    pillar: "Vững vàng",
    text: "Có lời chê nào từng làm anh lung lay? Anh lấy lại thăng bằng bằng cách nào?",
  },
  {
    pillar: "Vượt qua",
    text: "Kể lại một thất bại mà nhìn lại, anh biết ơn vì nó đã xảy ra.",
  },
  {
    pillar: "Vượt qua",
    text: "Khoảnh khắc anh muốn bỏ cuộc nhất trong năm nay là gì, và điều gì khiến anh bước tiếp?",
  },
  {
    pillar: "Vượt qua",
    text: "Một hoàn cảnh người xem đang mắc kẹt mà chính anh từng đi qua. Bước đầu tiên để ra khỏi đó là gì?",
  },
  {
    pillar: "Hành động",
    text: "Một việc anh biết từ lâu là nên làm mà mãi mới làm. Điều gì cuối cùng khiến anh bắt đầu?",
  },
  {
    pillar: "Hành động",
    text: "Sau khi xem video, người xem làm được bước nhỏ nào trong 5 phút? Viết bước đó trước, rồi viết video quanh nó.",
  },
  {
    pillar: "Hành động",
    text: "Anh thắng sự trì hoãn bằng mẹo nào mà ít người nói tới?",
  },
  {
    pillar: "Trở thành",
    text: "Con người anh muốn trở thành sau 3 năm nữa làm gì vào một buổi sáng thứ Hai?",
  },
  {
    pillar: "Trở thành",
    text: "Một niềm tin cũ về bản thân mà anh đã bỏ. Nó được thay bằng niềm tin nào?",
  },
  {
    pillar: "Trở thành",
    text: "Ai đã cho anh thấy mình có thể trở thành người khác đi? Họ đã nói câu gì?",
  },
  {
    pillar: "Tự tin",
    text: "Lần đầu anh dám nói không với một điều sai, chuyện gì đã xảy ra?",
  },
  {
    pillar: "Tự tin",
    text: "Tự tin không đến từ lời khen. Với anh, nó đến từ đâu? Kể một ví dụ cụ thể.",
  },
  {
    pillar: "Tự tin",
    text: "Một lời hứa nhỏ với chính mình mà anh giữ đều đặn. Nó đã thay đổi anh thế nào?",
  },
];

// "Mượn khung": khung tiêu đề đang chạy ở kênh nước ngoài, viết lại cho Champion.
export const FRAMES = [
  {
    source: "Why ___ beats ___",
    make: (s) => `Vì sao ${s.strength} quan trọng hơn ${s.crutch}`,
  },
  {
    source: "Stop waiting for ___",
    make: (s) => `Ngừng chờ ${s.crutch} nếu bạn muốn ${s.goal}`,
  },
  {
    source: "I tried ___ for 30 days",
    make: (s) => `Tôi thử ${s.practice} trong 30 ngày, và đây là điều thay đổi`,
  },
  {
    source: "How to ___ when you don't feel like it",
    make: (s) => `Cách ${s.goal} khi bạn ${s.struggle}`,
  },
  {
    source: "The real reason you ___",
    make: (s) => `Lý do thật khiến bạn ${s.struggle}`,
  },
  {
    source: "___ is a skill. Here's how to learn it",
    make: (s) => `${s.strength} là một kỹ năng, và đây là cách luyện`,
  },
  {
    source: "If you're ___, watch this",
    make: (s) => `Nếu bạn đang ${s.struggle}, hãy xem video này`,
  },
  {
    source: "You're not lazy, you're ___",
    make: (s) => `Bạn không lười, bạn đang ${s.fear}`,
  },
  {
    source: "The ___ nobody talks about",
    make: (s) => `Điều về ${s.strength} không ai nói với bạn`,
  },
];
export const SLOTS = {
  strength: [
    "kỷ luật",
    "nội lực",
    "sự kiên định",
    "giữ lời hứa với chính mình",
    "hành động nhỏ mỗi ngày",
    "sự tự tin thật",
  ],
  crutch: [
    "động lực",
    "cảm hứng",
    "may mắn",
    "tài năng",
    "sự hoàn hảo",
    "lời khen",
  ],
  goal: [
    "thay đổi cuộc đời",
    "đứng dậy sau thất bại",
    "trở thành người mình muốn",
    "tự tin trước đám đông",
    "giữ được kỷ luật",
    "làm chủ cảm xúc",
  ],
  struggle: [
    "mất phương hướng",
    "trì hoãn mãi",
    "sợ thất bại",
    "bị người khác coi thường",
    "muốn bỏ cuộc",
    "phải bắt đầu lại từ số 0",
  ],
  practice: [
    "dậy lúc 5 giờ",
    "viết nhật ký mỗi tối",
    "rời mạng xã hội",
    "tập thể dục mỗi sáng",
    "giữ một lời hứa nhỏ mỗi ngày",
  ],
  fear: [
    "sợ thất bại",
    "sợ bị đánh giá",
    "sợ mình không đủ giỏi",
    "sợ phải bắt đầu lại",
  ],
};
const capitalize = (s) => s.charAt(0).toLocaleUpperCase("vi") + s.slice(1);
// Lấy một phần tử theo số ngẫu nhiên trong [0, 1).
const pick = (list, r) =>
  list[Math.min(list.length - 1, Math.floor(r * list.length))];

// skip: khóa (fold) của các khung thật đang có, để khung mẫu trùng khung thật không hiện lần nữa dưới nhãn "mẫu".
export function remixTitle(random = Math.random, skip = null) {
  const pool = skip?.size
    ? FRAMES.filter((f) => !skip.has(frameKey(f.source)))
    : FRAMES;
  const frame = pick(pool.length ? pool : FRAMES, random());
  const slots = Object.fromEntries(
    Object.entries(SLOTS).map(([k, list]) => [k, pick(list, random())]),
  );
  return {
    frame: frame.source,
    title: capitalize(frame.make(slots)),
    real: false,
  };
}

// Kho khung thật: khung tiêu đề (title_frame) và tiêu đề viết lại cho Champion (champion_titles)
// mà AI đã rút ra cho video được đề xuất trong các lượt nghiên cứu. Chỉ gom lại dữ liệu đã có,
// không gọi thêm AI. Khung trùng nhau (khác hoa thường, khoảng trắng, số gạch dưới) gộp làm một.
const blank = (frame) =>
  String(frame ?? "")
    .replace(/_{2,}/g, "___")
    .replace(/\s+/g, " ")
    .trim();
const clean = (text) =>
  String(text ?? "")
    .replace(/\s+/g, " ")
    .trim();
export const frameKey = (frame) => fold(blank(frame));
const proposedAt = (p) =>
  String(p?.analysis?.weekly_at || p?.proposed_at || p?.collected_at || "");
export function framePool(proposals = []) {
  const frames = new Map();
  let videos = 0,
    latest = "";
  const newest = [...proposals].sort((a, b) =>
    proposedAt(b).localeCompare(proposedAt(a)),
  );
  for (const p of newest) {
    const a = p?.analysis || {};
    const frame = blank(a.title_frame);
    const titles = (Array.isArray(a.champion_titles) ? a.champion_titles : [])
      .map(clean)
      .filter(Boolean);
    if (!frame || !titles.length) continue;
    videos++;
    if (proposedAt(p) > latest) latest = proposedAt(p);
    const key = frameKey(frame);
    if (!frames.has(key))
      frames.set(key, { key, frame, titles: [], count: 0, source: null });
    const entry = frames.get(key);
    entry.count++;
    for (const t of titles)
      if (entry.titles.length < 6 && !entry.titles.includes(t))
        entry.titles.push(t);
    const ratio = Number(a.view_ratio);
    const url =
      String(p.data?.url || "") ||
      (p.youtube_id ? `https://www.youtube.com/watch?v=${p.youtube_id}` : "");
    const source = {
      title: clean(p.data?.title),
      channel: clean(p.data?.channel),
      url: /^https:\/\//.test(url) ? url : "",
      ratio: Number.isFinite(ratio) && ratio > 0 ? ratio : null,
    };
    // Khung gặp ở nhiều video thì dẫn video vượt mức thường nhiều nhất làm bằng chứng.
    if (!entry.source || (source.ratio || 0) > (entry.source.ratio || 0))
      entry.source = source;
  }
  return { frames: [...frames.values()], videos, latest };
}
// Một lượt hiện một khung thật, tiêu đề lấy ngẫu nhiên trong các tiêu đề AI đã gợi ý cho khung đó.
export function realRemix(entry, random = Math.random) {
  return {
    frame: entry.frame,
    title: capitalize(pick(entry.titles, random())),
    real: true,
    source: entry.source,
    count: entry.count,
  };
}
// Nội dung điền sẵn khi lưu khung thành ý tưởng: dòng khung gốc, khung thật thì thêm video gốc làm bằng chứng.
export function remixNotes(remix) {
  const lines = [`Khung gốc: ${remix.frame}`];
  const s = remix.real ? remix.source || {} : {};
  if (s.title) {
    const facts = [
      s.channel,
      s.ratio
        ? `gấp ${Number(s.ratio).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} lần mức thường của kênh`
        : "",
    ]
      .filter(Boolean)
      .join(", ");
    lines.push(
      `Video gốc: ${s.title}${facts ? ` (${facts})` : ""}${s.url ? `: ${s.url}` : ""}`,
    );
  }
  return `${lines.join("\n")}\n\n`;
}
// Túi xáo cho nút "Quay khung khác": mỗi khung thật ra một lần rồi mới lặp lại, không lặp ngay khung
// đang hiện. Kho còn ít khung thật thì chèn thêm lượt khung mẫu (null) để mỗi lần quay vẫn thấy câu mới.
export function remixDeck(count, current = -1, random = Math.random) {
  const bag = [];
  for (let i = 0; i < count; i++) if (i !== current) bag.push(i);
  while (bag.length < 5) bag.push(null);
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}

// Mỗi ngày một tia lửa cố định, để mở app nhiều lần trong ngày vẫn thấy cùng một câu.
export function dayIndex(date = new Date()) {
  const start = Date.UTC(date.getFullYear(), 0, 0);
  const today = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.floor((today - start) / 86400000);
}
export function dailySpark(date = new Date(), offset = 0) {
  const n = SPARKS.length;
  const i = (((dayIndex(date) * 7 + offset) % n) + n) % n;
  return { ...SPARKS[i], index: i };
}

// So khớp tiếng Việt không dấu: "ky luat" tìm được "Kỷ luật".
export function fold(text) {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLocaleLowerCase("vi");
}
export function matches(haystack, query) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = fold(haystack);
  return words.every((w) => text.includes(w));
}
