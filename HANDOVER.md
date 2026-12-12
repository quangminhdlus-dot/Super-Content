# Bàn giao Super Content

## 12/12/2026: Đợt A PR 1, khung giao diện mới React + TypeScript (nhánh `giao-dien-moi-khung`)

**Đã làm**
- Giao diện mới nằm ở đường dẫn `moi/` (tệp `moi/index.html`, mã trong `ui/`), chạy song song với giao diện cũ ở trang chính. Giao diện cũ không bị sửa dòng nào, nên mọi tính năng cũ vẫn dùng như trước trong lúc chờ giao diện mới đủ tính năng.
- Đăng nhập bắt buộc: chưa đăng nhập chỉ thấy màn hình đăng nhập, không còn chế độ "Trải nghiệm, chỉ lưu trên thiết bị" ở giao diện mới. Dùng chung `src/cloud.js` với giao diện cũ.
- Nút chuyển kiểu sáng "Phòng biên tập" và kiểu tối "Phòng điều khiển", nhớ lựa chọn trong trình duyệt (khóa `super-content:theme`); lần đầu theo cài đặt sáng tối của máy. Bộ màu lấy đúng từ `docs/spec/phac/phac-giao-dien.html`, chữ tiêu đề Newsreader ở kiểu sáng.
- Thanh bên đủ tám mục theo bản phác (Mỗi tuần, Sản xuất, Thiết lập); mỗi màn hình hiện thẻ "Đang xây" ghi rõ đợt sẽ dựng và nút mở tính năng tương ứng ở giao diện cũ. Trên điện thoại, thanh bên thu thành nút "Mục lục".
- Sửa `scripts/build-sw.js`: trước đây mọi trang mở bằng đường dẫn đều được lưu đè vào `index.html` khi ngoại tuyến; nay mỗi trang lưu theo đúng đường dẫn của nó, để `moi/` không đè lên trang chính.
- Thêm React 19, TypeScript, `@vitejs/plugin-react` (chỉ áp cho thư mục `ui/`), phông Newsreader. `npm run build` chạy thêm kiểm tra kiểu TypeScript; có lệnh riêng `npm run typecheck`.
- Kiểm thử mới `tests/cloud/giao-dien-moi.spec.js` (4 ca: chưa đăng nhập, sai mật khẩu, đăng nhập và chuyển sáng tối có nhớ sau khi tải lại, điện thoại 390 × 844 không tràn ngang). Đặt biến `SCREENSHOT_DIR` để chụp ảnh bằng chứng.
- Kết quả: `npm test` 80/80, `npm run build` đạt, `npm run test:sync` 25/25, `npm run test:e2e` 83 đạt, 2 hỏng sẵn từ trước (xem dưới), 13 bỏ qua.

**Còn lại**
- PR 2 của Đợt A: dựng ba màn hình Bản tin tuần, Radar video vượt trội, Kho ý tưởng năm cột kéo thả theo ảnh 1A/1B, 2A/2B, 3A/3B, dùng dữ liệu thật đang có và ghi rõ chỗ nào là dữ liệu minh họa.
- Khi giao diện mới đủ tính năng cũ đáng giữ (năm công đoạn, ghi âm ý tưởng, máy nhắc chữ, quản lý kênh, bộ nhớ học hỏi): chuyển giao diện mới lên trang chính, bỏ giao diện cũ.
- Đợt B (luật số 1 phần con số), Đợt C (Tiêu chuẩn Champion dạng dữ liệu), rồi gộp PR #24 khi có khóa Claude.

**Lỗi đã gặp**
- `tests/browser/prompter.spec.js` "saves a recoverable recording" hỏng sẵn ở nhánh chính (tên tệp tải xuống trong Chrome của môi trường thử), không liên quan việc này.
- Môi trường thử của em không có `/usr/bin/chromium`; chạy Playwright với `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/google-chrome`.
- Tệp này cũng có ở nhánh PR #24; khi gộp cả hai thì giữ cả hai mục.
