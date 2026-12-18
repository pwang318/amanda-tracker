-- RM 2027 · Spec gaps: month-end capture after each Power BI upload, member-level month snapshots (ownership changes),
-- CORE monthly numbers entered by the Director, prospecting minutes, and Director-set standards goals. Additive only.

-- ---------- Member-level month snapshot (who was in which tier and portfolio) ----------
create table if not exists public.rm_tier_month_members(
  month date not null check (extract(day from month)=1),
  agent_key text not null, tier text not null, owner text not null, closes int not null,
  captured_at timestamptz not null default now(),
  primary key (month, agent_key));
alter table public.rm_tier_month_members enable row level security;
drop policy if exists rm_tier_month_members_read on public.rm_tier_month_members;
create policy rm_tier_month_members_read on public.rm_tier_month_members for select using (true);
revoke all on public.rm_tier_month_members from anon, authenticated;
grant select on public.rm_tier_month_members to anon, authenticated;
drop trigger if exists rm_tier_month_members_guard on public.rm_tier_month_members;
create trigger rm_tier_month_members_guard before update or delete on public.rm_tier_month_members for each row execute function public.rm2027_guard_month_actuals();

create or replace function public.rm2027_capture_tier_actuals()
returns jsonb language plpgsql security definer set search_path='' as $$
declare m date:=date_trunc('month',(now() at time zone 'America/New_York'))::date; asof date; n int:=0;
begin
  select max(as_of) into asof from public.powerbi_import_batches where status='reconciled';
  insert into public.rm_tier_month_actuals(month,scope,channel,a_ex_channel,b,c,total,powerbi_as_of,captured_at)
  select m, s.scope, count(*) filter (where t.tier='Channel'), count(*) filter (where t.tier='A'), count(*) filter (where t.tier='B'), count(*) filter (where t.tier='C'), count(t.agent_key), asof, now()
  from (values ('team'),('Amanda'),('Nyny')) s(scope)
  left join public.rm2027_tier_portfolio t on (s.scope='team' or t.owner=s.scope)
  group by s.scope
  on conflict (month,scope) do update set channel=excluded.channel,a_ex_channel=excluded.a_ex_channel,b=excluded.b,c=excluded.c,total=excluded.total,powerbi_as_of=excluded.powerbi_as_of,captured_at=now();
  get diagnostics n = row_count;
  delete from public.rm_tier_month_members where month=m;
  insert into public.rm_tier_month_members(month,agent_key,tier,owner,closes) select m,agent_key,tier,owner,closes from public.rm2027_tier_portfolio;
  return jsonb_build_object('month',m,'rows',n,'powerbi_as_of',asof);
end $$;
revoke all on function public.rm2027_capture_tier_actuals() from public;
grant execute on function public.rm2027_capture_tier_actuals() to anon, authenticated;

-- Capture right after every reconciled Power BI upload, so month-end counts never depend on someone opening the tracker.
create or replace function public.rm2027_capture_after_upload() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.status='reconciled' and (tg_op='INSERT' or old.status is distinct from 'reconciled') then
    begin perform public.rm2027_capture_tier_actuals(); exception when others then null; end; -- never block an import
  end if;
  return new;
end $$;
drop trigger if exists rm2027_capture_after_upload on public.powerbi_import_batches;
create trigger rm2027_capture_after_upload after insert or update of status on public.powerbi_import_batches
  for each row execute function public.rm2027_capture_after_upload();

-- ---------- CORE Team monthly numbers with no automatic source (entered by the Director) ----------
create table if not exists public.rm_core_monthly_counts(
  month date not null check (extract(day from month)=1),
  metric text not null check (metric in ('relationship_leads','file_starts','preapprovals','preapproval_contracts','current_client_intros','past_client_intros')),
  value int not null check (value>=0),
  updated_by text not null default 'Nyny', updated_at timestamptz not null default now(),
  primary key (month, metric));
alter table public.rm_core_monthly_counts enable row level security;
drop policy if exists rm_core_monthly_counts_read on public.rm_core_monthly_counts;
create policy rm_core_monthly_counts_read on public.rm_core_monthly_counts for select using (true);
revoke all on public.rm_core_monthly_counts from anon, authenticated;
grant select on public.rm_core_monthly_counts to anon, authenticated;

create or replace function public.rm2027_set_core_counts(p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare m date:=date_trunc('month',(p->>'month')::date)::date; k text; v jsonb; n int:=0;
begin
  if not public.rm2027_director_ok(p->>'session') then raise exception 'Director sign-in required' using errcode='42501'; end if;
  for k, v in select * from jsonb_each(coalesce(p->'values','{}'::jsonb)) loop
    if v is null or v='null'::jsonb or trim(v#>>'{}')='' then
      delete from public.rm_core_monthly_counts where month=m and metric=k;
    else
      insert into public.rm_core_monthly_counts(month,metric,value,updated_by,updated_at) values(m,k,(v#>>'{}')::int,coalesce(nullif(p->>'by',''),'Nyny'),now())
      on conflict (month,metric) do update set value=excluded.value,updated_by=excluded.updated_by,updated_at=now();
    end if;
    n:=n+1;
  end loop;
  return jsonb_build_object('month',m,'saved',n);
end $$;
revoke all on function public.rm2027_set_core_counts(jsonb) from public;
grant execute on function public.rm2027_set_core_counts(jsonb) to anon, authenticated;

-- ---------- Daily prospecting minutes ----------
create table if not exists public.rm_prospecting_time(
  day date not null, rm text not null check (rm in ('Amanda','Nyny')), minutes int not null check (minutes between 0 and 600),
  updated_at timestamptz not null default now(), primary key (day, rm));
alter table public.rm_prospecting_time enable row level security;
drop policy if exists rm_prospecting_time_read on public.rm_prospecting_time;
create policy rm_prospecting_time_read on public.rm_prospecting_time for select using (true);
revoke all on public.rm_prospecting_time from anon, authenticated;
grant select on public.rm_prospecting_time to anon, authenticated;

create or replace function public.rm2027_log_prospecting(p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare d date:=coalesce((p->>'day')::date,(now() at time zone 'America/New_York')::date); r public.rm_prospecting_time;
begin
  if d > (now() at time zone 'America/New_York')::date or d < (now() at time zone 'America/New_York')::date - 7 then
    raise exception 'Prospecting time can be logged for today or the past week' using errcode='23514'; end if;
  insert into public.rm_prospecting_time(day,rm,minutes,updated_at) values(d,coalesce(nullif(p->>'rm',''),'Amanda'),(p->>'minutes')::int,now())
  on conflict (day,rm) do update set minutes=excluded.minutes,updated_at=now() returning * into r;
  return to_jsonb(r);
end $$;
revoke all on function public.rm2027_log_prospecting(jsonb) from public;
grant execute on function public.rm2027_log_prospecting(jsonb) to anon, authenticated;

-- ---------- Standards goals set by the Director (no invented numbers: blank until set) ----------
insert into public.rm_retention_config(key,value,description) values
 ('standards_goals','{"reactivations":null}'::jsonb,'Monthly standards goals set by the Director. Blank means not set.')
on conflict (key) do nothing;

create or replace function public.rm2027_set_standards_goals(p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v jsonb;
begin
  if not public.rm2027_director_ok(p->>'session') then raise exception 'Director sign-in required' using errcode='42501'; end if;
  v:=jsonb_build_object('reactivations', case when coalesce(p->>'reactivations','')='' then null else to_jsonb((p->>'reactivations')::int) end);
  update public.rm_retention_config set value=v, updated_at=now() where key='standards_goals';
  return v;
end $$;
revoke all on function public.rm2027_set_standards_goals(jsonb) from public;
grant execute on function public.rm2027_set_standards_goals(jsonb) to anon, authenticated;

-- ---------- Director-owned exception holds after reassignment ----------
-- When a Realtor is moved to the Director, Amanda's open reactivation task for them is superseded
-- (same status and note the reactivation workflow already uses). History is kept; nothing is deleted.
create or replace function public.rm2027_supersede_director_reactivation() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if lower(trim(coalesce(new.rm,'')))='nyny' then
    update public.rm_work_queue q set status='superseded', carry_forward_reason='Director-owned account; not Amanda''s outreach', updated_at=now()
    where q.owner='Amanda' and q.source='Power BI Reactivation' and q.status='open' and lower(trim(q.agent_name))=lower(trim(new.agent_name));
  end if;
  return new;
end $$;
drop trigger if exists rm2027_supersede_director_reactivation on public.agent_assignments;
create trigger rm2027_supersede_director_reactivation after insert or update of rm on public.agent_assignments
  for each row execute function public.rm2027_supersede_director_reactivation();

update public.rm_work_queue q set status='superseded', carry_forward_reason='Director-owned account; not Amanda''s outreach', updated_at=now()
where q.owner='Amanda' and q.source='Power BI Reactivation' and q.status='open'
  and exists (select 1 from (select distinct on (lower(trim(a.agent_name))) lower(trim(a.agent_name)) k, a.rm from public.agent_assignments a order by lower(trim(a.agent_name)), a.updated_at desc nulls last) x
              where x.k=lower(trim(q.agent_name)) and lower(trim(coalesce(x.rm,'')))='nyny');
