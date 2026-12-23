# Diễn tập lượt tuần

Diễn tập lượt tuần là cách chạy thử trọn một lượt nghiên cứu tuần ngay trên máy, từ bước đầu đến bước cuối, trước khi gộp mã và chạy thật. Diễn tập không gọi YouTube, không gọi AI và không đụng Supabase thật, nên không tốn hạn mức và không cần anh duyệt.

## Vì sao cần

Ngày 13/12/2026, sau khi gộp PR 32, lượt tuần thật lộ lần lượt năm lỗi và cần năm PR sửa nối nhau (33 đến 37), mỗi PR một vòng duyệt, gộp, chờ máy chủ, chạy lại. Cả năm lỗi có chung một gốc: kiểm thử cũ chỉ thử từng bước riêng lẻ với vài video giả, còn lượt tuần thật là khoảng 70 bước nối nhau trên 44 kênh, hơn 1.000 kênh lạ và hàng nghìn video. Nơi duy nhất nhìn thấy cả lượt ở quy mô thật là máy chủ thật, nên mỗi lần chạy thật chỉ lộ ra đúng một lỗi kế tiếp.

## Diễn tập gồm những gì

- Cơ sở dữ liệu thật thu nhỏ (PGlite) nạp đúng các tệp SQL trong `supabase/`, nên các hàm lưu, giới hạn lô và luật của cơ sở dữ liệu đều tham gia.
- YouTube giả lập ở quy mô thật (`tests/helpers/youtube-world.js`): 44 kênh theo dõi, 48 lần tìm kiếm, khoảng 1.100 kênh lạ, có sẵn những cái bẫy đã gặp như chữ bị cắt giữa emoji, hết lượt tìm kiếm trong ngày, video rác có lượt xem rất cao, video không phải tiếng Anh.
- AI giả lập cho cả OpenAI và Claude, trả lời đúng định dạng thật và đếm số lần gọi.
- Mã máy chủ thật, không sửa gì: `startResearchJob` và `stepResearchJob` chạy đúng như trên Render.

## Cách chạy

```
npm run rehearse
npm run rehearse -- --provider claude --followed 66 --unknown 1600
npm test
```

Lệnh `npm run rehearse` chạy hai lượt tuần trong cùng một ngày và in bảng kết quả bằng tiếng Việt. Lệnh `npm test` chạy bốn tình huống diễn tập cùng các kiểm thử khác; trên GitHub, bảng kết quả hiện ở trang tóm tắt của lượt kiểm thử.

## Những điều một lượt tuần khỏe phải giữ

1. Chạy xong, không bước nào dừng (PR 33, 35).
2. Số lần gọi máy chủ có trần, không có bước nào lặp vô hạn (PR 36).
3. Dùng không quá 1.250 đơn vị YouTube API và không quá 60 lần tìm kiếm.
4. Không còn bước đọc video cũ của kênh lạ (bỏ từ 13/12/2026, sau PR 34 và 36). Kênh lạ từ tìm kiếm và từ trang chủ YouTube (tiện ích Chrome) được chấm bằng lượt xem so với số người đăng ký, đọc cùng lúc với video.
5. Mọi video 30 ngày của kênh theo dõi đều được chấm (PR 34 và trần 10.000 dòng sau đó).
6. Trang có đủ 12 video dài, Shorts tách riêng, có video của kênh theo dõi.
7. Rác từ tìm kiếm không lên trang và không vào Kênh gợi ý, với cả OpenAI lẫn Claude (PR 37).
8. AI gọi không quá khoảng 50 lần mỗi lượt (đọc thêm khi AI đọc kỹ loại nhiều); AI chậm hoặc thiếu khóa thì lượt tuần vẫn kết thúc kèm cảnh báo.
9. Video từ tiện ích Chrome (`content_home_inbox`) vào vòng chấm; video anh bấm sao được AI chấm ở vòng riêng, tối đa 5 video, không chiếm chỗ 12 video dài.
10. Lượt tuần tự báo số liệu của nó (`weekly_report`), không cắt bớt dữ liệu trong im lặng.
11. Khi máy chủ đọc kho chậm như Render thật, AI vẫn có đủ thời gian của nó: phần chấm theo quy tắc và phần AI là hai bước riêng (lượt thật 13/12/2026 trên bản 04b1ce8: 0 lần gọi AI vì phần đọc 18.168 dòng đã dùng hết thời gian của bước). Diễn tập mô phỏng độ chậm bằng `latency` trong `runWeekly`.

## Quy trình từ nay

1. Mọi thay đổi đụng tới lượt tuần: chạy `npm run rehearse`, dán bảng kết quả vào PR, rồi mới xin anh gộp.
2. Khi lượt tuần thật vẫn gặp lỗi: thêm tình huống đó vào diễn tập cho tới khi diễn tập báo đúng lỗi, sau đó mới sửa. Nhờ vậy mỗi lỗi chỉ xảy ra một lần.
3. Định kỳ đối chiếu quy mô diễn tập với số thật bằng câu lệnh chỉ đọc bên dưới, rồi cập nhật `REAL_SIZE` trong `tests/helpers/weekly-rehearsal.js` nếu số thật đã lớn hơn.

```sql
select
  (select count(*) from super_content.content_research_channels where enabled and duplicate_of is null) as kenh_theo_doi,
  count(*) as dong_trong_kho,
  count(*) filter (where collected_at > now() - interval '26 hours') as dong_moi_26_gio,
  count(distinct data->>'channel_id') filter (where sources::text like '%Khám phá:%') as kenh_tu_tim_kiem
from super_content.content_research_videos;
```

## Đọc báo cáo của một lượt tuần thật

Mỗi lượt tuần ghi một dòng `weekly_report` vào nhật ký máy chủ và gắn cùng số liệu đó vào các video được đề xuất. Câu lệnh chỉ đọc:

```sql
select analysis->'weekly_report' from super_content.content_research_videos
where analysis ? 'weekly_report' order by (analysis->>'weekly_at') desc limit 1;
```

## Lượt tuần thật chạy ở đâu

Từ 13/12/2026, lượt tuần thật chạy trên GitHub Actions (workflow "Nghiên cứu tuần"), nói chuyện thẳng với Supabase. Lý do: trên máy chủ Render, mỗi lần gọi chỉ có khoảng một phút, máy chủ rất nhỏ, và nhật ký không đọc được từ phiên làm việc của Claude, nên mỗi lỗi phải đi qua anh. Trên GitHub Actions không có giới hạn một phút, và Claude tự bấm chạy, tự đọc nhật ký được.

- Lịch: Chủ nhật 18:00 giờ Việt Nam. Chạy tay: tab Actions, workflow "Nghiên cứu tuần", nút "Run workflow".
- Secret cần có trong kho: `SUPABASE_SERVICE_ROLE_KEY`, `YOUTUBE_API_KEY`, `OPENAI_API_KEY` (thêm `ANTHROPIC_API_KEY` khi chuyển sang Claude).
- Cuối mỗi lượt, nhật ký in `weekly_report` và cảnh báo; thấy "AI chưa chạy trọn" là có việc cần xem.
- Nút "Chạy lượt tuần ngay" trên trang vẫn chạy qua Render như cũ.

## Giới hạn của diễn tập

Diễn tập không đo được tốc độ thật của YouTube và AI, cũng không thay được việc nhìn trang thật. Vì vậy sau khi gộp vẫn cần một lượt chạy thật để xác nhận, nhưng lượt đó là để xác nhận, không còn là nơi đi tìm lỗi.
