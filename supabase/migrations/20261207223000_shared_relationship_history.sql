-- Explicitly reviewed summaries only. Existing private Director items are not backfilled.
create table if not exists public.relationship_shared_notes (
 id uuid primary key references public.director_hub_items(id) on delete cascade,
 agent_name text not null,
 interaction_date date not null,
 author text not null default 'Nyny',
 role text not null default 'Director',
 interaction_type text not null,
 sentiment text not null,
 category text not null,
 summary text not null check (length(trim(summary)) between 1 and 10000),
 intelligence text,
 recommendation text,
 action text,
 action_owner text,
 due_date date,
 status text not null,
 resolution text,
 agent_updated date,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.relationship_shared_notes enable row level security;
revoke all on public.relationship_shared_notes from public, anon, authenticated;
grant select on public.relationship_shared_notes to anon, authenticated;
grant select,insert,update,delete on public.relationship_shared_notes to service_role;
create policy relationship_shared_read on public.relationship_shared_notes for select to anon,authenticated using (true);
create index relationship_shared_agent_date on public.relationship_shared_notes(agent_name,interaction_date desc);

-- Normalize only spacing, punctuation and explicit Last, First format; do not guess spelling.
create or replace function public.relationship_name_key(value text) returns text
 language sql immutable set search_path='' as $$
 select trim(regexp_replace(lower(case when position(',' in coalesce(value,''))>0
 then split_part(value,',',2)||' '||split_part(value,',',1) else coalesce(value,'') end),'[^[:alnum:]]+',' ','g'))
 $$;
-- This function has invoker permissions; it never reads the private Director store.
create or replace function public.relationship_identity(search_name text) returns text
 language sql stable set search_path='' as $$
 with candidates as (
  select p.agent_name, case when p.agent_name=search_name then 0
   when public.relationship_name_key(p.agent_name)=public.relationship_name_key(search_name) then 1 else 2 end as rank
  from public.agent_profiles p
  where public.relationship_name_key(search_name)<>''
   and (public.relationship_name_key(p.agent_name)=public.relationship_name_key(search_name)
     or (p.display_name not in ('__HIDDEN__','__ROSTER_DELETE_V42__') and public.relationship_name_key(p.display_name)=public.relationship_name_key(search_name)))
  union
  select a.agent_name,case when a.agent_name=search_name then 0 else 1 end
  from public.agent_assignments a
  where public.relationship_name_key(search_name)<>'' and public.relationship_name_key(a.agent_name)=public.relationship_name_key(search_name)
 ), best as (select distinct agent_name from candidates where rank=(select min(rank) from candidates))
 select case when count(*)=1 then min(agent_name) end from best
 $$;
-- Internal trigger; only the authenticated Director/device gateway can write the source.
create or replace function director_device_private.publish_relationship_summary() returns trigger
 language plpgsql security definer set search_path='' as $$
 declare d jsonb; reviewed text; canon text; act text;
 begin
  d:=new.details;
  if tg_op='UPDATE' and old.details->>'recordType'='interaction' and
     (new.notes is distinct from old.notes or new.agent_name is distinct from old.agent_name) then
   raise exception 'Original interaction notes and agent identity must be preserved' using errcode='23514';
  end if;
  if d->>'recordType' is distinct from 'interaction' or d->>'visibility' is distinct from 'team' then
   delete from public.relationship_shared_notes where id=new.id;
   update public.rm_work_queue set status='superseded',updated_at=now() where id=new.id and source='Director relationship commitment' and status='open';
   return new;
  end if;
  reviewed:=nullif(trim(d->>'teamSummary'),'');
  if reviewed is null or length(reviewed)>10000 then raise exception 'Review the team-shared summary first' using errcode='23514'; end if;
  canon:=public.relationship_identity(new.agent_name);
  if canon is null or not exists(select 1 from public.agent_profiles p where p.agent_name=canon and coalesce(p.relationship_status,'active')<>'inactive')
     or exists(select 1 from public.agent_assignments a where public.relationship_name_key(a.agent_name)=public.relationship_name_key(canon) and a.lp='__REMOVED__') then
   raise exception 'Choose one active canonical relationship' using errcode='23514';
  end if;
  act:=nullif(trim(d->>'teamAction'),'');
  if act is not null and (nullif(trim(d->>'action'),'') is null or new.lp_name is null or (new.status<>'Complete' and new.due_date is null)) then
   raise exception 'A shared commitment requires a real action, owner and date' using errcode='23514';
  end if;
  insert into public.relationship_shared_notes(id,agent_name,interaction_date,interaction_type,sentiment,category,summary,intelligence,recommendation,action,action_owner,due_date,status,resolution,agent_updated,created_at,updated_at)
  values(new.id,canon,(d->>'interactionDate')::date,coalesce(d->>'meetingType','Relationship check-in'),coalesce(d->>'sentiment','Not assessed'),coalesce(d->>'category','General'),reviewed,
   nullif(trim(d->>'teamIntelligence'),''),nullif(trim(d->>'teamRecommendation'),''),act,case when act is not null then new.lp_name end,case when act is not null then new.due_date end,
   case when act is null then 'Complete' else new.status end,nullif(trim(d->>'teamResolution'),''),nullif(d->>'teamAgentUpdated','')::date,new.created_at,now())
  on conflict(id) do update set interaction_date=excluded.interaction_date,interaction_type=excluded.interaction_type,sentiment=excluded.sentiment,category=excluded.category,summary=excluded.summary,intelligence=excluded.intelligence,recommendation=excluded.recommendation,action=excluded.action,action_owner=excluded.action_owner,due_date=excluded.due_date,status=excluded.status,resolution=excluded.resolution,agent_updated=excluded.agent_updated,updated_at=now();
  if act is not null and new.lp_name='Amanda' and new.status<>'Complete' then
   insert into public.rm_work_queue(id,week_start,work_date,owner,agent_name,agent_key,tier,source,reason,priority_score,activity_type,status,carry_forward_next_action)
   values(new.id,date_trunc('week',new.due_date)::date,new.due_date,'Amanda',canon,'director-commitment:'||new.id::text,coalesce((select p.powerbi_level from public.agent_profiles p where p.agent_name=canon),'C'),'Director relationship commitment',act,100,'Follow-Up','open',act)
   on conflict(id) do update set work_date=excluded.work_date,reason=excluded.reason,carry_forward_next_action=excluded.carry_forward_next_action,updated_at=now()
   where public.rm_work_queue.status='open';
  elsif exists(select 1 from public.rm_work_queue where id=new.id and source='Director relationship commitment' and status='open') then
   update public.rm_work_queue set status=case when new.status='Complete' then 'complete' else 'superseded' end,completed_at=case when new.status='Complete' then now() else null end,updated_at=now() where id=new.id;
  end if;
  return new;
 end $$;
revoke all on function director_device_private.publish_relationship_summary() from public,anon,authenticated;
drop trigger if exists publish_relationship_summary on public.director_hub_items;
create trigger publish_relationship_summary after insert or update on public.director_hub_items
 for each row execute function director_device_private.publish_relationship_summary();

-- Existing legacy histories remain in their original tables. This is a read-through timeline.
create or replace function public.relationship_history(search_name text) returns jsonb
 language sql stable set search_path='' as $$
 with identity as (select public.relationship_identity(search_name) as name),
 events as (
  select n.id::text as id,n.interaction_date::text as date,n.author,n.role,n.interaction_type as type,n.sentiment,n.category,n.summary,n.intelligence,n.recommendation,n.action,n.action_owner,
   coalesce(f.due_date,q.work_date,n.due_date)::text due_date,
   case when f.resolved or q.status='complete' then 'Complete' else n.status end as status,
   coalesce(n.resolution,f.lp_note,case when q.status='complete' then q.carry_forward_reason end) as resolution
  from public.relationship_shared_notes n cross join identity i left join public.rm_lp_flags f on f.id=n.id left join public.rm_work_queue q on q.id=n.id
  where public.relationship_name_key(n.agent_name)=public.relationship_name_key(i.name)
  union all
  select 'rm:'||a.id::text,a.act_date::text,'RM','RM',a.act_type,null,null,
   trim(regexp_replace(coalesce(a.notes,''),'\\[[A-Z0-9_ -]+:[^\\]]*\\]','','g')),null,null,null,null,a.follow_up_date::text,a.outcome,null
  from public.amanda_activities a cross join identity i where public.relationship_name_key(a.agent_name)=public.relationship_name_key(i.name)
   and coalesce(a.notes,'') not like '%[TXN_TRIGGER]%' and a.act_type !~* 'snapshot|classification|portfolio profile|data sync|power bi|tier migration|file update|director private'
  union all
  select 'lp:'||c.id::text,c.call_date::text,coalesce(c.lp,'LP'),'LP','Phone call',null,null,coalesce(c.note,''),null,null,null,null,null,null,null
  from public.call_logs_history c cross join identity i where public.relationship_name_key(c.agent_name)=public.relationship_name_key(i.name)
  union all
  select 'lp-current:'||c.id,c.call_date,coalesce(c.lp,'LP'),'LP','Phone call',null,null,coalesce(c.note,c.notes,''),null,null,null,null,null,c.outcome,null
  from public.call_logs c cross join identity i where public.relationship_name_key(c.agent_name)=public.relationship_name_key(i.name)
   and not exists(select 1 from public.call_logs_history h where public.relationship_name_key(h.agent_name)=public.relationship_name_key(c.agent_name) and h.call_date::text=c.call_date and h.lp=c.lp and coalesce(h.note,'')=coalesce(c.note,c.notes,''))
  union all
  select 'buyer:'||b.id::text,left(b.created_at::text,10),coalesce(b.lp,'LP'),'LP','Buyer update',null,null,b.note,null,null,null,null,null,null,null
  from public.lead_notes b cross join identity i where public.relationship_name_key(b.lead_agent_name)=public.relationship_name_key(i.name) and nullif(trim(b.note),'') is not null
 )
 select jsonb_build_object('agent_name',(select name from identity),'events',coalesce((select jsonb_agg(to_jsonb(e) order by e.date desc nulls last,e.id) from (select * from events order by date desc nulls last,id limit 500)e),'[]'::jsonb))
 $$;
revoke all on function public.relationship_history(text),public.relationship_identity(text),public.relationship_name_key(text) from public;
grant execute on function public.relationship_history(text),public.relationship_identity(text),public.relationship_name_key(text) to anon,authenticated,service_role;
