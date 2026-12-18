-- RM 2027: standalone profile quick actions and relationship preferences (additive).
create or replace function public.rm2027_add_action(p jsonb) returns jsonb
 language plpgsql security definer set search_path='' as $$
 declare canon text; k text; r public.rm_next_actions; prof record; kinds text[]:=array['action','commitment','resolution','director_request','meeting','review','planning','introduction'];
 begin
  if coalesce(trim(p->>'client_key'),'')='' then raise exception 'client_key required' using errcode='22023'; end if;
  canon:=public.relationship_identity(p->>'agent_name'); if canon is null then raise exception 'Choose one canonical agent record' using errcode='23514'; end if;
  k:=public.rm2027_key(canon);
  select * into prof from public.agent_profiles where agent_name=canon;
  if coalesce(prof.do_not_contact,false) and coalesce(p->>'kind','action') not in ('review','director_request') then
    raise exception 'Outreach is suppressed for this agent (do not contact)' using errcode='23514'; end if;
  if not (coalesce(p->>'kind','action') = any(kinds)) then raise exception 'Invalid action kind' using errcode='23514'; end if;
  if coalesce(trim(p->>'title'),'')='' or coalesce(trim(p->>'detail'),'')='' or coalesce(trim(p->>'owner'),'')='' or (p->>'due') !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'Each action needs a specific action, details, owner and due date' using errcode='23514'; end if;
  insert into public.rm_next_actions(idempotency_key,agent_name,agent_key,kind,strategy,action_type,title,detail,owner,due_date,created_by,case_id)
  values (p->>'client_key',canon,k,coalesce(p->>'kind','action'),nullif(p->>'strategy',''),coalesce(nullif(p->>'type',''),'custom'),trim(p->>'title'),trim(p->>'detail'),
    case when p->>'kind'='director_request' then 'Nyny' else trim(p->>'owner') end,(p->>'due')::date,coalesce(nullif(p->>'by',''),'Amanda'),
    (select id from public.rm_recovery_cases c where public.rm2027_key(c.agent_name)=k and c.closed_at is null limit 1))
  on conflict (idempotency_key) do update set updated_at=public.rm_next_actions.updated_at
  returning * into r;
  if p->>'kind'='resolution' and nullif(p->>'reason','') is not null then
    update public.agent_profiles set reduced_activity_reason=p->>'reason' where agent_name=canon;
  end if;
  return to_jsonb(r); end $$;
revoke all on function public.rm2027_add_action(jsonb) from public;
grant execute on function public.rm2027_add_action(jsonb) to anon, authenticated;

create or replace function public.rm2027_save_preferences(p jsonb) returns jsonb
 language plpgsql security definer set search_path='' as $$
 declare canon text; r jsonb; begin
  canon:=public.relationship_identity(p->>'agent_name'); if canon is null then raise exception 'Choose one canonical agent record' using errcode='23514'; end if;
  update public.agent_profiles set
    birthday=case when p ? 'birthday' then nullif(trim(p->>'birthday'),'') else birthday end,
    business_anniversary=case when p ? 'business_anniversary' then nullif(trim(p->>'business_anniversary'),'') else business_anniversary end,
    communication_preference=case when p ? 'communication_preference' then nullif(trim(p->>'communication_preference'),'') else communication_preference end,
    professional_achievements=case when p ? 'professional_achievements' then nullif(trim(p->>'professional_achievements'),'') else professional_achievements end,
    family_milestones=case when p ? 'family_milestones' then nullif(trim(p->>'family_milestones'),'') else family_milestones end,
    partner_goals=case when p ? 'partner_goals' then nullif(trim(p->>'partner_goals'),'') else partner_goals end,
    educational_interests=case when p ? 'educational_interests' then nullif(trim(p->>'educational_interests'),'') else educational_interests end,
    marketing_interests=case when p ? 'marketing_interests' then nullif(trim(p->>'marketing_interests'),'') else marketing_interests end,
    community_involvement=case when p ? 'community_involvement' then nullif(trim(p->>'community_involvement'),'') else community_involvement end
  where agent_name=canon;
  select jsonb_build_object('agent_name',agent_name,'birthday',birthday,'business_anniversary',business_anniversary,'communication_preference',communication_preference,
    'professional_achievements',professional_achievements,'family_milestones',family_milestones,'partner_goals',partner_goals,'educational_interests',educational_interests,
    'marketing_interests',marketing_interests,'community_involvement',community_involvement) into r from public.agent_profiles where agent_name=canon;
  return r; end $$;
revoke all on function public.rm2027_save_preferences(jsonb) from public;
grant execute on function public.rm2027_save_preferences(jsonb) to anon, authenticated;
