# Tiện ích Chrome "Super Content: phân tích video YouTube"

**Việc chính:** đang xem một video, anh bấm ngôi sao vàng trên thanh công cụ để mở bảng bên, rồi bấm **Phân tích video này**. Khoảng 15 đến 40 giây sau, bảng hiện nội dung chính (bấm mốc giờ để tua tới đoạn đó), những điểm khán giả tranh luận nhiều nhất, và gợi ý cho Champion. Bấm **Lưu vào Kho ý tưởng** để đưa thành ý tưởng, hoặc **Không đáng làm** để lượt nghiên cứu tuần bỏ qua video. Tiện ích đọc bản chép lời trên chính trang anh đang xem (mở khung "Bản chép lời" rồi đóng lại), máy chủ lấy khoảng 200 bình luận qua YouTube API chính thức. Bản phân tích tự xóa sau 30 ngày.

**Việc ngầm:** anh tự lướt YouTube như bình thường. Tiện ích ghi lại những video đã thật sự hiện trên màn hình (trang chủ, cột Tiếp theo, Shorts, trang tìm kiếm) rồi gửi về Super Content. Lượt nghiên cứu tuần sẽ tự đo mức vượt trội của từng video so với chính kênh của nó, nên tiện ích không cần đọc số của vidIQ.

## Cài cho một hồ sơ Chrome (mỗi tài khoản YouTube làm một lần)

1. Mở trang `chrome://extensions` (dán vào thanh địa chỉ rồi bấm Enter).
2. Bật công tắc **Chế độ dành cho nhà phát triển** (Developer mode) ở góc trên bên phải. Ba nút mới hiện ra ở hàng trên.
3. Bấm **Tải tiện ích đã giải nén** (Load unpacked), chọn thư mục `extension` này. Thẻ "Super Content – Phân tích video YouTube" hiện ra, biểu tượng ngôi sao vàng có dấu "?" vì chưa có mã kết nối.
4. Ghim tiện ích: bấm biểu tượng mảnh ghép trên thanh công cụ, bấm cái ghim cạnh "Super Content".
5. Mở Super Content (https://quangminhdlus-dot.github.io/Super-Content/), bấm biểu tượng bánh răng **Cài đặt** ở góc trên bên phải, kéo xuống mục **Tiện ích Chrome thu video YouTube**, bấm **Tạo mã kết nối** rồi **Sao chép mã**.
6. Bấm biểu tượng ngôi sao của tiện ích. Bảng bên mở ra. Dán mã vào ô **Mã kết nối**, bấm **Lưu mã kết nối**. Dòng trạng thái báo "Đã lưu mã và kết nối thành công." Gõ tên vào ô **Tên tài khoản này** (ví dụ "Kênh chính"), bấm **Lưu tên**.

## Nhiều tài khoản

Mỗi tài khoản YouTube nên nằm trong một hồ sơ Chrome riêng. Cài tiện ích ở từng hồ sơ, dán cùng một mã kết nối, chỉ đổi ô "Tên tài khoản này". Video được nhiều tài khoản cùng thấy sẽ được cộng điểm trong lượt tuần.

## Dùng hằng ngày

- Lướt bình thường. Con số trên biểu tượng là số video thu được hôm nay.
- Bấm ☆ trên thẻ video (hoặc Alt+Shift+S khi đang xem) để lưu video với nhãn **Anh chọn**. Video này chắc chắn được chấm trong lượt tuần.
- Biểu tượng chuyển dấu "!" đỏ khi YouTube đổi giao diện làm tiện ích đọc không được, hoặc gửi lỗi quá 10 phút. Mở bảng bên để xem lý do.

## Cập nhật

Khi có bản mới, chép đè thư mục `extension`, rồi ở `chrome://extensions` bấm nút tải lại (mũi tên vòng) trên thẻ tiện ích. Sau đó tải lại (F5) các thẻ YouTube đang mở.

Phần thu ngầm thu gọn thành một dòng ở cuối bảng bên. Bấm vào dòng đó để mở số liệu, nơi thu, mã kết nối và tên tài khoản.
