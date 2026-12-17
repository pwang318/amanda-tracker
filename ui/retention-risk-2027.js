/* Pure risk calculation; caller must supply verified Power BI coverage and canonical agent identity. */
(function(root){
  'use strict';
  const DAY=86400000;
  function day(s){if(!/^\d{4}-\d{2}-\d{2}$/.test(s||''))return NaN;const n=Date.parse(s+'T00:00:00Z');return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===s?n:NaN;}
  function assess({asOf,coverageStart,coverageEnd,referrals=[],lastReferral,eligible=true,verified=false,declineThreshold=.5}){
    const end=day(asOf), start=day(coverageStart), through=day(coverageEnd);
    if(!eligible)return {status:'excluded'};
    if(!verified||!Number.isFinite(end)||through!==end||!Number.isFinite(start)||start>end-119*DAY)return {status:'unverified'};
    const seen=new Map();
    for(const r of referrals){const d=day(r.date);if(!r.id||!Number.isFinite(d)||d>end)return {status:'unverified'};if(seen.has(r.id)&&seen.get(r.id)!==d)return {status:'unverified'};seen.set(r.id,d);}
    const dates=[...seen.values()], recent=dates.filter(d=>d>=end-29*DAY).length, prior=dates.filter(d=>d>=end-119*DAY&&d<end-29*DAY).length;
    const last=Math.max(-Infinity,...dates,day(lastReferral)||-Infinity);
    if(!Number.isFinite(last)||last>end)return {status:'unverified',recent,prior};
    const days=Math.floor((end-last)/DAY), average=prior/3;
    const slowdown=prior>=3&&recent<=average*(1-declineThreshold);
    const quiet=days>=14&&days<30&&prior>=7;
    return {status:days>=90?'emergency':days>=60?'critical':days>=30?'retention':quiet?'early-warning':'routine',days,recent,prior,average,slowdown,quiet,source:'Power BI',asOf};
  }
  root.RMRetentionRisk2027=Object.freeze({assess});
})(typeof globalThis==='object'?globalThis:window);
