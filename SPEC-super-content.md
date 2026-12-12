# SPEC: Super Content, xưởng nội dung Champion

Nguồn: dự án Business (luồng "Nâng cấp Super Content thành xưởng nội dung"), ngày 11/12/2026, phiên bản 1. Trạng thái: **anh Quang Minh đã duyệt ngày 11/12/2026** (duyệt cả chín điểm đề xuất lúc 18:31 giờ Việt Nam).

Tài liệu nền trong dự án Business (đọc khi cần chi tiết, không bắt buộc): 02 Bản tổng thể nâng cấp, 03 Rà soát Super Content, 04 Phác giao diện. Sáu ảnh phác và tệp HTML phác nằm ở thư mục `docs/spec/phac/` của kho này.

## Mục tiêu và người dùng chính

Biến Super Content từ một công cụ quản lý ý tưởng thành xưởng nội dung cho kênh YouTube Champion: mỗi tuần tự tìm các video đang lan truyền trên các kênh hình mẫu nước ngoài, lọc theo định vị Champion, chấm theo luật số 1, rồi đưa chủ đề tốt nhất vào sản xuất, và để Claude (có bộ nhớ dự án và skill kịch bản) đọc, ghi trực tiếp vào kho ý tưởng.

Người dùng chính là một người: anh Quang Minh, chủ kênh Champion. Anh dùng một mình nhưng có đăng nhập, xem chủ yếu trên máy tính, dành một đến hai giờ mỗi tuần để nghiên cứu sâu một chủ đề.

## Vấn đề và bằng chứng từ nghiên cứu

- Bản hiện tại chỉ quét thủ công, nên anh không nhận được kết quả hằng tuần như mong muốn.
- Cách chấm hiện tại đo được tốc độ (hệ số vượt trội) nhưng chưa có mật độ và độ rộng theo chủ đề, chưa lọc theo định vị Champion, điểm "phù hợp" chỉ so chữ trùng.
- Giao diện viết bằng JavaScript thuần trong một tệp 1.323 dòng, màn hình Nghiên cứu nhồi cấu hình, lịch sử và kết quả vào một trang, chữ mang giọng kỹ thuật, chưa có màn hình trả lời câu "tuần này làm chủ đề gì".
- Phần lưu dữ liệu, đồng bộ hai thiết bị, đăng nhập tách tài khoản và quét có kiểm soát hạn mức đã qua 80 bài kiểm thử (chạy lại ngày 11/12/2026, đạt 80 trên 80) và một vòng kiểm tra chất lượng (`docs/quality-audit.md`).
- Máy chủ Render đang ở gói ngủ khi không dùng: lần gọi đầu ngày 11/12/2026 chờ quá 45 giây.
- Luật số 1 khi chọn nội dung video (anh chốt 11/12/2026): đo độ phủ sóng bằng tốc độ, mật độ, độ rộng trên video 12 tháng gần nhất, ghi khách mời hay nói một mình, đo video dài và ngắn riêng, nguồn mặc định là kênh nước ngoài; rồi đối chiếu thế mạnh kênh; rồi kết hợp (phủ sóng cao và đúng thế mạnh thì làm trước, cao mà ngoài định vị thì loại, đúng thế mạnh mà thấp thì đóng gói lại); sau 4 đến 8 video thì kiểm lại bằng số liệu của chính kênh.

## Quyết định đã chốt

| Quyết định | Lý do | Ngày |
| --- | --- | --- |
| Nâng cấp Super Content, không dựng ứng dụng mới | Anh đã có Super Content và muốn nâng cấp | 11/12/2026 |
| Giữ phần móng (lưu trên máy, đồng bộ Supabase, đăng nhập, quét có hạn mức, cách chấm vượt trội), làm lại toàn bộ giao diện, thay AI | Anh duyệt hướng ở bản rà soát 03 | 11/12/2026 |
| Chuyển AI từ OpenAI sang Claude | Anh yêu cầu, để cùng họ AI với Claude trong dự án | 11/12/2026 |
| Nâng cấp toàn bộ giao diện, coi bản cũ là bản thử | Anh yêu cầu | 11/12/2026 |
| Ba màn hình chính theo bản phác 04: Bản tin tuần (mở đầu), Radar video vượt trội, Kho ý tưởng năm cột | Anh duyệt phác trước khi bàn giao | 11/12/2026 |
| Có cả kiểu sáng "Phòng biên tập" và kiểu tối "Phòng điều khiển", kèm nút chuyển | Anh chọn trên thẻ quyết định | 11/12/2026 |
| Ưu tiên màn hình máy tính, điện thoại vẫn đọc được bản tin | Anh xem chủ yếu trên máy tính | 11/12/2026 |
| Dùng một mình nhưng có đăng nhập | Anh trả lời | 11/12/2026 |
| Nhận kết quả hằng tuần; đầu ra là chủ đề, đường dẫn bằng chứng, AI phân tích vì sao lan truyền | Anh trả lời | 11/12/2026 |
| Nền tảng: YouTube trước; Threads tiếng Việt để sau, nghiêng dùng Apify | Anh trả lời | 11/12/2026 |
| Danh sách kênh hình mẫu (lớn và nhỏ) anh sẽ gửi sau | Anh trả lời | 11/12/2026 |
| Không đụng dữ liệu, bảng, thông báo của Super Day | Quy ước có sẵn trong kho | 08/11/2026 |
| Giao diện mới viết bằng React và TypeScript, cùng nền với máy nhắc chữ trong `prompter-src/`; dùng lại phần lưu dữ liệu và đồng bộ hiện có (`src/storage.js`, `src/cloud.js`, `src/sync-merge.js`) cùng bài kiểm thử của chúng | Thống nhất một cách viết, giữ phần móng đã kiểm thử | 11/12/2026 |
| Giữ OpenAI riêng cho khâu chép lời từ giọng nói; mọi việc AI khác dùng Claude. Kiểm lại trên tài liệu Anthropic khi làm: nếu Claude đã nhận âm thanh thì báo anh | Theo nguồn thứ ba, API Claude chưa nhận âm thanh | 11/12/2026 |
| Claude Haiku 5.5 cho lọc hàng loạt và việc ngắn (tìm kiếm, sửa câu, tiêu đề); Claude Opus 5.5 cho phân tích vì sao lan truyền và hồ sơ nghiên cứu sâu | Cân chi phí và chất lượng | 11/12/2026 |
| Bỏ chế độ "Trải nghiệm, chỉ lưu trên thiết bị"; bỏ kho video lưu trong trình duyệt, thay bằng đường dẫn tới video | Anh dùng một mình; chế độ trải nghiệm làm tưởng mất dữ liệu; video trong trình duyệt dễ mất | 11/12/2026 |
| Lịch quét đêm: nâng Render lên gói trả phí thấp nhất (khoảng 7 USD mỗi tháng, kiểm giá thật trước khi nâng; việc nâng gói do anh bấm). GitHub Actions là phương án dự phòng | Máy chủ gói miễn phí ngủ, lần gọi đầu chờ quá 45 giây | 11/12/2026 |
| Bản tin tuần gửi email Chủ nhật 20:00 giờ Việt Nam qua Resend gói miễn phí, chỉ gửi đến email của anh | Nhận kết quả hằng tuần theo cách đơn giản nhất | 11/12/2026 |
| Tỷ lệ trụ cột mục tiêu 25/25/20/20/10 (Vững vàng, Vượt qua, Hành động, Trở thành, Tự tin), chỉnh được trong Tiêu chuẩn Champion | Đo nhanh 137 video vượt trội của 8 kênh nước ngoài ngày 11/12/2026 | 11/12/2026 |
| Giữ nguyên lệnh `/api/voice/calendar_event` trên máy chủ, không gỡ, không đổi | Có thể Super Day đang dùng chung máy chủ | 11/12/2026 |
| Hai màn hình chưa phác (Hồ sơ nghiên cứu sâu, Đo sau khi đăng): phác và trình anh duyệt trước khi làm | Giữ cổng duyệt của anh | 11/12/2026 |

## Hướng đã loại và vì sao

- Dựng ứng dụng mới "Radar Champion": loại, vì Super Content đã có khoảng 60% nền và phần móng đã kiểm thử.
- Dựng lại toàn bộ kể cả phần lưu dữ liệu: loại, vì thêm rủi ro mất dữ liệu mà không thêm giá trị.
- Để Super Content tự đọc bộ nhớ Claude: không làm được, bộ nhớ Claude không có cổng cho ứng dụng ngoài; làm theo chiều ngược lại (Claude gọi vào Super Content qua kết nối tùy chỉnh MCP).
- Tải lời thoại video người khác: không làm, vì YouTube chỉ cho người có quyền sửa video tải phụ đề.
- Mua công cụ vidIQ, 1of10: chưa mua, thử sau bốn tuần dùng bản nâng cấp.

## Câu chuyện người dùng theo ưu tiên

- **P1. Đăng nhập và thấy đúng dữ liệu của mình.** Ca nghiệm thu: Khi anh mở ứng dụng ở một trình duyệt mới chưa đăng nhập thì thấy màn hình đăng nhập, không thấy một kho trống giả; sau khi đăng nhập thì thấy đúng ý tưởng đã có trong tài khoản.
- **P1. Chuyển AI sang Claude mà không mất tính năng.** Ca nghiệm thu: Khi tìm video bằng mô tả, đánh giá đề xuất, sửa câu sau ghi âm, gợi ý tiêu đề thì đều chạy bằng Claude và cho kết quả tiếng Việt; khóa Claude chỉ nằm trên máy chủ.
- **P1. Nạp tiêu chuẩn Champion.** Ca nghiệm thu: Khi mở Tiêu chuẩn Champion thì đã có sẵn câu định vị chính thức, năm trụ cột (Vững vàng, Vượt qua, Hành động, Trở thành, Tự tin) và ba câu lọc; mỗi video được chấm có trụ cột và kết quả lọc (đạt, đóng gói lại, loại) kèm lý do.
- **P1. Chấm theo luật số 1.** Ca nghiệm thu: Khi xem một video trong Radar thì thấy hệ số vượt trội tính bằng lượt xem chia trung vị lượt xem 12 tháng của chính kênh, nhãn nói một mình hay có khách mời, nhãn dài hay ngắn; khi xem một chủ đề thì thấy tốc độ, mật độ (số video trên một triệu lượt xem trong 12 tháng) và độ rộng (số kênh, số ngôn ngữ).
- **P1. Giao diện mới ba màn hình chính, hai kiểu màu.** Ca nghiệm thu: Khi mở ứng dụng thì màn hình đầu là Bản tin tuần đúng bố cục ảnh phác 1A/1B; Radar đúng ảnh 2A/2B; Kho ý tưởng năm cột kéo thả đúng ảnh 3A/3B; nút chuyển sáng tối đổi toàn bộ màu và nhớ lựa chọn; ở cỡ 1440 × 900 không có chữ bị cắt, ở cỡ 390 × 844 vẫn đọc và bấm được bản tin.
- **P1. Giữ các tính năng cũ đáng giữ.** Ca nghiệm thu: Khi dùng năm công đoạn, ghi âm ý tưởng, máy nhắc chữ, quản lý kênh, bộ nhớ học hỏi thì vẫn hoạt động như trước (máy nhắc chữ được làm lại vỏ cho đồng bộ giao diện).
- **P2. Radar tự động mỗi đêm và bản tin tuần.** Ca nghiệm thu: Khi đến giờ quét đêm thì kênh hình mẫu được cập nhật và số liệu lượt xem được ghi lại mà anh không phải bấm; Chủ nhật 20:00 giờ Việt Nam anh nhận bản tin tuần (chủ đề, bằng chứng, lý do lan truyền).
- **P2. Kênh hình mẫu.** Ca nghiệm thu: Khi anh dán vài chục đường dẫn kênh thì nhập được, không đòi tối thiểu 100 kênh; mỗi kênh gắn nhãn lớn hay nhỏ.
- **P2. Hồ sơ nghiên cứu sâu.** Ca nghiệm thu: Khi mở hồ sơ một chủ đề thì thấy bảng bằng chứng, giải mã đóng gói (tiêu đề, ảnh bìa), khoảng 100 bình luận nhiều lượt thích gom thành nỗi đau và câu chuyện lặp lại có trích nguyên văn, góc Champion, ô ghi chú, nút chuyển sang viết kịch bản.
- **P2. Ma trận trụ cột.** Ca nghiệm thu: Khi mở Kho ý tưởng thì thanh trên cùng so tỷ lệ trụ cột của 20 video gần nhất với tỷ lệ mục tiêu.
- **P3. Cổng cho Claude (kết nối tùy chỉnh MCP).** Ca nghiệm thu: Khi anh nói với Claude "viết kịch bản cho ý tưởng số 12 trong Super Content" thì Claude đọc được hồ sơ ý tưởng và ghi kịch bản ngược vào, thẻ chuyển sang công đoạn Kịch bản và hiện nhãn "Claude đã soạn bản nháp".
- **P3. Đo sau khi đăng.** Làm khi kênh Champion đã ra 4 đến 8 video: lượt xem 7 ngày đầu, tỷ lệ lượt xem trên số người đăng ký, số bình luận kể chuyện thật.
- **P3. Threads tiếng Việt.** Làm khi anh quyết định; nhắc lại rủi ro điều khoản Meta trước khi dựng.

## Nội dung và dữ liệu cần có

- Câu định vị chính thức, chân dung khách hàng và ba câu lọc: lấy từ tệp "07 Định vị và chân dung khách hàng Champion, bản chính thức" của dự án Business; lưu trong cơ sở dữ liệu (Tiêu chuẩn Champion), không đặt trong mã vì kho đang công khai.
- Năm trụ cột và tỷ lệ mục tiêu: lấy từ tệp "02 Trụ cột nội dung" của luồng nội dung YouTube; tỷ lệ đã chốt 25/25/20/20/10.
- Danh sách kênh hình mẫu: anh gửi sau. Trong lúc chờ, dùng dữ liệu minh họa và ghi rõ là minh họa.
- Nguồn dữ liệu: YouTube Data API (10.000 đơn vị mỗi ngày; đọc bình luận 1 đơn vị mỗi lần gọi); không tải phụ đề video người khác.
- Hai bộ màu và chữ theo bản phác: kiểu sáng nền giấy ấm, tiêu đề chữ Newsreader; kiểu tối nền than, nhấn cam; chữ thân Be Vietnam Pro (đã có trong kho); năm màu trụ cột giữ nhất quán ở mọi màn hình.
- Khóa bí mật (Claude, YouTube, OpenAI cho chép lời, Resend) chỉ nằm trong cài đặt máy chủ, không bao giờ trong biến `VITE_*`.

## Ngoài phạm vi bản này

- Viết kịch bản bên trong Super Content (Claude trong dự án làm qua cổng kết nối).
- Đăng video tự động lên YouTube.
- Mở ứng dụng cho người khác dùng.
- Mọi thay đổi bảng, dữ liệu, thông báo của Super Day.
- Chạy câu lệnh SQL trên Supabase thật khi anh chưa duyệt từng tệp.

## Cần anh chốt

- Không còn điểm nào. Khi yêu cầu mới vênh với SPEC-super-content.md thì hỏi anh, không tự chọn.

## Lịch sử thay đổi

- 11/12/2026: bản đầu, gộp từ bản tổng thể 02, bản rà soát 03 và bản phác 04 của dự án Business.
- 11/12/2026: anh duyệt; chín điểm "Cần anh chốt" chuyển vào "Quyết định đã chốt".
- 12/12/2026: đổi tên tệp từ SPEC.md thành SPEC-super-content.md theo luật đặt tên của anh (tệp trùng tên chung phải kèm tên riêng). Nội dung giữ nguyên. Anh ghi rõ: bản này là bản tham khảo, dự án Super Content được đề xuất nâng cấp thành bản mới.
