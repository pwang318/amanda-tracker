-- Preserve the existing private Director workspace and reuse the existing LP operational handoff queue.
-- Only explicit, allowed operational categories cross from the private note to the LP tracker.
create unique index if not exists director_hub_interaction_dedup
 on public.director_hub_items (device_workspace, md5(lower(trim(agent_name)) || '|' || (details->>'interactionDate') || '|' || lower(regexp_replace(trim(notes),'\s+',' ','g'))))
 where device_workspace is not null and details->>'recordType'='interaction';

CREATE OR REPLACE FUNCTION public.director_device_request(req jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 c director_device_private.access_config%rowtype;
 op text:=req->>'op'; pin text:=req->>'pin'; secret text; token text; payload jsonb; item_id uuid; records jsonb; shared jsonb; chosen_name text; chosen_level text; current_assignment public.agent_assignments%rowtype; new_lp text; new_rm text; current_profile public.agent_profiles%rowtype; profile_values jsonb; share_category text; previous_flag public.rm_lp_flags%rowtype; action_text text;
begin
 if op is null or op not in ('pair','unlock','list','save','lock','forget','assign','profile') then return jsonb_build_object('error','Unsupported request'); end if;
 select * into c from director_device_private.access_config where singleton=true for update;
 if not found then return jsonb_build_object('error','Device authorization has not been configured.'); end if;
 if op in ('pair','unlock') then
  secret:=case when op='pair' then req->>'code' else req->>'device' end;
  if secret is null or secret !~ '^[0-9a-f]{64}$' then return jsonb_build_object('error','Device authorization required.'); end if;
  if op='pair' then
   if c.pairing_hash is null or c.pairing_expires is null or c.pairing_expires<=now() or encode(extensions.digest(secret,'sha256'),'hex')<>c.pairing_hash then return jsonb_build_object('error','Pairing code is invalid, expired or already used.'); end if;
  else
   if c.device_hash is null or encode(extensions.digest(secret,'sha256'),'hex')<>c.device_hash then return jsonb_build_object('error','Device authorization required.'); end if;
  end if;
  if c.locked_until>now() then return jsonb_build_object('error','Too many attempts. Try again after the security lockout.'); end if;
  if pin is null or pin !~ '^[0-9]{4}$' or extensions.crypt(pin,c.pin_hash)<>c.pin_hash then
   update director_device_private.access_config set failed_attempts=case when c.locked_until is not null and c.locked_until<=now() then 1 else c.failed_attempts+1 end,
   locked_until=case when (case when c.locked_until is not null and c.locked_until<=now() then 1 else c.failed_attempts+1 end)>=5 then now()+interval '15 minutes' else null end where singleton=true;
   return jsonb_build_object('error','Incorrect PIN.');
  end if;
  token:=encode(extensions.gen_random_bytes(32),'hex');
  if op='pair' then secret:=encode(extensions.gen_random_bytes(32),'hex'); end if;
  update director_device_private.access_config set
   device_hash=case when op='pair' then encode(extensions.digest(secret,'sha256'),'hex') else c.device_hash end,
   pairing_hash=case when op='pair' then null else c.pairing_hash end,
   pairing_expires=case when op='pair' then null else c.pairing_expires end,
   failed_attempts=0,locked_until=null,session_hash=encode(extensions.digest(token,'sha256'),'hex'),session_expires=now()+interval '30 minutes',session_max=now()+interval '8 hours'
   where singleton=true;
  return jsonb_build_object('ok',true,'session',token,'device',case when op='pair' then secret else null end);
 end if;
 secret:=req->>'session';
 if secret is null or secret !~ '^[0-9a-f]{64}$' or c.session_hash is null or c.session_expires is null or c.session_max is null or c.session_expires<=now() or c.session_max<=now() or encode(extensions.digest(secret,'sha256'),'hex')<>c.session_hash then return jsonb_build_object('error','Session locked. Enter your PIN on the authorized device.','locked',true); end if;
 if op in ('lock','forget') then
  update director_device_private.access_config set session_hash=null,session_expires=null,session_max=null,device_hash=case when op='forget' then null else c.device_hash end where singleton=true;
  return jsonb_build_object('ok',true);
 end if;
 update director_device_private.access_config set session_expires=least(c.session_max,now()+interval '30 minutes') where singleton=true;
 if op='list' then
  select coalesce(jsonb_agg(to_jsonb(q) - 'owner_id' - 'device_workspace'),'[]'::jsonb) into records from
   (select * from public.director_hub_items where device_workspace=c.workspace_id order by due_date asc nulls last,updated_at desc) q;
  select jsonb_build_object(
   'accounts',coalesce((select jsonb_agg(to_jsonb(q) order by q.agent_name) from (
      select p.agent_name,p.powerbi_level as level,a.rm,a.lp,a.updated_at as assignment_revision,p.latest_lead_date,p.latest_close_date,p.total_leads_past_year,p.closes_past_year,p.email,p.phone,p.address,p.birthday,p.updated_at as profile_revision,p.brokerage,p.relationship_type,p.strategic_partner_category,p.last_meaningful_contact_date,p.next_meeting_date,p.personal_notes,p.partner_goals,p.partner_pain_points,p.next_growth_opportunity,p.growth_opportunity_deadline,p.referral_leakage_notes,p.recovery_plan,p.co_marketing,p.competitor_risk_flag,p.high_potential_flag,
      coalesce(crm.recent_90,0) as crm_recent_90,coalesce(crm.prior_90,0) as crm_prior_90,coalesce(feed.first_date<=((now() at time zone 'America/New_York')::date-180)::text and feed.last_date>=((now() at time zone 'America/New_York')::date-7)::text,false) as crm_comparison_current,
      case when coalesce(a.lp,'') in ('','Unassigned') then coalesce((select jsonb_agg(to_jsonb(h) order by h.last_lead desc nulls last,h.lp) from (select v.lp_user as lp,count(distinct nullif(trim(v.lead_key),'')) as leads,max(v.date_added) as last_lead from public.velocify_leads v where upper(trim(v.referral_partner_name))=upper(trim(p.agent_name)) and nullif(trim(v.lp_user),'') is not null group by v.lp_user order by max(v.date_added) desc nulls last limit 5) h),'[]'::jsonb) else '[]'::jsonb end as lp_history,
      (p.powerbi_last_seen_at=(select max(powerbi_last_seen_at) from public.agent_profiles)) as current_source
      from public.agent_profiles p left join public.agent_assignments a on upper(trim(a.agent_name))=upper(trim(p.agent_name))
      left join lateral (select
        count(distinct nullif(trim(v.lead_key),'')) filter(where left(v.date_added,10)>=((now() at time zone 'America/New_York')::date-90)::text) as recent_90,
        count(distinct nullif(trim(v.lead_key),'')) filter(where left(v.date_added,10)<((now() at time zone 'America/New_York')::date-90)::text) as prior_90
        from public.velocify_leads v where upper(trim(v.referral_partner_name))=upper(trim(p.agent_name)) and v.date_added ~ '^\d{4}-\d{2}-\d{2}' and left(v.date_added,10)>=((now() at time zone 'America/New_York')::date-180)::text and left(v.date_added,10)<=((now() at time zone 'America/New_York')::date)::text) crm on true
      cross join (select min(left(date_added,10)) as first_date,max(left(date_added,10)) as last_date from public.velocify_leads where date_added ~ '^\d{4}-\d{2}-\d{2}') feed
      where coalesce(p.relationship_status,'active')<>'inactive' and coalesce(p.display_name,'') not in ('__HIDDEN__','__ROSTER_DELETE_V42__') and coalesce(p.do_not_contact,false)=false and coalesce(a.lp,'')<>'__REMOVED__'
      and (a.rm='Nyny' or (p.powerbi_last_seen_at=(select max(powerbi_last_seen_at) from public.agent_profiles) and p.powerbi_level in ('A','B','C')))
   ) q),'[]'::jsonb),
   'portfolio', (select jsonb_build_object('raw_graded',count(*) filter(where p.powerbi_level in ('A','B','C')),'excluded_graded',count(*) filter(where p.powerbi_level in ('A','B','C') and (p.relationship_status='inactive' or p.display_name in ('__HIDDEN__','__ROSTER_DELETE_V42__') or a.lp='__REMOVED__' or coalesce(p.do_not_contact,false))),'stamp',max(p.powerbi_last_seen_at)) from public.agent_profiles p left join public.agent_assignments a on upper(trim(a.agent_name))=upper(trim(p.agent_name)) where p.powerbi_last_seen_at=(select max(powerbi_last_seen_at) from public.agent_profiles)),
   'amanda_overdue',coalesce((select jsonb_agg(to_jsonb(q) order by q.work_date,q.agent_name) from (
      select w.agent_name,w.work_date,w.activity_type,w.reason,w.carry_forward_next_action
      from public.rm_work_queue w join public.agent_assignments a on upper(trim(a.agent_name))=upper(trim(w.agent_name))
      where w.owner='Amanda' and a.rm='Amanda' and lower(w.status)='open' and w.work_date<(now() at time zone 'America/New_York')::date and a.lp<>'__REMOVED__'
   ) q),'[]'::jsonb),
   'amanda_ownership_review',coalesce((select jsonb_agg(to_jsonb(q) order by q.work_date,q.agent_name) from (
    select w.agent_name,w.work_date,w.activity_type,w.reason,w.carry_forward_next_action,a.rm as current_rm,a.lp as current_lp
    from public.rm_work_queue w left join public.agent_assignments a on upper(trim(a.agent_name))=upper(trim(w.agent_name))
    where w.owner='Amanda' and lower(w.status)='open' and w.work_date<(now() at time zone 'America/New_York')::date
    and (a.rm is distinct from 'Amanda' or a.lp is null or a.lp='__REMOVED__')
   ) q),'[]'::jsonb),
   'director_handoffs',coalesce((select jsonb_agg(to_jsonb(f) - 'created_by') from public.rm_lp_flags f join public.director_hub_items i on i.id=f.id and i.device_workspace=c.workspace_id),'[]'::jsonb),
   'handoffs',coalesce((select jsonb_agg(to_jsonb(q) order by q.due_date nulls last,q.agent_name) from (
      select f.agent_name,f.lp,f.note,f.due_date,f.receipt_confirmed_at,f.contact_attempted_at,f.contact_confirmed_at,f.lp_note
      from public.rm_lp_flags f where not coalesce(f.resolved,false)
   ) q),'[]'::jsonb)
  ) into shared;
  return jsonb_build_object('ok',true,'items',records,'shared',shared);
 end if;
 if op='assign' then
  new_lp:=req->>'lp'; new_rm:=req->>'rm';
  if new_lp is null or new_rm is null or new_lp not in ('Gavin','Jordan','Karen','Osgood','Said','Unassigned') or new_rm not in ('Amanda','Nyny','Unassigned') then return jsonb_build_object('error','Choose a valid RM and LP.'); end if;
  select p.agent_name,p.powerbi_level into chosen_name,chosen_level from public.agent_profiles p where p.agent_name=req->>'agent_name' and coalesce(p.relationship_status,'active')<>'inactive' and coalesce(p.display_name,'') not in ('__HIDDEN__','__ROSTER_DELETE_V42__') and not coalesce(p.do_not_contact,false);
  if chosen_name is null then return jsonb_build_object('error','Active agent not found.'); end if;
  select * into current_assignment from public.agent_assignments a where upper(trim(a.agent_name))=upper(trim(chosen_name)) for update;
  if found then
   if current_assignment.lp='__REMOVED__' then return jsonb_build_object('error','Archived agent cannot be assigned.'); end if;
   if current_assignment.updated_at is distinct from nullif(req->>'revision','')::timestamptz then return jsonb_build_object('error','Assignment changed. Refresh before saving.'); end if;
   update public.agent_assignments set lp=new_lp,rm=new_rm,updated_at=clock_timestamp() where agent_name=current_assignment.agent_name;
  else
   if coalesce(req->>'revision','')<>'' then return jsonb_build_object('error','Assignment changed. Refresh before saving.'); end if;
   if chosen_level not in ('A','B','C') or chosen_level is null then return jsonb_build_object('error','Source level requires review.'); end if;
   insert into public.agent_assignments(agent_name,lp,rm,level,updated_at) values(chosen_name,new_lp,new_rm,chosen_level,clock_timestamp());
  end if;
  return jsonb_build_object('ok',true);
 end if;
 if op='profile' then
  profile_values:=req->'values';
  if jsonb_typeof(profile_values) is distinct from 'object' or profile_values='{}'::jsonb or exists(select 1 from jsonb_each(profile_values) j where j.key not in ('email','phone','address','birthday') or jsonb_typeof(j.value) not in ('string','null') or length(coalesce(j.value#>>'{}',''))>case when j.key='address' then 500 when j.key='email' then 320 else 80 end) then return jsonb_build_object('error','Invalid contact fields.'); end if;
  select p.* into current_profile from public.agent_profiles p where p.agent_name=req->>'agent_name' and coalesce(p.relationship_status,'active')<>'inactive' and coalesce(p.display_name,'') not in ('__HIDDEN__','__ROSTER_DELETE_V42__') and not coalesce(p.do_not_contact,false) and not exists(select 1 from public.agent_assignments a where upper(trim(a.agent_name))=upper(trim(p.agent_name)) and a.lp='__REMOVED__') for update;
  if not found then return jsonb_build_object('error','Active agent not found.'); end if;
  if current_profile.updated_at is distinct from nullif(req->>'revision','')::timestamp then return jsonb_build_object('error','Profile changed. Refresh before saving.'); end if;
  update public.agent_profiles set
    email=case when profile_values ? 'email' then nullif(trim(profile_values->>'email'),'') else email end,
    phone=case when profile_values ? 'phone' then nullif(trim(profile_values->>'phone'),'') else phone end,
    address=case when profile_values ? 'address' then nullif(trim(profile_values->>'address'),'') else address end,
    birthday=case when profile_values ? 'birthday' then nullif(trim(profile_values->>'birthday'),'') else birthday end,
    updated_at=clock_timestamp() at time zone 'UTC'
  where agent_name=current_profile.agent_name;
  return jsonb_build_object('ok',true);
 end if;
 payload:=req->'values';
 if jsonb_typeof(payload) is distinct from 'object' or length(payload::text)>50000 then return jsonb_build_object('error','Invalid work item.'); end if;
 if coalesce(trim(payload->>'title'),'')='' or coalesce(trim(payload->>'notes'),'')='' then return jsonb_build_object('error','Title and notes are required.'); end if;
 if payload->'details'->>'recordType'='interaction' then
  if payload->>'kind' not in ('account','feedback') or not exists(select 1 from public.agent_profiles p where p.agent_name=payload->>'agent_name' and coalesce(p.relationship_status,'active')<>'inactive' and coalesce(p.display_name,'') not in ('__HIDDEN__','__ROSTER_DELETE_V42__') and not coalesce(p.do_not_contact,false) and not exists(select 1 from public.agent_assignments a where upper(trim(a.agent_name))=upper(trim(p.agent_name)) and a.lp='__REMOVED__')) then return jsonb_build_object('error','Choose an active, verified relationship.'); end if;
  if coalesce(payload->'details'->>'interactionDate','') !~ '^\d{4}-\d{2}-\d{2}$' or (payload->'details'->>'interactionDate')::date>(now() at time zone 'America/New_York')::date or length(payload->>'notes')>10000 or payload->'details'->>'originalNotes' is distinct from payload->>'notes' then return jsonb_build_object('error','Verify the interaction date and original notes.'); end if;
  action_text:=nullif(trim(payload->'details'->>'action'),'');
  if action_text is null and (payload->>'status'<>'Complete' or payload->'details'->>'sentiment' in ('Concern','At risk')) then return jsonb_build_object('error','Record a corrective action for an unresolved concern.'); end if;
  if action_text is not null and payload->>'status'<>'Complete' and (nullif(payload->>'due_date','') is null or payload->>'lp_name' not in ('Nyny','Amanda','Mack','Daniel','Gavin','Jordan','Osgood','Karen','Said')) then return jsonb_build_object('error','Choose the actual action owner and deadline.'); end if;
  if action_text is not null and payload->>'status'='Complete' and (nullif(trim(payload->'details'->>'resolution'),'') is null or (payload->>'kind'='feedback' and nullif(payload->'details'->>'agentUpdated','') is null)) then return jsonb_build_object('error','Record the actual resolution and agent update.'); end if;
  if nullif(payload->'details'->>'agentUpdated','') is not null and ((payload->'details'->>'agentUpdated')::date < (payload->'details'->>'interactionDate')::date or (payload->'details'->>'agentUpdated')::date > (now() at time zone 'America/New_York')::date) then return jsonb_build_object('error','Agent update date is invalid.'); end if;
  share_category:=nullif(payload->'details'->>'shareCategory','');
  if coalesce(req->>'id','')<>'' then
   select f.* into previous_flag from public.rm_lp_flags f join public.director_hub_items i on i.id=f.id and i.device_workspace=c.workspace_id where f.id=(req->>'id')::uuid;
   if found then
    if payload->>'status'='Complete' and not previous_flag.resolved then return jsonb_build_object('error','LP handoff remains open.'); end if;
    if share_category is distinct from previous_flag.note or not exists(select 1 from public.director_hub_items i where i.id=previous_flag.id and i.agent_name=payload->>'agent_name') then return jsonb_build_object('error','Existing handoff cannot be reassigned or edited through the interaction.'); end if;
   end if;
  end if;
  if share_category is not null and previous_flag.id is null then
   if share_category not in ('Service concern — coordinate securely','Referral opportunity identified','Buyer introduction received','Agent requests LP follow-up') or action_text is null or nullif(payload->>'due_date','') is null or payload->>'status'='Complete' then return jsonb_build_object('error','Share only a real, open operational action.'); end if;
   select a.* into current_assignment from public.agent_assignments a where upper(trim(a.agent_name))=upper(trim(payload->>'agent_name')) and a.lp=payload->>'lp_name' and a.lp in ('Gavin','Jordan','Osgood','Karen','Said') order by (a.agent_name=payload->>'agent_name') desc limit 1;
   if not found then return jsonb_build_object('error','Select the currently assigned LP before sharing.'); end if;
  end if;
 end if;
 if coalesce(req->>'id','')='' then
  insert into public.director_hub_items(owner_id,device_workspace,kind,title,agent_name,lead_key,lp_name,status,due_date,notes,details)
   values(null,c.workspace_id,payload->>'kind',payload->>'title',payload->>'agent_name',payload->>'lead_key',payload->>'lp_name',payload->>'status',nullif(payload->>'due_date','')::date,payload->>'notes',coalesce(payload->'details','{}'::jsonb)) returning id into item_id;
 else
  update public.director_hub_items set kind=payload->>'kind',title=payload->>'title',agent_name=payload->>'agent_name',lead_key=payload->>'lead_key',lp_name=payload->>'lp_name',status=payload->>'status',due_date=nullif(payload->>'due_date','')::date,notes=payload->>'notes',details=coalesce(payload->'details','{}'::jsonb),updated_at=now()
   where id=(req->>'id')::uuid and device_workspace=c.workspace_id returning id into item_id;
 end if;
 if item_id is null then return jsonb_build_object('error','Work item not found.'); end if;
 if share_category is not null and previous_flag.id is null then
  insert into public.rm_lp_flags(id,agent_name,lp,created_by,note,due_date)
   values(item_id,current_assignment.agent_name,current_assignment.lp,'Nyny',share_category,(payload->>'due_date')::date);
 end if;
 return jsonb_build_object('ok',true,'id',item_id);
exception when unique_violation then return jsonb_build_object('error','This buyer reference or interaction already has a record.');
when check_violation or not_null_violation or invalid_text_representation or invalid_datetime_format or datetime_field_overflow then return jsonb_build_object('error','Invalid work item fields.');
end $function$
;

