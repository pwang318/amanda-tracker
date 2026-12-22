-- December 22 audit. Permissions and scheduling only; no rows are changed or deleted.

-- 1. Public visitors never need to empty tables or attach triggers. Reading and saving stay as they are.
revoke truncate, trigger, references on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke truncate, trigger, references on tables from anon, authenticated;

-- 2. Maintenance runs on the database's own schedule (pg_cron, as postgres), no longer from visitors' browsers.
--    rm2027_sync_cases stays callable because the DirectorRM site still uses it.
revoke execute on function public.rm2027_phase_first_steps() from public, anon, authenticated;
revoke execute on function public.rm2027_advance_cases() from public, anon, authenticated;
revoke execute on function public.rm2027_capture_tier_actuals() from public, anon, authenticated;
revoke execute on function public.rm2027_capture_snapshot(date) from public, anon, authenticated;

-- 3. Default due dates skip company holidays, using the same calendar as the scheduler.
create or replace function public.rm2027_business_day(d date, n integer)
 returns date language sql stable set search_path to ''
as $function$ select public.rm2027_workday(d, n) $function$;
