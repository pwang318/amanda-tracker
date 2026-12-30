-- A documented "move to long-term nurture" with a later date is a valid reason an agent is not on today's list.
do $m$ declare f text:=pg_get_functiondef('public.rm2027_due_check(text[])'::regprocedure); a text:='   when fu>(select d from t) then case kind';
begin
 if position('Nurture plan' in f)=0 then
  if position(a in f)=0 then raise exception 'check text not found'; end if;
  execute replace(f,a,'   when exists(select 1 from public.rm_next_actions x,t where x.agent_key=j.k and x.owner=''Amanda'' and x.action_type=''nurture'' and x.status in(''open'',''in_progress'') and x.due_date>t.d) then ''Nurture plan until ''||(select to_char(min(x.due_date),''FMMon FMDD'') from public.rm_next_actions x where x.agent_key=j.k and x.owner=''Amanda'' and x.action_type=''nurture'' and x.status in(''open'',''in_progress''))'||chr(10)||a);
 end if;
end $m$;
