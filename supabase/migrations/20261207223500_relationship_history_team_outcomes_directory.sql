create or replace function public.relationship_history(search_name text) returns jsonb
 language sql stable set search_path='' as $$
 with identity as (select public.relationship_identity(search_name) as name),
 events as (
  select n.id::text as id,n.interaction_date::text as date,n.author,n.role,n.interaction_type as type,n.sentiment,n.category,n.summary,n.intelligence,n.recommendation,n.action,n.action_owner,
   coalesce(f.due_date,q.work_date,n.due_date)::text due_date,
   case when f.resolved or q.status='complete' then 'Complete' when q.status='worked' then 'Worked — review outcome' when q.status='superseded' then 'Superseded' else n.status end as status,
   coalesce(n.resolution,f.lp_note,case when q.status in ('complete','worked') then coalesce(qa.outcome||': '||qa.notes,q.carry_forward_reason) end) as resolution
  from public.relationship_shared_notes n cross join identity i left join public.rm_lp_flags f on f.id=n.id left join public.rm_work_queue q on q.id=n.id left join public.amanda_activities qa on qa.id=q.completion_activity_id
  where public.relationship_name_key(n.agent_name)=public.relationship_name_key(i.name)
  union all
  select 'rm:'||a.id::text,a.act_date::text,coalesce(substring(a.notes from '\[RM_OWNER:([^]]+)\]'),'RM (author not recorded)'), case when substring(a.notes from '\[RM_OWNER:([^]]+)\]')='Nyny' then 'Director' else 'RM' end,a.act_type,null,null,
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

-- Keep directory row identity/history, but read authoritative current assignment and archive state.
create or replace view public.relationship_directory_roster with (security_invoker=true) as
select d.id,d.name,
 case when a.lp is not null and a.lp<>'__REMOVED__' then a.lp else d.lp end as lp,
 case when a.agent_name is not null then coalesce(a.rm,'') else d.rm end as rm,
 case when d.level='Builder' then d.level when p.powerbi_level in ('A','B','C') then p.powerbi_level when a.level in ('A','B','C','Channel') then a.level else d.level end as level,
 coalesce(nullif(p.phone,''),d.phone,'') as phone,coalesce(nullif(p.email,''),d.email,'') as email,
 (coalesce(d.archived,false) or coalesce(p.relationship_status='inactive',false) or coalesce(a.lp='__REMOVED__',false) or coalesce(p.display_name in ('__HIDDEN__','__ROSTER_DELETE_V42__'),false)) as archived,
 d.updated_at, i.name as canonical_agent
from public.partner_directory d
left join lateral (select public.relationship_identity(d.name) as name) i on true
left join public.agent_profiles p on p.agent_name=i.name
left join lateral (select a.* from public.agent_assignments a where public.relationship_name_key(a.agent_name)=public.relationship_name_key(i.name) order by (a.agent_name=i.name) desc,a.updated_at desc nulls last limit 1) a on true;
revoke all on public.relationship_directory_roster from public,anon,authenticated;
grant select on public.relationship_directory_roster to anon,authenticated,service_role;
