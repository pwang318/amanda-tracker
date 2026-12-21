CREATE OR REPLACE FUNCTION public.rm2027_sync_cases()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare today date:=(now() at time zone 'America/New_York')::date;
 init_days int:=(public.rm2027_cfg('initial_action_business_days'))::text::int; rev int:=(public.rm2027_cfg('emergency_review_days'))::text::int;
 due date; opened int:=0; escalated int:=0; recovered int:=0; skipped int:=0; n int:=0; c record;
begin
 perform pg_advisory_xact_lock(hashtext('rm2027_sync_cases'));
 due:=public.rm2027_business_day(today,init_days);
 drop table if exists pg_temp.rm27_sig, pg_temp.rm27_asg, pg_temp.rm27_oc, pg_temp.rm27_refs;
 create temp table rm27_sig on commit drop as
   select agent_name, agent_key, owner, category, last_referral, days_since_referral, evidence from public.rm2027_agent_signals() where eligible and category in ('critical','emergency');
 create temp table rm27_asg on commit drop as
   select distinct on (k) k, agent_name from (select public.rm2027_key(a.agent_name) k, a.agent_name, a.updated_at from public.agent_assignments a) x order by k, updated_at desc nulls last;
 create temp table rm27_oc on commit drop as
   select public.rm2027_key(r.agent_name) k, r.id, r.severity, r.recovery_status from public.rm_recovery_cases r where r.closed_at is null;

 select count(*) into skipped from pg_temp.rm27_sig s where not exists(select 1 from pg_temp.rm27_oc o where o.k=s.agent_key) and not exists(select 1 from pg_temp.rm27_asg a where a.k=s.agent_key);

 insert into public.rm_recovery_cases(agent_name,risk_type,next_action,severity,recovery_status,owner,followup_date,initial_action_due,next_review_due,last_referral_date,days_at_open,origin,escalated_at)
 select a.agent_name,'Referral gap','Call agent',s.category,'action_needed',s.owner,due,due,case when s.category='emergency' then today+rev end,s.last_referral,s.days_since_referral,
        case when s.days_since_referral>=120 then 'auto: existing backlog at go-live' else 'auto' end, case when s.category='emergency' then now() end
 from pg_temp.rm27_sig s join pg_temp.rm27_asg a on a.k=s.agent_key
 where not exists(select 1 from pg_temp.rm27_oc o where o.k=s.agent_key)
 on conflict (agent_name) where closed_at is null do nothing;
 get diagnostics opened = row_count;

 update public.rm_recovery_cases r set severity='emergency', escalated_at=now(), next_review_due=coalesce(r.next_review_due,today+rev), last_referral_date=s.last_referral
 from pg_temp.rm27_oc o join pg_temp.rm27_sig s on s.agent_key=o.k
 where r.id=o.id and s.category='emergency' and o.severity is distinct from 'emergency' and o.recovery_status not in ('recovered','closed_nurture');
 get diagnostics escalated = row_count;

 insert into public.rm_next_actions(idempotency_key,agent_name,agent_key,case_id,kind,strategy,action_type,title,detail,owner,due_date,created_by)
 select 'case:'||r.id||':initial',s.agent_name,s.agent_key,r.id,'review','Reconnect','case_review','Reach out and set a recovery plan',
        s.evidence,s.owner,coalesce(r.initial_action_due,due),'system'
 from public.rm_recovery_cases r join pg_temp.rm27_sig s on s.agent_key=public.rm2027_key(r.agent_name)
 where r.closed_at is null and r.recovery_status not in ('recovered','closed_nurture')
 on conflict (idempotency_key) do nothing;
 -- Recovery severity alone does not assign Director work; explicit escalations remain available.


 create temp table rm27_refs on commit drop as select agent_key, referral_date from public.rm2027_referrals;
 for c in select r.id, r.agent_name, r.owner, r.recovery_action_at, min(x.referral_date) ev
          from public.rm_recovery_cases r join pg_temp.rm27_refs x on x.agent_key=public.rm2027_key(r.agent_name) and x.referral_date>(r.opened_at at time zone 'America/New_York')::date
          where r.closed_at is null and r.recovery_status<>'recovered' group by r.id, r.agent_name, r.owner, r.recovery_action_at loop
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
 end loop;

 update public.rm_next_actions a set status='done', completed_at=now(), completed_by='system', completion_evidence='Verified referral '||x.d||' (Velocify)'
 from (select a2.id, min(r.referral_date) d from public.rm_next_actions a2 join pg_temp.rm27_refs r on r.agent_key=a2.agent_key
       where a2.kind='monitor' and a2.status='open' and r.referral_date>=(a2.created_at at time zone 'America/New_York')::date group by a2.id) x
 where a.id=x.id;
 get diagnostics n = row_count;
 return jsonb_build_object('opened',opened,'skipped_no_assignment',skipped,'escalated',escalated,'recovered',recovered,'monitors_resolved',n,'ran_at',now());
end $function$
;
CREATE OR REPLACE FUNCTION public.rm2027_phase_first_steps()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    and a.idempotency_key like 'case:%:initial'
    and not exists(select 1 from public.rm_retention_config cfg where cfg.key='amanda_pto_plan_20261221' and cfg.value ? a.id::text);
  update public.rm_next_actions a set due_date=ph.new_due, updated_at=now()
  from pg_temp.rm27_phase ph where a.id=ph.id and a.due_date is distinct from ph.new_due;
  get diagnostics moved = row_count;
  update public.rm_recovery_cases c set initial_action_due=ph.new_due, followup_date=ph.new_due
  from pg_temp.rm27_phase ph where ph.idempotency_key like 'case:%:initial' and c.id=ph.case_id and c.initial_action_due is distinct from ph.new_due;
  return jsonb_build_object('rescheduled',moved,'per_day',cap,'ran_at',now());
end $function$
;
 
-- Cancel exactly the legacy, automatically created approval tasks; no manual Director tasks are affected.
update public.rm_next_actions set status='cancelled',completion_evidence='Cancelled: routine recovery no longer requires automatic Director approval.',updated_at=now()
where owner='Nyny' and kind='director_request' and action_type='director_review' and title='Approve the recovery plan' and detail='Emergency case. Decide on the plan and LP involvement.' and created_by='system' and idempotency_key='case:'||case_id||':director' and status='open';

insert into public.rm_retention_config(key,value,description) values ('amanda_availability','{"2026-12-21":0}'::jsonb,'Amanda working-day fraction; 0 is unavailable, 1 is full day')
on conflict(key) do update set value=public.rm_retention_config.value || excluded.value,updated_at=now();

-- Schedule only open, unlocked system-generated initial recovery reviews; keep all original dates.
-- Reserve two slots per day for the eight Dec 21 reviews, then fill the remaining eight-a-day capacity
-- with the existing queue in original priority order. Company holidays are the existing calendar.
with candidates as (
 select a.id,a.case_id,a.due_date,
  (a.due_date<='2026-12-21'::date) missed,
  row_number() over(partition by (a.due_date<='2026-12-21'::date) order by a.due_date,case c.severity when 'emergency' then 0 else 1 end, a.created_at,a.id) rn
 from public.rm_next_actions a join public.rm_recovery_cases c on c.id=a.case_id and c.closed_at is null
 where a.owner='Amanda' and a.status='open' and a.kind='review' and a.action_type='case_review' and a.created_by='system'
 and a.idempotency_key='case:'||a.case_id||':initial' and not a.due_locked
 and not exists(select 1 from public.rm_retention_config where key='amanda_pto_plan_20261221')
), days as (
 select d::date as day,row_number() over(order by d) as day_n from generate_series('2026-12-22'::date,'2027-02-01'::date,'1 day') d
 where extract(isodow from d)<6 and not (coalesce(public.rm2027_cfg('holidays'),'[]'::jsonb) ? d::date::text)
), slots as (
 select day,day_n,n,(day_n<=4 and n<=2) missed from days cross join generate_series(1,8) n
), ranked as (
 select *,row_number() over(partition by missed order by day,n) rn from slots
), schedule as (
 select a.id,a.case_id,a.due_date original_due,s.day planned_due from candidates a join ranked s on s.missed=a.missed and s.rn=a.rn
), journal as (
 insert into public.rm_retention_config(key,value,description)
 select 'amanda_pto_plan_20261221',jsonb_object_agg(id::text,jsonb_build_object('original_due',original_due,'planned_due',planned_due,'reason','PTO 2026-12-21; capacity 8 routine reviews per working day')),'Original and adjusted dates for Amanda approved December 21 absence' from schedule having count(*)>0
 on conflict(key) do nothing returning key
), changed as (
 update public.rm_next_actions a set due_date=s.planned_due,updated_at=now() from schedule s where a.id=s.id and exists(select 1 from journal) returning a.case_id,a.due_date
)
update public.rm_recovery_cases c set initial_action_due=x.due_date,followup_date=x.due_date from changed x where c.id=x.case_id;
