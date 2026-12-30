-- An agent who sent a lead and hasn't met Amanda yet (Nyny, Dec 30 2026): thank them, ask how it went with the loan partner, book a New Realtor Meeting.
-- The list shows the lead beside the agent. It is read live, so a new upload or a saved phone number shows up right away.
create or replace function public.rm2027_new_agent_briefs() returns table(agent_key text,leads int,last_lead date,lp text,buyer text,in_velocify boolean,no_contact boolean)
language sql stable security definer set search_path='' as $$
 with t as (select (now() at time zone 'America/New_York')::date d),
 v as materialized (select distinct on (k) k,lp_user,buyer_name,d from (select public.rm2027_key(l.referral_partner_name) k,l.lp_user,l.buyer_name,l.date_added::date d from public.velocify_leads l,t where l.date_added>=(t.d-120)::text) q order by k,d desc),
 c as materialized (select p.k,p.n,greatest(p.ll,v.d) ll,v.lp_user,v.buyer_name,v.k is not null inv,p.nc from (select public.rm2027_key(x.agent_name) k,x.total_leads_past_year::int n,x.latest_lead_date::date ll,coalesce(btrim(x.phone),'')='' and coalesce(btrim(x.email),'')='' nc from public.agent_profiles x where coalesce(x.relationship_status,'')<>'inactive' and not coalesce(x.do_not_contact,false)) p left join v on v.k=p.k,t where greatest(p.ll,v.d)>=t.d-120),
 nm as materialized (select q.agent_name,c.k from (select distinct x.agent_name from public.amanda_activities x where x.act_type not in ('Funded Unit Snapshot','Tuesday Call Plan Snapshot','Transaction Snapshot','LP Tuesday File Update','Cold Calls')) q join c on c.k=public.rm2027_key(q.agent_name)),
 a as materialized (select distinct nm.k from public.amanda_activities r join nm on nm.agent_name=r.agent_name where r.act_type='New Realtor Meeting' or (coalesce(r.outcome,'') !~* 'voicemail|no answer' and r.act_type !~* 'snapshot|^lp |classification|override|holiday|birthday|market update|listing agent|buyer agent|contract|clear to close|ctc|transaction|missing contact|cold call|ownership|data sync|power bi' and public.rm_contact_kind(r.act_type,r.outcome,r.notes)='conversation'))
 select c.k,c.n,c.ll,case when c.lp_user is not null then initcap(btrim(split_part(c.lp_user||',',',',2))) end,nullif(btrim(c.buyer_name),''),c.inv,c.nc from c where not exists(select 1 from a where a.k=c.k);
$$;
revoke all on function public.rm2027_new_agent_briefs() from public;
grant execute on function public.rm2027_new_agent_briefs() to anon,authenticated;

create or replace function public.rm2027_keep_covered(p_commit boolean default false)
 returns table(agent text, due date, why text) language plpgsql security definer set search_path to '' as $function$
declare t date:=(now() at time zone 'America/New_York')::date; r record; d date; load jsonb:='{}'; per_day constant int:=3;
 not_personal constant text:='snapshot|^lp |classification|override|holiday|birthday|market update|listing agent|buyer agent|contract|clear to close|ctc|transaction|missing contact|cold call|ownership|data sync|power bi';
begin
 perform pg_advisory_xact_lock(hashtext('rm2027_keep_nurture'));
 for r in select x.due_date dd,count(*) c from public.rm_next_actions x where x.idempotency_key like 'cover:%' and x.status in('open','in_progress') and x.due_date>=t group by 1 loop load:=load||jsonb_build_object(r.dd::text,r.c); end loop;
 for r in
  with s as materialized (select * from public.rm2027_agent_signals()),
  la as materialized (select z.k,max(z.act_date) la,max(z.fu) fu,bool_or(z.act_type ~* '^new realtor meeting$|4-week' and z.act_date>=t-35) campaign from
   (select public.rm2027_key(a.agent_name) k,a.act_type,a.act_date,a.follow_up_date fu,public.rm_contact_kind(a.act_type,a.outcome,a.notes) kind from public.amanda_activities a where a.act_date between t-400 and t and a.act_type !~* not_personal) z where z.kind in('conversation','attempt') group by 1)
  select s.agent_name,s.agent_key,s.last_referral,la.la,coalesce(p.phone,'')='' and coalesce(p.email,'')='' nocontact from s join public.agent_profiles p on p.agent_name=s.agent_name left join la on la.k=s.agent_key
  where s.owner='Amanda' and s.exclusion is null and s.active_partner and not s.do_not_contact and coalesce(s.relationship_type,'realtor')='realtor'
   and s.agent_name ~ '[A-Za-z]{2,}.* [A-Za-z]' and s.agent_name !~* '^i''m a |rockford'
   and not (coalesce(p.lp_outreach_status,'')='nurture' and p.next_rm_followup is not null)
   and not exists(select 1 from public.rm_next_actions x where x.agent_key=s.agent_key and x.owner='Amanda' and x.status in('open','in_progress'))
   and not exists(select 1 from public.rm_work_queue q where public.rm2027_key(q.agent_name)=s.agent_key and q.owner='Amanda' and q.status='open')
   and not coalesce(la.campaign,false) and coalesce(la.fu,t-31)<t-30 -- a promised follow-up, due or just overdue, is already her next step
  -- Never contacted first, newest lead first; then whoever has waited longest.
  order by (la.la is not null), case when la.la is null then s.last_referral end desc nulls last, la.la, s.agent_name
 loop
  d:=public.rm2027_workday(t,1);
  if r.la is not null then d:=public.rm2027_workday(greatest(r.la+30,d)-1,1); end if;
  while coalesce((load->>d::text)::int,0)>=per_day loop d:=public.rm2027_workday(d,1); end loop;
  load:=load||jsonb_build_object(d::text,coalesce((load->>d::text)::int,0)+1);
  if p_commit then
   insert into public.rm_next_actions(idempotency_key,agent_name,agent_key,kind,strategy,action_type,title,detail,owner,due_date,created_by)
   values('cover:'||r.agent_key||':'||d,r.agent_name,r.agent_key,'action',case when r.la is null then 'Strengthen team connection' else 'Reconnect' end,'nurture_touch',
    case when r.la is null and r.last_referral is not null then 'Thank them for the lead and book a New Realtor Meeting' when r.la is null then 'Say hello and get to know them' else 'Check in and keep in touch' end,
    case when r.la is null then 'No conversation logged yet.' else 'Last contact '||to_char(r.la,'FMMon FMDD')||'.' end||case when r.last_referral is not null then ' Last lead '||to_char(r.last_referral,'FMMon FMDD')||'.' else '' end||
     case when r.nocontact then ' No phone or email saved. Ask the loan partner who took the lead.' else '' end||
     case when r.la is null and r.last_referral is not null then ' Thank them for the lead, ask how it went working with the loan partner and how the communication was, then book a New Realtor Meeting.' else '' end,'Amanda',d,'system') on conflict(idempotency_key) do nothing;
  end if;
  agent:=r.agent_name; due:=d; why:=case when r.la is null then 'first hello' else 'check in' end; return next;
 end loop;
end $function$;

create or replace function public.amanda_meeting_done() returns trigger language plpgsql security definer set search_path='' as $$
declare k text;
begin
 if tg_op='DELETE' then -- a mistaken entry was removed: what it finished is owed again
  update public.rm_next_actions set status='open',completed_at=null,completed_by=null,completion_evidence=null,updated_at=now() where status='done' and completion_evidence='Meeting logged as activity #'||old.id;
  if public.amanda_is_held(old.act_type,old.outcome) and not exists(select 1 from public.amanda_activities a where a.act_date=old.act_date and public.rm2027_key(a.agent_name)=public.rm2027_key(old.agent_name) and public.amanda_is_held(a.act_type,a.outcome)) then
   update public.face_time_events f set status='scheduled',completed_by=null,updated_at=now() where f.status='completed' and f.completed_by='Amanda' and f.event_date=old.act_date and public.rm2027_key(f.agent_name)=public.rm2027_key(old.agent_name); end if;
  return old; end if;
 -- Booking or holding the New Realtor Meeting is what "Book the New Realtor Meeting" was waiting for.
 if new.act_type='New Realtor Meeting' and new.outcome ~* '^(meeting (scheduled|held)|held|positive)$' then
  update public.rm_next_actions n set status='done',completed_at=now(),completed_by='Amanda',completion_evidence='Meeting logged as activity #'||new.id,updated_at=now()
   where n.agent_key=public.rm2027_key(new.agent_name) and n.owner='Amanda' and n.status in ('open','in_progress') and n.title ~* 'book (the|a) new realtor meeting'; end if;
 if tg_op='UPDATE' and public.amanda_is_held(old.act_type,old.outcome) then return new; end if;
 if not public.amanda_is_held(new.act_type,new.outcome) or not public.amanda_log_counts(new.act_type,new.outcome,new.notes) then return new; end if;
 k:=public.rm2027_key(new.agent_name); if coalesce(k,'')='' then return new; end if;
 update public.rm_next_actions n set status='done',completed_at=now(),completed_by='Amanda',completion_evidence='Meeting logged as activity #'||new.id,updated_at=now()
  where n.agent_key=k and n.owner='Amanda' and n.status in ('open','in_progress') and (n.created_at at time zone 'America/New_York')::date<=new.act_date
  and (  -- a booked time: whatever kind of meeting she chose, that day's meeting happened
        (n.kind='meeting' and n.title ~* '\d{1,2}:\d{2}\s*[ap]m' and n.due_date=new.act_date)
      or -- a plan to meet: finished by that kind of meeting
        (n.title !~* '\d{1,2}:\d{2}\s*[ap]m' and n.action_type=case new.act_type when 'Break Breads' then 'break_bread' when 'Business Planning' then 'business_planning' when 'Team Meeting' then 'team_meeting' end));
 update public.face_time_events f set status='completed',completed_by='Amanda',updated_at=now()
  where f.status='scheduled' and f.event_date=new.act_date and public.rm2027_key(f.agent_name)=k;
 return new;
end $$;

update public.rm_next_actions set title='Thank them for the lead and book a New Realtor Meeting',updated_at=now(),
 detail=btrim(detail)||' Thank them for the lead, ask how it went working with the loan partner and how the communication was, then book a New Realtor Meeting.'
 where title='Say hello and get to know them' and status in ('open','in_progress') and detail like '%Last lead%';

-- Newest leads hear from Amanda first. Each day keeps about the same number of agents: the ones who trade places sent their last lead long ago.
update public.rm_retention_config set value=jsonb_set(value,'{days}',(value->'days')||'{"hannah smith":"2027-01-05","justin canini":"2027-01-05","alfred abed":"2027-01-06","grecia gutierrez":"2027-01-06",
 "ta shina green":"2027-01-07","peggy maxson":"2027-01-07","heather stassel":"2027-01-07","rachelle coleman":"2027-01-07","scott ringer":"2027-01-08","rachel zandieh":"2027-01-08","siobhan blake":"2027-01-08","sarah martie":"2027-01-08",
 "yelonda masten":"2027-01-11","annakarina gonzalez":"2027-01-11","mike falkenberg":"2027-01-11","remy akin tolu akinrinola":"2027-01-11","darlene kuzmic":"2027-01-12","ryan phillips":"2027-01-12","jeni agriesti":"2027-01-12","rhonda brotherton":"2027-01-12",
 "nohal alshahal":"2027-01-13","miguel arteaga":"2027-01-13","patrick lombardi":"2027-01-13","rick wright":"2027-01-13",
 "thaer ahmed":"2027-01-15","alexandra antonova":"2027-01-15","kelsy yoder":"2027-01-15","brandon mcclendon":"2027-01-15","dairdre scriven":"2027-01-15","brad gilliam":"2027-01-15","elton nguyen":"2027-01-15",
 "amy agresta":"2027-01-19","ross digiorgio":"2027-01-19","kecia frye":"2027-01-19","tammy fast waller":"2027-01-20","sahel alam":"2027-01-20","ruth gonzalez":"2027-01-20","morgan stone":"2027-01-21","britney dodds":"2027-01-21",
 "phil stern":"2027-01-22","timothy oliver":"2027-01-22","heather emmert":"2027-01-22","nancy price":"2027-01-25"}'::jsonb) where key='amanda_catchup_plan';
