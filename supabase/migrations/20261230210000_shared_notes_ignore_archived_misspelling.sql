-- An archived misspelling with the same name key must not block shared notes for the real, active agent.
do $m$ declare f text:=pg_get_functiondef('director_device_private.publish_relationship_summary()'::regprocedure); a text:='public.relationship_name_key(canon) and a.lp=''__REMOVED__'') then';
begin
 if position('live.lp is distinct from' in f)=0 then
  if position(a in f)=0 then raise exception 'publish guard text not found'; end if;
  execute replace(f,a,'public.relationship_name_key(canon) and a.lp=''__REMOVED__'' and not exists(select 1 from public.agent_assignments live where public.relationship_name_key(live.agent_name)=public.relationship_name_key(canon) and live.lp is distinct from ''__REMOVED__'')) then');
 end if;
end $m$;
