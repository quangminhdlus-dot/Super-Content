-- 005: Đưa Super Content vào ngăn riêng `super_content` trong dự án Doanh nghiệp.
-- Mỗi ứng dụng doanh nghiệp sau này có một ngăn riêng, ngang hàng với `super_content`.
--
-- Việc tệp này làm:
--   1. Tạo ngăn (schema) `super_content`.
--   2. Chuyển mọi bảng `public.content_*` sang ngăn mới. Dữ liệu, chỉ mục, khóa,
--      luật bảo mật theo dòng (RLS) và quyền trên bảng đi theo bảng.
--   3. Chuyển mọi hàm của Super Content (tên có chữ `content`) sang ngăn mới, rồi
--      viết lại thân hàm để trỏ `super_content.` thay cho `public.`.
--      CREATE OR REPLACE giữ nguyên chủ sở hữu và quyền gọi hàm.
--
-- Không đụng bất kỳ đối tượng nào khác trong `public`.
-- Mở ngăn ra giao diện lập trình (Data API) làm trong Supabase Dashboard:
-- Settings > API > Exposed schemas, thêm `super_content`.
--
-- Chạy sau 001 đến 004. Chạy lại lần hai không làm gì thêm. Lỗi ở đâu thì không đổi gì.

begin;

create schema if not exists super_content;
grant usage on schema super_content to anon, authenticated, service_role;

do $$
declare
  t record;
  f record;
  fn_names text;
  def text;
begin
  for t in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relname like 'content\_%'
  loop
    execute format('alter table public.%I set schema super_content', t.relname);
  end loop;

  select string_agg(distinct p.proname, '|')
  into fn_names
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname ~ 'content';

  for f in
    select p.proname, pg_get_function_identity_arguments(p.oid) as args
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname ~ 'content'
  loop
    execute format('alter function public.%I(%s) set schema super_content', f.proname, f.args);
  end loop;

  for f in
    select p.oid
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'super_content'
  loop
    def := pg_get_functiondef(f.oid);
    def := regexp_replace(def, 'public\.(content_[a-z0-9_]+)', 'super_content.\1', 'g');
    if fn_names is not null then
      def := regexp_replace(def, 'public\.(' || fn_names || ')\(', 'super_content.\1(', 'g');
    end if;
    execute def;
  end loop;
end
$$;

do $$
begin
  if exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname like 'content\_%' and c.relkind in ('r', 'p')
  ) or exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'public' and p.proname ~ 'content')
       or (n.nspname = 'super_content' and p.prosrc ~ 'public\.content_')
  ) then
    raise exception 'Super Content chưa chuyển hết sang ngăn super_content';
  end if;
end
$$;

commit;

notify pgrst, 'reload schema';
