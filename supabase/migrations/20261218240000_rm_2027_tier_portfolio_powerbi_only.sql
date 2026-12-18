-- RM 2027 · Scorecard and tier counts follow the Power BI upload only.
-- Manual tracker adjustments (hidden profiles, relationship status, do-not-contact, partner type) never change who is counted;
-- hidden profiles are flagged so outreach and growth lists can leave them out.
create or replace view public.rm2027_tier_portfolio with (security_invoker = false) as
with latest as (select max(powerbi_last_seen_at::date) d from public.agent_profiles),
prof as (
  select distinct on (public.rm2027_key(p.agent_name)) public.rm2027_key(p.agent_name) agent_key, p.agent_name,
         case when coalesce(p.display_name,'') in ('','__HIDDEN__') then p.agent_name else p.display_name end display_name,
         p.closes_past_year, p.total_leads_past_year, p.latest_close_date, p.powerbi_level, p.relationship_type, p.relationship_status, p.do_not_contact,
         p.powerbi_last_seen_at::date = (select d from latest) in_latest_upload,
         coalesce(p.display_name,'')='__HIDDEN__' hidden_in_tracker
  from public.agent_profiles p
  where p.agent_name is not null and p.agent_name !~ '^__'
  order by public.rm2027_key(p.agent_name), p.powerbi_last_seen_at desc nulls last, (coalesce(p.display_name,'')='__HIDDEN__'), p.updated_at desc nulls last),
asg as (select distinct on (public.rm2027_key(a.agent_name)) public.rm2027_key(a.agent_name) agent_key, a.rm, a.lp from public.agent_assignments a order by public.rm2027_key(a.agent_name), a.updated_at desc nulls last)
select prof.agent_key, prof.agent_name, prof.display_name,
       coalesce(prof.closes_past_year,0)::int closes,
       case when coalesce(prof.closes_past_year,0)>=10 then 'Channel' when coalesce(prof.closes_past_year,0)>=4 then 'A' when coalesce(prof.closes_past_year,0)>=2 then 'B' else 'C' end tier,
       prof.powerbi_level, prof.total_leads_past_year, prof.latest_close_date, prof.in_latest_upload,
       coalesce(nullif(asg.rm,''),'Unassigned') owner, case when asg.lp is null or asg.lp in ('Unassigned','__REMOVED__') then null else asg.lp end lp,
       prof.relationship_type,
       (prof.powerbi_level is not null and upper(prof.powerbi_level) <> case when coalesce(prof.closes_past_year,0)>=4 then 'A' when coalesce(prof.closes_past_year,0)>=2 then 'B' else 'C' end) level_mismatch,
       coalesce(prof.do_not_contact,false) do_not_contact,
       prof.relationship_status,
       prof.hidden_in_tracker
from prof left join asg using (agent_key)
where prof.in_latest_upload;
revoke all on public.rm2027_tier_portfolio from anon, authenticated;
grant select on public.rm2027_tier_portfolio to anon, authenticated;
