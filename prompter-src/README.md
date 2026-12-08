# Mã gốc máy nhắc chữ (bản duy nhất)

Thư mục này là mã gốc của máy nhắc chữ đang chạy trong Super Content, dùng chung cho Surface (Chrome) và iPhone (Safari).
Trước 08/12/2026 mã này nằm ở nhánh `codex/super-content-embedded` của kho `super-prompter` (commit 599c53e). Nay gom về đây để chỉ còn một bản.

## Phần âm thanh và nhận giọng được khóa
Sáu tệp ghi âm và nhận giọng nói được khóa bằng mã băm trong `scripts/prompter-protected-sources.json`.
Lệnh dựng sẽ dừng ngay nếu một trong sáu tệp đó bị đổi, để không ai vô tình làm hỏng chất lượng âm thanh hay khả năng chữ chạy theo giọng nói.

## Dựng lại
```sh
cd prompter-src && pnpm install --frozen-lockfile && cd ..
node scripts/build-prompter-tracking.mjs
```
Lệnh dựng cập nhật `public/prompter/runtime.js`, worker ngữ nghĩa và `release.json`.
Đã kiểm 08/12/2026: dựng từ thư mục này cho ra `runtime.js` giống từng byte bản đang chạy (SHA-256 238f40c9…), revision `tracking-e42a665b338e2e8944ff`.
`scripts/build-embedded.mjs` là lệnh dựng toàn bộ gói nhúng ban đầu (whisper, sherpa, vosk); giữ lại để tham khảo, không cần chạy cho việc thường ngày.
