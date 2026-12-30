-- Peggy Maxsin and Peggy Maxson are one person (Nyny, Dec 30 2026). Later Power BI uploads keep the misspelled copy archived.
do $m$ declare f text:=pg_get_functiondef((select oid from pg_proc where proname='rm_keep_confirmed_alias_archived' and pronamespace='public'::regnamespace)); a text:='''COLLIN KOCHANSKY''';
begin
 if position('PEGGY MAXSIN' in f)=0 then
  if position(a in f)=0 then raise exception 'alias guard text not found'; end if;
  execute replace(f,a,a||',''PEGGY MAXSIN''');
 end if;
end $m$;
insert into public.rm_agent_aliases(alias_key,canonical_key,confirmed_by,confirmed_on) values('peggy maxsin','peggy maxson','Nyny','2026-12-30') on conflict do nothing;
update public.agent_profiles set relationship_status='inactive',display_name='__HIDDEN__',retained=false where agent_name='Peggy Maxsin';
update public.agent_assignments set lp='__REMOVED__',rm=null,updated_at=now() where agent_name='PEGGY MAXSIN';
