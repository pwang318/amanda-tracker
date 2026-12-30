-- Two outcomes Amanda asked for (Dec 30, 2026).
--  * Already working with another NFM loan officer: comes off the outreach list. Not a lost partner, no Director request.
--  * Covered through their team lead: routine outreach pauses; one light check-in stays on the calendar.
do $mig$
declare src text:=pg_get_functiondef('public.rm2027_save_outreach(jsonb)'::regprocedure); a text; b text;
begin
 if src like '%with_nfm%' then return; end if;
 a:='"Relationship re-established"]}'''; b:='"Relationship re-established","Already working with another NFM loan officer","Covered through their team lead"]}''';
 if (length(src)-length(replace(src,a,'')))/length(a)<>1 then raise exception 'outcome list changed'; end if; src:=replace(src,a,b);
 a:='   elsif a->>''type''=''post_recovery'' then'; if (length(src)-length(replace(src,a,'')))/length(a)<>1 then raise exception 'side effects changed'; end if;
 b:=$b$   elsif a->>'type' in ('with_nfm','team_covered') then
     if exists(select 1 from public.agent_assignments s where public.rm2027_key(s.agent_name)=k and s.rm='Nyny') and lower(emp)<>'nyny' then
       raise exception 'This is one of Nyny''s agents. Please message Nyny instead.' using errcode='23514'; end if;
     update public.rm_recovery_cases set recovery_status='closed_nurture' where public.rm2027_key(agent_name)=k and closed_at is null;
     update public.rm_next_actions set status='cancelled', updated_at=now(), completion_evidence=oc
       where agent_key=k and status in ('open','in_progress') and kind<>'director_request' and idempotency_key not like p->>'client_key'||':%';
     if a->>'type'='with_nfm' then
       update public.rm_next_actions set status='done', completed_at=now(), completed_by=emp, updated_at=now(), completion_evidence='Logged activity #'||act_id where id=aid;
       update public.amanda_activities set follow_up_date=null where id=act_id;
       insert into public.agent_assignments(agent_name,lp,level,priority,added,rm) select canon,'__REMOVED__','C',false,false,emp
         where not exists(select 1 from public.agent_assignments s where public.rm2027_key(s.agent_name)=k);
       update public.agent_assignments s set lp='__REMOVED__', updated_at=now() where public.rm2027_key(s.agent_name)=k;
       update public.agent_profiles set relationship_status='inactive', next_rm_followup=null where agent_name=canon;
     else
       update public.agent_profiles set lp_outreach_status='nurture', nurture_reason=trim(a->>'detail'), nurture_updated_at=now(), nurture_updated_by=emp, next_rm_followup=(a->>'due')::date where agent_name=canon;
     end if;
$b$; src:=replace(src,a,b||a);
 execute src;
end $mig$;
