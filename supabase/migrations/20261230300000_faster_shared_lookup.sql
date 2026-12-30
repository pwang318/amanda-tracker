-- The hold list was looked up five times per read and pushed the Director page past the 3-second limit (Dec 30 2026).
-- Same answers, less work: the hold uses the lead date this query already has, and each agent's key is worked out once.
do $do$
declare d text:=pg_get_functiondef('public.rm2027_agent_signals()'::regprocedure); o text;
begin
 if position('pk as materialized' in d)>0 then return; end if;
 o:=d;
 d:=replace(d,'when base.k in (select h.agent_key from public.rm2027_on_hold() h) then','when base.last_v is null and base.k in (select jsonb_array_elements_text(h.value->''agents'') from public.rm_retention_config h where h.key=''agents_on_hold'') then');
 if d=o then raise exception 'hold line not found'; end if; o:=d;
 d:=replace(d,'), base as (','), pk as materialized (select q.*, public.rm2027_key(q.agent_name) k from public.agent_profiles q'||chr(10)||'), base as (');
 if d=o then raise exception 'base not found'; end if; o:=d;
 d:=replace(d,'select p.agent_name, public.rm2027_key(p.agent_name) k,','select p.agent_name, p.k,');
 if d=o then raise exception 'key column not found'; end if; o:=d;
 d:=replace(d,'partition by public.rm2027_key(p.agent_name)','partition by p.k');
 if d=o then raise exception 'partition not found'; end if; o:=d;
 d:=replace(d,'from public.agent_profiles p left join asg on asg.k=public.rm2027_key(p.agent_name) left join refs on refs.agent_key=public.rm2027_key(p.agent_name)','from pk p left join asg on asg.k=p.k left join refs on refs.agent_key=p.k');
 if d=o then raise exception 'joins not found'; end if;
 execute d;
end $do$;
