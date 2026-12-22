-- Velocify now arrives once a month. Risk levels and 'agent came back' checks use the weekly Power BI
-- latest-lead dates between uploads, so quiet agents keep aging and returning agents are seen.
-- To undo: re-run these functions from 20261217190000 and 20261221161201.
begin;
create or replace function public.rm2027_agent_signals()
returns table (
  agent_name text, agent_key text, display_name text, tier text, owner text, lp text,
  relationship_status text, relationship_type text, do_not_contact boolean,
  last_referral date, pbi_latest_lead date, latest_close date, days_since_referral integer,
  referrals_30 integer, referrals_prior_90 integer, prior_monthly_avg numeric,
  slowdown boolean, active_partner boolean, eligible boolean, exclusion text,
  category text, evidence text, as_of date, coverage_start date
) language sql stable security definer set search_path='' as $$
with cfg as (
  select (public.rm2027_cfg('early_warning_days'))::text::int ew, (public.rm2027_cfg('needs_attention_days'))::text::int na,
         (public.rm2027_cfg('critical_days'))::text::int cr, (public.rm2027_cfg('emergency_days'))::text::int em,
         (public.rm2027_cfg('early_warning_min_prior_referrals'))::text::int ewp, (public.rm2027_cfg('early_warning_gap_multiplier'))::text::numeric ewm,
         (public.rm2027_cfg('decline_threshold'))::text::numeric dec, (public.rm2027_cfg('slowdown_min_prior_referrals'))::text::int smp,
         (public.rm2027_cfg('active_window_days'))::text::int aw
), cov0 as (
  -- lead_thru: last day covered by the monthly Velocify upload. pbi_thru: latest weekly Power BI upload.
  select (select data_through from public.velocify_coverage) lead_thru,
         greatest((select max(as_of) from public.powerbi_import_batches where status='reconciled'),
                  (select (max(imported_at) at time zone 'America/New_York')::date from public.powerbi_import_log where source_app like 'core-team-tracker%')) pbi_thru,
         (now() at time zone 'America/New_York')::date today
), cov as (
  select least(greatest(lead_thru,pbi_thru),today) as_of, least(lead_thru,today) lead_thru,
         (select min(referral_date) from public.rm2027_referrals) cstart
  from cov0
), refs as (
  select r.agent_key, max(r.referral_date) last_v,
    count(*) filter (where r.referral_date > c.lead_thru-30 and r.referral_date<=c.lead_thru) r30,
    count(*) filter (where r.referral_date <= c.lead_thru-30 and r.referral_date > c.lead_thru-120) p90
  from public.rm2027_referrals r cross join cov c group by r.agent_key
), asg as (
  select distinct on (public.rm2027_key(a.agent_name)) public.rm2027_key(a.agent_name) k, a.rm, a.lp
  from public.agent_assignments a order by public.rm2027_key(a.agent_name), a.updated_at desc nulls last
), base as (
  select p.agent_name, public.rm2027_key(p.agent_name) k, nullif(p.display_name,'') dn, p.tier, p.relationship_status, p.relationship_type,
    coalesce(p.do_not_contact,false) dnc, p.retained, p.latest_lead_date, p.latest_close_date, asg.rm, asg.lp,
    refs.last_v, coalesce(refs.r30,0) r30, coalesce(refs.p90,0) p90,
    row_number() over (partition by public.rm2027_key(p.agent_name) order by (p.display_name in ('__HIDDEN__','__ROSTER_DELETE_V42__')) nulls first, p.updated_at desc nulls last) rn
  from public.agent_profiles p left join asg on asg.k=public.rm2027_key(p.agent_name) left join refs on refs.agent_key=public.rm2027_key(p.agent_name)
), b as (
  select base.*, greatest(base.last_v, base.latest_lead_date) last_ref,
    -- A slowdown is only called while the Velocify month is recent and nothing newer has come in.
    (base.p90 >= cfg.smp and base.r30 <= (base.p90/3.0)*(1-cfg.dec) and c.as_of-c.lead_thru<=35 and coalesce(greatest(base.last_v,base.latest_lead_date)<=c.lead_thru,true)) slow,
    case when lower(coalesce(base.rm,'')) in ('amanda','nyny') then initcap(base.rm)
         when base.tier in ('Channel','A','B') then 'Nyny' when base.tier='C' then 'Amanda' end own,
    case when base.dn in ('__HIDDEN__','__ROSTER_DELETE_V42__') then 'Archived or merged record'
         when base.lp='__REMOVED__' then 'Removed from roster'
         when base.dnc then 'Do not contact'
         when lower(coalesce(base.relationship_status,'active'))='inactive' then 'Inactive relationship (reactivation portfolio)'
         when lower(coalesce(base.relationship_type,''))='strategic_partner' then 'Strategic partner (not referral-tracked)'
         when lower(coalesce(base.rm,''))='unassigned' then 'No relationship owner assigned' end excl
  from base cross join cov c cross join cfg where rn=1
)
select b.agent_name, b.k, coalesce(case when b.dn in ('__HIDDEN__','__ROSTER_DELETE_V42__') then null else b.dn end, b.agent_name), b.tier, b.own, nullif(b.lp,'__REMOVED__'),
  coalesce(b.relationship_status,'active'), b.relationship_type, b.dnc,
  b.last_ref, b.latest_lead_date, b.latest_close_date,
  case when b.last_ref is not null then (c.as_of - b.last_ref) end,
  b.r30, b.p90, round(b.p90/3.0,2),
  b.slow,
  (b.excl is null or b.excl='No relationship owner assigned') and (b.retained is true or (b.last_ref is not null and c.as_of-b.last_ref < cfg.aw)),
  b.excl is null and b.own is not null,
  coalesce(b.excl, case when b.own is null then 'No relationship owner assigned' end),
  case
    when b.excl is not null or b.own is null then 'excluded'
    when b.last_ref is null then 'insufficient_history'
    when c.as_of-b.last_ref >= cfg.em then 'emergency'
    when c.as_of-b.last_ref >= cfg.cr then 'critical'
    when c.as_of-b.last_ref >= cfg.na then 'needs_attention'
    when (c.as_of-b.last_ref >= cfg.ew and b.p90 >= cfg.ewp and (c.as_of-b.last_ref) > cfg.ewm*(90.0/b.p90))
      or b.slow then 'early_warning'
    else 'healthy' end,
  case when b.last_ref is null then 'No verified referral in Velocify or Power BI'
       else 'Last verified referral '||b.last_ref||' ('||case when b.last_v is not null and b.last_v>=coalesce(b.latest_lead_date,b.last_v) then 'Velocify' else 'Power BI latest lead' end||'); '||b.r30||' in the 30 days to '||to_char(c.lead_thru,'FMMon FMDD')||' vs '||b.p90||' in the 90 days before' end,
  c.as_of, c.cstart
from b cross join cov c cross join cfg;
$$;
-- "Agent came back" checks also accept Power BI's weekly latest-lead date.
do $patch$
declare d text; n text;
begin
 d:=pg_get_functiondef('public.rm2027_sync_cases()'::regprocedure);
 n:=replace(d,'select agent_key, referral_date from public.rm2027_referrals;',
  E'select agent_key, referral_date from public.rm2027_referrals\n   union select public.rm2027_key(p.agent_name), p.latest_lead_date from public.agent_profiles p where p.latest_lead_date<=today;');
 if n=d then raise exception 'rm2027_sync_cases did not match; nothing changed'; end if;
 n:=replace(n,'||x.d||'' (Velocify)''','||x.d||'' (Velocify or Power BI)''');
 execute n;
end $patch$;
-- Closing a recovery case also accepts Power BI's latest lead date as proof the agent came back.
do $patch$
declare d text; n text;
begin
 d:=pg_get_functiondef('public.rm_recovery_guard()'::regprocedure);
 n:=regexp_replace(d,'(   IF evidence_day IS NULL THEN RAISE EXCEPTION ''Cannot close without verified subsequent )Velocify business',
  E'   SELECT least(evidence_day,min(p.latest_lead_date)) INTO evidence_day FROM public.agent_profiles p\n   WHERE lower(regexp_replace(btrim(p.agent_name),''[[:space:]]+'','' '',''g''))=k\n     AND p.latest_lead_date>(new.recovery_action_at at time zone ''America/New_York'')::date\n     AND p.latest_lead_date<=(now() at time zone ''America/New_York'')::date;\n\\1referral');
 if n=d then raise exception 'rm_recovery_guard did not match; nothing changed'; end if;
 execute n;
end $patch$;
commit;
