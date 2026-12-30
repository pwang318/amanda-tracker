-- Every active agent Amanda looks after always has a dated next step (Nyny, Dec 30 2026).
-- New agents who send a lead but were never contacted get "Say hello"; active agents with nothing scheduled get "Check in" 30 days after the last contact.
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
    case when r.la is null then 'Say hello and get to know them' else 'Check in and keep in touch' end,
    case when r.la is null then 'No conversation logged yet.' else 'Last contact '||to_char(r.la,'FMMon FMDD')||'.' end||case when r.last_referral is not null then ' Last lead '||to_char(r.last_referral,'FMMon FMDD')||'.' else '' end||
     case when r.nocontact then ' No phone or email saved. Ask the loan partner who took the lead.' else '' end,'Amanda',d,'system') on conflict(idempotency_key) do nothing;
  end if;
  agent:=r.agent_name; due:=d; why:=case when r.la is null then 'first hello' else 'check in' end; return next;
 end loop;
end $function$;

-- Who is covered, for the Director page. Counts and names come from the same rows.
create or replace function public.rm2027_coverage() returns jsonb language sql stable security definer set search_path to '' as $function$
with t as (select (now() at time zone 'America/New_York')::date d), s as materialized (select * from public.rm2027_agent_signals()),
c as materialized (select z.k,max(z.act_date) d,max(z.fu) fu from (select public.rm2027_key(a.agent_name) k,a.act_date,a.follow_up_date fu,public.rm_contact_kind(a.act_type,a.outcome,a.notes) kind from public.amanda_activities a,t
  where a.act_date<=t.d and a.act_type !~* 'snapshot|^lp |classification|override|holiday|birthday|market update|missing contact|cold call|ownership|data sync|power bi') z where z.kind in('conversation','attempt') group by 1),
a as materialized (select x.agent_key k,min(x.due_date) d from public.rm_next_actions x where x.owner='Amanda' and x.status in('open','in_progress') group by 1),
q as materialized (select public.rm2027_key(w.agent_name) k,min(w.work_date) d from public.rm_work_queue w where w.owner='Amanda' and w.status='open' group by 1),
j as (select coalesce(s.display_name,s.agent_name) nm,s.agent_name,s.last_referral,s.lp,c.d last_contact,
   least(a.d,q.d,case when c.fu>=(select d from t)-30 then c.fu end,case when p.lp_outreach_status='nurture' then p.next_rm_followup end) nxt,
   coalesce(p.phone,'')='' and coalesce(p.email,'')='' nocontact
  from s join public.agent_profiles p on p.agent_name=s.agent_name left join c on c.k=s.agent_key left join a on a.k=s.agent_key left join q on q.k=s.agent_key
  where s.owner='Amanda' and s.exclusion is null and s.active_partner and coalesce(s.relationship_type,'realtor')='realtor')
select jsonb_build_object('active',count(*),'covered',count(*) filter(where nxt is not null),
 'hello',coalesce(jsonb_agg(jsonb_build_object('agent',nm,'name',agent_name,'next',nxt,'lead',last_referral,'nocontact',nocontact) order by nxt nulls first,nm) filter(where last_contact is null),'[]'),
 'uncovered',coalesce(jsonb_agg(jsonb_build_object('agent',nm,'name',agent_name) order by nm) filter(where nxt is null),'[]'),
 'nocontact',coalesce(jsonb_agg(jsonb_build_object('agent',nm,'name',agent_name,'lead',last_referral,'lp',lp) order by last_referral desc nulls last,nm) filter(where nocontact),'[]')) from j
$function$;
revoke all on function public.rm2027_keep_covered(boolean) from public,anon,authenticated;
grant execute on function public.rm2027_coverage() to anon,authenticated;

-- Claudia Chueca-Ramos and Claudia Chueca are Claudia Chueco (Nyny, Dec 30 2026). Later uploads keep the other spellings archived.
do $m$ declare f text:=pg_get_functiondef((select oid from pg_proc where proname='rm_keep_confirmed_alias_archived' and pronamespace='public'::regnamespace)); a text:='''COLLIN KOCHANSKY''';
begin
 if position('CLAUDIA CHUECA-RAMOS' in f)=0 then
  if position(a in f)=0 then raise exception 'alias guard text not found'; end if;
  execute replace(f,a,a||',''CLAUDIA CHUECA-RAMOS'',''CLAUDIA CHUECA''');
 end if;
end $m$;
update public.agent_profiles set relationship_status='inactive',display_name='__HIDDEN__',retained=false where upper(agent_name) in('CLAUDIA CHUECA-RAMOS','CLAUDIA CHUECA');
update public.agent_assignments set lp='__REMOVED__',rm=null,updated_at=now() where upper(agent_name) in('CLAUDIA CHUECA-RAMOS','CLAUDIA CHUECA');
update public.rm_next_actions set status='cancelled',updated_at=now() where agent_key in(public.rm2027_key('CLAUDIA CHUECA-RAMOS'),public.rm2027_key('CLAUDIA CHUECA')) and status in('open','in_progress');

do $$ begin if exists(select 1 from pg_extension where extname='pg_cron') then perform cron.schedule('rm2027-keep-covered','43 10 * * 1-5','select count(*) from public.rm2027_keep_covered(true)'); end if; end $$;
