-- Rockford people belong to Nyny (Dec 30 2026). Some have the Rockford email but no brokerage filled in, so the nurture rule checks both.
do $m$ declare f text:=pg_get_functiondef('public.rm2027_keep_nurture(boolean)'::regprocedure); a text:='and coalesce(p.brokerage,'''') !~* ''rockford|inspection''';
begin
 if position('rockfordhomes' in f)=0 then
  if position(a in f)=0 then raise exception 'nurture rule text not found'; end if;
  execute replace(f,a,a||' and coalesce(p.email,'''') !~* ''@rockfordhomes''');
 end if;
end $m$;
