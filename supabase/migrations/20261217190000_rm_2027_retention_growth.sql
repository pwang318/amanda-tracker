-- RM 2027 retention & growth redesign (additive only).
-- Never deletes or rewrites existing rows. Power BI / Velocify stay the production source;
-- this schema only stores relationship work (plans, commitments, cases, outcomes).
-- Writes go through SECURITY DEFINER functions that validate input and are idempotent.

-- 1. Configurable thresholds --------------------------------------------------
create table if not exists public.rm_retention_config (
  key text primary key,
  value jsonb not null,
  description text,
  updated_at timestamptz not null default now()
);
insert into public.rm_retention_config(key,value,description) values
 ('early_warning_days','14','First day an unusual referral gap can be an early warning'),
 ('needs_attention_days','30','Days since verified referral: Needs attention'),
 ('critical_days','60','Days since verified referral: Critical (case opened)'),
 ('emergency_days','90','Days since verified referral: Emergency (case escalated)'),
 ('early_warning_min_prior_referrals','4','Referrals required in the prior 90 days before a 14-29 day gap counts as unusual'),
 ('early_warning_gap_multiplier','1.5','Gap must exceed this multiple of the agent''s typical gap'),
 ('decline_threshold','0.5','Slowdown when last-30-day referrals fall this far below the prior 90-day monthly average'),
 ('slowdown_min_prior_referrals','3','Minimum prior-90-day referrals before slowdown is evaluated'),
 ('active_window_days','90','Approved Active Partner window (lead or close/current business)'),
 ('initial_action_business_days','1','Initial recovery action due date'),
 ('emergency_review_days','7','Internal review cadence for emergency cases'),
 ('planning_year','2027','Business planning year'),
 ('planning_year_start','"2026-10-01"','First day that counts toward the planning year'),
 ('stale_after_days','3','Data older than this is labelled stale')
on conflict (key) do nothing;

create or replace function public.rm2027_cfg(k text) returns jsonb
 language sql stable set search_path='' as $$ select value from public.rm_retention_config where key=k $$;

-- 2. Canonical identity --------------------------------------------------------
create table if not exists public.rm_agent_aliases (
  alias_key text primary key,
  canonical_key text not null,
  confirmed_by text,
  confirmed_on date,
  created_at timestamptz not null default now()
);
insert into public.rm_agent_aliases(alias_key,canonical_key,confirmed_by,confirmed_on) values
 ('heather minor','heather henry minor','Nyny','2026-12-14'),('heather minier','heather henry minor','Nyny','2026-12-14'),
 ('yvetta','yvetta harrison','Nyny','2026-12-14'),('slavi jordanov','slavisha jordanov','Nyny','2026-12-14'),
 ('sasha antonova','alexandra antonova','Nyny','2026-12-14'),('sarah shumaker','sarah schumaker','Nyny','2026-12-14'),
 ('calum dilbert','calvin dibert','Nyny','2026-12-14'),('jennifer hochmiller','jenny hochmiller','Nyny','2026-12-14'),
 ('jordan hollibaugh','jordan holibaugh','Nyny','2026-12-17')
on conflict (alias_key) do nothing;

create or replace function public.rm2027_key(v text) returns text
 language sql stable set search_path='' as $$
 select coalesce((select a.canonical_key from public.rm_agent_aliases a where a.alias_key=public.relationship_name_key(v)),
                 public.relationship_name_key(v)) $$;

-- 3. Verified referrals (deduplicated by Velocify lead key; bad/fake/test/duplicate excluded)
create or replace view public.rm2027_referrals with (security_invoker=true) as
select distinct on (l.lead_key) public.rm2027_key(l.referral_partner_name) as agent_key,
       left(l.date_added,10)::date as referral_date, l.lead_key
from public.velocify_leads l
where coalesce(trim(l.referral_partner_name),'')<>'' and coalesce(trim(l.lead_key),'')<>''
  and left(l.date_added,10) ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
  and coalesce(l.status,'') !~* '(fake|test lead|duplicate)'
order by l.lead_key, left(l.date_added,10);

-- 4. Relationship preferences (additive profile fields)
alter table public.agent_profiles
  add column if not exists business_anniversary text,
  add column if not exists communication_preference text,
  add column if not exists professional_achievements text,
  add column if not exists family_milestones text,
  add column if not exists educational_interests text,
  add column if not exists marketing_interests text,
  add column if not exists community_involvement text,
  add column if not exists outreach_cadence_days integer,
  add column if not exists outreach_suppressed_at timestamptz,
  add column if not exists outreach_suppressed_reason text,
  add column if not exists reduced_activity_reason text;

-- 5. Business planning ----------------------------------------------------------
create table if not exists public.rm_business_plans (
  id uuid primary key default gen_random_uuid(),
  agent_name text not null,
  agent_key text not null,
  plan_year integer not null,
  status text not null default 'not_approached'
    check (status in ('not_approached','invited','scheduled','completed','not_interested','deferred')),
  invited_on date, scheduled_for date, completed_on date,
  leader text, participants text, business_goals text, growth_opportunities text,
  agreed_commitments text, next_action text, owner text, due_date date, revisit_on date,
  updated_by text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (agent_key, plan_year),
  check (status<>'completed' or completed_on is not null),
  check (status<>'scheduled' or scheduled_for is not null),
  check (status<>'deferred' or revisit_on is not null)
);
create table if not exists public.rm_business_plan_meetings (
  id uuid primary key default gen_random_uuid(),
  agent_key text not null, agent_name text not null, plan_year integer not null,
  meeting_date date not null, leader text, participants text, activity_id bigint,
  created_at timestamptz not null default now(),
  unique (agent_key, meeting_date)
);
create index if not exists rm_bp_meetings_year on public.rm_business_plan_meetings(plan_year);

-- 6. Outreach outcomes and next actions -------------------------------------------
create table if not exists public.rm_outreach_log (
  id uuid primary key default gen_random_uuid(),
  client_key text not null unique,
  activity_id bigint not null unique references public.amanda_activities(id),
  agent_name text not null, agent_key text not null,
  outcome_group text not null, outcome text not null,
  attempt boolean not null default true, meaningful boolean not null,
  learned text, reduced_activity_reason text,
  risk_category text, days_since_referral integer,
  employee text not null default 'Amanda',
  created_at timestamptz not null default now()
);
create index if not exists rm_outreach_agent on public.rm_outreach_log(agent_key, created_at desc);

create table if not exists public.rm_next_actions (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text not null unique,
  agent_name text not null, agent_key text not null,
  outreach_id uuid references public.rm_outreach_log(id),
  case_id uuid references public.rm_recovery_cases(id),
  kind text not null default 'action'
    check (kind in ('action','commitment','resolution','director_request','meeting','review','monitor','post_recovery','planning','introduction')),
  strategy text check (strategy in ('Reconnect','Help grow their business','Listen and resolve','Strengthen team connection','Leadership intervention','Long-term nurture')),
  action_type text not null, title text not null, detail text not null,
  owner text not null, due_date date not null,
  status text not null default 'open' check (status in ('open','in_progress','done','cancelled')),
  completion_evidence text, completed_at timestamptz, completed_by text,
  created_by text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (status<>'done' or length(trim(coalesce(completion_evidence,'')))>0)
);
create index if not exists rm_next_actions_open on public.rm_next_actions(owner, due_date) where status in ('open','in_progress');
create index if not exists rm_next_actions_agent on public.rm_next_actions(agent_key);

-- 7. Recovery cases (extend existing table; existing guard trigger still enforces verification)
alter table public.rm_recovery_cases
  add column if not exists severity text check (severity in ('critical','emergency')),
  add column if not exists recovery_status text not null default 'action_needed'
    check (recovery_status in ('action_needed','outreach_underway','recovery_plan_active','relationship_improving','recovered','closed_nurture')),
  add column if not exists owner text,
  add column if not exists objective text,
  add column if not exists reduced_activity_reason text,
  add column if not exists strategy text,
  add column if not exists lp_involvement text,
  add column if not exists director_approved_at timestamptz,
  add column if not exists director_approved_by text,
  add column if not exists initial_action_due date,
  add column if not exists next_review_due date,
  add column if not exists last_review_at timestamptz,
  add column if not exists last_review_note text,
  add column if not exists last_referral_date date,
  add column if not exists days_at_open integer,
  add column if not exists escalated_at timestamptz,
  add column if not exists recovered_referral_date date,
  add column if not exists origin text;
alter table public.rm_recovery_cases drop constraint if exists rm_recovery_reason_chk;
alter table public.rm_recovery_cases add constraint rm_recovery_reason_chk check (reduced_activity_reason is null or reduced_activity_reason in
 ('Market slowdown','Personal circumstances','Working with another lender','Service concerns','Communication concerns','Lack of engagement',
  'Team or ownership transition','Reduced production or part-time status','Retirement or career change','Unknown'));

-- 8. Monthly leadership snapshots
create table if not exists public.rm_monthly_snapshots (
  month date primary key,
  captured_at timestamptz not null default now(),
  metrics jsonb not null,
  risk_rows jsonb not null default '[]'::jsonb
);

-- 9. Access: tracker reads (same public model as existing RM tables); writes only via functions.
do $$ declare t text; begin
 foreach t in array array['rm_retention_config','rm_agent_aliases','rm_business_plans','rm_business_plan_meetings','rm_outreach_log','rm_next_actions','rm_monthly_snapshots'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public, anon, authenticated',t);
  execute format('grant select on public.%I to anon, authenticated',t);
  execute format('drop policy if exists %I on public.%I',t||'_read',t);
  execute format('create policy %I on public.%I for select to anon, authenticated using (true)',t||'_read',t);
 end loop; end $$;
grant select on public.rm2027_referrals to anon, authenticated;

-- 10. Signals: one authoritative classification shared by both trackers and the Director Hub.
create or replace function public.rm2027_agent_signals()
returns table (
  agent_name text, agent_key text, display_name text, tier text, owner text, lp text,
  relationship_status text, relationship_type text, do_not_contact boolean,
  last_referral date, pbi_latest_lead date, latest_close date, days_since_referral integer,
  referrals_30 integer, referrals_prior_90 integer, prior_monthly_avg numeric,
  slowdown boolean, active_partner boolean, eligible boolean, exclusion text,
  category text, evidence text, as_of date, coverage_start date
) language sql stable security definer set search_path='' as $$
with cfg as (
  select (public.rm2027_cfg('early_warning_days'))::text::int ew, (public.rm2027_cfg('needs_attention_days'))::text::int na,
         (public.rm2027_cfg('critical_days'))::text::int cr, (public.rm2027_cfg('emergency_days'))::text::int em,
         (public.rm2027_cfg('early_warning_min_prior_referrals'))::text::int ewp, (public.rm2027_cfg('early_warning_gap_multiplier'))::text::numeric ewm,
         (public.rm2027_cfg('decline_threshold'))::text::numeric dec, (public.rm2027_cfg('slowdown_min_prior_referrals'))::text::int smp,
         (public.rm2027_cfg('active_window_days'))::text::int aw
), cov as (
  select least((max(created_at) at time zone 'America/New_York')::date, (now() at time zone 'America/New_York')::date) as_of,
         (select min(referral_date) from public.rm2027_referrals) cstart
  from public.velocify_leads
), refs as (
  select r.agent_key, max(r.referral_date) last_v,
    count(*) filter (where r.referral_date > c.as_of-30 and r.referral_date<=c.as_of) r30,
    count(*) filter (where r.referral_date <= c.as_of-30 and r.referral_date > c.as_of-120) p90
  from public.rm2027_referrals r cross join cov c group by r.agent_key
), asg as (
  select distinct on (public.rm2027_key(a.agent_name)) public.rm2027_key(a.agent_name) k, a.rm, a.lp
  from public.agent_assignments a order by public.rm2027_key(a.agent_name), a.updated_at desc nulls last
), base as (
  select p.agent_name, public.rm2027_key(p.agent_name) k, nullif(p.display_name,'') dn, p.tier, p.relationship_status, p.relationship_type,
    coalesce(p.do_not_contact,false) dnc, p.retained, p.latest_lead_date, p.latest_close_date, asg.rm, asg.lp,
    refs.last_v, coalesce(refs.r30,0) r30, coalesce(refs.p90,0) p90,
    row_number() over (partition by public.rm2027_key(p.agent_name) order by (p.display_name in ('__HIDDEN__','__ROSTER_DELETE_V42__')) nulls first, p.updated_at desc nulls last) rn
  from public.agent_profiles p left join asg on asg.k=public.rm2027_key(p.agent_name) left join refs on refs.agent_key=public.rm2027_key(p.agent_name)
), b as (
  select base.*, greatest(base.last_v, base.latest_lead_date) last_ref,
    case when lower(coalesce(base.rm,'')) in ('amanda','nyny') then initcap(base.rm)
         when base.tier in ('Channel','A','B') then 'Nyny' when base.tier='C' then 'Amanda' end own,
    case when base.dn in ('__HIDDEN__','__ROSTER_DELETE_V42__') then 'Archived or merged record'
         when base.lp='__REMOVED__' then 'Removed from roster'
         when base.dnc then 'Do not contact'
         when lower(coalesce(base.relationship_status,'active'))='inactive' then 'Inactive relationship (reactivation portfolio)'
         when lower(coalesce(base.relationship_type,''))='strategic_partner' then 'Strategic partner (not referral-tracked)'
         when lower(coalesce(base.rm,''))='unassigned' then 'No relationship owner assigned' end excl
  from base where rn=1
)
select b.agent_name, b.k, coalesce(case when b.dn in ('__HIDDEN__','__ROSTER_DELETE_V42__') then null else b.dn end, b.agent_name), b.tier, b.own, nullif(b.lp,'__REMOVED__'),
  coalesce(b.relationship_status,'active'), b.relationship_type, b.dnc,
  b.last_ref, b.latest_lead_date, b.latest_close_date,
  case when b.last_ref is not null then (c.as_of - b.last_ref) end,
  b.r30, b.p90, round(b.p90/3.0,2),
  (b.p90 >= cfg.smp and b.r30 <= (b.p90/3.0)*(1-cfg.dec)),
  (b.excl is null or b.excl='No relationship owner assigned') and (b.retained is true or (b.last_ref is not null and c.as_of-b.last_ref < cfg.aw)),
  b.excl is null and b.own is not null,
  coalesce(b.excl, case when b.own is null then 'No relationship owner assigned' end),
  case
    when b.excl is not null or b.own is null then 'excluded'
    when b.last_ref is null then 'insufficient_history'
    when c.as_of-b.last_ref >= cfg.em then 'emergency'
    when c.as_of-b.last_ref >= cfg.cr then 'critical'
    when c.as_of-b.last_ref >= cfg.na then 'needs_attention'
    when (c.as_of-b.last_ref >= cfg.ew and b.p90 >= cfg.ewp and (c.as_of-b.last_ref) > cfg.ewm*(90.0/b.p90))
      or (b.p90 >= cfg.smp and b.r30 <= (b.p90/3.0)*(1-cfg.dec)) then 'early_warning'
    else 'healthy' end,
  case when b.last_ref is null then 'No verified referral in Velocify or Power BI'
       else 'Last verified referral '||b.last_ref||' ('||case when b.last_v is not null and b.last_v>=coalesce(b.latest_lead_date,b.last_v) then 'Velocify' else 'Power BI latest lead' end||'); '||b.r30||' in last 30 days vs '||b.p90||' in prior 90' end,
  c.as_of, c.cstart
from b cross join cov c cross join cfg;
$$;
revoke all on function public.rm2027_agent_signals() from public;
grant execute on function public.rm2027_agent_signals() to anon, authenticated;

-- helper: next business day
create or replace function public.rm2027_business_day(d date, n int) returns date
 language plpgsql immutable set search_path='' as $$
 declare r date:=d; i int:=0; begin
  while i<n loop r:=r+1; if extract(isodow from r)<6 then i:=i+1; end if; end loop; return r; end $$;

-- 11. Idempotent recovery-case generation and verification ---------------------------
create or replace function public.rm2027_sync_cases()
returns jsonb language plpgsql security definer set search_path='' as $$
declare s record; c record; opened int:=0; escalated int:=0; recovered int:=0; today date:=(now() at time zone 'America/New_York')::date;
 init_days int:=(public.rm2027_cfg('initial_action_business_days'))::text::int; rev int:=(public.rm2027_cfg('emergency_review_days'))::text::int;
 cid uuid; n int;
begin
 perform pg_advisory_xact_lock(hashtext('rm2027_sync_cases'));
 for s in select * from public.rm2027_agent_signals() where eligible and category in ('critical','emergency') loop
   cid:=null;
   select r.id into cid from public.rm_recovery_cases r where public.rm2027_key(r.agent_name)=s.agent_key and r.closed_at is null limit 1;
   if cid is null then
     insert into public.rm_recovery_cases(agent_name,risk_type,next_action,severity,recovery_status,owner,followup_date,initial_action_due,next_review_due,last_referral_date,days_at_open,origin,escalated_at)
     values (s.agent_name,'referral_inactivity','Review relationship history and set a specific recovery objective',s.category,'action_needed',s.owner,
             public.rm2027_business_day(today,init_days), public.rm2027_business_day(today,init_days), case when s.category='emergency' then today+rev end, s.last_referral, s.days_since_referral,
             case when s.days_since_referral >= 120 then 'auto: existing backlog at go-live' else 'auto' end,
             case when s.category='emergency' then now() end)
     on conflict (agent_name) where closed_at is null do nothing returning id into cid;
     if cid is not null then opened:=opened+1; end if;
   elsif exists(select 1 from public.rm_recovery_cases r where r.id=cid and r.severity is distinct from 'emergency' and r.recovery_status not in ('recovered','closed_nurture')) and s.category='emergency' then
     update public.rm_recovery_cases set severity='emergency', escalated_at=now(), next_review_due=coalesce(next_review_due,today+rev),
       last_referral_date=s.last_referral where id=cid;
     escalated:=escalated+1;
   end if;
   if cid is not null then select * into c from public.rm_recovery_cases where id=cid; end if;
   if cid is not null and c.recovery_status not in ('recovered','closed_nurture') then
     insert into public.rm_next_actions(idempotency_key,agent_name,agent_key,case_id,kind,strategy,action_type,title,detail,owner,due_date,created_by)
     values ('case:'||c.id||':initial',s.agent_name,s.agent_key,c.id,'review','Reconnect','case_review','Review relationship history and set recovery objective',
       s.evidence||'. Never guess the reason; document it after speaking with the Realtor.', s.owner, coalesce(c.initial_action_due,public.rm2027_business_day(today,init_days)),'system')
     on conflict (idempotency_key) do nothing;
     if s.category='emergency' then
       insert into public.rm_next_actions(idempotency_key,agent_name,agent_key,case_id,kind,strategy,action_type,title,detail,owner,due_date,created_by)
       values ('case:'||c.id||':director',s.agent_name,s.agent_key,c.id,'director_request','Leadership intervention','director_review',
         'Director review: approve recovery or long-term strategy', 'Emergency (90+ days). Review historical production and decide on LP involvement.', 'Nyny', public.rm2027_business_day(today,init_days),'system')
       on conflict (idempotency_key) do nothing;
     end if;
   end if;
 end loop;
 -- Verify recovery only from later qualifying business (Velocify referral after case opened).
 for c in select r.*, (select min(x.referral_date) from public.rm2027_referrals x where x.agent_key=public.rm2027_key(r.agent_name) and x.referral_date > (r.opened_at at time zone 'America/New_York')::date) ev
          from public.rm_recovery_cases r where r.closed_at is null and r.recovery_status not in ('recovered') loop
   if c.ev is not null then
     update public.rm_recovery_cases set recovery_status='recovered', recovered_referral_date=c.ev where id=c.id;
     recovered:=recovered+1;
     insert into public.rm_next_actions(idempotency_key,agent_name,agent_key,case_id,kind,strategy,action_type,title,detail,owner,due_date,created_by)
     select 'case:'||c.id||':reinforce:'||d.n, c.agent_name, public.rm2027_key(c.agent_name), c.id,'post_recovery','Strengthen team connection','post_recovery',d.t,
            'Verified referral on '||c.ev||'. 30-day reinforcement plan.', coalesce(c.owner,'Amanda'), today+d.n,'system'
     from (values (3,'Recognize the renewed partnership'),(14,'Advance agreed commitments'),(30,'Review progress toward business goals')) d(n,t)
     on conflict (idempotency_key) do nothing;
     if c.recovery_action_at is not null then
       begin update public.rm_recovery_cases set closed_at=now() where id=c.id; exception when others then null; end;
     end if;
   end if;
 end loop;
 -- Monitoring actions resolve themselves only when a verified referral arrives.
 update public.rm_next_actions a set status='done', completed_at=now(), completed_by='system',
   completion_evidence='Verified referral '||x.d||' (Velocify)'
 from (select a2.id, min(r.referral_date) d from public.rm_next_actions a2 join public.rm2027_referrals r on r.agent_key=a2.agent_key
       where a2.kind='monitor' and a2.status='open' and r.referral_date >= (a2.created_at at time zone 'America/New_York')::date group by a2.id) x
 where a.id=x.id;
 get diagnostics n = row_count;
 return jsonb_build_object('opened',opened,'escalated',escalated,'recovered',recovered,'monitors_resolved',n,'ran_at',now());
end $$;
revoke all on function public.rm2027_sync_cases() from public;
grant execute on function public.rm2027_sync_cases() to anon, authenticated;

-- 12. Atomic guided-outreach save -------------------------------------------------
create or replace function public.rm2027_save_outreach(p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare canon text; k text; prof record; existing record; act_id bigint; out_id uuid; a jsonb; grp text:=p->>'group'; oc text:=p->>'outcome';
 meaningful boolean; legacy_outcome text; act_type text; today date:=(now() at time zone 'America/New_York')::date; d date; aid uuid; ids uuid[]:='{}';
 v_kind text; v_owner text; v_year int:=(public.rm2027_cfg('planning_year'))::text::int; case_row record; notes text; emp text:=coalesce(nullif(trim(p->>'employee'),''),'Amanda');
 allowed jsonb:='{"Connected":["Relationship going well","Business has slowed","Working with another lender","Concern or frustration expressed","Growth opportunity identified","Personal circumstances","Interested in meeting","Other feedback"],
   "Unable to connect":["No answer","Voicemail left","Email or text sent","Repeated unsuccessful attempts"],
   "Meeting or engagement":["Business planning completed","Break bread completed","Team meeting completed","New Realtor meeting completed","Strategic partner meeting completed","Introduction completed","Education or event engagement"],
   "Relationship status changed":["Working exclusively with another lender","Reduced production or part-time","Retired or left industry","Requested no further outreach","Relationship re-established"]}';
 types text[]:=array['Agent Talk-to','Reconnect Outreach','New Agent Follow-up','Business Planning','Break Breads','Team Meeting','New Realtor Meeting','Strategic Partner Meeting','Partner Meeting','Co-hosted Event','Retention Meeting','Birthday Outreach','Holiday Outreach','Agent Appreciation','Market Update','Realtor Buddy Referral Ask','Buddy Intro Received','Channel Meeting','Team / Office Presentation'];
begin
 if coalesce(trim(p->>'client_key'),'')='' then raise exception 'client_key required' using errcode='22023'; end if;
 select o.id, o.activity_id into existing from public.rm_outreach_log o where o.client_key=p->>'client_key';
 if found then
   return jsonb_build_object('duplicate',true,'outreach_id',existing.id,'activity_id',existing.activity_id,
     'action_ids',(select coalesce(jsonb_agg(id),'[]') from public.rm_next_actions where outreach_id=existing.id));
 end if;
 canon:=public.relationship_identity(p->>'agent_name');
 if canon is null then raise exception 'Choose one canonical agent record' using errcode='23514'; end if;
 k:=public.rm2027_key(canon);
 select * into prof from public.agent_profiles where agent_name=canon;
 if allowed->grp is null or not (allowed->grp ? oc) then raise exception 'Choose a valid outcome' using errcode='23514'; end if;
 if coalesce(prof.do_not_contact,false) and grp<>'Relationship status changed' then
   raise exception 'Outreach is suppressed for this agent (do not contact)' using errcode='23514'; end if;
 d:=coalesce(nullif(p->>'act_date','')::date, today);
 if d>today then raise exception 'Activity date cannot be in the future' using errcode='23514'; end if;
 if jsonb_typeof(p->'actions') is distinct from 'array' or jsonb_array_length(p->'actions')=0 then
   raise exception 'Add at least one specific next action' using errcode='23514'; end if;
 meaningful:= grp in ('Connected','Meeting or engagement') or oc='Relationship re-established';
 legacy_outcome:= case
   when grp='Meeting or engagement' then 'Meeting Held'
   when oc='No answer' then 'No answer' when oc='Voicemail left' then 'Left voicemail'
   when oc='Email or text sent' then 'No answer + text sent' when oc='Repeated unsuccessful attempts' then 'No answer'
   when oc='Requested no further outreach' then 'Remove / No Further Contact'
   when grp='Relationship status changed' then 'Updated'
   else 'Connected / meaningful conversation' end;
 act_type:= case oc when 'Business planning completed' then 'Business Planning' when 'Break bread completed' then 'Break Breads'
   when 'Team meeting completed' then 'Team Meeting' when 'New Realtor meeting completed' then 'New Realtor Meeting'
   when 'Strategic partner meeting completed' then 'Strategic Partner Meeting' when 'Introduction completed' then 'Partner Meeting'
   when 'Education or event engagement' then 'Co-hosted Event' else coalesce(nullif(p->>'act_type',''),'Agent Talk-to') end;
 if not (act_type = any(types)) then raise exception 'Unsupported activity type' using errcode='23514'; end if;
 notes:='[2027 guided outreach] Outcome: '||grp||' · '||oc
   ||coalesce(E'\nWhat we learned: '||nullif(trim(p->>'learned'),''),'')
   ||coalesce(E'\nReason documented: '||nullif(trim(p->>'reason'),''),'')
   ||E'\nNext: '||(select string_agg((x->>'title')||' — '||(x->>'owner')||' by '||(x->>'due'),'; ') from jsonb_array_elements(p->'actions') x);
 insert into public.amanda_activities(agent_name,act_type,act_date,outcome,follow_up_date,notes,created_at)
 values (canon,act_type,d,legacy_outcome,
   (select min((x->>'due')::date) from jsonb_array_elements(p->'actions') x where lower(x->>'owner')=lower(emp)), notes, now())
 returning id into act_id;
 insert into public.rm_outreach_log(client_key,activity_id,agent_name,agent_key,outcome_group,outcome,attempt,meaningful,learned,reduced_activity_reason,risk_category,days_since_referral,employee)
 values (p->>'client_key',act_id,canon,k,grp,oc,true,meaningful,nullif(trim(p->>'learned'),''),nullif(p->>'reason',''),nullif(p->>'risk',''),nullif(p->>'days','')::int,emp)
 returning id into out_id;

 for a in select * from jsonb_array_elements(p->'actions') loop
   if coalesce(trim(a->>'title'),'')='' or coalesce(trim(a->>'owner'),'')='' or coalesce(trim(a->>'detail'),'')='' or (a->>'due') !~ '^\d{4}-\d{2}-\d{2}$' or coalesce(a->>'key','')='' then
     raise exception 'Each action needs a specific action, details, owner and due date' using errcode='23514'; end if;
   if (a->>'due')::date < d then raise exception 'Due date cannot be before the activity' using errcode='23514'; end if;
   v_kind:= case a->>'type'
     when 'director_review' then 'director_request' when 'resolve_concern' then 'resolution'
     when 'resources' then 'commitment' when 'commitment' then 'commitment' when 'business_resources' then 'commitment'
     when 'business_planning' then 'planning' when 'break_bread' then 'meeting' when 'team_meeting' then 'meeting'
     when 'introduction' then 'introduction' when 'monitor_referrals' then 'monitor' when 'classification_review' then 'review'
     when 'post_recovery' then 'post_recovery' else 'action' end;
   v_owner:= case when v_kind='director_request' then 'Nyny' else trim(a->>'owner') end;
   aid:=null;
   insert into public.rm_next_actions(idempotency_key,agent_name,agent_key,outreach_id,kind,strategy,action_type,title,detail,owner,due_date,created_by)
   values (p->>'client_key'||':'||(a->>'key'),canon,k,out_id,v_kind,nullif(a->>'strategy',''),coalesce(a->>'type','custom'),trim(a->>'title'),trim(a->>'detail'),v_owner,(a->>'due')::date,emp)
   on conflict (idempotency_key) do nothing returning id into aid;
   if aid is not null then ids:=ids||aid; end if;
   -- real workflow side effects
   if a->>'type'='business_planning' then
     insert into public.rm_business_plans(agent_name,agent_key,plan_year,status,invited_on,next_action,owner,due_date,updated_by)
     values (canon,k,v_year,'invited',d,trim(a->>'title'),v_owner,(a->>'due')::date,emp)
     on conflict (agent_key,plan_year) do update set
       status=case when public.rm_business_plans.status in ('not_approached','not_interested','deferred') then 'invited' else public.rm_business_plans.status end,
       invited_on=coalesce(public.rm_business_plans.invited_on,excluded.invited_on), next_action=excluded.next_action, owner=excluded.owner,
       due_date=excluded.due_date, updated_by=emp, updated_at=now();
   elsif a->>'type'='nurture' then
     update public.agent_profiles set outreach_cadence_days=coalesce(nullif(a->>'cadence_days','')::int,60), nurture_reason=trim(a->>'detail'),
       nurture_updated_at=now(), nurture_updated_by=emp, next_rm_followup=(a->>'due')::date where agent_name=canon;
   elsif a->>'type'='suppress_outreach' then
     update public.agent_profiles set do_not_contact=true, outreach_suppressed_at=now(), outreach_suppressed_reason=trim(a->>'detail') where agent_name=canon;
     update public.rm_next_actions set status='cancelled', updated_at=now(), completion_evidence='Realtor requested no further outreach'
       where agent_key=k and status in ('open','in_progress') and kind not in ('director_request','review') and idempotency_key not like p->>'client_key'||':%';
     update public.rm_recovery_cases set recovery_status='closed_nurture', next_action='Outreach stopped at Realtor request' where public.rm2027_key(agent_name)=k and closed_at is null;
   elsif a->>'type'='post_recovery' then
     insert into public.rm_next_actions(idempotency_key,agent_name,agent_key,outreach_id,kind,strategy,action_type,title,detail,owner,due_date,created_by)
     select p->>'client_key'||':reinforce:'||x.n,canon,k,out_id,'post_recovery','Strengthen team connection','post_recovery',x.t,'30-day reinforcement plan after the relationship was re-established',v_owner,d+x.n,emp
     from (values (7,'Recognize the renewed partnership'),(14,'Advance agreed commitments'),(30,'Review progress toward business goals')) x(n,t)
     on conflict (idempotency_key) do nothing;
   end if;
 end loop;

 if oc='Business planning completed' then
   insert into public.rm_business_plans(agent_name,agent_key,plan_year,status,completed_on,leader,participants,business_goals,growth_opportunities,agreed_commitments,updated_by)
   values (canon,k,v_year,'completed',d,coalesce(nullif(p->>'leader',''),emp),nullif(p->>'participants',''),nullif(p->>'goals',''),nullif(p->>'growth',''),nullif(p->>'commitments',''),emp)
   on conflict (agent_key,plan_year) do update set status='completed', completed_on=excluded.completed_on, leader=excluded.leader,
     participants=coalesce(excluded.participants,public.rm_business_plans.participants), business_goals=coalesce(excluded.business_goals,public.rm_business_plans.business_goals),
     growth_opportunities=coalesce(excluded.growth_opportunities,public.rm_business_plans.growth_opportunities),
     agreed_commitments=coalesce(excluded.agreed_commitments,public.rm_business_plans.agreed_commitments), updated_by=emp, updated_at=now();
   insert into public.rm_business_plan_meetings(agent_key,agent_name,plan_year,meeting_date,leader,participants,activity_id)
   values (k,canon,v_year,d,coalesce(nullif(p->>'leader',''),emp),nullif(p->>'participants',''),act_id) on conflict (agent_key,meeting_date) do nothing;
 end if;
 if oc in ('Retired or left industry') then
   insert into public.rm_next_actions(idempotency_key,agent_name,agent_key,outreach_id,kind,strategy,action_type,title,detail,owner,due_date,created_by)
   values (p->>'client_key'||':classification',canon,k,out_id,'review','Long-term nurture','classification_review','Review portfolio classification','Realtor reported retiring or leaving the industry. Review classification; do not delete the record.','Nyny',public.rm2027_business_day(d,2),emp)
   on conflict (idempotency_key) do nothing;
 end if;

 update public.agent_profiles set
   last_meaningful_contact_date=case when meaningful then greatest(coalesce(last_meaningful_contact_date,d),d) else last_meaningful_contact_date end,
   reduced_activity_reason=coalesce(nullif(p->>'reason',''),reduced_activity_reason),
   next_meeting_date=case when oc='Interested in meeting' then coalesce((select min((x->>'due')::date) from jsonb_array_elements(p->'actions') x where x->>'type' in ('business_planning','break_bread','team_meeting')),next_meeting_date) else next_meeting_date end
 where agent_name=canon;

 select * into case_row from public.rm_recovery_cases where public.rm2027_key(agent_name)=k and closed_at is null limit 1;
 if found and case_row.recovery_status not in ('recovered','closed_nurture') then
   update public.rm_recovery_cases set
     recovery_status=case when oc='Relationship re-established' then 'relationship_improving'
                          when nullif(p->>'strategy','') is not null and meaningful then 'recovery_plan_active'
                          when case_row.recovery_status='action_needed' then 'outreach_underway' else case_row.recovery_status end,
     reduced_activity_reason=coalesce(nullif(p->>'reason',''),case_row.reduced_activity_reason),
     strategy=coalesce(nullif(p->>'strategy',''),case_row.strategy),
     next_action=coalesce((select x->>'title' from jsonb_array_elements(p->'actions') x order by (x->>'due') limit 1),case_row.next_action)
   where id=case_row.id;
   if nullif(p->>'strategy','') is not null and meaningful and case_row.recovery_action_at is null then
     update public.agent_profiles set recovery_plan=coalesce(nullif(recovery_plan,''),p->>'strategy') where agent_name=canon;
     update public.rm_recovery_cases set recovery_action_at=now() where id=case_row.id;
   end if;
   update public.rm_next_actions set case_id=case_row.id where outreach_id=out_id and case_id is null;
 end if;

 if nullif(p->>'completes_action_id','') is not null then
   update public.rm_next_actions set status='done', completed_at=now(), completed_by=emp, completion_evidence='Logged activity #'||act_id, updated_at=now()
   where id=(p->>'completes_action_id')::uuid and agent_key=k and status in ('open','in_progress');
 end if;
 return jsonb_build_object('duplicate',false,'outreach_id',out_id,'activity_id',act_id,'agent_name',canon,'action_ids',to_jsonb(ids),'meaningful',meaningful);
end $$;
revoke all on function public.rm2027_save_outreach(jsonb) from public;
grant execute on function public.rm2027_save_outreach(jsonb) to anon, authenticated;

-- 13. Action status updates (completion requires evidence)
create or replace function public.rm2027_update_action(p jsonb) returns jsonb
 language plpgsql security definer set search_path='' as $$
 declare r public.rm_next_actions; begin
  if (p->>'status') not in ('open','in_progress','done','cancelled') then raise exception 'Invalid status' using errcode='23514'; end if;
  if p->>'status' in ('done','cancelled') and coalesce(trim(p->>'evidence'),'')='' then raise exception 'Describe what was completed (evidence)' using errcode='23514'; end if;
  update public.rm_next_actions set status=p->>'status', completion_evidence=coalesce(nullif(trim(p->>'evidence'),''),completion_evidence),
    completed_at=case when p->>'status' in ('done','cancelled') then now() end, completed_by=nullif(p->>'by',''),
    due_date=coalesce(nullif(p->>'due_date','')::date,due_date), owner=coalesce(nullif(trim(p->>'owner'),''),owner), updated_at=now()
  where id=(p->>'id')::uuid returning * into r;
  if r.id is null then raise exception 'Action not found' using errcode='P0002'; end if;
  return to_jsonb(r); end $$;
revoke all on function public.rm2027_update_action(jsonb) from public;
grant execute on function public.rm2027_update_action(jsonb) to anon, authenticated;

-- 14. Business plan updates
create or replace function public.rm2027_save_business_plan(p jsonb) returns jsonb
 language plpgsql security definer set search_path='' as $$
 declare canon text; k text; yr int:=coalesce(nullif(p->>'plan_year','')::int,(public.rm2027_cfg('planning_year'))::text::int); r public.rm_business_plans; begin
  canon:=public.relationship_identity(p->>'agent_name'); if canon is null then raise exception 'Choose one canonical agent record' using errcode='23514'; end if;
  k:=public.rm2027_key(canon);
  insert into public.rm_business_plans as b(agent_name,agent_key,plan_year,status,invited_on,scheduled_for,completed_on,leader,participants,business_goals,growth_opportunities,agreed_commitments,next_action,owner,due_date,revisit_on,updated_by)
  values (canon,k,yr,p->>'status',nullif(p->>'invited_on','')::date,nullif(p->>'scheduled_for','')::date,nullif(p->>'completed_on','')::date,nullif(p->>'leader',''),nullif(p->>'participants',''),
    nullif(p->>'business_goals',''),nullif(p->>'growth_opportunities',''),nullif(p->>'agreed_commitments',''),nullif(p->>'next_action',''),nullif(p->>'owner',''),nullif(p->>'due_date','')::date,nullif(p->>'revisit_on','')::date,nullif(p->>'by',''))
  on conflict (agent_key,plan_year) do update set status=excluded.status,
    invited_on=coalesce(excluded.invited_on,b.invited_on), scheduled_for=coalesce(excluded.scheduled_for,b.scheduled_for), completed_on=coalesce(excluded.completed_on,b.completed_on),
    leader=coalesce(excluded.leader,b.leader), participants=coalesce(excluded.participants,b.participants), business_goals=coalesce(excluded.business_goals,b.business_goals),
    growth_opportunities=coalesce(excluded.growth_opportunities,b.growth_opportunities), agreed_commitments=coalesce(excluded.agreed_commitments,b.agreed_commitments),
    next_action=coalesce(excluded.next_action,b.next_action), owner=coalesce(excluded.owner,b.owner), due_date=coalesce(excluded.due_date,b.due_date),
    revisit_on=excluded.revisit_on, updated_by=excluded.updated_by, updated_at=now()
  returning * into r;
  if r.status='completed' then
    insert into public.rm_business_plan_meetings(agent_key,agent_name,plan_year,meeting_date,leader,participants)
    values (k,canon,yr,r.completed_on,r.leader,r.participants) on conflict (agent_key,meeting_date) do nothing;
  end if;
  if r.status='scheduled' then
    insert into public.rm_next_actions(idempotency_key,agent_name,agent_key,kind,strategy,action_type,title,detail,owner,due_date,created_by)
    values ('plan:'||k||':'||yr||':'||r.scheduled_for,canon,k,'planning','Help grow their business','business_planning','Hold business planning meeting',
      'Scheduled business planning meeting', coalesce(r.owner,r.leader,'Amanda'), r.scheduled_for, coalesce(nullif(p->>'by',''),'Amanda'))
    on conflict (idempotency_key) do nothing;
  end if;
  return to_jsonb(r); end $$;
revoke all on function public.rm2027_save_business_plan(jsonb) from public;
grant execute on function public.rm2027_save_business_plan(jsonb) to anon, authenticated;

-- 15. Case management (review / Director approval / status)
create or replace function public.rm2027_update_case(p jsonb) returns jsonb
 language plpgsql security definer set search_path='' as $$
 declare r public.rm_recovery_cases; today date:=(now() at time zone 'America/New_York')::date; begin
  update public.rm_recovery_cases set
    recovery_status=coalesce(nullif(p->>'recovery_status',''),recovery_status),
    owner=coalesce(nullif(p->>'owner',''),owner), objective=coalesce(nullif(trim(p->>'objective'),''),objective),
    reduced_activity_reason=coalesce(nullif(p->>'reason',''),reduced_activity_reason), strategy=coalesce(nullif(trim(p->>'strategy'),''),strategy),
    lp_involvement=coalesce(nullif(trim(p->>'lp_involvement'),''),lp_involvement),
    director_approved_at=case when (p->>'director_approve')='true' then now() else director_approved_at end,
    director_approved_by=case when (p->>'director_approve')='true' then coalesce(nullif(p->>'by',''),'Nyny') else director_approved_by end,
    last_review_at=case when nullif(trim(p->>'review_note'),'') is not null then now() else last_review_at end,
    last_review_note=coalesce(nullif(trim(p->>'review_note'),''),last_review_note),
    next_review_due=case when nullif(trim(p->>'review_note'),'') is not null and severity='emergency' then today+(public.rm2027_cfg('emergency_review_days'))::text::int else next_review_due end
  where id=(p->>'id')::uuid and closed_at is null returning * into r;
  if r.id is null then raise exception 'Open case not found' using errcode='P0002'; end if;
  if (p->>'director_approve')='true' then
    update public.rm_next_actions set status='done',completed_at=now(),completed_by=coalesce(nullif(p->>'by',''),'Nyny'),completion_evidence='Director approved strategy: '||coalesce(r.strategy,'(see case)')
    where idempotency_key='case:'||r.id||':director' and status in ('open','in_progress');
  end if;
  return to_jsonb(r); end $$;
revoke all on function public.rm2027_update_case(jsonb) from public;
grant execute on function public.rm2027_update_case(jsonb) to anon, authenticated;

-- 16. Business planning view (table + legacy "Business Planning" activities since season start; nothing backfilled)
create or replace view public.rm2027_business_planning with (security_invoker=true) as
with legacy as (
  select public.rm2027_key(a.agent_name) agent_key, count(*) meetings, max(a.act_date) last_held
  from public.amanda_activities a
  where a.act_type ilike 'business planning%' and a.act_date >= ((select value from public.rm_retention_config where key='planning_year_start')#>>'{}')::date
    and a.outcome ~* '(held|positive|connected|meaningful)'
  group by 1)
select coalesce(b.agent_key,l.agent_key) agent_key, b.agent_name, coalesce(b.plan_year,(select (value#>>'{}')::int from public.rm_retention_config where key='planning_year')) plan_year,
  case when b.status is not null then b.status when l.last_held is not null then 'completed' else 'not_approached' end status,
  coalesce(b.completed_on, l.last_held) completed_on, b.invited_on, b.scheduled_for, b.leader, b.participants, b.business_goals, b.growth_opportunities,
  b.agreed_commitments, b.next_action, b.owner, b.due_date, b.revisit_on,
  coalesce((select count(*) from public.rm_business_plan_meetings m where m.agent_key=coalesce(b.agent_key,l.agent_key)),0)
   + coalesce(l.meetings,0) - coalesce((select count(*) from public.rm_business_plan_meetings m where m.agent_key=coalesce(b.agent_key,l.agent_key) and m.activity_id is not null),0) total_meetings,
  case when b.status is null and l.last_held is not null then 'Logged Business Planning activity' else 'Business planning record' end source
from public.rm_business_plans b full join legacy l on l.agent_key=b.agent_key;
grant select on public.rm2027_business_planning to anon, authenticated;

-- 17. Monthly snapshot capture (current month can be refreshed; closed months are kept)
create or replace function public.rm2027_capture_snapshot(m date default null) returns jsonb
 language plpgsql security definer set search_path='' as $$
 declare mon date:=date_trunc('month',coalesce(m,(now() at time zone 'America/New_York')::date))::date; cur date:=date_trunc('month',(now() at time zone 'America/New_York')::date)::date; met jsonb; rows jsonb; begin
  if mon>cur then raise exception 'Future month' using errcode='22023'; end if;
  if mon<cur and exists(select 1 from public.rm_monthly_snapshots where month=mon) then return (select metrics from public.rm_monthly_snapshots where month=mon); end if;
  if mon<cur then raise exception 'Past months cannot be reconstructed; snapshots start when captured' using errcode='22023'; end if;
  select jsonb_build_object(
    'active_partners',count(*) filter (where active_partner),
    'tiers',jsonb_build_object('Channel',count(*) filter (where tier='Channel' and eligible),'A',count(*) filter (where tier='A' and eligible),'B',count(*) filter (where tier='B' and eligible),'C',count(*) filter (where tier='C' and eligible)),
    'risk',jsonb_build_object('early_warning',count(*) filter (where category='early_warning'),'needs_attention',count(*) filter (where category='needs_attention'),'critical',count(*) filter (where category='critical'),'emergency',count(*) filter (where category='emergency'),'insufficient_history',count(*) filter (where category='insufficient_history')),
    'referred_leads_mtd',(select count(*) from public.rm2027_referrals r where r.referral_date>=mon and r.referral_date<(mon+interval '1 month')::date),
    'business_plans_completed',(select count(distinct agent_key) from public.rm2027_business_planning where status='completed'),
    'as_of',max(as_of))
  into met from public.rm2027_agent_signals();
  select coalesce(jsonb_agg(jsonb_build_object('agent',s.display_name,'tier',s.tier,'days',s.days_since_referral,'category',s.category) order by s.days_since_referral desc),'[]') into rows
  from public.rm2027_agent_signals() s where s.category in ('critical','emergency');
  insert into public.rm_monthly_snapshots(month,metrics,risk_rows) values (mon,met,rows)
  on conflict (month) do update set metrics=excluded.metrics, risk_rows=excluded.risk_rows, captured_at=now();
  return met; end $$;
revoke all on function public.rm2027_capture_snapshot(date) from public;
grant execute on function public.rm2027_capture_snapshot(date) to anon, authenticated;
