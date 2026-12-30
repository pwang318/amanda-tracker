-- Same answer, read only for Amanda's active agents so the page gets it well inside the 3-second limit. Conversations logged as cold calls count.
create or replace function public.rm2027_coverage() returns jsonb language sql stable security definer set search_path to '' set jit to 'off' as $function$
with t as (select (now() at time zone 'America/New_York')::date d),
s as materialized (select * from public.rm2027_agent_signals() where owner='Amanda' and exclusion is null and active_partner and coalesce(relationship_type,'realtor')='realtor'),
mine as materialized (select s.agent_key k,a.act_type,a.outcome,a.notes,a.act_date,a.follow_up_date from public.amanda_activities a join s on s.agent_key=public.rm2027_key(a.agent_name),t
  where a.act_date<=t.d and a.act_type !~* 'snapshot|^lp |classification|override|holiday|birthday|market update|missing contact|ownership|data sync|power bi'),
c as materialized (select z.k,max(z.act_date) d,max(z.follow_up_date) fu from (select m.k,m.act_date,m.follow_up_date,public.rm_contact_kind(m.act_type,m.outcome,m.notes) kind from mine m) z where z.kind in('conversation','attempt') group by 1),
a as materialized (select x.agent_key k,min(x.due_date) d from public.rm_next_actions x where x.owner='Amanda' and x.status in('open','in_progress') group by 1),
q as materialized (select public.rm2027_key(w.agent_name) k,min(w.work_date) d from public.rm_work_queue w where w.owner='Amanda' and w.status='open' group by 1),
j as (select coalesce(s.display_name,s.agent_name) nm,s.agent_name,s.last_referral,s.lp,c.d last_contact,
   least(a.d,q.d,case when c.fu>=(select d from t)-30 then c.fu end,case when p.lp_outreach_status='nurture' then p.next_rm_followup end) nxt,
   coalesce(p.phone,'')='' and coalesce(p.email,'')='' nocontact
  from s join public.agent_profiles p on p.agent_name=s.agent_name left join c on c.k=s.agent_key left join a on a.k=s.agent_key left join q on q.k=s.agent_key)
select jsonb_build_object('active',count(*),'covered',count(*) filter(where nxt is not null),
 'hello',coalesce(jsonb_agg(jsonb_build_object('agent',nm,'name',agent_name,'next',nxt,'lead',last_referral,'nocontact',nocontact) order by nxt nulls first,nm) filter(where last_contact is null),'[]'),
 'uncovered',coalesce(jsonb_agg(jsonb_build_object('agent',nm,'name',agent_name) order by nm) filter(where nxt is null),'[]'),
 'nocontact',coalesce(jsonb_agg(jsonb_build_object('agent',nm,'name',agent_name,'lead',last_referral,'lp',lp) order by last_referral desc nulls last,nm) filter(where nocontact),'[]')) from j
$function$;
