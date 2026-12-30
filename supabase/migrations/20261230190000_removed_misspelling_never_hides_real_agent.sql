-- When a removed misspelling and the real agent share a key, the real assignment wins (Sarah Schumaker, Yvetta Harrison).
do $m$ declare f text:=pg_get_functiondef('public.rm2027_agent_signals()'::regprocedure); a text:='order by public.rm2027_key(a.agent_name), a.updated_at desc nulls last';
begin
 if position('=''__REMOVED__''), a.updated_at' in f)=0 then
  if position(a in f)=0 then raise exception 'signals text not found'; end if;
  execute replace(f,a,'order by public.rm2027_key(a.agent_name), (coalesce(a.lp,'''')=''__REMOVED__''), a.updated_at desc nulls last');
 end if;
end $m$;
