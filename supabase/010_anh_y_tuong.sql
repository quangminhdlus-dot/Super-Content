-- 010: Kho ảnh đính kèm ý tưởng (dán ảnh bằng Ctrl+V trong Super Content).
-- CẦN ANH DUYỆT TRƯỚC KHI CHẠY. Chạy trên dự án Doanh Nghiệp (xvzbmnzhffrothtxyflf).
-- Không đụng bảng nào của Super Content hay Super Day; chỉ thêm một bucket riêng
-- trong Supabase Storage và bốn luật quyền cho đúng bucket đó.
--
-- Việc tệp này làm:
--   1. Tạo bucket `idea-images` ở chế độ riêng tư (không ai xem được qua đường dẫn công khai),
--      mỗi ảnh tối đa 10 MB, chỉ nhận tệp ảnh.
--   2. Mỗi tài khoản chỉ đọc, thêm, sửa, xóa được ảnh trong thư mục mang mã tài khoản của mình
--      (đường dẫn `<user_id>/<video_id>/<tên ảnh>`).
--
-- Chạy lại lần hai không làm gì thêm. Lỗi ở đâu thì không đổi gì.

begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('idea-images', 'idea-images', false, 10485760,
        array['image/webp', 'image/jpeg', 'image/png', 'image/gif', 'image/svg+xml', 'image/avif', 'image/heic'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "idea_images_select_own" on storage.objects;
drop policy if exists "idea_images_insert_own" on storage.objects;
drop policy if exists "idea_images_update_own" on storage.objects;
drop policy if exists "idea_images_delete_own" on storage.objects;

create policy "idea_images_select_own" on storage.objects
  for select to authenticated
  using (bucket_id = 'idea-images' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "idea_images_insert_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'idea-images' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "idea_images_update_own" on storage.objects
  for update to authenticated
  using (bucket_id = 'idea-images' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'idea-images' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "idea_images_delete_own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'idea-images' and (storage.foldername(name))[1] = auth.uid()::text);

commit;
