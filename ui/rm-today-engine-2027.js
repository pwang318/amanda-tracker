/* RM 2027 Today engine — Phase 1 of retiring the old Today board.
 * Computes Amanda's open work straight from the shared records, with no dependency on the old
 * board being rendered. Rules are ported line-for-line from the old code so the list is the same:
 *   - Ownership: rmV462AmandaAllowed (C-tier or assigned to Amanda; never DNC, inactive, strategic, Channel/A/B)
 *   - Follow-ups: V462 (follow_up_date due, not cold-call types, next-step owner Amanda, from 2026-09-15)
 *   - 4-week campaigns: V462 completedWeeks (tagged week or a 10+ word New Agent Follow-up in that week)
 *   - Saved assignments: rm_work_queue open rows (authoritative), Today-board catch-up de-duplication
 *   - Outreach rows (follow-up/reconnect/reactivation/portfolio) only from 2026-12-07; 4-week campaigns from 2026-09-15; never for paused partners
 *   - A '4-Week Campaign' touch logged from Today's Work completes the week its supplement key resolved
 *   - Transaction calls: latest uploaded report, sides without a completed call (RM27Sections)
 * Weekly Realtor calls and portfolio touches still come from the existing calculators (rmV267 / rmV440)
 * until Phase 3 moves them. Output keeps the shape Today's Work already reads:
 *   {exec:{date,loaded,complete,overdue,review,dueToday,weekly,campaigns}, tx:{calls}, react}
 * Exposes window.RM27Today = {load, rules}. */
(function(root){
'use strict';
const OUTREACH_START='2026-12-07',FOLLOWUP_START='2026-09-15';
const key=s=>String(s||'').trim().toLowerCase().replace(/\s+/g,' ');
const nameKey=s=>String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'');
const dateOnly=v=>String(v||'').slice(0,10);
const plusDays=(raw,n)=>{const d=new Date(String(raw)+'T12:00:00');d.setDate(d.getDate()+n);return isNaN(d)?'':d.toISOString().slice(0,10);};
const todayISO=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());

/* ---- hidden activity metadata (same encoding the logging form writes) ---- */
const META_START='\u2063\u2063\u2063',META_END='\u2064\u2064\u2064';
function zwDecode(s){try{const bits=String(s||'').replace(/\u200B/g,'0').replace(/\u200C/g,'1');let out='';for(let i=0;i+7<bits.length;i+=8)out+=String.fromCharCode(parseInt(bits.slice(i,i+8),2));
  return decodeURIComponent(escape((typeof atob==='function'?atob:(b=>Buffer.from(b,'base64').toString('binary')))(out)));}catch(e){return '';}}
function nextStepOwner(notes){const n=String(notes||''),a=n.lastIndexOf(META_START);if(a<0)return '';const b=n.indexOf(META_END,a+META_START.length);if(b<0)return '';
  try{return (JSON.parse(zwDecode(n.slice(a+META_START.length,b)))||{}).nextStepOwner||'';}catch(e){return '';}}

// Same cleaning as v301CleanVisibleActivityNote: assignment keys saved by the old board ([RM_SUPPLEMENT_KEY]) depend on it.
function stripMeta(n){n=String(n||'');const a=n.lastIndexOf(META_START);if(a<0)return n;const b=n.indexOf(META_END,a+META_START.length);if(b<0)return n;return (n.slice(0,a)+n.slice(b+META_END.length)).trim();}
function cleanNote(raw){
  if(typeof root.v301CleanVisibleActivityNote==='function')return root.v301CleanVisibleActivityNote(raw); // keeps the onboarding-checklist summary wording
  let s=stripMeta(raw).replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g,'');
  s=s.replace(/\s*\[(?:TXN_[A-Z_]+|TUESDAY_EXECUTOR|TUESDAY_LISTING|TUE_[A-Z_]+|FUNDED_[A-Z_]+|POWERBI_[A-Z_]+|RELATIONSHIP_OWNER|UPDATE_KIND|RELATIONSHIP_OPP|RM_OWNER|RM_ATTENDEES|LP_ATTENDEES|NEXT_STEP_OWNER)(?::[^\]]*)?\]/gi,'');
  return s.replace(/[ \t]{2,}/g,' ').replace(/\n{3,}/g,'\n\n').trim();
}

// rmV324IsSystemFeedActivity: imports, snapshots and LP rows are never Amanda's follow-ups.
function systemActivity(a){
  const t=String(a&&a.act_type||'').trim(),n=String(a&&a.notes||'');
  if(/\[TXN_TRIGGER\]/i.test(n))return true;
  if(/^(?:Tuesday Call Plan Snapshot|Tuesday Contact Classification|Funded Unit Snapshot|Transaction Snapshot|Transaction Contact Override|Data Sync|Power BI Sync|Power BI Agent Snapshot|Portfolio Profile|Tier Migration|LP Tuesday File Update)$/i.test(t))return true;
  if(/(?:^|\s)(?:snapshot|sync|classification)$/i.test(t))return true;
  if(/\[(?:FUNDED_KIND|TUE_SPLIT_V310|POWERBI_[A-Z_]*|TXN_BATCH|DATA_SYNC)(?::|\])/i.test(n)&&t!=='Listing Agent Update')return true;
  return false;
}
/* ---- ownership (rmV462AmandaAllowed) ---- */
function strategic(name,p){
  const text=[name,p&&p.brokerage,p&&p.company,p&&p.team,p&&p.strategic_partner_category].filter(Boolean).join(' ').toLowerCase();
  if(/rockford|sam cooper team|thrive/.test(text))return true;
  try{if(typeof root.wp18StrategicNynyMatch==='function'&&root.wp18StrategicNynyMatch(name,p||{}))return true;}catch(e){}
  return String(p&&p.relationship_type||'').toLowerCase()==='strategic_partner';
}
function amandaAllowed(name,p,owners){
  p=p||{};const tier=String(p.tier||p.powerbi_level||'').trim();
  if(!name||p.do_not_contact===true||String(p.relationship_status||'active').toLowerCase()==='inactive')return false;
  const owner=String((owners||{})[key(name)]||'').trim().toLowerCase();
  if(owner)return owner==='amanda';
  if(strategic(name,p)||['Channel','A','B'].includes(tier))return false;
  return !tier||tier==='C';
}
function ownerMap(rows){const out={};(rows||[]).forEach(a=>{const k=key(a&&a.agent_name),rm=String(a&&a.rm||'').trim();if(k&&rm&&rm!=='__REMOVED__')out[k]=rm;});return out;}
function profileMap(rows){const out={};(rows||[]).forEach(p=>{const k=key(p&&p.agent_name);if(k&&!out[k])out[k]=p;});return out;}
const pausedOutreach=p=>p&&(p.do_not_contact||p.relationship_status==='inactive'||p.lp_outreach_status==='nurture');
const validAgent=name=>{const n=String(name||'').trim().toLowerCase().replace(/[^a-z0-9]/g,'');return Boolean(n)&&!['none','nonenone','null','nullnull','unknown','unknownunknown','na','nana','tbd','noagent','unassigned','undefined'].includes(n);};

/* ---- 4-week campaign (V462 completedWeeks) ---- */
function taggedWeek(notes){let n=String(notes||'').replace(/[–—]/g,'-'),m=n.match(/\[\s*4\s*-?\s*WEEK\s+CONVERSION\s+W(?:EEK\s*)?([1-4])\s*\]/i);if(!m)m=n.match(/\b4\s*-?\s*WEEK\s+CONVERSION\b[^\n\r]*?\bW(?:EEK\s*)?([1-4])\b/i);return m?Number(m[1]):0;}
const wordCount=v=>String(v||'').trim().split(/\s+/).filter(Boolean).length;
function completedWeeks(acts,name,meet){
  const done=[false,false,false,false],used=new Set(),rows=(acts||[]).map((a,i)=>({a,i,d:dateOnly(a&&a.act_date||a&&a.created_at)})).filter(x=>key(x.a&&x.a.agent_name)===key(name)&&x.d>=meet).sort((a,b)=>a.d.localeCompare(b.d)||String(a.a.created_at||'').localeCompare(String(b.a.created_at||'')));
  rows.forEach(x=>{const w=taggedWeek(x.a.notes);if(w){done[w-1]=true;used.add(x.i);}});
  // A touch logged from Today's Work as "4-Week Campaign" completes the week whose due date it resolved
  // (from its [RM_SUPPLEMENT_KEY]); without a key it completes the earliest open week it falls in or after.
  rows.forEach(x=>{if(used.has(x.i)||!/^4-?week campaign$/i.test(String(x.a.act_type||'').trim()))return;
    const k=String(x.a.notes||'').match(/\[RM_SUPPLEMENT_KEY:([^\]]+)\]/);let w=0;
    if(k){try{const due=JSON.parse(decodeURIComponent(k[1]))[2];const d=Math.round((new Date(due+'T12:00:00')-new Date(meet+'T12:00:00'))/86400000);if(d>0&&d%7===0&&d/7<=4)w=d/7;}catch(e){}}
    if(!w)for(let i=1;i<=4;i++){if(!done[i-1]&&x.d>=plusDays(meet,(i-1)*7+1)){w=i;break;}}
    if(w&&!done[w-1]){done[w-1]=true;used.add(x.i);}});
  rows.forEach(x=>{if(used.has(x.i)||x.a.act_type!=='New Agent Follow-up'||wordCount(x.a.notes)<10)return;for(let w=1;w<=4;w++){const start=plusDays(meet,(w-1)*7+1),end=plusDays(meet,w*7);if(!done[w-1]&&x.d>=start&&x.d<=end){done[w-1]=true;used.add(x.i);break;}}});
  rows.forEach(x=>{if(used.has(x.i)||x.a.act_type!=='New Agent Follow-up'||wordCount(x.a.notes)<10)return;for(let w=1;w<=4;w++){if(!done[w-1]&&x.d>=plusDays(meet,(w-1)*7+1)){done[w-1]=true;used.add(x.i);break;}}});
  return done;
}

// A logged conversation counts as that week's relationship touch whatever it was logged as. Mass emails, transaction
// calls and system rows never count, and an unanswered attempt never completes a week.
const NOT_A_TOUCH=/^(holiday outreach|birthday outreach|market update|listing agent update|clear to close|new contract|under contract call|ctc call|transaction call|new realtor meeting|new agent follow-up|4-?week campaign|missing contact info|missing growth plan)$/i;
const TALKED=/talked|connected|reached|positive|meeting held|requires follow-up/i,NOT_TALKED=/unable|not reached|no answer|voicemail/i;
const personalTouch=a=>!!a&&!systemActivity(a)&&!/snapshot|classification|override|confirmation|tuesday file update/i.test(String(a.act_type||''))&&!NOT_A_TOUCH.test(String(a.act_type||'').trim());
function campaignProgress(acts,touches,name,meet){
  const done=completedWeeks(acts,name,meet),k=key(name);
  (touches||[]).filter(a=>key(a.agent_name)===k&&dateOnly(a.act_date)>meet&&personalTouch(a)&&TALKED.test(String(a.outcome||''))&&!NOT_TALKED.test(String(a.outcome||'')))
    .map(a=>dateOnly(a.act_date)).sort().filter((d,i,l)=>d!==l[i-1])
    .forEach(d=>{for(let w=1;w<=4;w++){if(!done[w-1]&&d>=plusDays(meet,(w-1)*7+1)){done[w-1]=true;break;}}});
  return done;
}
// The next attempt already promised on the latest personal touch: the week stays open and comes back on that date.
function nextAttempt(acts,touches,name,meet,day){
  const k=key(name),rows=(acts||[]).concat((touches||[]).filter(personalTouch)).filter(a=>key(a.agent_name)===k&&dateOnly(a.act_date)>=meet&&dateOnly(a.act_date)<=day)
    .sort((a,b)=>dateOnly(b.act_date).localeCompare(dateOnly(a.act_date))||String(b.created_at||'').localeCompare(String(a.created_at||'')));
  const f=rows.map(a=>dateOnly(a.follow_up_date)).find(Boolean);return f&&f>day?f:'';
}

/* ---- pure computation: data in, work out (testable without a browser) ---- */
function compute(day,D){
  const owners=ownerMap(D.assignments),pmap=profileMap(D.profiles),rows=[];
  const row=(cat,name,due,next,notes,status,origin)=>({Category:cat,'Agent / Item':name||'','Due Date':due||'','Next Action':next||'',Notes:notes||'',Status:status||'',origin});
  (D.followups||[]).forEach(f=>{
    if(dateOnly(f.follow_up_date)<FOLLOWUP_START||/^(Cold Calls?|New Agent Prospect|New Agent Outreach)$/i.test(String(f.act_type||'').trim()))return;
    if(!amandaAllowed(f.agent_name,pmap[key(f.agent_name)]||{},owners))return;
    if(systemActivity(f))return;
    const nx=nextStepOwner(f.notes);if(nx&&nx!=='Amanda')return;
    // LP new-build client touches belong to the LP and their transaction history, never to Amanda's relationship list.
    if(/NEWBUILD_TOUCH|^LP New Build Client Touch$/i.test(String(f.notes||'')+' '+String(f.act_type||''))||/^LP /i.test(String(f.act_type||'').trim()))return;
    rows.push(row('Follow-up',f.agent_name,dateOnly(f.follow_up_date),'Complete the promised follow-up and log the outcome.',cleanNote(f.notes),f.follow_up_date<day?'Overdue':'Due today',{id:f.id,act_type:f.act_type,act_date:dateOnly(f.act_date),outcome:f.outcome,created_at:f.created_at}));
  });
  const nextBy={},coming=[];const newest={};(D.meetings||[]).forEach(m=>{const k=key(m.agent_name);if(k&&!newest[k])newest[k]=m;});
  Object.values(newest).forEach(m=>{
    const name=m.agent_name,meet=dateOnly(m.act_date);if(!amandaAllowed(name,pmap[key(name)]||{},owners))return;
    if(Math.floor((new Date(day+'T12:00:00')-new Date(meet+'T12:00:00'))/86400000)<0)return;
    const w=campaignProgress(D.campaignActs,D.touches,name,meet).findIndex(x=>!x)+1;if(w<1||w>4)return;
    const due=plusDays(meet,w*7);if(due<FOLLOWUP_START)return;
    const next=nextAttempt(D.campaignActs,D.touches,name,meet,day);if(next)nextBy[key(name)]=next;
    if(due>day){coming.push({agent_name:name,activity_type:'4-Week Campaign',Category:'4-Week Campaign',work_date:due,reason:'New Realtor Meeting '+meet,source:'Amanda-owned portfolio worklist','Next Action':'Complete Week '+w+' required relationship touch.',next_attempt:next>due?next:''});return;}
    rows.push(row('4-Week Campaign',name,due,'Complete Week '+w+' required relationship touch.','New Realtor Meeting '+meet,due<day?'Overdue':'Due today'));
  });
  (D.profiles||[]).forEach(p=>{if(!amandaAllowed(p.agent_name,p,owners))return;const miss=[];if(!String(p.phone||'').trim())miss.push('phone');if(!String(p.email||'').trim())miss.push('email');
    if(miss.length)rows.push(row('Missing Contact Info',p.agent_name,'','Add '+miss.join(' and ')+'.','Amanda-owned relationship','Open'));});
  (D.weekly||[]).forEach(r=>rows.push(row('Weekly Realtor Call',r.name,'','Call this C agent about the weekly sales topic, then log the outcome.','Week of '+(D.week||''))));
  (D.portfolio||[]).forEach(r=>rows.push(row(r.Category,r['Agent / Item'],r['Due Date'],r['Next Action'],r.Notes)));
  // same de-duplication as the morning list
  const seen=new Set(),supp=rows.filter(r=>{const k=[r.Category,key(r['Agent / Item']),r['Due Date'],r['Next Action']].join('|');if(seen.has(k))return false;seen.add(k);return true;});
  // Today board merge: the saved queue is authoritative; supplements resolved by a logged [RM_SUPPLEMENT_KEY] drop off
  const queue=(D.queue||[]).map(q=>({...q,work_date:dateOnly(q.work_date)}));
  const qKeys=new Set(queue.map(q=>[key(q.agent_name),key(q.activity_type),q.work_date].join('|')));
  const resolved=new Set();(D.recentActs||[]).forEach(a=>{(String(a.notes||'').match(/\[RM_SUPPLEMENT_KEY:([^\]]+)\]/g)||[]).forEach(t=>resolved.add(t.slice(19,-1)));});
  const suppKey=q=>encodeURIComponent(JSON.stringify([q.agent_name,q.activity_type,q.work_date,q.reason,q['Next Action']].map(v=>String(v||'').trim().toLowerCase())));
  const canonical=supp.map(r=>({agent_name:String(r['Agent / Item']||'').trim(),activity_type:r.Category,work_date:dateOnly(r['Due Date']),Category:r.Category,reason:r.Notes||r.Status||'',source:'Amanda-owned portfolio worklist','Next Action':r['Next Action'],origin:r.origin})).filter(r=>validAgent(r.agent_name));
  const supplements=canonical.filter(r=>!qKeys.has([key(r.agent_name),key(r.activity_type),r.work_date].join('|'))&&!resolved.has(suppKey(r)));
  const seenCatch=new Set();
  const allRaw=queue.concat(supplements).filter(q=>{if(!validAgent(q.agent_name))return false;const reason=String(q.reason||'');if(!/\bCatch-up from\b/i.test(reason))return true;
    const base=reason.split(/\s*\|\s*Catch-up from\s*/i)[0].trim().toLowerCase(),k=[key(q.agent_name),key(q.activity_type||q.Category),q.work_date,String(q.source||'').toLowerCase(),base].join('|');if(seenCatch.has(k))return false;seenCatch.add(k);return true;});
  const paused=new Set((D.profiles||[]).filter(pausedOutreach).map(p=>nameKey(p.agent_name)));
  const all=allRaw.filter(q=>{const t=q.activity_type||q.Category||'';if(!/follow.up|reconnect|reactivation|portfolio|campaign|conversion/i.test(t))return true;
    // 4-week campaigns are tracked back to the follow-up floor (Sept 15), not only from the Dec 7 outreach launch, so a missed week never drops off.
    const floor=/4.week|campaign|conversion/i.test(t)?FOLLOWUP_START:OUTREACH_START;return (!q.work_date||q.work_date>=floor)&&!paused.has(nameKey(q.agent_name));});
  const late=all.filter(q=>q.work_date&&q.work_date<day),need=all.filter(q=>q.work_date===day);
  const savedLate=late.filter(q=>q.id),reconnect=new Map(savedLate.filter(q=>/reconnect/i.test(q.activity_type)).map(q=>[nameKey(q.agent_name),q]));
  const review=late.filter(q=>{if(q.id)return false;const s=reconnect.get(nameKey(q.agent_name));if(!s||!String(q.reason).startsWith('RM assignment: Reconnect Outreach.'))return true;s.reason+=' | Previous follow-up '+q.work_date+' · '+q.reason;return false;});
  const weekly=all.filter(q=>/weekly realtor|weekly.*call/i.test(q.Category||q.activity_type||''));
  const campaigns=all.filter(q=>/4.week|campaign|conversion/i.test(q.Category||q.activity_type||'')&&!/\bCatch-up from\b/i.test(String(q.reason||''))).map(q=>nextBy[key(q.agent_name)]?{...q,next_attempt:nextBy[key(q.agent_name)]}:q);
  const campaignsComing=coming.filter(q=>validAgent(q.agent_name)&&!paused.has(nameKey(q.agent_name)));
  return {date:day,overdue:savedLate,review,dueToday:need,weekly,campaigns,campaignsComing,all};
}

/* ---- data ---- */
async function get(path){if(typeof root.sbFetch!=='function')throw new Error('Shared database connection unavailable');const r=await root.sbFetch(path);if(!Array.isArray(r))throw new Error('Unexpected response');return r;}
async function pages(path,size){const out=[];for(let o=0;;o+=size){const p=await get(path+'&limit='+size+'&offset='+o);out.push(...p);if(p.length<size)return out;}}
let inflight=null,last=null;
async function load(force){
  if(inflight)return inflight;if(!force&&last&&Date.now()-last.at<45000&&last.value.exec.date===todayISO())return last.value;
  inflight=(async()=>{
    const day=todayISO(),cut=plusDays(day,-365),warn=[];
    const settle=async(name,fn,fallback)=>{try{return await fn();}catch(e){warn.push(name);return fallback;}};
    const [profiles,assignments,followups,meetings,campaignActs,queue,recentActs,touches,weeklyState,portfolio,tx,react]=await Promise.all([
      settle('Realtor profiles',()=>pages('agent_profiles?select=*&order=agent_name.asc',1000),null),
      settle('Ownership',()=>pages('agent_assignments?select=*&order=agent_name.asc',1000),null),
      settle('Follow-ups',()=>pages('amanda_activities?select=id,agent_name,act_type,act_date,outcome,notes,follow_up_date,created_at&follow_up_date=gte.'+FOLLOWUP_START+'&follow_up_date=lte.'+day+'&order=follow_up_date.asc,id.asc',1000),null),
      settle('New Realtor meetings',()=>get('amanda_activities?select=agent_name,act_date,created_at,notes&act_type=eq.New%20Realtor%20Meeting&act_date=gte.'+cut+'&order=act_date.desc,created_at.desc&limit=1500'),null),
      settle('Campaign touches',()=>get('amanda_activities?select=agent_name,act_date,act_type,outcome,notes,follow_up_date,created_at&act_type=in.(%22New%20Agent%20Follow-up%22,%224-Week%20Campaign%22)&act_date=gte.'+cut+'&order=act_date.desc,created_at.desc&limit=5000'),null),
      settle('Saved assignments',()=>get('rm_work_queue?select=id,work_date,agent_name,activity_type,reason,status,owner,source,created_at,carry_forward_reason,carry_forward_next_action,carry_forward_logged_at&owner=eq.Amanda&status=eq.open&limit=2500'),null),
      settle('Logged activity',()=>get('amanda_activities?select=notes&act_date=gte.2026-11-09&notes=like.*RM_SUPPLEMENT_KEY*&limit=5000'),[]),
      settle('Campaign conversations',()=>pages('amanda_activities?select=id,agent_name,act_type,act_date,outcome,follow_up_date,created_at&act_date=gte.'+plusDays(day,-120)+'&act_date=lte.'+day+'&or=(outcome.not.is.null,follow_up_date.not.is.null)&act_type=not.in.(%22Listing%20Agent%20Update%22,%22LP%20Tuesday%20File%20Update%22,%22Holiday%20Outreach%22,%22New%20Contract%22,%22Clear%20to%20Close%22,%22Funded%20Unit%20Snapshot%22,%22Tuesday%20Call%20Plan%20Snapshot%22,%22Transaction%20Snapshot%22)&order=id.asc',1000),[]),
      settle('Weekly Realtor calls',async()=>typeof root.rmV267GetWeeklyCallState==='function'?await root.rmV267GetWeeklyCallState():null,null),
      settle('Portfolio touches',async()=>typeof root.rmV440GetPortfolioData==='function'?await root.rmV440GetPortfolioData():null,null),
      settle('Transaction calls',async()=>root.RM27Sections&&root.RM27Sections.openTransactionCalls?await root.RM27Sections.openTransactionCalls():null,null),
      settle('Reactivation',async()=>{if(root.rmReactivation&&typeof root.rmReactivation.load==='function'){const st=await root.rmReactivation.load();return st&&st.loaded&&!st.error?st.rows:null;}return null;},null)
    ]);
    const monday=plusDays(day,-(new Date(day+'T12:00:00').getDay()+6)%7);
    const weekly=weeklyState&&Array.isArray(weeklyState.rows)?weeklyState.rows.filter(r=>r&&r.owner==='Amanda'&&(r.due||weeklyState.week!==monday)):[];
    const port=[];
    if(portfolio&&Array.isArray(portfolio.rows)&&(!portfolio.partnerSignalSource||portfolio.partnerSignalSource.verified===true)){
      const add=(list,cat,next)=>(list||[]).forEach(r=>port.push({'Agent / Item':r.name||r.agent_name||'',Category:cat,'Due Date':r.followUpDate||'','Next Action':next,Notes:r.next_growth_opportunity||''}));
      add(portfolio.attention,'Portfolio · Needs Attention','Review the relationship risk and complete the next move.');
      add(portfolio.meetings,'Portfolio · Meeting Due','Schedule the relationship meeting.');
      add(portfolio.growth,'Portfolio · Growth Next Step','Complete or advance the documented growth opportunity.');
      add(portfolio.touches,'Portfolio · Partner Touch Due','Complete a meaningful partner touch.');
      add((portfolio.rows||[]).filter(r=>!String(r.next_growth_opportunity||'').trim()),'Missing Growth Plan','Document the next growth opportunity and a follow-up commitment.');
    }
    const core=profiles&&assignments&&queue;
    const exec={...compute(day,{profiles:profiles||[],assignments:assignments||[],followups:followups||[],meetings:meetings||[],campaignActs:campaignActs||[],queue:queue||[],recentActs,touches,weekly,week:weeklyState&&weeklyState.week,portfolio:port}),
      loaded:!!core,complete:warn.length===0,warnings:warn,source:'RM27Today'};
    const value={exec,tx:tx?{calls:tx}:null,react};
    last={at:Date.now(),value};try{root.dispatchEvent&&root.dispatchEvent(new CustomEvent('rm27-today-loaded'));}catch(e){}
    return value;
  })().finally(()=>{inflight=null;});
  return inflight;
}
root.RM27Today={load,rules:{amandaAllowed,systemActivity,completedWeeks,campaignProgress,taggedWeek,compute,nextStepOwner,strategic}};
if(typeof module!=='undefined'&&module.exports)module.exports=root.RM27Today;
})(typeof window!=='undefined'?window:globalThis);
