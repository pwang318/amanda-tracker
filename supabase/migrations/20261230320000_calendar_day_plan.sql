-- Drive time on meetings, and calls Amanda chooses to do early.
alter table public.face_time_events add column if not exists drive int;
do $do$
declare s text:=pg_get_functiondef('public.rm2027_save_meeting(jsonb)'::regprocedure); x text:='least(greatest((p->>''drive'')::int,0),180)';
begin
 if position('drive' in s)>0 then return; end if;
 s:=replace(s,'minutes=mins,title=ttl','minutes=mins,drive='||x||',title=ttl');
 s:=replace(s,'created_by,minutes,title','created_by,minutes,drive,title');
 s:=replace(s,'''Amanda''),mins,ttl','''Amanda''),mins,'||x||',ttl');
 if (length(s)-length(replace(s,x,'')))/length(x)<>2 then raise exception 'Meeting save was not updated'; end if;
 execute s;
end $do$;
-- A move later makes room for a meeting. A move earlier is one she took on; if she doesn't get to it, it goes back to its own day. Null puts a call back.
create or replace function public.rm2027_save_meeting_moves(p jsonb) returns jsonb language plpgsql security definer set search_path to '' as $$
declare today date:=(now() at time zone 'America/New_York')::date; out jsonb;
begin
 if jsonb_typeof(p)<>'object' or (select count(*) from jsonb_object_keys(p))>150 then raise exception 'Too many moves' using errcode='22023'; end if;
 if exists(select 1 from jsonb_each(p) e where length(e.key)>80 or jsonb_typeof(e.value)<>'null' and (coalesce(e.value->>'from','') !~ '^\d{4}-\d\d-\d\d$' or coalesce(e.value->>'to','') !~ '^\d{4}-\d\d-\d\d$'
   or (e.value->>'to')::date=(e.value->>'from')::date or ((e.value->>'to')::date<(e.value->>'from')::date)<>coalesce((e.value->>'early')::boolean,false) or (e.value->>'to')::date<today or (e.value->>'to')::date>today+400)) then raise exception 'A move is not valid' using errcode='23514'; end if;
 update public.rm_retention_config set value=coalesce((select jsonb_object_agg(e.key,e.value) from jsonb_each(value) e where (e.value->>'to')::date>=today-30 and not p ? e.key),'{}')
   ||coalesce((select jsonb_object_agg(e.key,jsonb_strip_nulls(jsonb_build_object('from',e.value->>'from','to',e.value->>'to','early',case when (e.value->>'early')::boolean then true end))) from jsonb_each(p) e where jsonb_typeof(e.value)<>'null'),'{}'),updated_at=now()
  where key='amanda_meeting_moves' returning value into out;
 return out;
end $$;
