-- 006: Chép tài khoản đăng nhập và dữ liệu cốt lõi của Super Content
--      từ dự án Cá Nhân (gpevojdpnpfqamcwbtse) sang dự án Doanh Nghiệp (xvzbmnzhffrothtxyflf).
--
-- Chạy trên dự án Doanh Nghiệp, sau 001 đến 005. Chỉ GHI vào dự án Doanh Nghiệp.
-- Dự án Cá Nhân chỉ được ĐỌC để lấy dữ liệu, không bị sửa gì.
--
-- Tệp này là KHUÔN, không chứa dữ liệu thật (kho mã công khai). Lúc chạy, năm chỗ
-- __JSON_...__ được thay bằng dữ liệu đọc trực tiếp từ dự án Cá Nhân.
--
-- Chép những gì:
--   auth.users       1 dòng  (giữ nguyên id, email, mật khẩu đã mã hóa) -> anh đăng nhập bằng mật khẩu cũ
--   auth.identities  2 dòng
--   content_videos              19 ý tưởng
--   content_research_channels    1 kênh theo dõi
--   content_research_settings    1 dòng cài đặt Radar
-- Không chép (vẫn giữ nguyên ở dự án Cá Nhân cho đến khi anh duyệt xóa, và được sao lưu
-- ra tệp trước khi xóa): 200 video đã quét, 200 ảnh chụp số liệu, 144 lượt chấm điểm,
-- 2 lượt quét. Radar quét lại một lần là có dữ liệu mới.
--
-- Cột được chọn tự động: chỉ những cột có ở cả hai bên và không phải cột tự sinh,
-- nên phiên bản Supabase hai dự án lệch nhau một chút vẫn chạy đúng.
-- Chạy lại lần hai không nhân đôi (on conflict do nothing). Lỗi ở đâu thì không đổi gì.

begin;

create temp table _nguon (thu_tu int, bang text, dong jsonb) on commit drop;
insert into _nguon values
  (1, 'auth.users',                              '__JSON_USERS__'::jsonb),
  (2, 'auth.identities',                         '__JSON_IDENTITIES__'::jsonb),
  (3, 'super_content.content_videos',            '__JSON_CONTENT_VIDEOS__'::jsonb),
  (4, 'super_content.content_research_channels', '__JSON_CHANNELS__'::jsonb),
  (5, 'super_content.content_research_settings', '__JSON_SETTINGS__'::jsonb);

do $$
declare
  r record;
  cot text;
  so_dong int;
  da_co int;
begin
  for r in select * from _nguon order by thu_tu loop
    select string_agg(format('%I', a.attname), ',' order by a.attnum)
    into cot
    from pg_attribute a
    where a.attrelid = r.bang::regclass
      and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
      and exists (select 1 from jsonb_array_elements(r.dong) e where e ? a.attname);

    execute format(
      'insert into %s (%s) select %s from jsonb_populate_recordset(null::%s, $1) on conflict do nothing',
      r.bang, cot, cot, r.bang
    ) using r.dong;

    so_dong := jsonb_array_length(r.dong);
    execute format('select count(*) from %s', r.bang) into da_co;
    if da_co < so_dong then
      raise exception 'Bảng % mới có % dòng, cần ít nhất %', r.bang, da_co, so_dong;
    end if;
  end loop;
end
$$;

commit;
