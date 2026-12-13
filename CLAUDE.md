# Super Content

Đọc SPEC-super-content.md trước mọi việc. Khi yêu cầu mới vênh với SPEC-super-content.md thì hỏi anh, không tự chọn.

- Ảnh phác giao diện đã duyệt: `docs/spec/phac/` (kiểu A sáng, kiểu B tối, có nút chuyển).
- Không sửa bảng, dữ liệu hay thông báo của Super Day. Không chạy SQL trên Supabase thật khi anh chưa duyệt từng tệp.
- Khóa bí mật chỉ nằm trong cài đặt máy chủ Render, không bao giờ trong biến `VITE_*`.
- Kiểm thử: `npm test`, `npm run build`, `npm run test:e2e`, `npm run test:sync`.
- Lượt nghiên cứu tuần (`server/jobs.js`, `server/youtube.js`, `server/personal-*.js`, `server/weekly*.js`, tệp SQL): trước khi xin anh gộp, chạy `npm run rehearse` (diễn tập trọn lượt tuần ở quy mô thật, khoảng 10 giây) và dán bảng kết quả vào PR. Khi lượt tuần thật gặp lỗi: trước tiên thêm tình huống đó vào diễn tập cho tới khi diễn tập báo đúng lỗi, rồi mới sửa. Chi tiết: `docs/dien-tap-luot-tuan.md`.
