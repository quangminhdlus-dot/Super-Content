-- 009: Bản phân tích "Phân tích video này" của tiện ích Chrome.
-- CẦN ANH DUYỆT TRƯỚC KHI CHẠY. Chỉ thêm ba cột vào bảng content_home_inbox (tệp 008) và một
-- hàm ghi mới, trong ngăn super_content. Không đụng bảng khác, không đụng Super Day.
--
-- Việc tệp này làm:
--   1. Cột brief: bản phân tích (nội dung chính, điểm tranh luận, gợi ý cho Champion).
--      Nằm cùng dòng video nên tự xóa sau 30 ngày như dòng đó (chính sách YouTube).
--   2. Cột brief_at: lúc phân tích.
--   3. Cột verdict: "save" khi anh bấm Lưu vào Kho ý tưởng, "skip" khi anh bấm Không đáng làm.
--      Lượt tuần bỏ qua video "skip".
--   4. Hàm record_video_brief (chỉ máy chủ gọi được): ghi bản phân tích, thêm dòng nếu video
--      chưa có trong hộp, không làm thay đổi số lần anh nhìn thấy video.
--
-- Chạy lại lần hai không làm gì thêm. Lỗi ở đâu thì không đổi gì.

begin;

alter table super_content.content_home_inbox
  add column if not exists brief jsonb,
  add column if not exists brief_at timestamptz,
  add column if not exists verdict text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'super_content.content_home_inbox'::regclass and conname = 'content_home_inbox_verdict'
  ) then
    alter table super_content.content_home_inbox
      add constraint content_home_inbox_verdict check (verdict is null or verdict in ('save', 'skip'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'super_content.content_home_inbox'::regclass and conname = 'content_home_inbox_brief_size'
  ) then
    alter table super_content.content_home_inbox
      add constraint content_home_inbox_brief_size check (brief is null or pg_column_size(brief) <= 65536);
  end if;
end $$;

create or replace function super_content.record_video_brief(
  p_user_id uuid, p_youtube_id text, p_title text, p_channel text, p_brief jsonb
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_youtube_id !~ '^[A-Za-z0-9_-]{11}$' or jsonb_typeof(p_brief) <> 'object' then
    raise exception 'Invalid brief';
  end if;
  insert into super_content.content_home_inbox as cur
    (user_id, youtube_id, title, channel, surfaces, seen_count, seen_days, brief, brief_at)
  values (
    p_user_id, p_youtube_id, left(coalesce(p_title, ''), 300), left(coalesce(p_channel, ''), 200),
    array['analyze'], 0, 0, p_brief, now()
  )
  on conflict (user_id, youtube_id) do update set
    title = case when excluded.title <> '' then excluded.title else cur.title end,
    channel = case when excluded.channel <> '' then excluded.channel else cur.channel end,
    surfaces = (select coalesce(array_agg(distinct s), '{}') from unnest(cur.surfaces || array['analyze']) s),
    brief = excluded.brief,
    brief_at = now(),
    last_seen = now();
end $$;

revoke all on function super_content.record_video_brief(uuid, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function super_content.record_video_brief(uuid, text, text, text, jsonb) to service_role;

commit;
