do $$
declare p record;
begin
  for p in
    select pol.polname, cls.relname
    from pg_policy pol
    join pg_class cls on cls.oid = pol.polrelid
    join pg_namespace ns on ns.oid = cls.relnamespace
    where ns.nspname = 'public'
      and cls.relname in ('amanda_activities','rm_director_insights','face_time_events','powerbi_import_log')
  loop
    execute format('drop policy if exists %I on public.%I', p.polname, p.relname);
  end loop;
end $$;

alter table public.amanda_activities enable row level security;
alter table public.rm_director_insights enable row level security;
alter table public.face_time_events enable row level security;
alter table public.powerbi_import_log enable row level security;

revoke all privileges on table public.amanda_activities, public.rm_director_insights, public.face_time_events, public.powerbi_import_log from public, anon, authenticated;
grant select, insert, update, delete on table public.amanda_activities, public.rm_director_insights, public.face_time_events, public.powerbi_import_log to service_role;

do $$
declare t text; seq_name text;
begin
  foreach t in array array['amanda_activities','rm_director_insights','face_time_events','powerbi_import_log']
  loop
    seq_name := pg_get_serial_sequence('public.' || t, 'id');
    if seq_name is not null then
      execute format('revoke all privileges on sequence %s from public, anon, authenticated', seq_name);
      execute format('grant usage, select on sequence %s to service_role', seq_name);
    end if;
  end loop;
end $$;

comment on table public.amanda_activities is 'Client access is exclusively through rm-secure-api role checks; no direct anon/authenticated grants or policies.';
comment on table public.rm_director_insights is 'Client access is exclusively through rm-secure-api role checks; no direct anon/authenticated grants or policies.';
comment on table public.face_time_events is 'Client access is exclusively through rm-secure-api role checks; no direct anon/authenticated grants or policies.';
comment on table public.powerbi_import_log is 'Client access is exclusively through rm-secure-api role checks; no direct anon/authenticated grants or policies.';
