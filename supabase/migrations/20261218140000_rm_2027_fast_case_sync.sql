-- RM 2027: set-based recovery-case sync so it finishes well inside the 3s public (anon) statement timeout.
-- Same behaviour as before: idempotent, never duplicates a case, escalates in place, verifies recovery only
-- from later qualifying business.
create or replace function public.rm2027_sync_cases()
returns jsonb language plpgsql security definer set search_path='' as $$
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

 -- first actions for every open case (idempotent keys)
 insert into public.rm_next_actions(idempotency_key,agent_name,agent_key,case_id,kind,strategy,action_type,title,detail,owner,due_date,created_by)
 select 'case:'||r.id||':initial',s.agent_name,s.agent_key,r.id,'review','Reconnect','case_review','Review relationship history and set recovery objective',
        s.evidence,s.owner,coalesce(r.initial_action_due,due),'system'
 from public.rm_recovery_cases r join pg_temp.rm27_sig s on s.agent_key=public.rm2027_key(r.agent_name)
 where r.closed_at is null and r.recovery_status not in ('recovered','closed_nurture')
 on conflict (idempotency_key) do nothing;
 insert into public.rm_next_actions(idempotency_key,agent_name,agent_key,case_id,kind,strategy,action_type,title,detail,owner,due_date,created_by)
 select 'case:'||r.id||':director',s.agent_name,s.agent_key,r.id,'director_request','Leadership intervention','director_review',
        'Director review: approve recovery or long-term strategy','Emergency (90+ days). Review historical production and decide on LP involvement.','Nyny',due,'system'
 from public.rm_recovery_cases r join pg_temp.rm27_sig s on s.agent_key=public.rm2027_key(r.agent_name)
 where r.closed_at is null and r.severity='emergency' and s.category='emergency' and r.recovery_status not in ('recovered','closed_nurture')
 on conflict (idempotency_key) do nothing;

 -- verify recovery only from later qualifying business (Velocify referral after the case opened)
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
end $$;
revoke all on function public.rm2027_sync_cases() from public;
grant execute on function public.rm2027_sync_cases() to anon, authenticated;
