-- RM 2027 · Director toolkit (additive only).
-- Tier targets, agent feedback + quarterly pulse, weekly 1:1 notes (Director-only), LP assignment with audit,
-- capacity-based phasing of recovery first steps, and server-side Director checks for Director-only actions.
-- No existing rows are deleted. Existing functions are wrapped, not replaced in behaviour.

-- ---------- Config ----------
insert into public.rm_retention_config(key,value) values
  ('first_steps_per_day','8'::jsonb),
  ('lp_roster','["Gavin","Isaak","Karen","Osgood","Said"]'::jsonb),
  ('tier_min_closings','{"Channel":10,"A":4,"B":2}'::jsonb),
  ('daily_goals','{"cold_calls":25,"conversations":8,"new_meetings":1,"break_bread":1}'::jsonb),
  ('holidays','["2026-12-24","2026-12-25","2026-12-31","2027-01-01","2027-01-18","2027-02-15","2027-05-31","2027-06-18","2027-07-05","2027-09-06","2027-10-11","2027-11-11","2027-11-25","2027-11-26","2027-12-24","2027-12-31"]'::jsonb)
on conflict (key) do nothing;

-- ---------- Tier targets ----------
create table if not exists public.rm_tier_targets(
  tier text primary key,
  referrals_per_quarter numeric not null check (referrals_per_quarter>=0),
  touch_days int not null check (touch_days between 1 and 365),
  meeting_days int check (meeting_days between 1 and 365),
  plan_required boolean not null default false,
  pulse_quarterly boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by text);
insert into public.rm_tier_targets(tier,referrals_per_quarter,touch_days,meeting_days,plan_required,pulse_quarterly) values
  ('A',6,14,30,true,true),('Channel',6,14,30,true,true),('B',3,21,90,true,true),('C',1,30,null,false,false)
on conflict (tier) do nothing;
alter table public.rm_tier_targets enable row level security;
drop policy if exists rm_tier_targets_read on public.rm_tier_targets;
create policy rm_tier_targets_read on public.rm_tier_targets for select using (true);
revoke all on public.rm_tier_targets from anon, authenticated;
grant select on public.rm_tier_targets to anon, authenticated;

-- ---------- Agent feedback (conversation feedback + quarterly pulse) ----------
create table if not exists public.rm_agent_feedback(
  id uuid primary key default gen_random_uuid(),
  client_key text unique,
  agent_name text not null,
  agent_key text not null,
  feedback_date date not null default ((now() at time zone 'America/New_York')::date),
  source text not null check (source in ('conversation','pulse')),
  category text not null check (category in ('Rates and pricing','Service and communication','Speed and turn times','Attention and relationship','Working with another lender','Market slowdown','Personal or business change','Positive feedback','Other')),
  sentiment int check (sentiment between 1 and 5),
  note text,
  logged_by text not null default 'Amanda',
  created_at timestamptz not null default now(),
  constraint rm_agent_feedback_pulse_score check (source<>'pulse' or sentiment is not null));
create index if not exists rm_agent_feedback_agent on public.rm_agent_feedback(agent_key, feedback_date desc);
alter table public.rm_agent_feedback enable row level security;
drop policy if exists rm_agent_feedback_read on public.rm_agent_feedback;
create policy rm_agent_feedback_read on public.rm_agent_feedback for select using (true);
revoke all on public.rm_agent_feedback from anon, authenticated;
grant select on public.rm_agent_feedback to anon, authenticated;

create or replace function public.rm2027_save_feedback(p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.rm_agent_feedback; n text:=nullif(trim(p->>'agent_name'),'');
begin
  if n is null then raise exception 'Agent is required' using errcode='23514'; end if;
  if coalesce(p->>'client_key','')<>'' then select * into r from public.rm_agent_feedback where client_key=p->>'client_key'; if r.id is not null then return to_jsonb(r); end if; end if;
  insert into public.rm_agent_feedback(client_key,agent_name,agent_key,feedback_date,source,category,sentiment,note,logged_by)
  values(nullif(p->>'client_key',''),n,public.rm2027_key(n),coalesce(nullif(p->>'feedback_date','')::date,(now() at time zone 'America/New_York')::date),
         coalesce(nullif(p->>'source',''),'conversation'),p->>'category',nullif(p->>'sentiment','')::int,nullif(trim(p->>'note'),''),coalesce(nullif(p->>'by',''),'Amanda'))
  returning * into r;
  return to_jsonb(r);
end $$;
revoke all on function public.rm2027_save_feedback(jsonb) from public;
grant execute on function public.rm2027_save_feedback(jsonb) to anon, authenticated;

-- ---------- Director session check (uses the existing Director Hub device sign-in) ----------
create or replace function public.rm2027_director_ok(token text)
returns boolean language sql stable security definer set search_path='' as $$
  select coalesce(token,'') ~ '^[0-9a-f]{64}$' and exists(
    select 1 from director_device_private.access_config c
    where c.singleton and c.session_hash=encode(extensions.digest(token,'sha256'),'hex')
      and c.session_expires>now() and c.session_max>now());
$$;
revoke all on function public.rm2027_director_ok(text) from public, anon, authenticated;

-- ---------- Weekly 1:1 notes (private: no direct table access; Director session required) ----------
create table if not exists public.rm_one_on_ones(
  id uuid primary key default gen_random_uuid(),
  rm text not null,
  week_start date not null,
  focus text, wins text, slipped text, commitments text, notes text,
  snapshot jsonb,
  updated_at timestamptz not null default now(),
  unique(rm, week_start));
alter table public.rm_one_on_ones enable row level security;
revoke all on public.rm_one_on_ones from anon, authenticated;

create or replace function public.rm2027_one_on_one(p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.rm_one_on_ones; who text:=coalesce(nullif(p->>'rm',''),'Amanda');
begin
  if not public.rm2027_director_ok(p->>'session') then raise exception 'Director sign-in required' using errcode='42501'; end if;
  if coalesce(p->>'op','get')='get' then
    return coalesce((select jsonb_agg(to_jsonb(x) order by x.week_start desc) from (select * from public.rm_one_on_ones where rm=who order by week_start desc limit 12) x),'[]'::jsonb);
  end if;
  insert into public.rm_one_on_ones(rm,week_start,focus,wins,slipped,commitments,notes,snapshot)
  values(who,(p->>'week_start')::date,nullif(trim(p->>'focus'),''),nullif(trim(p->>'wins'),''),nullif(trim(p->>'slipped'),''),nullif(trim(p->>'commitments'),''),nullif(trim(p->>'notes'),''),p->'snapshot')
  on conflict (rm,week_start) do update set focus=excluded.focus,wins=excluded.wins,slipped=excluded.slipped,commitments=excluded.commitments,notes=excluded.notes,
     snapshot=coalesce(excluded.snapshot,public.rm_one_on_ones.snapshot),updated_at=now()
  returning * into r;
  return to_jsonb(r);
end $$;
revoke all on function public.rm2027_one_on_one(jsonb) from public;
grant execute on function public.rm2027_one_on_one(jsonb) to anon, authenticated;

-- ---------- LP assignment with audit ----------
create table if not exists public.rm_assignment_changes(
  id bigint generated always as identity primary key,
  agent_name text not null, field text not null, old_value text, new_value text,
  changed_by text not null, changed_at timestamptz not null default now());
alter table public.rm_assignment_changes enable row level security;
drop policy if exists rm_assignment_changes_read on public.rm_assignment_changes;
create policy rm_assignment_changes_read on public.rm_assignment_changes for select using (true);
revoke all on public.rm_assignment_changes from anon, authenticated;
grant select on public.rm_assignment_changes to anon, authenticated;

create or replace function public.rm2027_assign_lp(p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare n text:=nullif(trim(p->>'agent_name'),''); v text:=nullif(trim(p->>'lp'),''); old text; roster jsonb;
begin
  select value into roster from public.rm_retention_config where key='lp_roster';
  if n is null then raise exception 'Agent is required' using errcode='23514'; end if;
  if v is null or not (roster ? v) then raise exception 'Choose a loan partner from the roster' using errcode='23514'; end if;
  select a.lp into old from public.agent_assignments a where a.agent_name=n;
  if not found then raise exception 'Agent is not in the shared directory' using errcode='P0002'; end if;
  if old is not distinct from v then return jsonb_build_object('agent_name',n,'lp',v,'changed',false); end if;
  update public.agent_assignments set lp=v, updated_at=now() where agent_name=n;
  insert into public.rm_assignment_changes(agent_name,field,old_value,new_value,changed_by) values(n,'lp',old,v,coalesce(nullif(p->>'by',''),'Amanda'));
  return jsonb_build_object('agent_name',n,'lp',v,'previous',old,'changed',true);
end $$;
revoke all on function public.rm2027_assign_lp(jsonb) from public;
grant execute on function public.rm2027_assign_lp(jsonb) to anon, authenticated;

-- Business-day arithmetic that also skips configured holidays.
create or replace function public.rm2027_workday(d date, n int)
returns date language plpgsql stable security definer set search_path='' as $$
declare h jsonb; x date:=d; k int:=0;
begin
  select value into h from public.rm_retention_config where key='holidays'; h:=coalesce(h,'[]'::jsonb);
  while k<n loop x:=x+1; if extract(isodow from x)<6 and not (h ? x::text) then k:=k+1; end if; end loop;
  return x;
end $$;
revoke all on function public.rm2027_workday(date,int) from public;
grant execute on function public.rm2027_workday(date,int) to anon, authenticated;

-- ---------- Capacity: phase system-created first steps so no owner gets more than N per business day ----------
alter table public.rm_next_actions add column if not exists due_locked boolean not null default false;

create or replace function public.rm2027_phase_first_steps()
returns jsonb language plpgsql security definer set search_path='' as $$
declare today date:=(now() at time zone 'America/New_York')::date; cap int; moved int:=0;
begin
  perform pg_advisory_xact_lock(hashtext('rm2027_phase_first_steps'));
  select greatest(1,(value)::text::int) into cap from public.rm_retention_config where key='first_steps_per_day';
  cap:=coalesce(cap,8);
  drop table if exists pg_temp.rm27_phase;
  create temp table rm27_phase on commit drop as
  select a.id, a.case_id, a.idempotency_key,
         public.rm2027_workday(today, 1 + ((row_number() over (partition by a.owner order by
            case upper(coalesce(asg.level,'')) when 'A' then 1 when 'CHANNEL' then 1 when 'B' then 2 when 'C' then 3 else 4 end,
            case c.severity when 'critical' then 1 else 2 end,
            coalesce(c.days_at_open,9999), a.created_at, a.id) - 1) / cap)::int) as new_due
  from public.rm_next_actions a
  join public.rm_recovery_cases c on c.id=a.case_id and c.closed_at is null
  left join lateral (select x.level from public.agent_assignments x where public.rm2027_key(x.agent_name)=a.agent_key order by x.updated_at desc nulls last limit 1) asg on true
  where a.status='open' and not a.due_locked and a.due_date>today
    and (a.idempotency_key like 'case:%:initial' or a.idempotency_key like 'case:%:director');
  update public.rm_next_actions a set due_date=ph.new_due, updated_at=now()
  from pg_temp.rm27_phase ph where a.id=ph.id and a.due_date is distinct from ph.new_due;
  get diagnostics moved = row_count;
  update public.rm_recovery_cases c set initial_action_due=ph.new_due, followup_date=ph.new_due
  from pg_temp.rm27_phase ph where ph.idempotency_key like 'case:%:initial' and c.id=ph.case_id and c.initial_action_due is distinct from ph.new_due;
  return jsonb_build_object('rescheduled',moved,'per_day',cap,'ran_at',now());
end $$;
revoke all on function public.rm2027_phase_first_steps() from public;
grant execute on function public.rm2027_phase_first_steps() to anon, authenticated;

-- ---------- Director-only actions are checked on the server ----------
do $$ begin
  if not exists(select 1 from pg_proc where proname='rm2027_update_case_core') then
    alter function public.rm2027_update_case(jsonb) rename to rm2027_update_case_core;
  end if;
  if not exists(select 1 from pg_proc where proname='rm2027_update_action_core') then
    alter function public.rm2027_update_action(jsonb) rename to rm2027_update_action_core;
  end if;
end $$;
revoke all on function public.rm2027_update_case_core(jsonb) from public, anon, authenticated;
revoke all on function public.rm2027_update_action_core(jsonb) from public, anon, authenticated;

create or replace function public.rm2027_update_case(p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if (p->>'director_approve')='true' and not public.rm2027_director_ok(p->>'session') then
    raise exception 'Director sign-in required to approve a recovery strategy' using errcode='42501';
  end if;
  return public.rm2027_update_case_core(p - 'session');
end $$;
revoke all on function public.rm2027_update_case(jsonb) from public;
grant execute on function public.rm2027_update_case(jsonb) to anon, authenticated;

create or replace function public.rm2027_update_action(p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare k text; r jsonb;
begin
  select a.kind into k from public.rm_next_actions a where a.id=(p->>'id')::uuid;
  if k='director_request' and coalesce(p->>'status','') in ('done','cancelled') and not public.rm2027_director_ok(p->>'session') then
    raise exception 'Director sign-in required to close a Director request' using errcode='42501';
  end if;
  r:=public.rm2027_update_action_core(p - 'session');
  if nullif(p->>'due_date','') is not null then update public.rm_next_actions set due_locked=true where id=(p->>'id')::uuid; end if;
  return r;
end $$;
revoke all on function public.rm2027_update_action(jsonb) from public;
grant execute on function public.rm2027_update_action(jsonb) to anon, authenticated;
