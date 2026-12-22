(function(){
'use strict';
let cache={ts:0,data:null,promise:null};
const DAY=86400000;
function norm(v){const s=String(v==null?'':v).trim();try{return typeof agentMatchKey==='function'?agentMatchKey(s):s.toLowerCase().replace(/\s+/g,' ')}catch(e){return s.toLowerCase().replace(/\s+/g,' ')}}
function dateOnly(v){return String(v||'').slice(0,10)}
function daysSince(v){if(!v)return null;const d=new Date(dateOnly(v)+'T12:00:00');if(isNaN(d))return null;return Math.max(0,Math.round((new Date()-d)/DAY))}
function isMeaningfulRM(a){try{return typeof isMeaningfulOutcome==='function'?isMeaningfulOutcome(a.outcome,NOT_MEANINGFUL_RM_OUTCOMES,a.act_type):!/voicemail|no answer/i.test(String(a.outcome||''))}catch(e){return !/voicemail|no answer/i.test(String(a.outcome||''))}}
function isMeaningfulLP(a){try{return typeof isMeaningfulOutcome==='function'?isMeaningfulOutcome(a.outcome,NOT_MEANINGFUL_LP_OUTCOMES):!/voicemail|no answer/i.test(String(a.outcome||''))}catch(e){return !/voicemail|no answer/i.test(String(a.outcome||''))}}
function isRMAttempt(a){const t=String(a&&a.act_type||'');if(!t||/Snapshot|Classification|Portfolio Profile|Data Sync|Power BI|Tier Migration|File Update/i.test(t))return false;return /Agent Talk|Reconnect|Break Bread|Market Update|Birthday|Holiday|Appreciation|New Agent Follow-up|Buddy|Under Contract|CTC|Listing Agent|Tuesday|Realtor|Partner|Meeting/i.test(t)}
function meetingType(a){try{return typeof isExistingMeeting==='function'?isExistingMeeting(a):/partner meeting|break bread|relationship meeting|strategic partner meeting|channel meeting/i.test(String(a&&a.act_type||''))}catch(e){return false}}
function claimPortfolioRows(rows){
 const claimed=new Set(),take=predicate=>(rows||[]).filter(r=>{const k=norm(r&&r.name);if(!k||claimed.has(k)||!predicate(r))return false;claimed.add(k);return true});
 const attention=take(r=>(r.health==='Red'||r.health==='Yellow')&&!r.attemptCooling);
 const meetings=take(r=>r.meetingDue&&!r.attemptCooling);
 const growth=take(r=>!!r.next_growth_opportunity&&!r.attemptCooling);
 const touches=take(r=>r.health==='Green'&&r.daysUntilYellow!=null&&r.daysUntilYellow<=7&&!r.attemptCooling);
 return{rows:rows||[],attention,touches,meetings,growth};
}
window.rmV440GetPortfolioData=function(){return buildPortfolio()};
async function buildPortfolio(){
 if(cache.data&&Date.now()-cache.ts<60000)return cache.data;
 if(cache.promise)return cache.promise;
 cache.promise=(async()=>{
  const [agents,acts,lpCalls,assignments]=await Promise.all([
   rm470LoadAllProfiles().catch(()=>null),
   sbFetch('amanda_activities?select=agent_name,act_date,outcome,act_type,follow_up_date,created_at&act_type=not.in.(%22Funded%20Unit%20Snapshot%22,%22Tuesday%20Call%20Plan%20Snapshot%22,%22Transaction%20Snapshot%22,%22LP%20Tuesday%20File%20Update%22,%22Tuesday%20Contact%20Classification%22,%22Transaction%20Contact%20Override%22,%22Relationship%20Ownership%20Confirmation%22)&order=act_date.desc&limit=20000').catch(()=>null),
   sbFetch('call_logs?select=agent_name,call_date,outcome&order=call_date.desc&limit=3000').catch(()=>null),
   sbFetch('agent_assignments?select=*&order=agent_name.asc&limit=1000&offset=0').catch(()=>null)
  ]);
  const lastRM={},lastLP={},lastMeeting={},lastAttempt={},latestOpenFollowUp={};
  (acts||[]).forEach(a=>{const k=norm(a.agent_name);if(!k)return;if(!lastRM[k]&&isMeaningfulRM(a))lastRM[k]=a.act_date;if(!lastMeeting[k]&&meetingType(a))lastMeeting[k]=a.act_date;if(!lastAttempt[k]&&isRMAttempt(a))lastAttempt[k]=a.act_date||a.created_at});
  (acts||[]).forEach(a=>{const q=norm(a.agent_name),fu=String(a.follow_up_date||'').slice(0,10),ad=String(a.act_date||a.created_at||'').slice(0,10);if(!q||!fu||(lastRM[q]&&ad<String(lastRM[q]).slice(0,10)))return;if(!latestOpenFollowUp[q]||fu<latestOpenFollowUp[q])latestOpenFollowUp[q]=fu});
  (lpCalls||[]).forEach(a=>{const k=norm(a.agent_name);if(k&&!lastLP[k]&&isMeaningfulLP(a))lastLP[k]=a.call_date});
  let active=[], portfolioStamp=null;
  try{const snap=typeof v124LatestPowerBiSnapshot==='function'?v124LatestPowerBiSnapshot(agents||[]):{rows:agents||[]};portfolioStamp=snap.stamp||null;active=(snap.rows||[]).filter(a=>!!a.retained&&!(typeof v76IsStrategicPartner==='function'&&v76IsStrategicPartner(a.agent_name,a))&&a.do_not_contact!==true&&!/^(inactive|deleted|archived|removed)$/i.test(String(a.relationship_status||''))&&String(a.display_name||'')!=='__HIDDEN__').map(a=>typeof danielApplyTier==='function'?danielApplyTier(a):a)}catch(e){active=(agents||[]).filter(a=>!/^(inactive|deleted|archived|removed)$/i.test(String(a.relationship_status||''))&&String(a.display_name||'')!=='__HIDDEN__')}
  // V443: Portfolio Today is Amanda's own work list, not the full managed book.
  // Scope it to C-tier partners and any agent explicitly assigned to Amanda (e.g. new agents),
  // and drop Channel/A/B and anyone assigned to Nyny — those belong to the Director view.
  function v443OwnerOf(name,profile){
   try{if(typeof wp18OwnerRecord==='function'&&typeof wp18ResolveOwner==='function'){const recs=wp18OwnerRecord(assignments||[]);const r=wp18ResolveOwner(name,profile,recs,'');if(r)return r;}}catch(e){}
   const k=norm(name),rms=new Set();
   (assignments||[]).forEach(a=>{if(norm(a.agent_name)===k&&a.rm)rms.add(String(a.rm).trim());});
   if(rms.has('Amanda')&&!rms.has('Nyny'))return 'Amanda';
   if(rms.has('Nyny'))return 'Nyny';
   return profile&&profile.tier==='C'?'Amanda':'Unassigned';
  }
  const seenPortfolioNames=new Set();active=active.filter(a=>{const key=norm(a&&a.agent_name),owner=v443OwnerOf(a.agent_name,a),tier=String(a&&a.tier||'').trim().toUpperCase();if(!key||seenPortfolioNames.has(key)||/^__/.test(key)||String(a.display_name||'').trim()==='__HIDDEN__'||/^(inactive|deleted|archived|removed)$/i.test(String(a.relationship_status||'').trim())||a.do_not_contact===true||owner!=='Amanda'||(tier!=='C'&&tier!==''))return false;seenPortfolioNames.add(key);return true;});
  const T={Channel:14,A:14,B:30,C:30},U={Channel:21,A:21,B:45,C:45},M={Channel:30,A:30,B:60,C:90};
  const todayStr=typeof today==='function'?today():new Date().toISOString().slice(0,10);
  const rows=active.map(a=>{const name=String(a.agent_name||'').trim(),k=norm(name),tier=a.tier||null,dr=daysSince(lastRM[k]),dl=daysSince(lastLP[k]),da=dr==null&&dl==null?null:Math.min(dr==null?Infinity:dr,dl==null?Infinity:dl);let health='Green';try{health=computeHealthScore(daysSince(a.latest_lead_date),da,T[tier]||14,U[tier]||21,!!a.competitor_risk_flag)}catch(e){if(da==null||da>(U[tier]||21))health='Red';else if(da>(T[tier]||14))health='Yellow'}const until=da==null?null:(T[tier]||14)-da;const md=daysSince(lastMeeting[k]),eligible=['Channel','A','B'].includes(tier)||(tier==='C'&&a.high_potential_flag),meetingDue=eligible&&(md==null||md>(M[tier]||90)),attemptDays=daysSince(lastAttempt[k]),follow=String(latestOpenFollowUp[k]||'').slice(0,10),meaningfulCooling=(tier==='C'||!tier)&&da!==null&&da<30,attemptCooling=typeof window.rmV452PortfolioHold==='function'?window.rmV452PortfolioHold({lastAttemptDays:attemptDays,tier,lastMeaningfulDays:da,followUpDate:follow,todayDate:todayStr}):false;return{name,tier,health,latestLeadDate:a.latest_lead_date,latestCloseDate:a.latest_close_date,daysSinceLead:daysSince(a.latest_lead_date),competitor_risk_flag:!!a.competitor_risk_flag,next_growth_due:a.next_growth_due||null,daysAny:da,daysUntilYellow:until,next_growth_opportunity:a.next_growth_opportunity||null,meetingDue,lastAttemptDays:attemptDays,followUpDate:follow,meaningfulCooling,attemptCooling}});
  const data=claimPortfolioRows(rows);
  data.partnerSignalSource={stamp:portfolioStamp, verified:[agents,acts,lpCalls,assignments].every(Array.isArray)};
  cache={ts:data.partnerSignalSource.verified?Date.now():0,data,promise:null};return data;
 })().catch(e=>{console.warn('V440 Portfolio Today load',e);cache.promise=null;return{rows:[],attention:[],touches:[],meetings:[],growth:[]}});
 return cache.promise;
}
window.rmV440InvalidatePortfolio=function(){cache={ts:0,data:null,promise:null}};
})();
