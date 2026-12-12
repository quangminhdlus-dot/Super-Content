-- 007: Xóa Super Content cũ khỏi dự án Cá Nhân (gpevojdpnpfqamcwbtse), ngăn public.
-- CHỈ chạy trên dự án Cá Nhân, sau khi Super Content đã chạy ổn trên dự án Doanh Nghiệp.
-- Sao lưu toàn bộ 15 bảng trước khi xóa: sao-luu/super-content-du-an-ca-nhan-2026-12-12.json
--
-- Chỉ xóa đúng 13 hàm và 15 bảng của Super Content, gọi tên từng cái, KHÔNG dùng cascade,
-- nên nếu có bất kỳ thứ gì của Super Day phụ thuộc vào chúng thì lệnh dừng và không xóa gì.
-- Không đụng bảng, hàm, lịch chạy hay dữ liệu nào của Super Day.

begin;

drop function public.accept_content_research(text[]);
drop function public.begin_content_research_scan(uuid, jsonb);
drop function public.cancel_content_research_job(uuid);
drop function public.claim_content_research_step(uuid, uuid);
drop function public.commit_content_research_step(uuid, uuid, uuid, jsonb, jsonb, boolean, integer, jsonb, text);
drop function public.delete_content_channel(uuid);
drop function public.persist_content_research_scan(uuid, uuid, jsonb, timestamptz);
drop function public.record_content_feedback(text, text, text);
drop function public.save_content_channels(jsonb);
drop function public.save_content_criteria(jsonb, integer);
drop function public.save_content_video(jsonb, bigint);
drop function public.set_content_research_status(text[], text);
drop function public.start_content_research_job(uuid, jsonb, jsonb);

drop table
  public.content_preference_memories,
  public.content_research_feedback,
  public.content_criteria_profiles,
  public.content_research_evaluations,
  public.content_research_jobs,
  public.content_criteria_versions,
  public.content_research_channels,
  public.content_research_links,
  public.content_research_imports,
  public.content_research_snapshots,
  public.content_research_videos,
  public.content_research_runs,
  public.content_research_integrations,
  public.content_research_settings,
  public.content_videos;

do $$
begin
  if exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
             where n.nspname = 'public' and c.relname like 'content\_%')
     or exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'public' and p.proname ~ 'content') then
    raise exception 'Còn sót bảng hoặc hàm Super Content, không xóa gì';
  end if;
end
$$;

commit;
