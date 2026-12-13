-- 008: Hộp nhận video từ tiện ích Chrome "Super Content – Thu video YouTube".
-- CẦN ANH DUYỆT TRƯỚC KHI CHẠY. Chỉ thêm đối tượng mới trong ngăn super_content,
-- không sửa bảng hay hàm nào đang có, không đụng Super Day.
--
-- Việc tệp này làm:
--   1. Bảng content_home_inbox: mỗi video tiện ích nhìn thấy trên YouTube là một dòng
--      (mã video, tiêu đề, kênh, nơi thấy, tài khoản YouTube nào thấy, số lần thấy, số ngày
--      thấy, anh có bấm sao không). Tiện ích cài được ở nhiều hồ sơ Chrome, mỗi hồ sơ một
--      tài khoản YouTube, tất cả gửi về cùng một tài khoản Super Content.
--   2. Bảng content_home_subscriptions: danh sách kênh anh đã đăng ký, tiện ích đọc khi anh
--      mở trang "Kênh đăng ký" của YouTube.
--   3. Hai hàm ghi (chỉ máy chủ gọi được): cộng dồn số lần thấy một cách an toàn và tự xóa
--      dòng cũ hơn 30 ngày.
--
-- Chạy lại lần hai không làm gì thêm. Lỗi ở đâu thì không đổi gì.

begin;

create table if not exists super_content.content_home_inbox (
  user_id uuid not null references auth.users(id) on delete cascade,
  youtube_id text not null check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  title text not null default '' check (length(title) <= 300),
  channel text not null default '' check (length(channel) <= 200),
  surfaces text[] not null default '{}',
  accounts text[] not null default '{}',
  seen_count integer not null default 1 check (seen_count >= 0),
  seen_days integer not null default 1 check (seen_days >= 0),
  starred boolean not null default false,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  primary key (user_id, youtube_id)
);
create index if not exists content_home_inbox_recent
  on super_content.content_home_inbox (user_id, last_seen desc);

create table if not exists super_content.content_home_subscriptions (
  user_id uuid not null references auth.users(id) on delete cascade,
  url text not null check (url ~ '^https://www\.youtube\.com/' and length(url) <= 300),
  title text not null default '' check (length(title) <= 200),
  seen_at timestamptz not null default now(),
  primary key (user_id, url)
);

do $$
declare t text;
begin
  foreach t in array array['content_home_inbox', 'content_home_subscriptions'] loop
    execute format('alter table super_content.%I enable row level security', t);
    if not exists (
      select 1 from pg_policies
      where schemaname = 'super_content' and tablename = t and policyname = 'owner_read'
    ) then
      execute format(
        'create policy owner_read on super_content.%I for select to authenticated using (user_id = (select auth.uid()))',
        t
      );
    end if;
    execute format('revoke all on super_content.%I from anon, authenticated', t);
    execute format('grant select on super_content.%I to authenticated', t);
    execute format('grant all on super_content.%I to service_role', t);
  end loop;
end $$;

-- p_items: [{"id","title","channel","surface","account","starred"}], tối đa 500 dòng một lần.
-- Mỗi lần tiện ích gửi một video là một lần anh nhìn thấy nó trên một trang YouTube.
-- "Số ngày thấy" tính theo ngày giờ Việt Nam.
create or replace function super_content.record_home_videos(p_user_id uuid, p_items jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  item jsonb;
  today date := (now() at time zone 'Asia/Bangkok')::date;
  received integer := 0;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 500 then
    raise exception 'Invalid home batch';
  end if;
  for item in select value from jsonb_array_elements(p_items) loop
    if coalesce(item->>'id', '') !~ '^[A-Za-z0-9_-]{11}$' then
      continue;
    end if;
    insert into super_content.content_home_inbox as cur
      (user_id, youtube_id, title, channel, surfaces, accounts, starred)
    values (
      p_user_id,
      item->>'id',
      left(coalesce(item->>'title', ''), 300),
      left(coalesce(item->>'channel', ''), 200),
      case when coalesce(item->>'surface', '') = '' then '{}'::text[]
           else array[left(item->>'surface', 20)] end,
      case when coalesce(item->>'account', '') = '' then '{}'::text[]
           else array[left(item->>'account', 40)] end,
      coalesce((item->>'starred')::boolean, false)
    )
    on conflict (user_id, youtube_id) do update set
      title = case when excluded.title <> '' then excluded.title else cur.title end,
      channel = case when excluded.channel <> '' then excluded.channel else cur.channel end,
      surfaces = (select coalesce(array_agg(distinct s), '{}') from unnest(cur.surfaces || excluded.surfaces) s),
      accounts = (select coalesce(array_agg(distinct a), '{}') from unnest(cur.accounts || excluded.accounts) a),
      seen_count = cur.seen_count + 1,
      seen_days = cur.seen_days
        + case when (cur.last_seen at time zone 'Asia/Bangkok')::date < today then 1 else 0 end,
      starred = cur.starred or excluded.starred,
      last_seen = now();
    received := received + 1;
  end loop;
  delete from super_content.content_home_inbox
    where user_id = p_user_id and last_seen < now() - interval '30 days';
  return jsonb_build_object(
    'received', received,
    'today', (
      select count(*) from super_content.content_home_inbox
      where user_id = p_user_id and (last_seen at time zone 'Asia/Bangkok')::date = today
    )
  );
end $$;

-- p_items: [{"url","title"}], tối đa 2.000 kênh. Trang "Kênh đăng ký" tải dần khi cuộn, nên
-- mỗi lần gửi chỉ thêm hoặc làm mới kênh; kênh không thấy lại trong 60 ngày thì bị xóa.
create or replace function super_content.record_home_subscriptions(p_user_id uuid, p_items jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 2000 then
    raise exception 'Invalid subscriptions batch';
  end if;
  insert into super_content.content_home_subscriptions as cur (user_id, url, title)
    select distinct on (v->>'url') p_user_id, v->>'url', left(coalesce(v->>'title', ''), 200)
    from jsonb_array_elements(p_items) v
    where coalesce(v->>'url', '') ~ '^https://www\.youtube\.com/' and length(v->>'url') <= 300
  on conflict (user_id, url) do update set
    title = case when excluded.title <> '' then excluded.title else cur.title end,
    seen_at = now();
  get diagnostics n = row_count;
  delete from super_content.content_home_subscriptions
    where user_id = p_user_id and seen_at < now() - interval '60 days';
  return n;
end $$;

revoke all on function super_content.record_home_videos(uuid, jsonb) from public, anon, authenticated;
revoke all on function super_content.record_home_subscriptions(uuid, jsonb) from public, anon, authenticated;
grant execute on function super_content.record_home_videos(uuid, jsonb) to service_role;
grant execute on function super_content.record_home_subscriptions(uuid, jsonb) to service_role;

commit;
