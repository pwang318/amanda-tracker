-- Team PIN, checked by the database before every tracker data request.
-- Installing this changes nothing: no PIN is set and the lock is off.
--   Set or change the PIN (signs every device out):  select team_gate.set_pin('....');
--   Key for a scheduled job:                         select team_gate.automation_key('Velocify sync');
--   Turn the lock on / off:                          select team_gate.lock();   select team_gate.unlock();
-- Nothing here edits or deletes tracker records, policies or grants.
create schema if not exists team_gate;
revoke all on schema team_gate from public, anon, authenticated;

create table if not exists team_gate.config(
  singleton boolean primary key default true check (singleton),
  pin_hash text, enforced boolean not null default false,
  realtime_tables text[] not null default '{}', updated_at timestamptz not null default now());
insert into team_gate.config default values on conflict do nothing;
create table if not exists team_gate.sessions(token_hash text primary key, created_at timestamptz not null default now(), expires_at timestamptz not null, automation text);
create table if not exists team_gate.failures(at timestamptz not null default now(), ip text);
create index if not exists team_gate_failures_at on team_gate.failures(at);
alter table team_gate.config enable row level security;
alter table team_gate.sessions enable row level security;
alter table team_gate.failures enable row level security;

create or replace function team_gate.header(k text) returns text language sql stable set search_path='' as $$
  select nullif(current_setting('request.headers',true),'')::json->>k $$;

create or replace function team_gate.session_ok() returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from team_gate.sessions s
    where s.token_hash=encode(extensions.digest(coalesce(team_gate.header('x-team-session'),''),'sha256'),'hex') and s.expires_at>now()) $$;

-- Is a PIN in use, and is this device signed in?
create or replace function public.team_session() returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('active',c.pin_hash is not null,'ok',team_gate.session_ok()) from team_gate.config c $$;

create or replace function public.team_unlock(p_pin text) returns jsonb language plpgsql security definer set search_path='' as $$
declare h text; who text:=coalesce(team_gate.header('cf-connecting-ip'),team_gate.header('x-forwarded-for'),'unknown'); tok text; exp timestamptz:=now()+interval '12 hours';
begin
  perform pg_advisory_xact_lock(hashtext('team_gate_unlock'));  -- guesses are counted one at a time
  select pin_hash into h from team_gate.config;
  if h is null then return jsonb_build_object('ok',false,'error','No PIN has been set yet.'); end if;
  if (select count(*) from team_gate.failures where ip=who and at>now()-interval '15 minutes')>=5
    then return jsonb_build_object('ok',false,'error','Too many tries. Wait 15 minutes and try again.'); end if;
  if (select count(*) from team_gate.failures where at>now()-interval '24 hours')>=40
    then return jsonb_build_object('ok',false,'error','PIN entry is paused after too many wrong tries. Contact Nyny.'); end if;
  if coalesce(p_pin,'') !~ '^[0-9]{4,8}$' or extensions.crypt(p_pin,h)<>h then
    insert into team_gate.failures(ip) values(who);
    return jsonb_build_object('ok',false,'error','That PIN isn''t right.');
  end if;
  delete from team_gate.failures where ip=who or at<now()-interval '7 days';
  delete from team_gate.sessions where expires_at<now();
  tok:=encode(extensions.gen_random_bytes(32),'hex');
  insert into team_gate.sessions(token_hash,expires_at) values(encode(extensions.digest(tok,'sha256'),'hex'),exp);
  return jsonb_build_object('ok',true,'session',tok,'expires',exp);
end $$;

-- Runs before every REST request once lock() has been called.
create or replace function public.team_gate_check() returns void language plpgsql stable security definer set search_path='' as $$
declare p text:=regexp_replace(coalesce(current_setting('request.path',true),''),'^/rest/v1','');
begin
  if coalesce(current_setting('role',true),'') not in ('anon','authenticated') then return; end if;
  if not (select enforced from team_gate.config) then return; end if;
  -- The PIN screen itself, plus tools on this database that have their own access: weekend list, agent email list, Jeddy.
  if p ~ '^/rpc/(team_unlock$|team_session$|wcl_|agent_email_)' or p ~ '^/(wcl_|agent_email_|jeddy_)' then return; end if;
  if team_gate.session_ok() then return; end if;
  raise sqlstate 'PT401' using message='TEAM_PIN_REQUIRED', hint='Enter the team PIN.';
end $$;

create or replace function team_gate.set_pin(p text) returns text language plpgsql set search_path='' as $$
begin
  if coalesce(p,'') !~ '^[0-9]{4,8}$' then raise exception 'Use 4 to 8 digits.'; end if;
  if p ~ '^(\d)\1+$' or '01234567890' like '%'||p||'%' or '09876543210' like '%'||p||'%' then raise exception 'Pick a PIN that is harder to guess.'; end if;
  update team_gate.config set pin_hash=extensions.crypt(p,extensions.gen_salt('bf',8)),updated_at=now();
  delete from team_gate.sessions where automation is null; delete from team_gate.failures;
  return 'PIN saved. Every device will ask for it.';
end $$;

-- A private key for a scheduled job (sent as the x-team-session header). Shown once; not affected by PIN changes.
create or replace function team_gate.automation_key(p_name text) returns text language plpgsql set search_path='' as $$
declare tok text:=encode(extensions.gen_random_bytes(32),'hex');
begin
  if coalesce(trim(p_name),'')='' then raise exception 'Name the job.'; end if;
  delete from team_gate.sessions where automation=trim(p_name);
  insert into team_gate.sessions(token_hash,expires_at,automation) values(encode(extensions.digest(tok,'sha256'),'hex'),'infinity',trim(p_name));
  return tok;
end $$;

create or replace function team_gate.lock() returns text language plpgsql set search_path='' as $$
declare t text; ts text[];
begin
  if (select pin_hash is null from team_gate.config) then raise exception 'Set a PIN first.'; end if;
  -- Live-update messages bypass the PIN check, so they stop while locked; pages keep refreshing on their timers.
  select coalesce(array_agg(tablename::text order by tablename),'{}') into ts from pg_catalog.pg_publication_tables where pubname='supabase_realtime' and schemaname='public';
  foreach t in array ts loop execute format('alter publication supabase_realtime drop table public.%I',t); end loop;
  update team_gate.config set enforced=true, realtime_tables=case when cardinality(ts)>0 then ts else realtime_tables end, updated_at=now();
  execute 'alter role authenticator set pgrst.db_pre_request = ''public.team_gate_check''';
  notify pgrst,'reload config';
  return 'Locked. Data now needs the PIN.';
end $$;

create or replace function team_gate.unlock() returns text language plpgsql set search_path='' as $$
declare t text;
begin
  update team_gate.config set enforced=false, updated_at=now();
  execute 'alter role authenticator reset pgrst.db_pre_request';
  foreach t in array (select realtime_tables from team_gate.config) loop
    if not exists(select 1 from pg_catalog.pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t)
      then execute format('alter publication supabase_realtime add table public.%I',t); end if;
  end loop;
  notify pgrst,'reload config';
  return 'Unlocked. Same access as before the PIN.';
end $$;

revoke all on all functions in schema team_gate from public, anon, authenticated;
revoke all on function public.team_session(), public.team_unlock(text), public.team_gate_check() from public;
grant execute on function public.team_session(), public.team_unlock(text), public.team_gate_check() to anon, authenticated, service_role;
