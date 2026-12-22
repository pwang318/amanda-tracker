-- Monthly Velocify upload (replaces the nightly Zapier sync). Adds and updates leads; never deletes one.
create table if not exists public.velocify_imports(
  id bigint generated always as identity primary key, imported_at timestamptz not null default now(), file_name text,
  data_from date, data_through date not null, file_rows int, added int, updated int, unchanged int);
alter table public.velocify_imports enable row level security;
revoke all on public.velocify_imports from anon, authenticated;
grant select on public.velocify_imports to anon, authenticated;
drop policy if exists velocify_imports_read on public.velocify_imports;
create policy velocify_imports_read on public.velocify_imports for select to anon, authenticated using (true);

-- How far the lead data goes, and the last month it covers in full (an upload in the last two days of a month counts as full).
create or replace view public.velocify_coverage with (security_invoker=true) as
with c as (select greatest((select max(data_through) from public.velocify_imports),
                           (select (max(created_at) at time zone 'America/New_York')::date from public.velocify_leads)) thru)
select thru data_through,
  case when thru >= (date_trunc('month',thru)+interval '1 month - 3 days')::date then date_trunc('month',thru)::date
       else (date_trunc('month',thru)-interval '1 month')::date end last_full_month,
  (select max(imported_at) from public.velocify_imports) last_upload_at
from c;
grant select on public.velocify_coverage to anon, authenticated;

create or replace function public.velocify_import(p_rows jsonb, p_file text, p_through date, p_commit boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare today date:=(now() at time zone 'America/New_York')::date; thru date:=least(p_through,today); res jsonb; n_new int; n_upd int; n_file int; n_use int; d0 date; d1 date;
begin
  if p_rows is null or jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows)=0 then raise exception 'No leads were found in this file.'; end if;
  if jsonb_array_length(p_rows)>20000 then raise exception 'This file has too many rows.'; end if;
  if thru is null then raise exception 'The file date could not be read.'; end if;
  perform pg_advisory_xact_lock(hashtext('velocify_import'));
  n_file:=jsonb_array_length(p_rows);
  drop table if exists pg_temp.vf, pg_temp.vm;
  create temp table vf on commit drop as
    select distinct on (lower(k)) * from (
      select btrim(r.partner) partner, r.day, btrim(r.buyer) buyer, btrim(r.lp) lp, btrim(r.status) status, btrim(r.source) source,
        nullif(btrim(r.note),'') note, nullif(r.action_day,'') action_day, r.modified, r.ord, btrim(r.partner)||'__'||r.day||'__'||btrim(r.buyer) k
      from (select coalesce(e->>'partner','') partner, coalesce(e->>'day','') as day, coalesce(e->>'buyer','') buyer, coalesce(e->>'lp','') lp, coalesce(e->>'status','') status,
              coalesce(e->>'source','') source, e->>'note' note, e->>'action_day' action_day, coalesce(e->>'modified','') modified, o ord
            from jsonb_array_elements(p_rows) with ordinality x(e,o)) r
      where r.day ~ '^20\d\d-\d\d-\d\d$' and (btrim(r.partner)<>'' or btrim(r.buyer)<>'')) q
    order by lower(k), modified desc, ord desc;
  select count(*), min(day::date), max(day::date) into n_use,d0,d1 from pg_temp.vf;
  if n_use=0 then raise exception 'No leads with a date were found in this file.'; end if;
  if d1>today then raise exception 'This file has a lead dated in the future (%).', d1; end if;
  -- Same lead = same partner, day and buyer. If only the partner's name was corrected in Velocify, it is still the same lead.
  create temp table vm on commit drop as
    select f.k, l.id from pg_temp.vf f join public.velocify_leads l on lower(l.lead_key)=lower(f.k);
  insert into pg_temp.vm
    select f.k, min(l.id) from pg_temp.vf f join public.velocify_leads l on left(l.date_added,10)=f.day and lower(btrim(l.buyer_name))=lower(f.buyer)
    where f.buyer<>'' and not exists(select 1 from pg_temp.vm m where m.k=f.k) and not exists(select 1 from pg_temp.vm m where m.id=l.id)
      and (select count(*) from pg_temp.vf g where g.day=f.day and lower(g.buyer)=lower(f.buyer))=1
    group by f.k having count(*)=1;
  select count(*) into n_new from pg_temp.vf f where not exists(select 1 from pg_temp.vm m where m.k=f.k);
  select count(distinct f.k) into n_upd from pg_temp.vf f join pg_temp.vm m on m.k=f.k join public.velocify_leads l on l.id=m.id
    where l.referral_partner_name is distinct from f.partner or coalesce(l.lp_user,'')<>coalesce(nullif(f.lp,''),l.lp_user,'') or coalesce(l.status,'')<>coalesce(nullif(f.status,''),l.status,'')
      or coalesce(l.lead_source,'')<>coalesce(nullif(f.source,''),l.lead_source,'') or btrim(regexp_replace(coalesce(l.last_action_note,''),'\s+',' ','g'))<>btrim(regexp_replace(coalesce(f.note,l.last_action_note,''),'\s+',' ','g')) or coalesce(l.last_action_date,'')<>coalesce(f.action_day,l.last_action_date,'');
  res:=jsonb_build_object('file_rows',n_file,'usable',n_use,'added',n_new,'updated',n_upd,'unchanged',n_use-n_new-n_upd,'skipped',n_file-n_use,'from',d0,'to',d1,'through',thru,
    'months',(select jsonb_agg(jsonb_build_object('month',m,'leads',c) order by m) from (select left(day,7) m,count(*) c from pg_temp.vf group by 1) a),
    'not_in_file',(select coalesce(jsonb_agg(jsonb_build_object('lp',lp_user,'leads',c) order by c desc),'[]') from
      (select lp_user,count(*) c from public.velocify_leads l where left(date_added,10)::date between d0 and d1 and not exists(select 1 from pg_temp.vm m where m.id=l.id) group by 1) b));
  if not p_commit then return res||jsonb_build_object('saved',false); end if;
  update public.velocify_leads l set referral_partner_name=f.partner, lead_key=f.k, lp_user=coalesce(nullif(f.lp,''),l.lp_user), status=coalesce(nullif(f.status,''),l.status),
      lead_source=coalesce(nullif(f.source,''),l.lead_source), last_action_note=coalesce(f.note,l.last_action_note), last_action_date=coalesce(f.action_day,l.last_action_date), last_update=coalesce(f.action_day,l.last_update)
    from pg_temp.vf f join pg_temp.vm m on m.k=f.k where l.id=m.id;
  insert into public.velocify_leads(referral_partner_name,date_added,lp_user,status,lead_source,buyer_name,last_update,lead_key,last_action_note,last_action_date,created_at)
    select f.partner,f.day,f.lp,f.status,f.source,f.buyer,f.action_day,f.k,coalesce(f.note,''),f.action_day,least(now(),(thru+time '12:00') at time zone 'America/New_York')
    from pg_temp.vf f where not exists(select 1 from pg_temp.vm m where m.k=f.k);
  insert into public.velocify_imports(file_name,data_from,data_through,file_rows,added,updated,unchanged) values(left(p_file,200),d0,thru,n_file,n_new,n_upd,n_use-n_new-n_upd);
  return res||jsonb_build_object('saved',true);
end $$;
revoke all on function public.velocify_import(jsonb,text,date,boolean) from public;
grant execute on function public.velocify_import(jsonb,text,date,boolean) to anon, authenticated, service_role;
