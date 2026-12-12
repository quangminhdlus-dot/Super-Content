# Bàn giao Super Content

## 11/12/2026: P1 bước 1, chuyển AI sang Claude (nhánh `claude-ai-buoc-1`)

**Đã làm**
- Thêm `server/claude.js`, lớp gọi Claude dùng chung (thư viện `@anthropic-ai/sdk`, đầu ra có cấu trúc, không tự gọi lại).
- Góc khai thác ba video vượt trội: Claude Opus 5.5, mức suy nghĩ medium, ba video chạy song song.
- Đánh giá theo tiêu chuẩn, lập kế hoạch tìm kiếm, đánh giá kết quả tìm, sửa câu, gợi ý tiêu đề: Claude Haiku 5.5, mức low.
- Giữ OpenAI cho chép lời, lệnh lịch `/api/voice/calendar_event`, và hai lệnh chỉ Super Day dùng (tiêu đề ý tưởng, tách giai đoạn).
- Biến mới trên Render: `ANTHROPIC_API_KEY`. `/health` báo thêm `claude.configured`. Chi tiết: `docs/claude-ai.md`.
- Kiểm thử: `npm test` 82/82, `npm run build` đạt, `npm run test:sync` 22/22 (thêm `tests/cloud/claude-server.spec.js` đi qua mã máy chủ thật), `npm run test:e2e` 83 đạt, 2 hỏng sẵn từ trước (xem dưới), 13 bỏ qua.

**Còn lại**
- Anh tạo khóa Claude và thêm `ANTHROPIC_API_KEY` trên Render, rồi thử thật một lượt quét, một lần gợi ý tiêu đề và một lần sửa câu.
- Khi anh xác nhận Super Day chạy ổn trên máy chủ riêng: gỡ `suggestIdeaTitle`, `extractRoadmap` khỏi `server/voice.js`. Lệnh lịch chỉ gỡ khi anh đồng ý.
- Có thể xóa biến `OPENAI_MODEL` trên Render vì không còn dùng.
- P1 bước 2: nạp Tiêu chuẩn Champion, chấm theo luật số 1, cho góc khai thác đọc thêm ảnh bìa và bình luận (báo cáo khảo sát ngày 11/12/2026).

**Lỗi đã gặp**
- `tests/browser/prompter.spec.js` "saves a recoverable recording" hỏng ở cả nhánh chính trước khi sửa (tên tệp tải xuống trong Chrome của môi trường thử), không liên quan việc đổi AI.
- Khóa `task` của lời gọi lập kế hoạch tìm kiếm trùng tên với khóa em định thêm; đã đổi sang `request_type`.
- `server/index.js` dùng xuống dòng kiểu Windows (CRLF); khi sửa phải giữ nguyên.
