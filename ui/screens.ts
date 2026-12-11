export type ScreenId =
  | "ban-tin"
  | "radar"
  | "ho-so"
  | "kho-y-tuong"
  | "may-nhac-chu"
  | "do-sau-dang"
  | "kenh-hinh-mau"
  | "tieu-chuan";

export type Screen = {
  id: ScreenId;
  label: string;
  group: "Mỗi tuần" | "Sản xuất" | "Thiết lập";
  eyebrow: string;
  title: string;
  intro: string;
  /** Đợt sẽ dựng màn hình này, theo lộ trình đã duyệt. */
  plan: string;
  /** Đường dẫn tới tính năng đang chạy ở giao diện cũ, nếu có. */
  legacy?: {href: string; label: string};
};

export const SCREENS: Screen[] = [
  {
    id: "ban-tin",
    label: "Bản tin tuần",
    group: "Mỗi tuần",
    eyebrow: "Mỗi tuần",
    title: "Bản tin tuần",
    intro: "Những chủ đề đáng làm trong tuần, đã lọc theo định vị Champion và chấm theo luật số 1.",
    plan: "Dựng ở PR thứ hai của đợt giao diện, theo ảnh phác 1A và 1B.",
  },
  {
    id: "radar",
    label: "Radar video vượt trội",
    group: "Mỗi tuần",
    eyebrow: "Mỗi tuần",
    title: "Radar video vượt trội",
    intro: "Video của kênh hình mẫu có lượt xem vượt xa trung vị 12 tháng của chính kênh đó.",
    plan: "Dựng ở PR thứ hai của đợt giao diện, theo ảnh phác 2A và 2B.",
    legacy: {href: "../", label: "Mở giao diện cũ, mục Nghiên cứu YouTube"},
  },
  {
    id: "ho-so",
    label: "Hồ sơ nghiên cứu sâu",
    group: "Mỗi tuần",
    eyebrow: "Mỗi tuần",
    title: "Hồ sơ nghiên cứu sâu",
    intro: "Bảng bằng chứng, giải mã đóng gói và bình luận nổi bật của một chủ đề.",
    plan: "Thuộc giai đoạn P2. Em phác giao diện trình anh duyệt trước khi làm.",
  },
  {
    id: "kho-y-tuong",
    label: "Kho ý tưởng",
    group: "Sản xuất",
    eyebrow: "Sản xuất",
    title: "Kho ý tưởng",
    intro: "Năm công đoạn sản xuất, kéo thả ý tưởng giữa các cột, mỗi thẻ mang màu trụ cột.",
    plan: "Dựng ở PR thứ hai của đợt giao diện, theo ảnh phác 3A và 3B.",
    legacy: {href: "../", label: "Mở giao diện cũ, mục Ý tưởng"},
  },
  {
    id: "may-nhac-chu",
    label: "Máy nhắc chữ",
    group: "Sản xuất",
    eyebrow: "Sản xuất",
    title: "Máy nhắc chữ",
    intro: "Máy nhắc chữ đang chạy ổn định, giữ nguyên phần âm thanh, chỉ làm lại vỏ cho đồng bộ giao diện.",
    plan: "Làm lại vỏ sau khi ba màn hình chính xong.",
    legacy: {href: "../prompter/", label: "Mở máy nhắc chữ"},
  },
  {
    id: "do-sau-dang",
    label: "Đo sau khi đăng",
    group: "Sản xuất",
    eyebrow: "Sản xuất",
    title: "Đo sau khi đăng",
    intro: "Lượt xem 7 ngày đầu và bình luận kể chuyện thật của video Champion đã đăng.",
    plan: "Thuộc giai đoạn P3, làm khi kênh đã ra 4 đến 8 video.",
  },
  {
    id: "kenh-hinh-mau",
    label: "Kênh hình mẫu",
    group: "Thiết lập",
    eyebrow: "Thiết lập",
    title: "Kênh hình mẫu",
    intro: "Danh sách kênh nước ngoài lớn và nhỏ mà Radar theo dõi mỗi đêm.",
    plan: "Thuộc giai đoạn P2, khi anh gửi danh sách kênh.",
    legacy: {href: "../", label: "Mở giao diện cũ, mục Nghiên cứu YouTube"},
  },
  {
    id: "tieu-chuan",
    label: "Tiêu chuẩn Champion",
    group: "Thiết lập",
    eyebrow: "Thiết lập",
    title: "Tiêu chuẩn Champion",
    intro: "Câu định vị, năm trụ cột với tỷ lệ mục tiêu 25/25/20/20/10 và ba câu lọc.",
    plan: "Dựng ở đợt C, nạp tiêu chuẩn ở dạng dữ liệu.",
  },
];

export const DEFAULT_SCREEN: ScreenId = "ban-tin";

export function screenFromHash(hash: string): ScreenId {
  const id = hash.replace(/^#\/?/, "");
  return SCREENS.some((s) => s.id === id) ? (id as ScreenId) : DEFAULT_SCREEN;
}
