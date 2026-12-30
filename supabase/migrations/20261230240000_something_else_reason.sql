-- "Something else" as a quiet-agent reason, with the reason typed in (Nyny, Dec 30 2026). Saved as 'Something else: <her words>'.
-- An old "Unknown" no longer counts as an answer, so those agents are asked again. No history is deleted.
alter table public.rm_slowdown_reasons drop constraint rm_slowdown_reasons_reason_check;
alter table public.rm_slowdown_reasons add constraint rm_slowdown_reasons_reason_check check (reason in ('Market slowdown','Personal circumstances','Working with another lender','Service concerns','Communication concerns','Lack of engagement','Team or ownership transition','Reduced production or part-time status','Retirement or career change','Unknown') or (reason ~ '^Something else: \S.{2,}' and length(reason)<=320));
alter table public.rm_recovery_cases drop constraint rm_recovery_reason_chk;
alter table public.rm_recovery_cases add constraint rm_recovery_reason_chk check (reduced_activity_reason is null or reduced_activity_reason in ('Market slowdown','Personal circumstances','Working with another lender','Service concerns','Communication concerns','Lack of engagement','Team or ownership transition','Reduced production or part-time status','Retirement or career change','Unknown') or (reduced_activity_reason ~ '^Something else: \S.{2,}' and length(reduced_activity_reason)<=320));
create or replace function public.rm2027_reason_history()
 returns table(agent_key text, reason text, noted_on date, noted_by text, note text)
 language sql stable security definer set search_path to ''
as $function$
  select r.agent_key,r.reason,r.noted_on,r.noted_by,r.note from public.rm_slowdown_reasons r where r.reason<>'Unknown'
  union all select o.agent_key,o.reduced_activity_reason,(o.created_at at time zone 'America/New_York')::date,coalesce(o.employee,'Amanda'),null
  from public.rm_outreach_log o where nullif(o.reduced_activity_reason,'') is not null and o.reduced_activity_reason<>'Unknown' $function$;
