-- Stops the nurture rule and the accuracy check. Nurture touches already created stay open.
do $$ begin if exists(select 1 from pg_extension where extname='pg_cron') then perform cron.unschedule('rm2027-keep-nurture'); end if; end $$;
drop function if exists public.rm2027_due_check(text[]);
drop function if exists public.rm2027_keep_nurture(boolean);
