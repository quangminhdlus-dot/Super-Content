// Diễn tập lượt tuần: chạy trọn lượt nghiên cứu tuần trên máy, không gọi YouTube, AI hay
// Supabase thật. Dùng trước khi gộp mọi thay đổi đụng tới lượt tuần:
//   npm run rehearse                      (quy mô thật, hai lượt trong một ngày, OpenAI)
//   npm run rehearse -- --provider claude --followed 66 --unknown 1600
import {
  createStage,
  runWeekly,
  passTime,
  formatReport,
  REAL_SIZE,
} from "../tests/helpers/weekly-rehearsal.js";

const args = process.argv.slice(2),
  option = (name, fallback) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? args[i + 1] : fallback;
  },
  provider = option("provider", "openai"),
  followed = Number(option("followed", REAL_SIZE.followed)),
  unknown = Number(option("unknown", REAL_SIZE.unknown));
// Server logs are noise here; the report is what matters.
console.info = () => {};
console.warn = () => {};
const stage = await createStage({ followed, unknown });
const first = await runWeekly(stage, { provider });
console.log(
  formatReport(
    `Lượt 1: tuần bình thường (${followed} kênh theo dõi, ${provider})`,
    first,
  ),
);
let second = null;
if (first.completed) {
  await passTime(stage, 1);
  // YouTube cho khoảng 100 lần tìm mỗi ngày; giả sử chỉ còn 20 lần cho lượt này.
  second = await runWeekly(stage, { provider, searchQuota: 20 });
  console.log(
    "\n" +
      formatReport(
        "Lượt 2: chạy lại sau 1 giờ, lượt tìm kiếm trong ngày sắp hết",
        second,
      ),
  );
}
const bad = [first, second].filter(
  (r) => r && (!r.completed || r.followedMissing),
);
if (bad.length) {
  console.log("\nKẾT LUẬN: CHƯA ĐẠT. Đừng gộp, đừng chạy lượt tuần thật.");
  process.exitCode = 1;
} else
  console.log("\nKẾT LUẬN: chạy xong cả hai lượt, không bỏ sót kênh theo dõi.");
