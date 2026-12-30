-- Relationship logs can say whether they were about a new build. The answer is kept as a tag on the activity note.
do $$
declare d text:=pg_get_functiondef('public.rm2027_save_outreach(jsonb)'::regprocedure);
 old text:=E'where lower(x->>''owner'')=lower(emp)), notes, now())';
 new text:=E'where lower(x->>''owner'')=lower(emp)), notes||case when p->>''new_build'' in (''YES'',''NO'') then E''\\n[NEW_BUILD:''||(p->>''new_build'')||'']'' else '''' end, now())';
begin
 if position('[NEW_BUILD:' in d)>0 then return; end if;
 if (length(d)-length(replace(d,old,'')))/length(old)<>1 then raise exception 'rm2027_save_outreach has changed; review before adding the new-build tag'; end if;
 execute replace(d,old,new);
end $$;
