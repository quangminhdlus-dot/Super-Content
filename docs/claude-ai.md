# AI trong Super Content: Claude và OpenAI

Từ ngày 11/12/2026 (P1 bước 1 của SPEC.md), mọi việc AI bằng chữ của Super Content chạy bằng Claude. OpenAI chỉ còn giữ cho chép lời từ giọng nói, vì Claude chưa nhận âm thanh, và cho ba lệnh cũ mà Super Day từng dùng.

| Việc | Tệp | Mẫu AI | Mức suy nghĩ |
| --- | --- | --- | --- |
| Góc khai thác ba video vượt trội đứng đầu mỗi lượt quét | `server/ai.js` | Claude Opus 5.5 (`claude-opus-5-5`) | medium, ba video chạy song song |
| Đánh giá video theo tiêu chuẩn cá nhân | `server/personal-ai.js` | Claude Haiku 5.5 (`claude-haiku-5-5`) | low |
| Lập kế hoạch tìm kiếm và đánh giá kết quả tìm | `server/search-ai.js` | Claude Haiku 5.5 | low |
| Sửa câu sau ghi âm (`/api/voice/polish`) | `server/voice.js` | Claude Haiku 5.5 | low |
| Gợi ý ba tiêu đề và cụm tìm kiếm tiếng Anh (`/api/voice/title`) | `server/voice.js` | Claude Haiku 5.5 | low |
| Chép lời (`/api/voice/transcribe`) | `server/voice.js` | OpenAI `gpt-transcribe` | không đổi |
| Lịch (`/api/voice/calendar_event`) | `server/voice.js` | OpenAI | giữ nguyên theo SPEC, chỉ gỡ khi anh đồng ý |
| Tiêu đề ý tưởng và tách giai đoạn (`/api/voice/title` với `purpose` = `idea` hoặc `roadmap`) | `server/voice.js` | OpenAI | chỉ Super Day dùng; Super Day đã chuyển sang máy chủ riêng ngày 11/12/2026, sẽ gỡ khi anh xác nhận Super Day chạy ổn |

Mọi lệnh gọi Claude đi qua `server/claude.js`: dùng thư viện chính thức `@anthropic-ai/sdk`, đầu ra có cấu trúc (`output_config.format`) để luôn trả đúng khuôn JSON, không tự gọi lại khi lỗi (tránh tính tiền hai lần), không chuyển nội dung lỗi của nhà cung cấp ra ngoài. Câu trả lời bị từ chối hoặc bị cắt giữa chừng được báo lỗi, không đoán.

## Biến trên Render (máy chủ Super Content)

| Biến | Bắt buộc | Ý nghĩa |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | Có | Khóa Claude, tạo ở trang console của Anthropic; không bao giờ đặt trong biến `VITE_*` |
| `CLAUDE_FAST_MODEL` | Không | Ghi đè mẫu nhanh, mặc định `claude-haiku-5-5` |
| `CLAUDE_DEEP_MODEL` | Không | Ghi đè mẫu sâu, mặc định `claude-opus-5-5` |
| `OPENAI_API_KEY` | Có | Vẫn cần cho chép lời |
| `OPENAI_MODEL` | Không | Không còn dùng, có thể xóa |

`/health` trả thêm `claude.configured` để biết máy chủ đã có khóa Claude hay chưa; con số này không chứng minh khóa còn hạn mức.

## Chi phí ước tính

Theo bảng giá Anthropic (bản tài liệu cập nhật 03/11/2026): Haiku 5.5 tính 0,10 USD mỗi triệu token đầu vào và 0,50 USD đầu ra; Opus 5.5 tính 4 USD và 20 USD. Góc khai thác ba video bằng Opus ước khoảng 0,05 USD mỗi lượt quét. Đây là ước tính, chưa đo thật.

## Kiểm thử

Các bài kiểm thử giả lập Claude bằng `tests/claude-mock.js`. `tests/cloud/claude-server.spec.js` cho trình duyệt đi qua mã máy chủ thật tới Claude giả lập.
