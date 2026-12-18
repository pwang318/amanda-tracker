-- RM 2027 · Monthly tier goals, tier portfolio, pipeline signals, month-end actuals, recovery status progression.
-- Additive only. Power BI owns production (closings → tiers); the shared database owns goals, snapshots and relationships.

-- ---------- Monthly tier goal schedule (Channel and A are separate; Channel is never counted inside A here) ----------
create table if not exists public.rm_tier_goals(
  month date primary key check (extract(day from month)=1),
  channel int not null check (channel>=0),
  a_ex_channel int not null check (a_ex_channel>=0),
  b int not null check (b>=0),
  source text not null default 'Proposed' check (source in ('CORE plan','Proposed','Leadership revision')),
  note text,
  updated_by text not null default 'system',
  updated_at timestamptz not null default now());
insert into public.rm_tier_goals(month,channel,a_ex_channel,b,source,note) values
 ('2027-01-01',1,17,21,'Proposed',null),('2027-02-01',2,17,22,'Proposed',null),
 ('2027-03-01',2,19,24,'CORE plan','Q1 checkpoint: 21 combined A/Channel incl. 2 Channel, 24 B'),
 ('2027-04-01',2,20,25,'Proposed',null),('2027-05-01',3,20,26,'Proposed',null),('2027-06-01',3,21,27,'Proposed',null),
 ('2027-07-01',3,22,28,'Proposed',null),('2027-08-01',4,22,29,'Proposed',null),('2027-09-01',4,23,30,'Proposed',null),
 ('2027-10-01',5,23,32,'Proposed',null),('2027-11-01',5,24,33,'Proposed',null),('2027-12-01',6,25,35,'Proposed',null)
on conflict (month) do nothing;
alter table public.rm_tier_goals enable row level security;
drop policy if exists rm_tier_goals_read on public.rm_tier_goals;
create policy rm_tier_goals_read on public.rm_tier_goals for select using (true);
revoke all on public.rm_tier_goals from anon, authenticated;
grant select on public.rm_tier_goals to anon, authenticated;

create table if not exists public.rm_tier_goal_revisions(
  id bigint generated always as identity primary key,
  month date not null, previous jsonb, revised jsonb not null, reason text, revised_by text not null, revised_at timestamptz not null default now());
alter table public.rm_tier_goal_revisions enable row level security;
drop policy if exists rm_tier_goal_revisions_read on public.rm_tier_goal_revisions;
create policy rm_tier_goal_revisions_read on public.rm_tier_goal_revisions for select using (true);
revoke all on public.rm_tier_goal_revisions from anon, authenticated;
grant select on public.rm_tier_goal_revisions to anon, authenticated;

create or replace function public.rm2027_set_tier_goal(p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare m date:=date_trunc('month',(p->>'month')::date)::date; old public.rm_tier_goals; r public.rm_tier_goals;
begin
  if not public.rm2027_director_ok(p->>'session') then raise exception 'Director sign-in required to change goals' using errcode='42501'; end if;
  if coalesce(trim(p->>'reason'),'')='' then raise exception 'Give a reason for the goal change' using errcode='23514'; end if;
  select * into old from public.rm_tier_goals where month=m;
  insert into public.rm_tier_goals(month,channel,a_ex_channel,b,source,note,updated_by,updated_at)
  values(m,(p->>'channel')::int,(p->>'a_ex_channel')::int,(p->>'b')::int,'Leadership revision',nullif(trim(p->>'note'),''),coalesce(nullif(p->>'by',''),'Nyny'),now())
  on conflict (month) do update set channel=excluded.channel,a_ex_channel=excluded.a_ex_channel,b=excluded.b,source='Leadership revision',
    note=coalesce(excluded.note,public.rm_tier_goals.note),updated_by=excluded.updated_by,updated_at=now()
  returning * into r;
  insert into public.rm_tier_goal_revisions(month,previous,revised,reason,revised_by) values(m,to_jsonb(old),to_jsonb(r),trim(p->>'reason'),r.updated_by);
  return to_jsonb(r);
end $$;
revoke all on function public.rm2027_set_tier_goal(jsonb) from public;
grant execute on function public.rm2027_set_tier_goal(jsonb) to anon, authenticated;

-- ---------- Tier portfolio: one row per Realtor in the latest Power BI upload, tier from verified rolling 12-month funded closings ----------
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
       (prof.powerbi_level is not null and upper(prof.powerbi_level) <> case when coalesce(prof.closes_past_year,0)>=4 then 'A' when coalesce(prof.closes_past_year,0)>=2 then 'B' else 'C' end) level_mismatch
from prof left join asg using (agent_key)
where prof.in_latest_upload
  and coalesce(prof.do_not_contact,false)=false
  and lower(coalesce(prof.relationship_status,'')) not in ('inactive','deleted','archived','removed','excluded')
  and lower(coalesce(prof.relationship_type,'realtor')) not in ('strategic_partner','strategic partner','builder','builder_rep','builder rep','title','title rep','title_rep');
revoke all on public.rm2027_tier_portfolio from anon, authenticated;
grant select on public.rm2027_tier_portfolio to anon, authenticated;

-- ---------- Month-end tier actuals (current month refreshes; past months are frozen) ----------
create table if not exists public.rm_tier_month_actuals(
  month date not null check (extract(day from month)=1),
  scope text not null check (scope in ('team','Amanda','Nyny')),
  channel int not null, a_ex_channel int not null, b int not null, c int not null, total int not null,
  powerbi_as_of date, captured_at timestamptz not null default now(),
  primary key (month, scope));
alter table public.rm_tier_month_actuals enable row level security;
drop policy if exists rm_tier_month_actuals_read on public.rm_tier_month_actuals;
create policy rm_tier_month_actuals_read on public.rm_tier_month_actuals for select using (true);
revoke all on public.rm_tier_month_actuals from anon, authenticated;
grant select on public.rm_tier_month_actuals to anon, authenticated;

create or replace function public.rm2027_guard_month_actuals() returns trigger language plpgsql set search_path='' as $$
begin
  if old.month < date_trunc('month',(now() at time zone 'America/New_York'))::date then
    raise exception 'Month-end actuals for % are frozen', old.month using errcode='42501';
  end if;
  return case when tg_op='DELETE' then old else new end;
end $$;
drop trigger if exists rm_tier_month_actuals_guard on public.rm_tier_month_actuals;
create trigger rm_tier_month_actuals_guard before update or delete on public.rm_tier_month_actuals for each row execute function public.rm2027_guard_month_actuals();

create or replace function public.rm2027_capture_tier_actuals()
returns jsonb language plpgsql security definer set search_path='' as $$
declare m date:=date_trunc('month',(now() at time zone 'America/New_York'))::date; asof date; n int:=0;
begin
  select max(as_of) into asof from public.powerbi_import_batches where status='reconciled';
  insert into public.rm_tier_month_actuals(month,scope,channel,a_ex_channel,b,c,total,powerbi_as_of,captured_at)
  select m, s.scope, count(*) filter (where t.tier='Channel'), count(*) filter (where t.tier='A'), count(*) filter (where t.tier='B'), count(*) filter (where t.tier='C'), count(*), asof, now()
  from (values ('team'),('Amanda'),('Nyny')) s(scope)
  left join public.rm2027_tier_portfolio t on (s.scope='team' or t.owner=s.scope)
  group by s.scope
  on conflict (month,scope) do update set channel=excluded.channel,a_ex_channel=excluded.a_ex_channel,b=excluded.b,c=excluded.c,total=excluded.total,powerbi_as_of=excluded.powerbi_as_of,captured_at=now();
  get diagnostics n = row_count;
  return jsonb_build_object('month',m,'rows',n,'powerbi_as_of',asof);
end $$;
revoke all on function public.rm2027_capture_tier_actuals() from public;
grant execute on function public.rm2027_capture_tier_actuals() to anon, authenticated;

-- ---------- Pipeline signals per Realtor (aggregates only: no borrower data leaves the database) ----------
create or replace function public.rm2027_agent_pipeline()
returns jsonb language sql stable security definer set search_path='' as $$
with today as (select (now() at time zone 'America/New_York')::date d),
loans as (select public.rm2027_key(l.buyer_agent_name) k, l.pipeline_status, l.funding_verified, l.closed_date, l.est_closing_date, l.lp_owner
          from public.core_loans l where coalesce(l.buyer_agent_name,'')<>''),
agg as (
  select k,
    count(*) filter (where pipeline_status='active') active_contracts,
    count(*) filter (where pipeline_status='active' and est_closing_date <= (date_trunc('month',(select d from today))+interval '1 month - 1 day')::date) closing_this_month,
    min(est_closing_date) filter (where pipeline_status='active' and est_closing_date>=(select d from today)) next_est_close,
    count(*) filter (where pipeline_status='funded' and funding_verified and closed_date>(select d from today)-365) verified_closings_12m,
    count(*) filter (where pipeline_status='funded' and funding_verified and closed_date>(select d from today)-365 and closed_date<=(select d from today)-305) expiring_60,
    count(*) filter (where pipeline_status='funded' and funding_verified and closed_date>(select d from today)-365 and closed_date<=(date_trunc('month',(select d from today))+interval '1 month - 1 day')::date-365) expiring_month_end,
    min(closed_date) filter (where pipeline_status='funded' and funding_verified and closed_date>(select d from today)-365) oldest_counted_close,
    mode() within group (order by lp_owner) filter (where pipeline_status='active') active_lp
  from loans group by k),
pab as (select public.rm2027_key(agent_name) k, count(*) preapproved from public.core_pab_buyers
        where coalesce(agent_name,'')<>'' and not coalesce(closed,false) and coalesce(in_latest_file,true) group by 1)
select jsonb_build_object(
  'agents', coalesce((select jsonb_agg(jsonb_build_object('agent_key',coalesce(agg.k,pab.k),'active_contracts',coalesce(agg.active_contracts,0),'closing_this_month',coalesce(agg.closing_this_month,0),
      'next_est_close',agg.next_est_close,'verified_closings_12m',coalesce(agg.verified_closings_12m,0),'expiring_60',coalesce(agg.expiring_60,0),'expiring_month_end',coalesce(agg.expiring_month_end,0),'oldest_counted_close',agg.oldest_counted_close,
      'preapproved',coalesce(pab.preapproved,0),'active_lp',agg.active_lp)) from agg full join pab on pab.k=agg.k),'[]'::jsonb),
  'funded_by_month', coalesce((select jsonb_object_agg(m,n) from (select to_char(closed_date,'YYYY-MM') m,count(*) n from public.core_loans where pipeline_status='funded' and funding_verified group by 1) x),'{}'::jsonb),
  'loans_as_of', (select max(last_seen_funded_at) from public.core_loans));
$$;
revoke all on function public.rm2027_agent_pipeline() from public;
grant execute on function public.rm2027_agent_pipeline() to anon, authenticated;

-- ---------- Recovery status progression ----------
alter table public.rm_recovery_cases drop constraint if exists rm_recovery_cases_recovery_status_check;
alter table public.rm_recovery_cases add constraint rm_recovery_cases_recovery_status_check
  check (recovery_status in ('action_needed','outreach_underway','relationship_improving','recovery_plan_active','recovered','repeat_business_restored','closed_nurture'));

-- Outreach needed → Awaiting response (attempt) → Conversation completed (meaningful conversation) → [plan set by RM] →
-- Referral received (verified referral, set by case sync) → Repeat business restored (2+ verified referrals after the case opened).
create or replace function public.rm2027_advance_cases()
returns jsonb language plpgsql security definer set search_path='' as $$
declare a int:=0; b int:=0; c int:=0;
begin
  update public.rm_recovery_cases r set recovery_status='outreach_underway', updated_at=now()
  where r.closed_at is null and r.recovery_status='action_needed'
    and exists(select 1 from public.rm_outreach_log o where o.agent_key=public.rm2027_key(r.agent_name) and o.created_at>=r.opened_at);
  get diagnostics a = row_count;
  update public.rm_recovery_cases r set recovery_status='relationship_improving', updated_at=now()
  where r.closed_at is null and r.recovery_status in ('action_needed','outreach_underway')
    and exists(select 1 from public.rm_outreach_log o where o.agent_key=public.rm2027_key(r.agent_name) and o.created_at>=r.opened_at and o.meaningful);
  get diagnostics b = row_count;
  update public.rm_recovery_cases r set recovery_status='repeat_business_restored', updated_at=now()
  where r.recovery_status='recovered' and r.opened_at > now()-interval '400 days'
    and (select count(*) from public.rm2027_referrals x where x.agent_key=public.rm2027_key(r.agent_name) and x.referral_date>(r.opened_at at time zone 'America/New_York')::date)>=2;
  get diagnostics c = row_count;
  return jsonb_build_object('awaiting_response',a,'conversation_completed',b,'repeat_business_restored',c);
end $$;
revoke all on function public.rm2027_advance_cases() from public;
grant execute on function public.rm2027_advance_cases() to anon, authenticated;
