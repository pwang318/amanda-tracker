-- RM 2027 · Tier portfolio counts every Realtor in the latest Power BI upload, so tier counts reconcile with Power BI.
-- Relationship status (inactive), do-not-contact and partner type no longer remove anyone from tier counts;
-- they are exposed as columns so outreach and growth lists can leave out do-not-contact and non-Realtor partners.
create or replace view public.rm2027_tier_portfolio with (security_invoker = false) as
with latest as (select max(powerbi_last_seen_at::date) d from public.agent_profiles),
prof as (
  select distinct on (public.rm2027_key(p.agent_name)) public.rm2027_key(p.agent_name) agent_key, p.agent_name, coalesce(nullif(p.display_name,''),p.agent_name) display_name,
         p.closes_past_year, p.total_leads_past_year, p.latest_close_date, p.powerbi_level, p.relationship_type, p.relationship_status, p.do_not_contact,
         p.powerbi_last_seen_at::date = (select d from latest) in_latest_upload
  from public.agent_profiles p
  where p.agent_name is not null and p.agent_name !~ '^__' and coalesce(p.display_name,'')<>'__HIDDEN__'
  order by public.rm2027_key(p.agent_name), p.powerbi_last_seen_at desc nulls last, p.updated_at desc nulls last),
asg as (select distinct on (public.rm2027_key(a.agent_name)) public.rm2027_key(a.agent_name) agent_key, a.rm, a.lp from public.agent_assignments a order by public.rm2027_key(a.agent_name), a.updated_at desc nulls last)
select prof.agent_key, prof.agent_name, prof.display_name,
       coalesce(prof.closes_past_year,0)::int closes,
       case when coalesce(prof.closes_past_year,0)>=10 then 'Channel' when coalesce(prof.closes_past_year,0)>=4 then 'A' when coalesce(prof.closes_past_year,0)>=2 then 'B' else 'C' end tier,
       prof.powerbi_level, prof.total_leads_past_year, prof.latest_close_date, prof.in_latest_upload,
       coalesce(nullif(asg.rm,''),'Unassigned') owner, case when asg.lp is null or asg.lp in ('Unassigned','__REMOVED__') then null else asg.lp end lp,
       prof.relationship_type,
       (prof.powerbi_level is not null and upper(prof.powerbi_level) <> case when coalesce(prof.closes_past_year,0)>=4 then 'A' when coalesce(prof.closes_past_year,0)>=2 then 'B' else 'C' end) level_mismatch,
       coalesce(prof.do_not_contact,false) do_not_contact,
       prof.relationship_status
from prof left join asg using (agent_key)
where prof.in_latest_upload;
revoke all on public.rm2027_tier_portfolio from anon, authenticated;
grant select on public.rm2027_tier_portfolio to anon, authenticated;
