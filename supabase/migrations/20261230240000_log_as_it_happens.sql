-- Log it when it happens (Nyny, Dec 30 2026). One rule for every screen, because every save goes through this table.
-- 1. Six or more contacts saved within five minutes can't all have just happened, so the note has to give the time of the call.
-- 2. "Reached / talked" can't be saved with a note that says she didn't talk to them.
insert into public.rm_retention_config(key,value,description) values('amanda_log_rules','{"from":"2027-01-05","burst":5,"minutes":5}','Logging rules for Amanda: first day, how many contacts may be saved within how many minutes before a time is required.') on conflict(key) do nothing;
create or replace function public.amanda_log_counts(t text,o text,n text) returns boolean language sql immutable set search_path='' as $$
 select not (coalesce(t,'') ~* 'snapshot|classification|override|^new contract$|^clear to close$|buddy|new build client|missing contact|ownership|sync|power bi|^lp |^portfolio|growth plan|rescheduled|^amanda coaching|^rm |^tracker|^team|^nyny'
  or (coalesce(t,'') ~* 'holiday|birthday|market update|appreciation' and coalesce(o,'') !~* 'talk|connect|reach')
  or coalesce(o,'') ~* 'non-call|^updated$|^pending$|cancel|no.?show|scheduled'
  or coalesce(n,'') like '%[TXN_TRIGGER]%' or coalesce(n,'') ~ '^\s*✉️ Year-end'
  or (coalesce(n,'') like '%[RM_OWNER:Nyny]%' and coalesce(n,'') !~ '\[RM_ATTENDEES:[^\]]*Amanda'));
$$;
create or replace function public.amanda_log_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare c jsonb; words text; k int; lim int; mins int;
begin
 select value into c from public.rm_retention_config where key='amanda_log_rules';
 if c is null or (now() at time zone 'America/New_York')::date<(c->>'from')::date or not public.amanda_log_counts(new.act_type,new.outcome,new.notes) then return new; end if;
 lim:=coalesce((c->>'burst')::int,5); mins:=coalesce((c->>'minutes')::int,5);
 words:=btrim(regexp_replace(regexp_replace(split_part(coalesce(new.notes,''),E'\u2063',1),'\[[A-Za-z0-9_ ]+(:[^\]]*)?\]',' ','g'),'\s+',' ','g'));
 if new.outcome ~* '^(reached|talked|connected|positive)' and (words ~* '^\W*(lm|vm|left (him |her |them )?(a )?(message|voicemail|vm))\y'
    or (new.act_type ~* 'listing agent update|buyer agent update' and length(words)<90 and words ~* 'no update needed|already (closed|completed)|^\W*(completed )?ctc\y|^\W*sent to ')) then
  raise exception 'Your note says you didn’t talk to them, so this can’t be saved as a conversation. Choose the voicemail option, or “No update needed.”' using errcode='23514'; end if;
 select count(*) into k from (select 1 from public.amanda_activities a where a.created_at>localtimestamp-make_interval(mins=>mins) and public.amanda_log_counts(a.act_type,a.outcome,a.notes) limit lim) x;
 if k>=lim and words !~* '\y(1[0-2]|0?[1-9])(:[0-5][0-9])\y|\y(1[0-2]|0?[1-9])\s*[ap]\.?m\y|\ynoon\y' then
  raise exception 'You’ve saved % others in the last % minutes. Add the time you made this call to the note, like “called at 10:15,” then save again.',k,mins using errcode='23514'; end if;
 return new;
end $$;
revoke all on function public.amanda_log_guard() from public,anon,authenticated;
drop trigger if exists amanda_log_guard on public.amanda_activities;
create trigger amanda_log_guard before insert on public.amanda_activities for each row execute function public.amanda_log_guard();
