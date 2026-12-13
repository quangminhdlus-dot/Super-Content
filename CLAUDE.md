# Super Content

Đọc SPEC-super-content.md trước mọi việc. Khi yêu cầu mới vênh với SPEC-super-content.md thì hỏi anh, không tự chọn.

- Ảnh phác giao diện đã duyệt: `docs/spec/phac/` (kiểu A sáng, kiểu B tối, có nút chuyển).
- Không sửa bảng, dữ liệu hay thông báo của Super Day. Không chạy SQL trên Supabase thật khi anh chưa duyệt từng tệp.
- Khóa bí mật chỉ nằm trong cài đặt máy chủ Render và trong secret của kho GitHub (cho lượt tuần chạy trên GitHub Actions, anh chốt 13/12/2026), không bao giờ trong biến `VITE_*` hay trong mã. Workflow có dùng secret chỉ chạy theo lịch hoặc khi chủ kho bấm, không chạy theo pull request.
- Kiểm thử: `npm test`, `npm run build`, `npm run test:e2e`, `npm run test:sync`.
- Lượt nghiên cứu tuần (`server/jobs.js`, `server/youtube.js`, `server/personal-*.js`, `server/weekly*.js`, tệp SQL): trước khi xin anh gộp, chạy `npm run rehearse` (diễn tập trọn lượt tuần ở quy mô thật, khoảng 10 giây) và dán bảng kết quả vào PR. Khi lượt tuần thật gặp lỗi: trước tiên thêm tình huống đó vào diễn tập cho tới khi diễn tập báo đúng lỗi, rồi mới sửa. Chi tiết: `docs/dien-tap-luot-tuan.md`.
- Lượt tuần thật chạy trên GitHub Actions (`.github/workflows/weekly-research.yml`, `scripts/weekly-run.mjs`). Chạy lại: gọi `workflow_dispatch` của workflow đó; đọc nhật ký bằng `gh api repos/quangminhdlus-dot/Super-Content/actions/jobs/<id>/logs`.
