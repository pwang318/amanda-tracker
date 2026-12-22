\set ON_ERROR_STOP on
create role anon; create role authenticated; create role service_role bypassrls; create role authenticator noinherit login; grant anon,authenticated,service_role to authenticator;
create schema extensions; create extension pgcrypto schema extensions; grant usage on schema extensions to public;
create table public.amanda_activities(id int, notes text); insert into amanda_activities values(1,'x'); grant all on public.amanda_activities to anon;
create publication supabase_realtime for table public.amanda_activities;
\i supabase/migrations/20261222230000_team_pin_gate.sql
\i supabase/migrations/20261222230000_team_pin_gate.sql
create function t(name text, ok boolean) returns void language plpgsql as $$begin if ok is not true then raise exception 'FAIL %',name; end if; raise notice 'PASS %',name; end$$;
create function req(p text, tok text default null, r text default 'anon', ip text default '1.1.1.1') returns text language plpgsql as $$
begin perform set_config('request.path',p,true),set_config('request.headers',json_build_object('x-team-session',tok,'cf-connecting-ip',ip)::text,true);
 execute format('set local role %I',r);
 begin perform public.team_gate_check(); reset role; return 'ok'; exception when others then reset role; return sqlstate; end; end$$;
create function try(pin text, ip text default '1.1.1.1') returns jsonb language plpgsql as $$declare j jsonb; begin perform set_config('request.headers',json_build_object('cf-connecting-ip',ip)::text,true); set local role anon; j:=public.team_unlock(pin); reset role; return j; end$$;
select t('installed = nothing changes', req('/amanda_activities')='ok');
select t('no PIN: inactive', (public.team_session()->>'active')='false');
do $$begin perform team_gate.lock(); raise exception 'FAIL locked without PIN'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; end$$;
do $$declare x text; begin foreach x in array array['1111','1234','4321','12a4','123'] loop begin perform team_gate.set_pin(x); raise exception 'FAIL weak %',x; exception when others then if sqlerrm like 'FAIL%' then raise; end if; end; end loop; end$$;
select team_gate.set_pin('8362'); select team_gate.lock();
select t('locked: no session refused', req('/amanda_activities')='PT401');
select t('locked: rpc refused', req('/rpc/rm2027_agent_signals')='PT401');
select t('locked: signed-up account refused', req('/agent_profiles',null,'authenticated')='PT401');
select t('locked: forged token refused', req('/amanda_activities',repeat('a',64))='PT401');
select t('sneaky path refused', req('/rpc/core_wcl_x')='PT401' and req('/rpc/team_unlock_x')='PT401');
select t('server jobs still work', req('/amanda_activities',null,'service_role')='ok');
select t('other tools untouched', req('/rpc/wcl_check')='ok' and req('/jeddy_leads')='ok' and req('/rpc/agent_email_shared_read')='ok' and req('/rest/v1/rpc/team_unlock')='ok');
select t('live messages off', not exists(select 1 from pg_publication_tables where pubname='supabase_realtime'));
select t('right PIN opens', (select req('/amanda_activities', try('8362')->>'session')='ok'));
create temp table s as select try('8362','2.2.2.2')->>'session' tok;
select t('PIN not stored', (select pin_hash not like '%8362%' from team_gate.config));
select try('0000','3.3.3.3') from generate_series(1,5);
select t('5 wrong tries: right PIN blocked too', try('8362','3.3.3.3')->>'error' like 'Too many%');
select t('other people not blocked', (try('8362','4.4.4.4')->>'ok')='true');
select try('0000','9.9.'||g||'.1') from generate_series(1,40) g;
select t('40 wrong tries a day pauses entry', try('8362','5.5.5.5')->>'error' like 'PIN entry is paused%');
select t('open devices keep working', (select req('/amanda_activities',tok)='ok' from s));
do $$begin set local role anon; perform 1 from team_gate.sessions; raise exception 'FAIL anon read sessions'; exception when insufficient_privilege then null; end$$; 
do $$begin set local role anon; perform team_gate.unlock(); raise exception 'FAIL anon unlock'; exception when insufficient_privilege then null; end$$;
update team_gate.sessions set expires_at=now()-interval '1 second';
select t('expired session refused', (select req('/amanda_activities',tok)='PT401' from s));
create temp table j as select team_gate.automation_key('Velocify sync') tok;
select team_gate.set_pin('5927'); select t('new PIN signs everyone out', (select count(*)=0 from team_gate.sessions where automation is null));
select t('old PIN refused', (try('8362','6.6.6.6')->>'ok')='false');
select t('scheduled job key works after PIN change', (select req('/velocify_leads',tok)='ok' from j));
do $$begin set local role anon; perform team_gate.automation_key('x'); raise exception 'FAIL anon key'; exception when insufficient_privilege then null; end$$;
select team_gate.lock(); select team_gate.unlock();
select t('unlock restores access', req('/amanda_activities')='ok');
select t('live messages restored', exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and tablename='amanda_activities'));
select t('no hook left', not exists(select 1 from pg_db_role_setting s join pg_roles r on r.oid=s.setrole where r.rolname='authenticator' and s.setconfig::text like '%pre_request%'));
select t('records untouched', (select count(*)=1 from amanda_activities));
