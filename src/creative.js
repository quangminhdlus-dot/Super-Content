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

export function remixTitle(random = Math.random) {
  const frame = pick(FRAMES, random());
  const slots = Object.fromEntries(
    Object.entries(SLOTS).map(([k, list]) => [k, pick(list, random())]),
  );
  return { frame: frame.source, title: capitalize(frame.make(slots)) };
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
