-- RM 2027 fix: align recovery-case writes with existing production constraints
-- (risk_type/next_action vocabularies; agent_name must reference agent_assignments exactly).

create or replace function public.rm2027_sync_cases()
returns jsonb language plpgsql security definer set search_path='' as $$
declare s record; c record; opened int:=0; escalated int:=0; recovered int:=0; today date:=(now() at time zone 'America/New_York')::date;
 init_days int:=(public.rm2027_cfg('initial_action_business_days'))::text::int; rev int:=(public.rm2027_cfg('emergency_review_days'))::text::int;
 cid uuid; n int; aname text; skipped int:=0;
begin
 perform pg_advisory_xact_lock(hashtext('rm2027_sync_cases'));
 for s in select * from public.rm2027_agent_signals() where eligible and category in ('critical','emergency') loop
   cid:=null;
   select r.id into cid from public.rm_recovery_cases r where public.rm2027_key(r.agent_name)=s.agent_key and r.closed_at is null limit 1;
   if cid is null then
     aname:=(select a.agent_name from public.agent_assignments a where public.rm2027_key(a.agent_name)=s.agent_key order by a.updated_at desc nulls last limit 1);
     if aname is null then skipped:=skipped+1; continue; end if;
     insert into public.rm_recovery_cases(agent_name,risk_type,next_action,severity,recovery_status,owner,followup_date,initial_action_due,next_review_due,last_referral_date,days_at_open,origin,escalated_at)
     values (aname,'Referral gap','Call agent',s.category,'action_needed',s.owner,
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
 return jsonb_build_object('opened',opened,'skipped_no_assignment',skipped,'escalated',escalated,'recovered',recovered,'monitors_resolved',n,'ran_at',now());
end $$;
revoke all on function public.rm2027_sync_cases() from public;
grant execute on function public.rm2027_sync_cases() to anon, authenticated;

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
     update public.rm_recovery_cases set recovery_status='closed_nurture' where public.rm2027_key(agent_name)=k and closed_at is null;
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
     next_action=coalesce((select case x->>'type' when 'business_planning' then 'Schedule meeting' when 'break_bread' then 'Schedule meeting' when 'team_meeting' then 'Schedule meeting'
        when 'introduction' then 'Coordinate referral with LP' when 'resolve_concern' then 'Escalate service concern' when 'monitor_referrals' then 'Review verified business'
        when 'post_recovery' then 'Confirm recovery action' else 'Call agent' end from jsonb_array_elements(p->'actions') x order by (x->>'due') limit 1),case_row.next_action)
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
