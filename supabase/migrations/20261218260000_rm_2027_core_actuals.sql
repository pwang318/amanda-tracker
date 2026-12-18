-- RM 2027 · CORE Team actuals read from the LP Tracker's own uploads (no manual entry).
-- Same definitions as the LP Tracker Growth Plan:
--   relationship leads = unique Velocify leads (by lead key) whose source is a relationship source, dated in the period;
--   current-/past-client introductions = unique named introductions on LP client calls due in the period
--   (CCR: tuesday/contract/preclose calls; PCR: pc30/pc60/pc90 calls).
-- Aggregates only; no borrower or client names leave the database.
create or replace function public.rm2027_lead_source_category(v text) returns text language sql immutable set search_path='' as $$
  select case
    when s ~ '^(realtor|real estate agent)( referral)?$' then 'realtor'
    when s ~ '^(builder referral|rockford homes|rockford homes referral)$' then 'rockford'
    when s ~ '^current client referral$' then 'current_client'
    when s ~ '^past client referral$' then 'past_client'
    when s ~ '^(returning past clients?|returning clients?|repeat clients?|past client own financing)$' then 'returning_client'
    when s ~ '^(personal friend referral|personal referral)$' then 'personal_friend'
    when s ~ '^(advertising|paid advertising|paid search|paid social)$' then 'advertising'
    else null end
  from (select regexp_replace(regexp_replace(lower(trim(coalesce(v,''))),'[-_]+',' ','g'),'\s+',' ','g') s) x;
$$;

create or replace function public.rm2027_core_actuals(p_from date, p_to date)
returns jsonb language sql stable security definer set search_path='' as $$
with t as (select least(p_to,(now() at time zone 'America/New_York')::date) d),
leads as (
  select upper(trim(lead_key)) k, public.rm2027_lead_source_category(lead_source) c
  from public.velocify_leads where coalesce(trim(lead_key),'')<>'' and date_added::date between p_from and (select d from t)),
per_lead as (select k, case when count(distinct coalesce(c,'?'))=1 then max(c) end c from leads group by k),
intro as (
  select case when task_type in ('tuesday','contract','preclose') then 'ccr' else 'pcr' end kind,
         regexp_replace(lower(regexp_replace(trim(referral_name),'\s+',' ','g')),'[^a-z0-9]+',' ','g')||'|'||
         regexp_replace(lower(regexp_replace(trim(coalesce(referral_contact,'')),'\s+',' ','g')),'[^a-z0-9]+',' ','g') k
  from public.core_tasks
  where task_type in ('tuesday','contract','preclose','pc30','pc60','pc90') and status not in ('cancelled','needs_review')
    and due_date between p_from and (select d from t) and referral_response='named_introduction' and coalesce(trim(referral_name),'')<>'')
select jsonb_build_object(
  'from',p_from,'to',(select d from t),
  'relationship_leads',(select count(*) from per_lead where c is not null and c<>'advertising'),
  'realtor_referrals',(select count(*) from per_lead where c='realtor'),
  'advertising_leads',(select count(*) from per_lead where c='advertising'),
  'current_client_intros',(select count(distinct k) from intro where kind='ccr'),
  'past_client_intros',(select count(distinct k) from intro where kind='pcr'),
  'leads_through',(select max(date_added::date) from public.velocify_leads),
  'tasks_through',(select max(updated_at)::date from public.core_tasks));
$$;
revoke all on function public.rm2027_core_actuals(date,date) from public;
grant execute on function public.rm2027_core_actuals(date,date) to anon, authenticated;
