-- 1) Director rule, Dec 30 2026: an agent who is not active stays with Amanda for nurture and reconnect, so every one has a next date.
--    Removed, merged and do-not-contact records, builders and people working outside the Core Team stay off.
create or replace function public.rm2027_keep_nurture(p_commit boolean default false)
 returns table(agent text, due date, why text) language plpgsql security definer set search_path to '' as $f$
declare t date:=(now() at time zone 'America/New_York')::date; r record; d date; n int; load jsonb:='{}';
 per_day constant int:=4; not_personal constant text:='snapshot|^lp |classification|override|holiday|birthday|market update|listing agent|buyer agent|contract|clear to close|ctc|transaction|missing contact|cold call|ownership|data sync|power bi';
begin
 perform pg_advisory_xact_lock(hashtext('rm2027_keep_nurture'));
 create temp table kn_act on commit drop as
  select public.rm2027_key(z.agent_name) k, z.* from (select a.id,a.agent_name,a.act_type,a.act_date,a.outcome,a.follow_up_date,(a.created_at at time zone 'UTC') at,
    public.rm_contact_kind(a.act_type,a.outcome,a.notes) kind from public.amanda_activities a where a.act_date>=t-200 and a.act_type !~* not_personal) z;
 -- A conversation finishes the open nurture touch; the loop below then sets the next one.
 if p_commit then
  update public.rm_next_actions x set status='done',completed_at=now(),completed_by='Amanda',updated_at=now(),completion_evidence='Conversation logged as activity #'||c.id
   from (select distinct on (a.k) a.k,a.id,a.at from kn_act a where a.kind='conversation' order by a.k,a.at desc) c
   where x.action_type='nurture_touch' and x.status in('open','in_progress') and x.agent_key=c.k and c.at>x.created_at;
 end if;
 for r in select x.due_date dd,count(*) c from public.rm_next_actions x where x.action_type='nurture_touch' and x.status in('open','in_progress') and x.due_date>=t group by 1 loop load:=load||jsonb_build_object(r.dd::text,r.c); end loop;
 for r in
  with s as materialized (select * from public.rm2027_agent_signals()),
  q as materialized (select distinct public.rm2027_key(w.agent_name) k from public.rm_work_queue w where w.owner='Amanda' and w.status='open'),
  la as materialized (select k,max(act_date) filter(where act_date<=t) la,max(follow_up_date) fu,bool_or(act_type ~* '^new realtor meeting$|4-week' and act_date>=t-35) campaign from kn_act group by k)
  select s.agent_name,s.agent_key,s.exclusion,la.la from s join public.agent_profiles p on p.agent_name=s.agent_name left join la on la.k=s.agent_key
  where s.owner='Amanda' and not s.do_not_contact and coalesce(s.relationship_type,'realtor')='realtor'
   and (s.exclusion like 'Inactive relationship%' or (s.exclusion is null and not s.active_partner and coalesce(s.latest_close<t-90,true)))
   and coalesce(p.personal_notes,'') !~* 'outside the core team|does not work with nfm|no longer active agent' and coalesce(p.brokerage,'') !~* 'rockford|inspection'
   and s.agent_name ~ '[A-Za-z]{2,}.* [A-Za-z]' and s.agent_name !~* '^i''m a |rockford'
   and not (coalesce(p.lp_outreach_status,'')='nurture' and p.next_rm_followup is not null)
   and not exists(select 1 from public.rm_next_actions x where x.agent_key=s.agent_key and x.owner='Amanda' and x.status in('open','in_progress'))
   and (s.exclusion is not null or (not exists(select 1 from q where q.k=s.agent_key) and not coalesce(la.campaign,false)))
   and coalesce(la.fu,t)<=t
  order by la.la nulls first,s.agent_name
 loop
  d:=greatest(coalesce(r.la+30,t),t); d:=public.rm2027_workday(greatest(d,public.rm2027_workday(t,2))-1,1);
  while coalesce((load->>d::text)::int,0)>=per_day loop d:=public.rm2027_workday(d,1); end loop;
  load:=load||jsonb_build_object(d::text,coalesce((load->>d::text)::int,0)+1);
  if p_commit then
   insert into public.rm_next_actions(idempotency_key,agent_name,agent_key,kind,strategy,action_type,title,detail,owner,due_date,created_by)
   values('nurture:'||r.agent_key||':'||d,r.agent_name,r.agent_key,'action','Long-term nurture','nurture_touch','Nurture and reconnect',
    case when r.la is null then 'Not active right now. No personal contact on record yet.' else 'Not active right now. Last personal contact '||to_char(r.la,'FMMon FMDD')||'.' end,'Amanda',d,'system') on conflict(idempotency_key) do nothing;
  end if;
  agent:=r.agent_name; due:=d; why:=case when r.exclusion is null then 'not active' else 'marked inactive' end; return next;
 end loop;
 drop table kn_act;
end $f$;
revoke all on function public.rm2027_keep_nurture(boolean) from public,anon,authenticated;
do $$ begin if exists(select 1 from pg_extension where extname='pg_cron') then perform cron.schedule('rm2027-keep-nurture','41 10 * * 1-5','select count(*) from public.rm2027_keep_nurture(true)'); end if; end $$;

-- 2) Daily accuracy check for the Director Tracker. It never uses the tracker's own list-building rules: it goes back to the raw records,
--    finds every agent of Amanda's with a date that has arrived, and gives the recorded reason for anyone who is not on her list.
create or replace function public.rm2027_due_check(p_shown text[]) returns jsonb language sql stable security definer set search_path to '' as $f$
with t as (select (now() at time zone 'America/New_York')::date d),
s as materialized (select * from public.rm2027_agent_signals()),
shown as materialized (select distinct public.rm2027_key(n) k,n from unnest(p_shown) n),
act as materialized (select public.rm2027_key(z.agent_name) k,z.* from (select a.agent_name,a.id,a.act_date,a.follow_up_date,a.outcome,public.rm_contact_kind(a.act_type,a.outcome,a.notes) kind from public.amanda_activities a,t
  where a.act_date between t.d-45 and t.d and a.act_type !~* 'snapshot|^lp |classification|override|holiday|birthday|market update|listing agent|buyer agent|contract|clear to close|ctc|transaction|missing contact|cold call|ownership|4-week') z where z.kind in('conversation','attempt')),
lst as materialized (select distinct on(k) * from act order by k,act_date desc,id desc),
due as materialized (
 select x.agent_key k,x.due_date dd,x.title src,not(x.title ~* 'outreach attempt|communication channel|review previous attempts' or x.action_type in('case_review','nurture_touch')) must from public.rm_next_actions x,t where x.owner='Amanda' and x.status in('open','in_progress') and x.due_date<=t.d
 union all select public.rm2027_key(q.agent_name),q.work_date,coalesce(q.activity_type,'Scheduled work'),false from public.rm_work_queue q,t where q.owner='Amanda' and q.status='open' and q.work_date<=t.d
 union all select l.k,l.follow_up_date,'Promised follow-up',false from lst l,t where l.follow_up_date<=t.d
 union all select public.rm2027_key(p.agent_name),p.next_rm_followup,'Nurture date',false from public.agent_profiles p,t where p.lp_outreach_status='nurture' and p.next_rm_followup<=t.d),
ag as (select k,min(dd) dd,bool_or(must) must,string_agg(distinct src,', ') src from due group by k),
j as (select ag.*,coalesce(s.display_name,ag.k) nm,s.owner,s.exclusion,shown.k is not null on_list,p.next_rm_followup nd,p.lp_outreach_status st,l.act_date,l.follow_up_date fu,l.kind
  from ag left join s on s.agent_key=ag.k left join shown on shown.k=ag.k left join public.agent_profiles p on p.agent_name=s.agent_name left join lst l on l.k=ag.k),
r as (select j.*,case when on_list then null when owner is null then 'No current relationship record' when owner<>'Amanda' then owner||'’s account'
   when exclusion like 'Inactive%' and exists(select 1 from public.rm_next_actions x,t where x.agent_key=j.k and x.owner='Amanda' and x.status in('open','in_progress') and x.due_date>t.d) then 'Not active: nurture date set'
   when exclusion is not null then exclusion
   when must then null when st='nurture' and nd>(select d from t) then 'Nurture until '||to_char(nd,'FMMon FMDD')
   when fu>(select d from t) then case kind when 'conversation' then 'Talked ' else 'Tried ' end||to_char(act_date,'FMMon FMDD')||', next '||to_char(fu,'FMMon FMDD')
   when kind='conversation' and act_date>=dd then 'Talked '||to_char(act_date,'FMMon FMDD') end why from j)
select jsonb_build_object('day',(select d from t),'due',(select count(*) from r where on_list or owner='Amanda' and exclusion is null),
 'on_list',(select count(*) from r where on_list),
 'explained',coalesce((select jsonb_agg(jsonb_build_object('agent',nm,'why',why) order by nm) from r where not on_list and why is not null and owner='Amanda' and exclusion is null),'[]'),
 'missing',coalesce((select jsonb_agg(jsonb_build_object('agent',nm,'why',src||', due '||to_char(dd,'FMMon FMDD')) order by nm) from r where not on_list and why is null),'[]'),
 'wrong',coalesce((select jsonb_agg(jsonb_build_object('agent',shown.n,'why',coalesce(case when s.owner is distinct from 'Amanda' then coalesce(s.owner,'No')||' account' end,s.exclusion))) from shown left join s on s.agent_key=shown.k
    where s.owner is distinct from 'Amanda' or s.do_not_contact or s.exclusion ~ '^(Archived|Removed|Do not)'),'[]'),
 'no_owner',(select count(*) from s where s.exclusion like 'No relationship owner%'),
 'data',jsonb_build_object('contracts',(select (max(a.created_at) at time zone 'UTC' at time zone 'America/New_York')::date from public.amanda_activities a,t where a.act_type='Transaction Snapshot' and a.act_date>=t.d-60),
   'tuesday',(select (max(a.created_at) at time zone 'UTC' at time zone 'America/New_York')::date from public.amanda_activities a,t where a.act_type='Tuesday Call Plan Snapshot' and a.act_date>=t.d-60),
   'powerbi',(select max(as_of) from public.powerbi_import_batches where status='reconciled'),'velocify',(select data_through from public.velocify_coverage)))
$f$;
revoke all on function public.rm2027_due_check(text[]) from public;
grant execute on function public.rm2027_due_check(text[]) to anon,authenticated,service_role;
