/* RM 2027 referral-risk classification.
 * Mirrors public.rm2027_agent_signals() exactly (same thresholds, read from rm_retention_config),
 * so the browser can explain a classification and tests can validate both against real data.
 * Rules: referral inactivity only (a closing never resets it); verified data only; insufficient
 * history is reported as a limitation, never as a risk; excluded agents are never classified. */
(function(root){
  'use strict';
  const DAY=86400000;
  const DEFAULTS=Object.freeze({early_warning_days:14,needs_attention_days:30,critical_days:60,emergency_days:90,
    early_warning_min_prior_referrals:4,early_warning_gap_multiplier:1.5,decline_threshold:0.5,slowdown_min_prior_referrals:3});
  const CATEGORIES=Object.freeze({
    emergency:{label:'Emergency',range:'90+ days',rank:1},
    critical:{label:'Critical',range:'60–89 days',rank:2},
    needs_attention:{label:'Needs attention',range:'30–59 days',rank:3},
    early_warning:{label:'Early warning',range:'Unusual slowdown',rank:4},
    healthy:{label:'Referring normally',range:'',rank:5},
    insufficient_history:{label:'Not enough verified history',range:'',rank:6},
    excluded:{label:'Excluded',range:'',rank:7}
  });
  function day(s){if(!/^\d{4}-\d{2}-\d{2}$/.test(String(s||'').slice(0,10)))return NaN;s=String(s).slice(0,10);const n=Date.parse(s+'T00:00:00Z');return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===s?n:NaN;}
  function cfgFrom(rows){const c={...DEFAULTS};(rows||[]).forEach(r=>{if(r&&r.key in c){const v=Number(typeof r.value==='string'?r.value:r.value);if(Number.isFinite(v))c[r.key]=v;}});return c;}
  /* referrals: [{lead_key|id, referral_date|date}] verified Velocify rows; pbiLatestLead: Power BI "Latest Lead". */
  function assess({asOf,referrals=[],pbiLatestLead,excluded=null,config}){
    const c={...DEFAULTS,...(config||{})}, end=day(asOf);
    if(excluded)return {category:'excluded',exclusion:excluded};
    if(!Number.isFinite(end))return {category:'insufficient_history',reason:'No verified data date'};
    const seen=new Map();
    for(const r of referrals){const key=r.lead_key||r.id, d=day(r.referral_date||r.date);if(!key||!Number.isFinite(d))continue;if(!seen.has(key)||seen.get(key)>d)seen.set(key,d);}
    const dates=[...seen.values()].filter(d=>d<=end);
    const r30=dates.filter(d=>d>end-30*DAY).length, p90=dates.filter(d=>d<=end-30*DAY&&d>end-120*DAY).length;
    const lastV=dates.length?Math.max(...dates):NaN, pbi=day(pbiLatestLead);
    const last=Math.max(Number.isFinite(lastV)?lastV:-Infinity,Number.isFinite(pbi)?pbi:-Infinity);
    if(!Number.isFinite(last))return {category:'insufficient_history',reason:'No verified referral in Velocify or Power BI',referrals30:r30,priorReferrals90:p90};
    const days=Math.round((end-last)/DAY), avg=p90/3;
    const slowdown=p90>=c.slowdown_min_prior_referrals&&r30<=avg*(1-c.decline_threshold);
    const unusualGap=days>=c.early_warning_days&&p90>=c.early_warning_min_prior_referrals&&days>c.early_warning_gap_multiplier*(90/p90);
    const category=days>=c.emergency_days?'emergency':days>=c.critical_days?'critical':days>=c.needs_attention_days?'needs_attention':(unusualGap||slowdown)?'early_warning':'healthy';
    return {category,days,referrals30:r30,priorReferrals90:p90,priorMonthlyAverage:Math.round(avg*100)/100,slowdown,unusualGap,
      lastReferral:new Date(last).toISOString().slice(0,10),source:Number.isFinite(lastV)&&lastV>=(Number.isFinite(pbi)?pbi:lastV)?'Velocify':'Power BI latest lead'};
  }
  function explain(s){
    if(!s)return '';
    if(s.category==='excluded')return 'Excluded from automated outreach: '+(s.exclusion||'not eligible');
    if(s.category==='insufficient_history')return 'Not classified: '+(s.evidence||s.reason||'not enough verified referral history');
    const d=s.days_since_referral??s.days, why=[];
    why.push(d+' days since the last verified referral ('+(s.last_referral||s.lastReferral)+')');
    const r30=s.referrals_30??s.referrals30, p90=s.referrals_prior_90??s.priorReferrals90;
    if(p90>0)why.push(r30+' referral'+(r30===1?'':'s')+' in the last 30 days vs '+p90+' in the prior 90');
    if(s.slowdown)why.push('referral pace is at least half below its recent average');
    why.push('a slowdown is a relationship signal, not proof the relationship is lost');
    return why.join('; ')+'.';
  }
  root.RMRetentionRisk2027=Object.freeze({DEFAULTS,CATEGORIES,assess,explain,cfgFrom});
  if(typeof module!=='undefined'&&module.exports)module.exports=root.RMRetentionRisk2027;
})(typeof globalThis==='object'?globalThis:window);
