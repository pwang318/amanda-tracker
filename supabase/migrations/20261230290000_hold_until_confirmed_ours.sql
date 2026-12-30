-- Agents on hold (Nyny, Dec 30 2026): Power BI lists them under Daniel, but no lead of theirs is in our Velocify and we have no way to reach them.
-- They stay saved and off Amanda's list until someone confirms they are ours. A lead of theirs in our Velocify lifts the hold by itself.
insert into public.rm_retention_config(key,value,description) values('agents_on_hold','{"since": "2026-12-30", "agents": ["miguel arteaga", "patrick lombardi", "taina aponte", "alfred abed", "nohal alshahal", "annakarina gonzalez", "ta shina green", "breann arrasmith", "siobhan blake", "grecia gutierrez", "yelonda masten", "peggy maxson", "heather stassel", "rachel zandieh", "ryan phillips", "justin canini", "remy akin tolu akinrinola", "mike falkenberg", "sarah martie", "emilie hebert", "rachelle coleman", "jeni agriesti", "jessy moore", "rhonda brotherton"]}'::jsonb,'Agents kept off outreach lists until confirmed as ours') on conflict(key) do nothing;

create or replace function public.rm2027_on_hold() returns table(agent_key text) language sql stable security definer set search_path='' as $$
 select k from public.rm_retention_config c, jsonb_array_elements_text(c.value->'agents') k
 where c.key='agents_on_hold' and not exists(select 1 from public.rm2027_referrals r where r.agent_key=k) $$;
revoke all on function public.rm2027_on_hold() from public;
grant execute on function public.rm2027_on_hold() to anon,authenticated;

-- One added line in the shared classification, so every list, count and nightly job respects the hold.
do $do$
declare d text:=pg_get_functiondef('public.rm2027_agent_signals()'::regprocedure); a text;
begin
 a:='when lower(coalesce(base.rm,''''))=''unassigned'' then ''No relationship owner assigned'' end excl';
 if position('On hold: checking' in d)>0 then return; end if;
 if position(a in d)=0 then raise exception 'rm2027_agent_signals changed shape; add the hold by hand'; end if;
 execute replace(d,a,'when base.k in (select h.agent_key from public.rm2027_on_hold() h) then ''On hold: checking whether this agent is ours'''||chr(10)||'         '||a);
end $do$;

-- Their waiting tasks step aside. The key is renamed so a fresh task can be made on any day once they are confirmed.
update public.rm_next_actions set status='cancelled',idempotency_key='held:'||id||':'||idempotency_key,completion_evidence='On hold: checking whether this agent is ours',updated_at=now()
 where owner='Amanda' and status in('open','in_progress') and created_by='system' and agent_key in (select h.agent_key from public.rm2027_on_hold() h);
