-- Restores the answer rule. The wider checks are harmless and stay, so saved "Something else" answers are kept.
create or replace function public.rm2027_reason_history()
 returns table(agent_key text, reason text, noted_on date, noted_by text, note text)
 language sql stable security definer set search_path to ''
as $function$
  select r.agent_key,r.reason,r.noted_on,r.noted_by,r.note from public.rm_slowdown_reasons r
  union all select o.agent_key,o.reduced_activity_reason,(o.created_at at time zone 'America/New_York')::date,coalesce(o.employee,'Amanda'),null
  from public.rm_outreach_log o where nullif(o.reduced_activity_reason,'') is not null $function$;
