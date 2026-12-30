-- Amanda's calendar: one place to add, change and cancel meetings. Each meeting keeps its task and its calendar row together.
alter table public.face_time_events add column if not exists minutes int, add column if not exists title text, add column if not exists meeting_type text,
 add column if not exists place text, add column if not exists details text, add column if not exists group_key text;
insert into public.rm_retention_config(key,value) values('amanda_meeting_moves','{}') on conflict(key) do nothing;

create or replace function public.rm2027_meeting_group(f public.face_time_events) returns text language sql immutable set search_path to '' as $$
 select coalesce(f.group_key,substring(f.notes from '\[MEETING_GROUP:([^\]]+)\]'),f.id::text) $$;

-- Closing, reopening or re-dating a meeting's task anywhere keeps the calendar row in step.
create or replace function public.rm2027_calendar_sync() returns trigger language plpgsql security definer set search_path to '' as $$
begin
 if new.idempotency_key like 'calendar:%' then
  if new.due_date is distinct from old.due_date and new.idempotency_key=old.idempotency_key then
   update public.face_time_events set event_date=new.due_date,updated_at=now() where status='scheduled' and event_date=old.due_date and public.rm2027_key(agent_name)=new.agent_key;
   new.idempotency_key:='calendar:'||new.agent_key||':'||new.due_date;
  end if;
  if new.status is distinct from old.status then
   update public.face_time_events set status=case new.status when 'done' then 'completed' when 'cancelled' then 'cancelled' else 'scheduled' end,completed_by=case when new.status='done' then new.completed_by end,updated_at=now()
    where event_date=new.due_date and public.rm2027_key(agent_name)=new.agent_key and status=case old.status when 'done' then 'completed' when 'cancelled' then 'cancelled' else 'scheduled' end; end if;
 elsif new.idempotency_key like 'event:%' and (new.status is distinct from old.status or new.due_date is distinct from old.due_date) then
  update public.face_time_events set event_date=new.due_date,status=case new.status when 'done' then 'completed' when 'cancelled' then 'cancelled' else 'scheduled' end,updated_at=now() where 'event:'||group_key=new.idempotency_key;
 end if;
 return new;
end $$;
drop trigger if exists rm2027_calendar_sync on public.rm_next_actions;
create trigger rm2027_calendar_sync before update of status,due_date on public.rm_next_actions for each row when (new.idempotency_key like 'calendar:%' or new.idempotency_key like 'event:%') execute function public.rm2027_calendar_sync();

create or replace function public.rm2027_save_meeting(p jsonb) returns jsonb language plpgsql security definer set search_path to '' as $$
declare g text:=nullif(btrim(p->>'group'),''); ck text:=nullif(btrim(p->>'client_key'),''); today date:=(now() at time zone 'America/New_York')::date;
 d date; tm time; mins int; ty text:=btrim(coalesce(p->>'type','')); ttl text:=nullif(btrim(p->>'title'),''); plc text:=nullif(btrim(p->>'place'),''); det text:=nullif(btrim(p->>'details'),''); plp text:=nullif(btrim(p->>'lp'),'');
 names text[]:='{}'; keys text[]:='{}'; n text; c text; k text; olds public.face_time_events[]; od date; ev boolean; at text; tx text; who text; note text; body text; act text;
begin
 if ck is null then raise exception 'client_key required' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtext('amanda-calendar'));
 if g is not null then
  select array_agg(f) into olds from public.face_time_events f where public.rm2027_meeting_group(f)=g and f.status='scheduled' and f.rm like 'Amanda%';
  if olds is null then raise exception 'This meeting is no longer on the calendar. Refresh and try again.' using errcode='23514'; end if;
  od:=olds[1].event_date;
 end if;
 if p->>'action'='cancel' then
  if g is null then raise exception 'Choose a meeting to cancel' using errcode='23514'; end if;
  update public.rm_next_actions a set status='cancelled',completion_evidence='Meeting cancelled on the calendar',updated_at=now() where a.status in('open','in_progress') and (a.idempotency_key='event:'||g or exists(select 1 from unnest(olds) f where a.idempotency_key='calendar:'||public.rm2027_key(f.agent_name)||':'||f.event_date));
  update public.face_time_events f set status='cancelled',updated_at=now() where public.rm2027_meeting_group(f)=g and f.status='scheduled';
  -- The task that asked for this meeting is needed again.
  update public.rm_next_actions a set status='open',completed_at=null,completed_by=null,completion_evidence=null,due_date=greatest(a.due_date,public.rm2027_workday(today,1)),updated_at=now() where a.status='done' and a.completion_evidence='Meeting booked: '||g;
  update public.rm_retention_config set value=coalesce((select jsonb_object_agg(e.key,e.value) from jsonb_each(value) e where not(e.value->>'from'=od::text and od>=today)),'{}'),updated_at=now() where key='amanda_meeting_moves';
  return jsonb_build_object('group',g,'status','cancelled');
 end if;
 if g is null and exists(select 1 from public.face_time_events where group_key=ck) then return jsonb_build_object('group',ck,'status','scheduled'); end if;
 begin d:=(p->>'date')::date; tm:=(p->>'time')::time; mins:=(p->>'minutes')::int; exception when others then raise exception 'Add the date, time and length' using errcode='23514'; end;
 if d is null or tm is null or mins is null then raise exception 'Add the date, time and length' using errcode='23514'; end if;
 if d<today then raise exception 'Choose today or a later date' using errcode='23514'; end if;
 if mins<15 or mins>600 then raise exception 'Choose a length between 15 minutes and 10 hours' using errcode='23514'; end if;
 ev:=ty='Event or workshop';
 if olds is not null and ev<>coalesce(olds[1].meeting_type='Event or workshop',false) then raise exception 'To switch between a meeting and an event, cancel this one and add a new one' using errcode='23514'; end if;
 at:=case ty when 'New Realtor Meeting' then 'outreach' when 'Coffee or lunch' then 'break_bread' when 'Business planning' then 'business_planning' when 'Office visit or headshots' then 'team_meeting' when 'Video or phone meeting' then 'team_meeting' when 'Event or workshop' then 'team_meeting' end;
 if at is null then raise exception 'Choose the kind of meeting' using errcode='23514'; end if;
 if not ev then
  for n in select jsonb_array_elements_text(coalesce(p->'agents','[]')) loop
   c:=public.relationship_identity(n); if c is null then raise exception 'Choose % from the agent list',n using errcode='23514'; end if;
   k:=public.rm2027_key(c); if k=any(keys) then continue; end if;
   if exists(select 1 from public.agent_profiles where agent_name=c and do_not_contact) then raise exception '% is marked do not contact',c using errcode='23514'; end if;
   if exists(select 1 from public.face_time_events f where f.status='scheduled' and f.event_date=d and public.rm2027_key(f.agent_name)=k and public.rm2027_meeting_group(f) is distinct from g) then raise exception '% already has a meeting on the calendar that day',c using errcode='23514'; end if;
   names:=names||c; keys:=keys||k; end loop;
  if cardinality(names)=0 or cardinality(names)>8 then raise exception 'Choose at least one agent' using errcode='23514'; end if;
 else if ttl is null then raise exception 'Name the event' using errcode='23514'; end if; names:=array[ttl]; keys:=array[public.relationship_name_key(ttl)]; end if;
 who:=(select string_agg(case when x=upper(x) then initcap(x) else x end,' and ') from unnest(names) x);
 ttl:=coalesce(ttl,case ty when 'Office visit or headshots' then 'Office visit' when 'Video or phone meeting' then 'Scheduled call' else ty end||' with '||who);
 tx:=ttl||', '||to_char(tm,'FMHH12:MI AM');
 body:=to_char(d,'FMMonth FMDD')||', '||to_char(tm,'FMHH12:MI AM')||' to '||to_char(tm+make_interval(mins=>mins),'FMHH12:MI AM')||coalesce(' at '||plc,'')||coalesce(', with '||plp,'')||'.'||coalesce(' '||det,'');
 if g is null then g:=ck; end if;
 note:=ttl||' [CAL_CONFIRMED:Y]'||coalesce(' [LOCATION:'||translate(plc,'[]','()')||']','')||' [MEETING_AGENTS:'||array_to_string(names,' ; ')||'] [MEETING_GROUP:'||g||']';
 -- Anyone taken off the meeting is cleared first.
 if g is not null and olds is not null and not ev then
  update public.rm_next_actions a set status='cancelled',idempotency_key='moved:'||a.id,completion_evidence='Taken off this meeting',updated_at=now() where a.status in('open','in_progress') and exists(select 1 from unnest(olds) f where not public.rm2027_key(f.agent_name)=any(keys) and a.idempotency_key='calendar:'||public.rm2027_key(f.agent_name)||':'||f.event_date);
  update public.face_time_events f set status='cancelled',updated_at=now() where f.id in(select o.id from unnest(olds) o where not public.rm2027_key(o.agent_name)=any(keys));
  update public.rm_next_actions a set status='open',completed_at=null,completed_by=null,completion_evidence=null,due_date=greatest(a.due_date,public.rm2027_workday(today,1)),updated_at=now() where a.status='done' and a.completion_evidence='Meeting booked: '||g and not a.agent_key=any(keys); end if;
 for i in 1..cardinality(names) loop
  act:=case when ev then 'event:'||g else 'calendar:'||keys[i]||':'||d end;
  if not ev and od is distinct from d then
   update public.rm_next_actions set status='cancelled',idempotency_key='moved:'||id,completion_evidence='Meeting moved to '||d,updated_at=now() where idempotency_key='calendar:'||keys[i]||':'||od and status in('open','in_progress'); end if;
  update public.face_time_events f set event_date=d,event_time=tm,minutes=mins,title=ttl,meeting_type=ty,place=plc,details=det,lp=plp,group_key=g,notes=note,agent_name=names[i],updated_at=now()
   where public.rm2027_meeting_group(f)=g and f.status='scheduled' and (ev or public.rm2027_key(f.agent_name)=keys[i]);
  if not found then insert into public.face_time_events(agent_name,event_date,event_time,lp,rm,status,notes,created_by,minutes,title,meeting_type,place,details,group_key) values(names[i],d,tm,plp,'Amanda','scheduled',note,coalesce(nullif(p->>'by',''),'Amanda'),mins,ttl,ty,plc,det,g); end if;
  update public.rm_next_actions set idempotency_key='earlier:'||id where idempotency_key=act and status in('done','cancelled');
  insert into public.rm_next_actions(idempotency_key,agent_name,agent_key,kind,strategy,action_type,title,detail,owner,due_date,due_locked,created_by)
   values(act,names[i],keys[i],'meeting','Strengthen team connection',at,case when ev then to_char(d,'FMDay, FMMonth FMDD')||', '||to_char(tm,'FMHH12:MI AM')||' to '||to_char(tm+make_interval(mins=>mins),'FMHH12:MI AM') else tx end,body,'Amanda',d,true,coalesce(nullif(p->>'by',''),'Amanda'))
   on conflict(idempotency_key) do update set status='open',title=excluded.title,detail=excluded.detail,action_type=excluded.action_type,agent_name=excluded.agent_name,agent_key=excluded.agent_key,due_date=excluded.due_date,due_locked=true,updated_at=now();
  -- Booking it is what "Schedule the meeting" was waiting for.
  if not ev then update public.rm_next_actions a set status='done',completed_at=now(),completed_by='Amanda',completion_evidence='Meeting booked: '||g,updated_at=now() where a.agent_key=keys[i] and a.owner='Amanda' and a.status in('open','in_progress') and a.idempotency_key<>act
    and (a.title ~* '^schedule the meeting' and a.action_type=at or ty='New Realtor Meeting' and a.title ~* 'book (the|a) new realtor meeting'); end if;
 end loop;
 update public.rm_retention_config set value=coalesce((select jsonb_object_agg(e.key,e.value) from jsonb_each(value) e where not(e.value->>'from'=any(array_remove(array[od::text,d::text],null)) and (e.value->>'from')::date>=today)),'{}'),updated_at=now() where key='amanda_meeting_moves';
 return jsonb_build_object('group',g,'status','scheduled');
end $$;

-- Calls that gave way to a meeting keep their new day, so the list doesn't shift while she works through it.
create or replace function public.rm2027_save_meeting_moves(p jsonb) returns jsonb language plpgsql security definer set search_path to '' as $$
declare today date:=(now() at time zone 'America/New_York')::date; out jsonb;
begin
 if jsonb_typeof(p)<>'object' or (select count(*) from jsonb_object_keys(p))>150 then raise exception 'Too many moves' using errcode='22023'; end if;
 if exists(select 1 from jsonb_each(p) e where coalesce(e.value->>'from','') !~ '^\d{4}-\d\d-\d\d$' or coalesce(e.value->>'to','') !~ '^\d{4}-\d\d-\d\d$' or (e.value->>'to')::date<=(e.value->>'from')::date or (e.value->>'to')::date<today or (e.value->>'to')::date>today+400 or length(e.key)>80) then raise exception 'A move is not valid' using errcode='23514'; end if;
 update public.rm_retention_config set value=coalesce((select jsonb_object_agg(e.key,e.value) from jsonb_each(value) e where (e.value->>'to')::date>=today-30),'{}')||coalesce((select jsonb_object_agg(e.key,jsonb_build_object('from',e.value->>'from','to',e.value->>'to')) from jsonb_each(p) e),'{}'),updated_at=now() where key='amanda_meeting_moves' returning value into out;
 return out;
end $$;
revoke all on function public.rm2027_save_meeting(jsonb),public.rm2027_save_meeting_moves(jsonb),public.rm2027_calendar_sync() from public;
grant execute on function public.rm2027_save_meeting(jsonb),public.rm2027_save_meeting_moves(jsonb) to anon,authenticated;

-- Meetings already booked: fill in length, place and title so they can be edited.
update public.face_time_events f set group_key=public.rm2027_meeting_group(f),place=coalesce(place,substring(notes from '\[LOCATION:([^\]]+)\]')),
 minutes=coalesce(minutes,case when lower(agent_name) in('nia harrington','sable stevens') then 30 else 60 end),
 title=coalesce(title,case lower(agent_name) when 'nia harrington' then 'Headshots and buyer seminar planning with Nia and Sable' when 'sable stevens' then 'Headshots and buyer seminar planning with Nia and Sable' when 'amy norris' then 'New Realtor Meeting and headshots with Amy Norris' else btrim(regexp_replace(split_part(notes,'[',1),',\s*\d{1,2}:\d\d\s*[AP]M\s*$','')) end),
 meeting_type=coalesce(meeting_type,case when lower(agent_name) in('nia harrington','sable stevens') then 'Office visit or headshots' when lower(agent_name)='amy norris' then 'New Realtor Meeting' else 'Coffee or lunch' end)
 where status='scheduled' and event_date between '2027-01-05' and '2027-01-08';
update public.face_time_events f set title=btrim(regexp_replace(title,',\s*\d{1,2}:\d\d\s*[AP]M\s*$','')),
 details=coalesce(f.details,(select case when position('. ' in a.detail)>0 then btrim(substr(a.detail,position('. ' in a.detail)+2)) end from public.rm_next_actions a where a.idempotency_key='calendar:'||public.rm2027_key(f.agent_name)||':'||f.event_date))
 where status='scheduled' and event_date between '2027-01-05' and '2027-01-08';
insert into public.face_time_events(agent_name,event_date,event_time,rm,status,notes,created_by,minutes,title,meeting_type,place,details,group_key)
 select '2027 Business Planning Workshop','2027-01-07','11:00','Amanda','scheduled','2027 Business Planning Workshop [CAL_CONFIRMED:Y] [LOCATION:COhatch The Meridian Event Center] [MEETING_GROUP:2027-01-07:business-planning-workshop]','Nyny',180,'2027 Business Planning Workshop','Event or workshop','COhatch The Meridian Event Center, 1554 Polaris Pkwy, Suite 320, Columbus 43240','Must attend. Nyny is out, so Amanda is attending for the team. Afterward, log each agent she talks with under their own name.','2027-01-07:business-planning-workshop'
 where exists(select 1 from public.rm_next_actions where idempotency_key='event:2027-01-07:business-planning-workshop' and status='open') and not exists(select 1 from public.face_time_events where group_key='2027-01-07:business-planning-workshop');
