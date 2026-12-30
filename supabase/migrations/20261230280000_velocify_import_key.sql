-- The lead key is now built by the table itself, so the upload must not write it. Before this, every Velocify upload failed.
do $do$ declare d text:=pg_get_functiondef('public.velocify_import(jsonb,text,date,boolean)'::regprocedure); n text;
begin
 n:=replace(replace(replace(d,'referral_partner_name=f.partner, lead_key=f.k, lp_user','referral_partner_name=f.partner, lp_user'),'last_update,lead_key,last_action_note','last_update,last_action_note'),'f.action_day,f.k,coalesce(f.note','f.action_day,coalesce(f.note');
 if n=d then return; end if;
 if n ~ 'lead_key=f\.k|last_update,lead_key' then raise exception 'velocify_import was not fixed'; end if;
 execute n;
end $do$;
-- Velocify spells her "Giselle"; same agent as Gisselle Bacigalupo.
insert into public.rm_agent_aliases(alias_key,canonical_key,confirmed_by,confirmed_on) values('giselle bacigalupo','gisselle bacigalupo','Nyny','2026-12-30') on conflict do nothing;
update public.rm_retention_config set value=jsonb_set(value,'{days,gisselle bacigalupo}','"2027-01-06"') where key='amanda_catchup_plan';
