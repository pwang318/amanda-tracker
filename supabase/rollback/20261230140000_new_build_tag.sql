-- Removes the new-build tag from future relationship logs. Saved tags stay on their notes.
do $$
declare d text:=pg_get_functiondef('public.rm2027_save_outreach(jsonb)'::regprocedure);
 added text:=E'||case when p->>''new_build'' in (''YES'',''NO'') then E''\\n[NEW_BUILD:''||(p->>''new_build'')||'']'' else '''' end';
begin
 if position(added in d)=0 then raise exception 'new-build tag not found'; end if;
 execute replace(d,added,'');
end $$;
