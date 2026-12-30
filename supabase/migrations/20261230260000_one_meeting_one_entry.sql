-- One meeting, one entry (Nyny, Dec 30 2026). Rules live here so every screen follows them.
-- 1. "Break Bread" and "Break Breads" are one thing: always saved as "Break Breads", the name the reports look for.
create or replace function public.amanda_a_names() returns trigger language plpgsql set search_path='' as $$
begin
 if new.act_type ~* '^\s*break breads?\s*$' then new.act_type:='Break Breads'; end if;
 if new.outcome ~* '^\s*meeting (scheduled|held)\s*$' then new.outcome:=initcap(btrim(new.outcome)); end if;
 return new;
end $$;
drop trigger if exists amanda_a_names on public.amanda_activities;
create trigger amanda_a_names before insert or update of act_type,outcome on public.amanda_activities for each row execute function public.amanda_a_names();

create or replace function public.amanda_is_held(t text,o text) returns boolean language sql immutable set search_path='' as $$
 select coalesce(t,'') ~* '^(break breads?|business planning|team meeting|new realtor meeting|partner meeting|strategic partner meeting|channel meeting|team / office presentation|retention meeting)$'
    and coalesce(o,'') ~* '^\s*(meeting held|held|positive|completed( meeting)?)\s*$';
$$;

-- 2. The same meeting can't be saved twice, and a double tap can't save the same entry twice.
create or replace function public.amanda_no_repeats() returns trigger language plpgsql security definer set search_path='' as $$
declare k text; d date; label text;
begin
 if not public.amanda_log_counts(new.act_type,new.outcome,new.notes) then return new; end if;
 k:=public.rm2027_key(new.agent_name); if coalesce(k,'')='' then return new; end if;
 perform pg_advisory_xact_lock(hashtext('amanda-log:'||k));
 if exists(select 1 from public.amanda_activities a where a.created_at>localtimestamp-interval '10 minutes' and public.rm2027_key(a.agent_name)=k
   and a.act_type=new.act_type and a.act_date=new.act_date and a.outcome is not distinct from new.outcome and a.notes is not distinct from new.notes) then
  raise exception 'This is already saved, so there’s no need to save it again.' using errcode='23514'; end if;
 if public.amanda_is_held(new.act_type,new.outcome) and coalesce(new.notes,'') !~* '\y(second|2nd|another|separate)\s+(meeting|lunch|coffee|visit|dinner|breakfast|break bread|session)' then
  select a.act_date into d from public.amanda_activities a where public.rm2027_key(a.agent_name)=k and a.act_type=new.act_type and public.amanda_is_held(a.act_type,a.outcome)
   and a.act_date between new.act_date-3 and new.act_date+3 order by abs(a.act_date-new.act_date) limit 1;
  if d is not null then
   label:=case when new.act_type='Break Breads' then 'Break Bread' else new.act_type end;
   raise exception 'This % is already logged for %, so it’s counted. If a task is still open, tap Done on the task. If you met a second time, write “second meeting” in your note.',label,to_char(d,'FMMonth FMDD') using errcode='23514'; end if;
 end if;
 return new;
end $$;
drop trigger if exists amanda_no_repeats on public.amanda_activities;
create trigger amanda_no_repeats before insert on public.amanda_activities for each row execute function public.amanda_no_repeats();

-- 3. Logging a meeting from any form finishes the planned meeting it came from, so nobody has to log it twice to clear a task.
create or replace function public.amanda_meeting_done() returns trigger language plpgsql security definer set search_path='' as $$
declare k text;
begin
 if tg_op='DELETE' then -- a mistaken entry was removed: what it finished is owed again
  update public.rm_next_actions set status='open',completed_at=null,completed_by=null,completion_evidence=null,updated_at=now() where status='done' and completion_evidence='Meeting logged as activity #'||old.id;
  if public.amanda_is_held(old.act_type,old.outcome) and not exists(select 1 from public.amanda_activities a where a.act_date=old.act_date and public.rm2027_key(a.agent_name)=public.rm2027_key(old.agent_name) and public.amanda_is_held(a.act_type,a.outcome)) then
   update public.face_time_events f set status='scheduled',completed_by=null,updated_at=now() where f.status='completed' and f.completed_by='Amanda' and f.event_date=old.act_date and public.rm2027_key(f.agent_name)=public.rm2027_key(old.agent_name); end if;
  return old; end if;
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
drop trigger if exists amanda_meeting_done on public.amanda_activities;
create trigger amanda_meeting_done after insert or update of act_type,outcome or delete on public.amanda_activities for each row execute function public.amanda_meeting_done();
revoke all on function public.amanda_a_names(),public.amanda_no_repeats(),public.amanda_meeting_done() from public,anon,authenticated;

-- 4. Entries already saved under the other name. Only the name changes.
update public.amanda_activities set act_type='Break Breads' where act_type='Break Bread';
