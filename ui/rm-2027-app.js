/* RM 2027 workspace: Home · Agent Directory · Retention & Growth · Daily Work · Reporting.
 * Reads the shared Supabase records directly; every write goes through rm2027_* functions that
 * validate and persist atomically. Numbers that cannot be loaded are shown as unavailable,
 * never as zero. Legacy views stay intact and are reachable from the area they belong to. */
(function(){
'use strict';
if(typeof document==='undefined')return;
const Risk=window.RMRetentionRisk2027, Act=window.RMRetentionActions2027, L=window.RMLanguage2027||{relabel:s=>s};
const URL_=typeof SB_URL!=='undefined'?SB_URL:'', KEY=typeof SB_KEY!=='undefined'?SB_KEY:'';
const EMP='Amanda';
const TABS=[['today',"Today's Work"],['portfolio','Realtor Relationships'],['transactions','Transactions'],['scorecard','Scorecard'],['activity','Activity History']];
// Earlier section names still work (links, saved hashes): they open the section that now contains them.
const OLD_TAB={home:'today',daily:'today',directory:'portfolio',retention:'portfolio',reporting:'scorecard',goals:'scorecard',relationships:'portfolio',datahub:'transactions'};
const VIEW=k=>'rm27'+k;
const LEGACY_PARENT={week:'today',log:'today',tuesday:'today',learn:'today',portfolio:'portfolio',pipeline:'today',contacts:'portfolio',history:'portfolio',reconnect:'portfolio',growth:'portfolio',scorecard:'scorecard',standard:'scorecard',txnimports:'transactions'};
const LEGACY_LABEL={log:'Log activity (all activity types)',tuesday:'Tuesday Updates',followups:'Follow-ups',learn:'Scripts + Training',portfolio:'Portfolio health',pipeline:'New Agents pipeline',contacts:'Contacts & ownership',history:'Full agent history',reconnect:'Reconnect (reactivation portfolio)',growth:'Tier history',scorecard:'My Scorecard',feed:'Activity feed',standard:'Operating standard',network:'Network activity'};
// Four choices for Amanda (spec). Older saved values 'invited' and 'deferred' still display, grouped under the nearest choice.
const PLAN={not_approached:['Not started',''],invited:['Not started · invited','yellow'],scheduled:['Scheduled','blue'],completed:['Completed','green'],not_interested:['Not interested',''],deferred:['Not interested · revisit later','']};
const PLAN_PICK=['not_approached','scheduled','completed','not_interested'];
const CASE_STATUS={action_needed:'Outreach needed',outreach_underway:'Awaiting response',relationship_improving:'Conversation completed',recovery_plan_active:'Recovery plan established',recovered:'Referral received',repeat_business_restored:'Repeat business restored',closed_nurture:'Long-term nurture (not lost)'};
const BANDS=['early_warning','needs_attention','critical','emergency'];
const S={scope:'mine',data:{},err:{},loaded:false,loading:null,detail:false,detailLoading:null,month:null,goalScope:'team',goalMonth:null};

/* ---------- utils ---------- */
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const todayISO=()=>{const d=new Date(new Date().toLocaleString('en-US',{timeZone:'America/New_York'}));return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
const monthStart=iso=>iso.slice(0,7)+'-01';
const fmtD=iso=>{if(!iso)return '—';const d=new Date(String(iso).slice(0,10)+'T12:00:00Z');return isNaN(d)?esc(iso):d.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});};
const fmtT=iso=>{if(!iso)return 'unknown';const d=new Date(iso);return isNaN(d)?'unknown':d.toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/New_York'})+' ET';};
const nm=s=>{s=String(s||'');return s===s.toUpperCase()?s.toLowerCase().replace(/\b([a-z])/g,c=>c.toUpperCase()):s;};
const ALIAS=new Map(); // merges the Director confirmed: old spelling -> kept name
const key=s=>{const k=String(s||'').toLowerCase().replace(/\u00a0/g,' ').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();return ALIAS.get(k)||k;};
const uid=()=>'rm27-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10);
const toast_=(m,t)=>{try{if(typeof toast==='function')return toast(m,t);}catch(e){}alert(m);};
async function api(path,opt={}){
  if(!URL_||!KEY)throw new Error('Tracker connection settings are missing');
  const r=await fetch(URL_+'/rest/v1/'+path,{method:opt.method||'GET',headers:{apikey:KEY,Authorization:'Bearer '+KEY,'Content-Type':'application/json',Accept:'application/json',...(opt.headers||{})},body:opt.body!==undefined?JSON.stringify(opt.body):undefined});
  const txt=await r.text();let j=null;try{j=txt?JSON.parse(txt):null;}catch(e){}
  if(!r.ok)throw new Error((j&&(j.message||j.hint||j.details))||('Request failed ('+r.status+')'));
  return j;
}
async function all(path){const out=[];for(let from=0;from<20000;from+=1000){const rows=await api(path,{headers:{Range:from+'-'+(from+999),'Range-Unit':'items'}});out.push(...rows);if(rows.length<1000)break;}return out;}
const rpc=(fn,args)=>api('rpc/'+fn,{method:'POST',body:args||{}});

/* ---------- data ---------- */
const SOURCES={
  signals:()=>rpc('rm2027_agent_signals'),
  cases:()=>all('rm_recovery_cases?closed_at=is.null&select=*&order=opened_at.asc'),
  closedCases:()=>all('rm_recovery_cases?closed_at=not.is.null&select=id,agent_name,closed_at,verified_referral_date,severity'),
  actions:()=>all('rm_next_actions?select=*&order=due_date.asc'),
  plans:()=>all('rm2027_business_planning?select=*'),
  meetings:()=>all('rm_business_plan_meetings?select=agent_key,meeting_date,plan_year'),
  outreach:()=>all('rm_outreach_log?select=*&order=created_at.desc'),
  referrals:()=>all('rm2027_referrals?select=agent_key,referral_date,lead_key&order=lead_key.asc,agent_key.asc'),
  coverage:()=>api('velocify_coverage?select=last_full_month,data_through'),
  config:()=>api('rm_retention_config?select=key,value'),
  aliases:()=>api('rm_agent_aliases?select=alias_key,canonical_key&limit=1000'),
  availability:()=>all('rm_day_blocks?owner=eq.Amanda&block_type=in.(PTO,Out%20of%20office,Vacation,Time%20off,Partial%20workday,Availability%20cancelled)&select=id,owner,work_date,title,block_type,start_time,end_time,notes,updated_at&order=work_date.asc'),
  calendar:()=>all('face_time_events?rm=like.Amanda*&status=in.(scheduled,completed)&event_date=gte.'+AV.add(todayISO(),-14)+'&select=*&order=event_date.asc,event_time.asc'),
  batches:()=>api('powerbi_import_batches?select=as_of,created_at,status,row_count,file_name&order=created_at.desc&limit=1'),
  importLog:()=>api('powerbi_import_log?select=imported_at,source_app,rows_processed&order=imported_at.desc&limit=400'),
  velocity:()=>api('velocify_leads?select=created_at&order=created_at.desc&limit=1'),
  profiles:()=>rm470LoadAllProfiles(), // same read the Today engine and portfolio use, so it is fetched once
  queue:()=>all('rm_work_queue?owner=eq.Amanda&status=eq.open&select=id,agent_name,activity_type,reason,source,work_date,week_start,created_at,carry_forward_reason,carry_forward_next_action,carry_forward_logged_at&order=work_date.asc'),
  snapshots:()=>api('rm_monthly_snapshots?select=*&order=month.desc&limit=24'),
  tierMoves:()=>api('tier_migrations?select=*&order=migration_date.desc.nullslast&limit=200'),
  newRealtor:()=>all('amanda_activities?act_type=in.(New%20Realtor%20Meeting,Break%20Breads,Break%20Bread,Business%20Planning,Team%20Meeting,Strategic%20Partner%20Meeting,Partner%20Meeting,Co-hosted%20Event,Retention%20Meeting)&act_date=gte.2026-10-01&select=id,agent_name,act_type,act_date,outcome'),
  // Today's Work engine (ui/rm-today-engine-2027.js): computed from the shared records, independent of the old Today board.
  morning:async()=>{if(!window.RM27Today)throw new Error('Today engine not loaded');const r=await window.RM27Today.load(true);if(!r.exec.loaded)throw new Error('Today worklists did not load: '+r.exec.warnings.join(', '));return r;},
  recentActs:()=>all('amanda_activities?act_date=gte.'+new Date(Date.now()-120*864e5).toISOString().slice(0,10)+'&act_type=not.in.(%22Cold%20Calls%22,%22Funded%20Unit%20Snapshot%22,%22Tuesday%20Call%20Plan%20Snapshot%22,%22Transaction%20Snapshot%22,%22LP%20Tuesday%20File%20Update%22,%22Tuesday%20Contact%20Classification%22,%22Transaction%20Contact%20Override%22,%22Relationship%20Ownership%20Confirmation%22,%22New%20Contract%22,%22Clear%20to%20Close%22)&select=id,agent_name,act_date,act_type,outcome,follow_up_date,created_at&order=id.asc'),
  targets:()=>api('rm_tier_targets?select=*'),
  tierPortfolio:()=>all('rm2027_tier_portfolio?select=*'),
  tierGoals:()=>api('rm_tier_goals?select=*&order=month.asc'),
  goalRevisions:()=>api('rm_tier_goal_revisions?select=*&order=revised_at.desc&limit=100'),
  monthActuals:()=>api('rm_tier_month_actuals?select=*&order=month.desc&limit=200'),
  pipeline:()=>rpc('rm2027_agent_pipeline'),
  briefs:()=>rpc('rm2027_new_agent_briefs'),
  growthWeek:()=>api('rm_weekly_growth?owner=eq.Amanda&week_start=eq.'+RM27Lanes.monday(todayISO())+'&select=week_start,agent_names&limit=1'),
  ownerKeeps:()=>api('rm_owner_exceptions?select=agent_key,kind,keep_until&limit=1000'),
  feedback:()=>all('rm_agent_feedback?select=*&order=feedback_date.desc,created_at.desc'),
  rampMeetings:()=>all('amanda_activities?act_type=eq.New%20Realtor%20Meeting&act_date=gte.'+new Date(Date.now()-200*864e5).toISOString().slice(0,10)+'&select=agent_name,act_date'),
  coldToday:()=>api('amanda_activities?act_type=eq.Cold%20Calls&act_date=eq.'+todayISO()+'&select=id'),
  // Earlier days a late recap can still be sent for (the recap goes back 7 days).
  coldWeek:()=>all('amanda_activities?act_type=eq.Cold%20Calls&act_date=gte.'+new Date(Date.parse(todayISO()+'T12:00:00Z')-7*864e5).toISOString().slice(0,10)+'&act_date=lt.'+todayISO()+'&select=id,act_date'),
  dailyActivities:()=>all('amanda_activities?act_date=eq.'+todayISO()+'&select=id,agent_name,act_type,act_date,outcome,notes'),
  coreCounts:()=>api('rm_core_monthly_counts?select=*&order=month.asc'),
  prospecting:()=>api('rm_prospecting_time?select=*&day=gte.'+new Date(Date.now()-40*864e5).toISOString().slice(0,10)),
  monthMembers:()=>all('rm_tier_month_members?select=month,agent_key,tier,owner&month=gte.'+RM27Tiers.addMonths(monthStart(todayISO()),-13))
};
// Today needs only these; everything else loads when a screen or profile that shows it is opened.
const TODAY_SOURCES=['aliases','signals','cases','actions','outreach','config','coverage','availability','calendar','batches','velocity','profiles','queue','morning','recentActs','tierPortfolio','pipeline','coldToday','coldWeek','dailyActivities','prospecting','growthWeek','ownerKeeps'];
const DETAIL_SOURCES=Object.keys(SOURCES).filter(n=>!TODAY_SOURCES.includes(n));
// Recovery cases, first steps, tier actuals and monthly snapshots are kept current by the database's own schedule
// (every 15 minutes on working days), so the page only reads the results.
async function fetchSources(names){
  const res=await Promise.allSettled(names.map(n=>SOURCES[n]()));
  res.forEach((r,i)=>{const n=names[i];if(r.status==='fulfilled'){S.data[n]=r.value;S.err[n]=null;}else{S.err[n]=r.reason&&r.reason.message||'Could not load';if(!(n in S.data))S.data[n]=null;}});
}
async function load(force){
  if(S.loading&&!force)return S.loading;
  const run=S.loading=(async()=>{
    S.loadStart=Date.now();
    await fetchSources(S.detail?Object.keys(SOURCES):TODAY_SOURCES);
    S.loadedAt=new Date().toISOString();S.loaded=true;derive();
    if(S.data.tierGoals&&S.data.tierGoals.length)window.RM27TierGoalRows=S.data.tierGoals;
    if(window.RM27Lanes)await saveGrowthWeek();
    await keepRoom();
    loadBriefs();
  })().finally(()=>{if(S.loading===run)S.loading=null;});
  return run;
}
function ensureDetail(){
  if(S.detail)return S.detailLoading||Promise.resolve();
  S.detail=true;
  S.detailLoading=(async()=>{if(!S.loaded)await load();await fetchSources(DETAIL_SOURCES.filter(n=>!(n in S.data)||S.err[n]));derive();if(S.data.tierGoals&&S.data.tierGoals.length)window.RM27TierGoalRows=S.data.tierGoals;})().finally(()=>{S.detailLoading=null;});
  return S.detailLoading;
}
function derive(){
  const D=S.data, sig=D.signals||[];
  ALIAS.clear();(D.aliases||[]).forEach(a=>ALIAS.set(a.alias_key,a.canonical_key));
  S.byKey=new Map(sig.map(s=>[s.agent_key,s]));
  S.byName=new Map(sig.map(s=>[key(s.agent_name),s]));
  S.planBy=new Map((D.plans||[]).map(p=>[p.agent_key,p]));
  S.caseBy=new Map();(D.cases||[]).forEach(c=>S.caseBy.set(key(c.agent_name),c));
  S.openActions=(D.actions||[]).filter(a=>a.status==='open'||a.status==='in_progress');
  S.nextBy=new Map();S.openActions.forEach(a=>{if(!S.nextBy.has(a.agent_key))S.nextBy.set(a.agent_key,a);});
  S.profBy=new Map();(D.profiles||[]).forEach(p=>{const k=key(p.agent_name),o=S.profBy.get(k),rank=q=>(q.display_name==='__HIDDEN__'?0:2)+(ALIAS.has(String(q.agent_name||'').toLowerCase().trim())?0:1);if(!o||rank(p)>rank(o))S.profBy.set(k,p);});
  S.feedbackBy=new Map();(D.outreach||[]).forEach(o=>{if(o.learned&&!S.feedbackBy.has(o.agent_key))S.feedbackBy.set(o.agent_key,o);});
  const refs=new Map();(D.referrals||[]).forEach(r=>{if(!refs.has(r.agent_key))refs.set(r.agent_key,[]);refs.get(r.agent_key).push(r.referral_date);});
  refs.forEach(v=>v.sort());S.refsBy=refs;
  S.asOf=sig.length?sig[0].as_of:null;
}
function inScope(s){return S.scope==='team'||s.owner===EMP;}
function scoped(){return (S.data.signals||[]).filter(inScope);}
/* verified reactivation: a referral in the window whose previous verified referral is 90+ days earlier */
function reactivated(from,to){
  const out=[];S.refsBy.forEach((dates,k)=>{const s=S.byKey.get(k);if(!s||s.category==='excluded'&&s.exclusion!=='Inactive relationship (reactivation portfolio)')return;
    for(let i=1;i<dates.length;i++){if(dates[i]>=from&&dates[i]<=to){const gap=(Date.parse(dates[i])-Date.parse(dates[i-1]))/864e5;if(gap>=90){out.push({s,date:dates[i],prev:dates[i-1],gap:Math.round(gap)});}break;}}});
  return out;
}
// Velocify is uploaded monthly: lead counts use the last full month uploaded.
function leadWin(){const t=todayISO(),m=S.data.coverage&&S.data.coverage[0]&&S.data.coverage[0].last_full_month,from=m||monthStart(t);return {closed:!!m,from,to:m?monthEnd(m):t,label:new Date(from+'T12:00:00Z').toLocaleDateString('en-US',{month:'long',timeZone:'UTC'})};}
function refsBetween(from,to,filter){let n=0;const per=new Map();(S.data.referrals||[]).forEach(r=>{if(r.referral_date>=from&&r.referral_date<=to){const s=S.byKey.get(r.agent_key);if(filter&&!filter(s))return;n++;per.set(r.agent_key,(per.get(r.agent_key)||0)+1);}});return {n,per};}

/* ---------- metric definitions (info controls) ---------- */
const DEF={
  active:{t:'Active Realtor partners',m:'Partners with current business under the team definition.',c:'Power BI Active Partner flag (lead or closing in the last 90 days at the latest import) or a verified Velocify referral in the last 90 days.',s:'Power BI import + Velocify referred leads',x:'Archived, merged, removed, do-not-contact, inactive-relationship and strategic-partner records.',src:['batches','velocity']},
  leads:{t:'Referred leads',m:'Referred leads received in the last full month uploaded.',c:'Unique Velocify leads dated in that month; duplicate rows count once; bad/fake/test leads excluded.',s:'Velocify referred leads',x:'Leads with no referral partner.',src:['velocity']},
  plans:{t:'Business plans completed',m:'Unique agents who completed 2027 business planning.',c:'One per agent for the planning year (since Oct 1 2026). Repeat meetings are counted separately as total meetings.',s:'Shared database (business planning records and logged Business Planning activities)',x:'Planning invitations and scheduled meetings until completed.',src:[]},
  react:{t:'Reactivated Realtors month-to-date',m:'Verified reactivations this month.',c:'An agent whose new verified referral this month came 90+ days after their previous verified referral.',s:'Velocify referred leads',x:'Agents with no earlier verified referral (no documented inactivity).',src:['velocity']},
  risk:{t:'Relationship risk',m:'How long it has been since each partner last sent a referral.',c:'Days since the last verified referral (Velocify or Power BI latest lead). Closings never reset it. Early warning needs historical evidence: a frequent partner with an unusual gap, or last-30-day referrals at least half below the prior 90-day monthly average.',s:'Velocify + Power BI; thresholds configurable in rm_retention_config',x:'Archived, removed, do-not-contact, inactive (reactivation portfolio), strategic partners, unassigned. Agents with no verified referral are shown as "not enough history".',src:['velocity','batches']}
};
function freshness(){
  const v=S.data.velocity&&S.data.velocity[0]&&S.data.velocity[0].created_at, b=S.data.batches&&S.data.batches[0];
  const staleDays=Number((S.data.config||[]).find(r=>r.key==='stale_after_days')?.value||3);
  const age=iso=>iso?(Date.now()-Date.parse(iso))/864e5:Infinity;
  return {velocify:v,pbi:b&&b.created_at,pbiAsOf:b&&b.as_of,staleV:age(v)>staleDays,staleP:age(b&&b.created_at)>staleDays+4};
}
function infoBtn(id){return '<button class="info" type="button" aria-label="How this is calculated" data-info="'+id+'">i</button>';}
function infoHtml(id){const d=DEF[id],f=freshness();
  return '<div class="pop" role="dialog"><b>'+esc(d.t)+'</b><dl><dt>What it means</dt><dd>'+esc(d.m)+'</dd><dt>How it is calculated</dt><dd>'+esc(d.c)+'</dd><dt>Data source</dt><dd>'+esc(d.s)+'</dd><dt>Exclusions</dt><dd>'+esc(d.x)+'</dd><dt>Last successful refresh</dt><dd>Velocify leads through '+esc(S.data.coverage&&S.data.coverage[0]?fmtD(S.data.coverage[0].data_through):fmtT(f.velocify))+' (uploaded monthly) · Power BI '+esc(fmtT(f.pbi))+(f.pbiAsOf?' (report as of '+esc(fmtD(f.pbiAsOf))+')':'')+' · Loaded '+esc(fmtT(S.loadedAt))+'</dd></dl></div>';}
function freshLine(){return '<p class="fresh noprint"><button class="btn ghost sm" data-act="reload">Refresh</button></p>';}

/* ---------- shell ---------- */
let current='today';
function buildShell(){
  // The header, menu and section frames are in index.html, so nothing older is ever drawn first.
  const nav=document.getElementById('rm27Nav'),quick=document.getElementById('rm27Quick'),crumb=document.getElementById('rm27Crumb');if(nav.dataset.ready)return;nav.dataset.ready='1';
  quick.addEventListener('click',e=>{const b=e.target.closest('[data-quick]');if(!b)return;closeDrawer();
    if(b.dataset.quick==='log')return window.switchTab('log');
    if(b.dataset.quick==='prospect')return window.switchTab('pipeline');
    if(typeof window.openAddAgentModal==='function')window.openAddAgentModal();else window.switchTab('contacts');});
  nav.addEventListener('click',e=>{const b=e.target.closest('[data-rm27tab]');if(b)go(b.dataset.rm27tab);});
  crumb.addEventListener('click',e=>{if(e.target.closest('[data-back]'))go(LEGACY_PARENT[document.body.getAttribute('data-rm-tab')]||'home');});
  const orig=window.switchTab;
  window.switchTab=function(name){const r=orig.apply(this,arguments);try{syncNav(document.body.getAttribute('data-rm-tab')||name);}catch(e){}return r;};
  document.addEventListener('click',onClick);
  document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target?.matches?.('.rm27 [role=button][data-drill]')){e.preventDefault();e.target.click();}});
}
const MOVED_TO={week:'today',pipeline:'today',newagents:'today',tuesday:'today',followups:'today',contacts:'portfolio',reconnect:'portfolio',feed:'activity',network:'activity'};
function syncNav(name){
  if(MOVED_TO[name])name=VIEW(MOVED_TO[name]);
  const prim=String(name).startsWith('rm27')?name.slice(4):LEGACY_PARENT[name]||null;
  if(prim)current=prim;
  document.querySelectorAll('#rm27Nav [data-rm27tab]').forEach(b=>{if(b.dataset.rm27tab===current)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
  const crumb=document.getElementById('rm27Crumb');
  if(LEGACY_PARENT[name]){crumb.style.display='block';crumb.innerHTML='<button type="button" data-back>‹ '+esc(TABS.find(t=>t[0]===LEGACY_PARENT[name])[1])+'</button>/ '+esc(LEGACY_LABEL[name]||name);}
  else crumb.style.display='none';
}
function go(k){k=OLD_TAB[k]||k;window.switchTab(VIEW(k));const r=render(k);try{history.replaceState(null,'','#'+k);}catch(e){}window.scrollTo(0,0);return r;}
window.addEventListener('rm-director-locked',()=>{if(current==='scorecard')rerender();});
let activityRenderId=0;
async function render(k){
  k=OLD_TAB[k]||k;const host=document.querySelector('#view-'+VIEW(k)+' .rm27');if(!host)return;
  if(!S.loaded&&!['transactions','activity'].includes(k)){host.innerHTML='<p class="muted">Loading the latest shared records…</p>';try{await load();}catch(e){host.innerHTML='<p class="err">Unable to load shared records. <button data-act="reload">Retry</button></p>';return;}}
  if(['portfolio','scorecard'].includes(k)&&(!S.detail||S.detailLoading)){if(!S.data.referrals)host.innerHTML='<p class="muted">Loading the latest shared records…</p>';await ensureDetail();}
  const X=window.RM27Sections||{};
  const fn={today:vToday,scorecard:()=>vScorecard()+'<details class="card rm27-goals-in-score"'+(host.querySelector('.rm27-goals-in-score')?.open?' open':'')+'><summary>Monthly tier goals and growth</summary><div class="rm27-detail-body">'+vGoals()+'</div></details>',portfolio:vPortfolio,transactions:X.transactions,activity:X.activity}[k];
  if(!fn){host.innerHTML='<p class="err">This section did not load. Refresh the page.</p>';return;}
  const request=k==='activity'?++activityRenderId:0;
  let out;try{out=await fn();}catch(e){out='<p class="err">This section could not load — '+esc(e.message)+'</p>';}
  if(k==='activity'&&request!==activityRenderId)return;
  host.innerHTML=out;
  if(k==='today'&&window.RM27Tuesday&&S.scope!=='team')window.RM27Tuesday.refresh(false);
  if(k==='today'&&window.RM27Prospecting)window.RM27Prospecting.attach();
  if(k==='today'&&window.RM27MoreLists)window.RM27MoreLists.attach();
  if(k==='today'&&window.RM27Recap){window.RM27Recap.isOff=d=>availability(d)===0;window.RM27Recap.attach();}
  if(k==='today'&&window.RM27Reasons)window.RM27Reasons.attach({who:EMP,call:rpc,changed:()=>window.dispatchEvent(new Event('rm-tuesday-count'))});
  if(k==='portfolio'&&window.RM27Contacts){if(window.__rm27OpenContacts)window.RM27Contacts.finishOpen();else window.RM27Contacts.bind();}
  if(k==='portfolio'&&window.RM27Reconnect&&window.__rm27OpenReconnect){window.__rm27OpenReconnect=false;window.RM27Reconnect.refresh();setTimeout(()=>{const r=document.getElementById('rm27Reconnect');if(r)r.scrollIntoView({block:'start',behavior:'smooth'});},300);}
  else if(k==='portfolio'&&window.RM27Reconnect&&window.RM27Reconnect.state.loaded)window.RM27Reconnect.paint(true);
  updateBadge();
}
function rerender(){if(TABS.some(t=>t[0]===current)&&document.getElementById('view-'+VIEW(current)).classList.contains('active'))render(current);updateBadge();}
// Leadership reporting and goal administration appear only while the Director Hub is unlocked on this page.
const directorOpen=()=>{try{return !!(window.rmDirectorSession&&window.rmDirectorSession());}catch(e){return false;}};
function tools(area){area={directory:'portfolio',reporting:'scorecard',retention:null,daily:'today',home:null}.hasOwnProperty(area)?{directory:'portfolio',reporting:'scorecard',retention:null,daily:'today',home:null}[area]:area;if(!area)return '';const items=Object.keys(LEGACY_PARENT).filter(k=>LEGACY_PARENT[k]===area&&k!=='scorecard'&&document.getElementById('view-'+k));
  return items.length?'<details class="card noprint"><summary>More '+esc(TABS.find(t=>t[0]===area)[1])+' tools</summary><div class="row">'+items.map(k=>'<button class="btn ghost sm" data-legacy="'+k+'">'+esc(LEGACY_LABEL[k])+'</button>').join('')+'</div></details>':'';}
function unavailable(n){return S.err[n]?'<span class="err">Unavailable — '+esc(S.err[n])+'</span>':'';}

/* ---------- visual helpers ---------- */
const SVG=d=>'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="'+d+'"/></svg>';
const ICON={
  emergency:SVG('M12 3 2 20h20L12 3Zm0 6v5m0 3v.5'),critical:SVG('M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v6m0 3v.5'),
  overdue:SVG('M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v5l3 2'),meeting:SVG('M7 3v3m10-3v3M4 8h16M5 5h14v15H5z'),
  planning:SVG('M4 20h16M7 16V9m5 7V5m5 11v-4'),personal:SVG('M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z'),
  development:SVG('M4 17 10 11l4 4 6-7M14 8h6v6'),operational:SVG('M9 5h11M9 12h11M9 19h11M4 5h.01M4 12h.01M4 19h.01'),
  prospecting:SVG('M6 3h4l2 5-3 2a11 11 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 4 5a2 2 0 0 1 2-2Z'),other:SVG('M5 12h14m-6-6 6 6-6 6'),
  active:SVG('M17 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M10 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm11 10v-2a4 4 0 0 0-3-3.9M15 2.1a4 4 0 0 1 0 7.8'),
  leads:SVG('M3 12h4l3 8 4-16 3 8h4'),plans:SVG('M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11'),
  react:SVG('M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7'),
  transaction:SVG('M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5'),campaign:SVG('M5 5h14v15H5zM5 9h14M9 3v4m6-4v4M9 14l2 2 4-4'),
  followup:SVG('M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-2'),weekly:SVG('M4 5h16v11H8l-4 4z')
};
const TIER_TONE={Channel:'ch',A:'a',B:'b',C:'c'};
function avatar(name,tier){const n=nm(name).replace(/[^A-Za-z '-]/g,'').trim().split(/\s+/);const ini=((n[0]||'?')[0]+(n.length>1?n[n.length-1][0]:'')).toUpperCase();return '<span class="av av-'+(TIER_TONE[tier]||'x')+'" aria-hidden="true">'+esc(ini)+'</span>';}
function tierPill(t){return t?'<span class="tier tier-'+(TIER_TONE[t]||'x')+'">'+esc(t)+'</span>':'';}

const clean=v=>L.clean?L.clean(L.relabel(v)):L.relabel(v);

/* ---------- worklist ---------- */

const GROUP_LABEL={transaction:'Transaction calls',campaign:'4-week campaign touches',followup:'Follow-ups due',weekly:'Weekly Realtor calls',emergency:'No lead in 90+ days',critical:'No lead in 60–89 days',cooling:'Slowing down',promotion:'Closest to a tier promotion',overdue:'Overdue commitment',meeting:'Scheduled relationship activity',planning:'Business planning',personal:'Personal touchpoint',development:'Relationship development',operational:'Required operational activity',prospecting:'Prospecting',other:'Next action',retry:'Another outreach attempt',react:'Reconnect outreach',nurture:'Nurture and reconnect',hello:'New agents to meet',touch:'Check in and keep in touch'};
const labelOf=i=>GROUP_LABEL[i.react?'react':i.g]||GROUP_LABEL.other;
const RETRY=/another purposeful outreach attempt|use the preferred communication channel|review previous attempts/i;
const PORTFOLIO=/^portfolio|^missing growth plan/i;
const ASN=window.RM27Assignments;
const isEvent=a=>/^event:/.test(a.idempotency_key||'');
// What Amanda's logged activity proves, per agent. A next try she re-dated uses the new date.
function evidenceMap(t){
  const planned=new Map();(S.data.outreach||[]).forEach(o=>{const a=S.openActions.filter(x=>x.outreach_id===o.id&&RETRY.test(x.title||'')).map(x=>x.due_date).sort()[0];if(a)planned.set(String(o.activity_id),a);});
  return ASN.evidence((S.data.recentActs||[]).map(a=>planned.has(String(a.id))?{...a,follow_up_date:planned.get(String(a.id))}:a),S.data.outreach,key,t);
}
// Every open objective, one row each. Nothing is merged or judged complete here; ui/rm-assignments-2027.js does both.
function objectives(owner,through){
  const t=todayISO(), soon=through||Act.addBusinessDays(t,2), items=[], at=v=>ASN.ms(v);
  const caseText=(c,s)=>(s&&s.days_since_referral!=null?s.days_since_referral+' days since last referral':'recovery case');
  const logBy=new Map((S.data.outreach||[]).map(o=>[String(o.activity_id),o]));
  S.openActions.forEach(a=>{
    if(owner&&a.owner!==owner)return;
    // A team event (a workshop, a class) has no agent record: it is listed by its own name until it is marked done.
    if(isEvent(a)){items.push({g:'meeting',event:true,slot:'event|'+a.id,agent:a.agent_name,key:a.agent_key,reason:GROUP_LABEL.meeting,objective:a.title,detail:a.detail,owner:a.owner,due:a.due_date,status:a.status,action:a,need:'explicit',at:at(a.created_at),far:a.due_date>soon});return;}
    const s=S.byKey.get(a.agent_key), c=S.caseBy.get(key(a.agent_name)), retry=RETRY.test(a.title||''), review=a.action_type==='case_review',nurture=a.action_type==='nurture_touch',soft=/^say hello|^thank them for the lead/i.test(a.title||'')?'hello':/^check in/i.test(a.title||'')?'touch':'nurture';
    const g=retry?'retry':nurture?soft:a.kind==='commitment'?(a.due_date<t?'overdue':'followup'):review&&c&&c.severity==='emergency'?'emergency':review&&c&&c.severity==='critical'?'critical':a.kind==='meeting'||a.kind==='introduction'?'meeting':a.kind==='planning'?'planning':a.action_type==='personal_touch'?'personal':'development';
    items.push({g,agent:a.agent_name,key:a.agent_key,tier:s&&s.tier,reason:review?caseText(c,s):a.kind==='director_request'?'Director request':GROUP_LABEL[g],
      objective:retry?'Another outreach attempt':review?'Set a recovery plan':a.title,detail:review?(s&&s.last_referral?'Last referral '+fmtD(s.last_referral):''):a.detail,owner:a.owner,due:a.due_date,status:a.status,action:a,
      need:review?'recovery':retry||nurture?'contact':a.kind==='meeting'||a.kind==='planning'?'meeting':'explicit',meetingType:a.kind==='planning'?/business planning/i:null,at:at(a.created_at),auto:review,planSaved:!!(c&&String(c.strategy||'').trim()),same:review?'risk':'',
      handoff:/^handoff:/.test(a.idempotency_key||''),far:a.due_date>soon&&a.kind!=='director_request'&&!cfgVal('amanda_pto_plan_20261221',{})?.[a.id]});
  });
  // A voicemail never closes recovery planning: while a case has no plan and no conversation, it stays with the next contact.
  (S.data.cases||[]).forEach(c=>{const s=S.byName.get(key(c.agent_name)),k=s?s.agent_key:key(c.agent_name);
    if(!s||!s.owner||(owner&&s.owner!==owner)||!['critical','emergency'].includes(c.severity)||!['action_needed','outreach_underway'].includes(c.recovery_status)||String(c.strategy||'').trim()||S.openActions.some(a=>a.agent_key===k&&a.action_type==='case_review'))return;
    items.push({g:c.severity==='emergency'?'emergency':'critical',agent:s.agent_name,key:k,tier:s.tier,reason:caseText(c,s),objective:'Set a recovery plan',detail:s.last_referral?'Last referral '+fmtD(s.last_referral):'',owner:s.owner,due:t,status:'open',need:'recovery',at:at(c.opened_at),attach:true,same:'risk'});});
  // A nurture agent comes back on the list when the pause date arrives, whether or not anything else is scheduled.
  S.profBy.forEach((p,k)=>{const due=String(p.next_rm_followup||'').slice(0,10),s=S.byName.get(k);if(p.lp_outreach_status!=='nurture'||!due||!s||s.exclusion||!s.owner||(owner&&s.owner!==owner))return;
    if(S.openActions.some(a=>a.agent_key===s.agent_key&&(RETRY.test(a.title||'')||a.action_type==='nurture_touch')))return;
    items.push({g:'nurture',agent:s.agent_name,key:s.agent_key,tier:s.tier,reason:p.nurture_reason&&p.nurture_reason!=='Other'?p.nurture_reason:'Nurture date reached',objective:'Nurture and reconnect',detail:'',owner:s.owner,due,status:'open',need:'contact',since:AV.add(due,-7),far:due>soon});});
  if(!owner||owner===EMP){
    const prof=S.data.profiles||[], soonBday=[];for(let i=0;i<=7;i++){const d=new Date(Date.parse(t)+i*864e5);soonBday.push(String(d.getUTCMonth()+1).padStart(2,'0')+'/'+String(d.getUTCDate()).padStart(2,'0'));}
    const wished=new Set((S.data.recentActs||[]).filter(a=>a.act_date>=AV.add(t,-8)&&/birthday/i.test(a.act_type||'')).map(a=>key(a.agent_name)));
    prof.forEach(p=>{const b=String(p.birthday||'').replace('-','/').slice(0,5);const s=S.byName.get(key(p.agent_name));if(!s||s.category==='excluded'||s.owner!==EMP||!soonBday.includes(b)||wished.has(key(p.agent_name)))return;
      if(S.openActions.some(a=>a.agent_key===s.agent_key&&a.action_type==='personal_touch'))return;
      items.push({g:'personal',agent:s.agent_name,key:s.agent_key,tier:s.tier,reason:'Birthday '+b,objective:'Recognize their birthday with a personal note',detail:'',owner:EMP,due:t,status:'open',birthday:true,need:'contact',since:t});});
    const M=S.data.morning, named=n=>{const s=S.byName&&S.byName.get(key(n));return {key:s?s.agent_key:key(n),tier:s&&s.tier,s};};
    const saved=q=>({at:Math.max(at(q.created_at),at(q.carry_forward_logged_at)),made:at(q.created_at),auto:/reactivation/i.test(q.source||'')});
    if(!(M&&M.exec))(S.data.queue||[]).forEach(q=>{if(q.work_date>t)return;const n=named(q.agent_name);items.push({g:/reactivation/i.test(q.source||'')?'development':'operational',agent:q.agent_name,key:n.key,tier:n.tier,reason:(q.source||'Work queue')+(q.reason?' · '+String(q.reason).split(' | ')[0]:''),objective:q.activity_type||'Scheduled relationship work',owner:EMP,due:q.work_date,status:'open',queue:q,need:'contact',...saved(q)});});
    // Transaction calls: one per agent, side and file. They are never merged with each other or with relationship outreach.
    if(M&&M.tx)M.tx.calls.forEach(c=>{const n=named(c.agent),objective=(c.kind==='ctc'?'CTC call':'New contract call')+' · '+c.role+' agent',reason=[c.property,c.closeDate?'closing '+fmtD(c.closeDate).replace(/, \d{4}$/,''):''].filter(Boolean).join(' · ');
      items.push({g:'transaction',lane:'transaction',slot:'tx|'+(c.id||'')+'|'+n.key+'|'+objective+'|'+reason,agent:c.agent,key:n.key,tier:n.tier,txq:c.property||c.client||c.agent,objective,reason,owner:EMP,due:t,status:'open',legacy:true,need:'engine'});});
    if(M&&M.exec){
      const E=M.exec, reactLive=Array.isArray(M.react), isReact=q=>/reactivation/i.test(String(q.source||'')+' '+String(q.activity_type||''));
      const put=(q,forced)=>{if(/NEWBUILD_TOUCH|LP New Build Client Touch/i.test([q.reason,q.activity_type,q.Category,q.source,q['Next Action']].join(' ')))return;
        const type=String(q.Category||q.activity_type||''),name=q.agent_name||q['Agent / Item']||'',n=named(name),o=q.origin;
        let g=forced||(/4.week|campaign|conversion/i.test(type)?'campaign':/weekly realtor|weekly.*call/i.test(type)?'weekly':/reconnect|reactivation/i.test(type+' '+(q.source||''))?'development':/follow.up|partner touch/i.test(type)?'followup':'operational');
        const extra={need:'contact',since:q.work_date||t},ports=PORTFOLIO.test(type);
        if(q.id)Object.assign(extra,saved(q),/director relationship commitment/i.test(q.source||'')?{need:'explicit'}:{});
        let obj=q['Next Action']||type||'Scheduled relationship work',reason=String(q.reason||'').split(' | ')[0];
        if(g==='campaign'){const w=/Week (\d)/.exec(obj+' '+(q.reason||''));obj=w?'Week '+w[1]+' relationship touch':'4-week campaign touch';extra.need='engine';}
        if(g==='weekly'){obj='Weekly sales topic call';extra.since=RM27Lanes?RM27Lanes.monday(t):t;}
        if(o&&g==='followup'){
          const log=logBy.get(String(o.id));if(log&&(S.data.actions||[]).some(a=>a.outreach_id===log.id))return; // the saved next actions carry this promise
          extra.at=at(o.created_at);if(ASN.classify(o,log)==='attempt'){g='retry';reason='Last try '+fmtD(o.act_date).replace(/, \d{4}$/,'')+' did not connect';}
        }
        if(g==='followup'&&!q.id)obj='Promised follow-up';if(g==='retry')obj='Another outreach attempt';
        // Portfolio prompts come from the same agent's follow-up date, so they ride along and never add a contact of their own.
        if(ports){if(/needs attention|partner touch/i.test(type))return; // the contact already listed is that review
          extra.attach=true;extra.need=/meeting due/i.test(type)?'meeting':'explicit';if(/missing growth/i.test(type))obj='Document the next growth opportunity';}
        items.push({g,agent:name,key:n.key,tier:n.tier,objective:obj,reason,owner:EMP,due:g==='campaign'&&q.next_attempt>(q.work_date||t)?q.next_attempt:q.work_date||t,nextAttempt:g==='campaign'&&!!q.next_attempt,status:'open',legacy:true,queue:q.id?q:null,...extra});};
      const base=E.overdue.concat(E.dueToday,E.review);
      base.filter(q=>!(reactLive&&isReact(q))&&!/4.week|campaign|conversion/i.test(String(q.Category||q.activity_type||''))).forEach(q=>put(q));
      const seen=new Set();base.filter(q=>/4.week|campaign|conversion/i.test(String(q.Category||q.activity_type||''))).concat((E.campaigns||[]).filter(q=>!q.work_date||q.work_date<=t),E.campaignsComing||[]).forEach(q=>{const c=(E.campaigns||[]).find(x=>key(x.agent_name)===key(q.agent_name))||q;if(seen.has(key(q.agent_name)))return;seen.add(key(q.agent_name));put(c,'campaign');});
      E.weekly.forEach(q=>put(q,'weekly'));
      // Reactivation: a real conversation is owed. Paused (nurture) agents are not listed for it alone; it rides along with a contact Amanda already scheduled.
      if(reactLive){const live=new Map(),paused=q=>{const p=S.profBy.get(key(q.agent_name))||{};return p.lp_outreach_status==='nurture'&&!(p.next_rm_followup&&String(p.next_rm_followup).slice(0,10)<=t);};M.react.forEach(x=>live.set(key(x.name),x));
        (S.data.queue||[]).filter(q=>isReact(q)&&(!q.work_date||q.work_date>='2026-12-07'||q.work_date<=t)).forEach(q=>{const x=live.get(key(q.agent_name)),n=named(q.agent_name);if(x&&x.ledger&&x.ledger.status==='reactivated')return;
          items.push({g:'development',react:true,agent:n.s?n.s.agent_name:q.agent_name,key:n.key,tier:n.tier,objective:'Reconnect outreach',reason:x?clean(String(x.next||'')):'',owner:EMP,due:q.work_date||t,status:'open',legacy:true,queue:q,need:'contact',attach:paused(q),far:!through&&q.work_date>t,...saved(q)});});}
    }
  }
  // Channel/A/B partners who are slowing down get a next step before they become a recovery case.
  if(window.RM27Arsenal&&S.data.signals&&S.data.recentActs){
    const busy=new Set(S.openActions.filter(a=>a.kind!=='director_request').map(a=>a.agent_key));
    (S.data.signals||[]).forEach(s=>{if((owner&&s.owner!==owner)||busy.has(s.agent_key)||S.caseBy.get(key(s.agent_name))||!RM27Arsenal.cooling(s,lastMeaningful(s),t))return;
      const a=suggest(s)[0];if(!a)return;
      items.push({g:'cooling',agent:s.agent_name,key:s.agent_key,tier:s.tier,objective:a.name,reason:s.referrals_30+' referral'+(s.referrals_30===1?'':'s')+' in the last 30 days · '+Number(s.prior_monthly_avg||0).toFixed(1)+' a month before that',owner:s.owner||EMP,due:t,status:'open',need:'contact',since:AV.add(t,-14)});});
  }
  // Closest to a tier promotion (or about to lose one): top opportunities from verified closings + pipeline.
  if(S.data.tierPortfolio&&window.RM27Tiers){
    const rows=(S.data.tierPortfolio||[]).filter(r=>!owner||r.owner===owner);
    RM27Tiers.opportunities(rows,pipeMap()).filter(o=>o.type!=='preapproved').slice(0,6).forEach(o=>{const n=oppNext(o);
      items.push({g:'promotion',agent:o.row.agent_name,key:o.row.agent_key,tier:o.tier,objective:n.text,reason:o.label+' · '+o.closes+' funded closing'+(o.closes===1?'':'s')+' in 12 months',owner:o.row.owner||EMP,due:t,status:'open',need:'engine'});});
  }
  const badName=i=>!String(i.agent||'').trim()||/^(none|null|undefined)(\s+(none|null|undefined))?$/i.test(String(i.agent).trim());
  // Nurture agents wait for their nurture date: routine contact due earlier moves to it. Commitments, campaigns and transaction calls keep their own dates.
  return items.filter(i=>!badName(i)).map(i=>{const p=S.profBy.get(key(i.agent))||{},hold=p.lp_outreach_status==='nurture'?String(p.next_rm_followup||'').slice(0,10):'';
    return hold>i.due&&(i.need==='contact'||i.need==='recovery')?(i.g==='weekly'?null:{...i,due:hold,plannedFrom:i.due}):i;}).filter(Boolean);
}
// Agents marked inactive stay with Amanda for nurture and reconnect: any of them with an open next step counts like everyone else.
function nurtured(k){const s=S.byKey.get(k)||S.byName.get(k);return s&&/^inactive relationship/i.test(s.exclusion||'')&&S.openActions.some(a=>a.agent_key===s.agent_key&&a.owner===s.owner)?{...s,exclusion:null}:s;}
function assignmentSet(owner,through){
  const t=todayISO();
  return ASN.consolidate(objectives(owner,through),{today:t,owner,signal:nurtured,evidence:evidenceMap(t)});
}
// One row per agent; transaction calls stay per file.
function worklist(owner,through){return assignmentSet(owner,through).assignments;}
// Everything open for one agent, whatever the date, so one logged conversation can answer all of it.
function assignmentFor(name){const s=S.byName.get(key(name)),k=s?s.agent_key:key(name);return worklist(EMP,AV.add(todayISO(),730)).find(i=>i.key===k&&i.g!=='transaction')||null;}
// Counts kept by their own sections: Tuesday updates and required daily recaps.
const tuesdayDue=()=>(window.RM27Tuesday&&window.RM27Tuesday.dueToday?window.RM27Tuesday.dueToday():0)+(window.RM27Recap&&window.RM27Recap.due?window.RM27Recap.due():0)+(window.RM27Reasons?window.RM27Reasons.due():0)+(prospNeed()?.open?1:0);
function headline(n){if(S.scope!=='team'&&uncovered(todayISO()))return 'Out of office today';return S.scope!=='team'&&availability(todayISO())===0?'Out of office · '+n+' coverage items':n?n+' thing'+(n===1?'':'s')+' need'+(n===1?'s':'')+' you today':'You\'re all caught up';}
window.addEventListener('rm-tuesday-count',()=>{updateBadge();const h=document.getElementById('rm27Headline');if(h&&S.loaded&&S.scope!=='team')h.textContent=headline(Number(h.dataset.n)+tuesdayDue());});
function updateBadge(){const el=document.getElementById('rm27DailyCount');if(!el||!S.loaded)return;const n=plannedToday(todayISO()).filter(i=>dailyDue(i,todayISO(),EMP)).length+tuesdayDue();el.hidden=!n;el.textContent=n;}
// Carry forward (from the old Today board's Manager review): an assigned item that can't be done yet gets a reason and a
// concrete next action saved on the shared work queue. It never completes the item or changes its due date.
const CARRY=new Map();
function carryHtml(i){const q=i.queue;if(!q||!q.id)return '';CARRY.set(String(q.id),q);const r=String(q.carry_forward_reason||'').trim(),n=String(q.carry_forward_next_action||'').trim();
  return '<div class="carry" data-carry-box="'+esc(q.id)+'">'+(r||n?'<p class="carried"><b>Carried forward:</b> '+esc(r||'—')+' · <b>Next:</b> '+esc(n||'—')+'</p>':'')+'</div>';}
function carryEditor(box,q){
  box.innerHTML='<label>Why can\'t this be done yet?<textarea data-cf-reason maxlength="1200" placeholder="The specific blocker">'+esc(q.carry_forward_reason||'')+'</textarea></label>'+
    '<label>What is the next action?<textarea data-cf-next maxlength="1200" placeholder="Concrete follow-up or recovery plan">'+esc(q.carry_forward_next_action||'')+'</textarea></label>'+
    '<label>Bring it back on<input type="date" data-cf-date min="'+Act.addBusinessDays(todayISO(),1)+'" value="'+Act.addBusinessDays(todayISO(),5)+'"></label>'+
    '<div class="row"><button type="button" class="btn sm" data-cf-save>Save and move</button><button type="button" class="lnk" data-cf-cancel>Cancel</button><span data-cf-msg class="muted"></span></div>'+
    '<small class="muted">It leaves today’s list and comes back on that date.</small>';
  box.querySelector('[data-cf-reason]').focus();
  box.querySelector('[data-cf-cancel]').onclick=()=>{box.outerHTML=carryHtml({queue:q});};
  box.querySelector('[data-cf-save]').onclick=async e=>{
    const back=box.querySelector('[data-cf-date]').value,reason=box.querySelector('[data-cf-reason]').value.trim(),next=box.querySelector('[data-cf-next]').value.trim(),msg=box.querySelector('[data-cf-msg]'),btn=e.currentTarget;
    if(!reason||!next){msg.textContent='Please enter both the reason and the next action.';return;}
    if(!back||back<=todayISO()){msg.textContent='Pick a date after today.';return;}
    btn.disabled=true;msg.textContent='Saving…';
    try{const id=String(q.id);
      const changed=await window.sbFetch('rm_work_queue?id=eq.'+encodeURIComponent(id)+'&owner=eq.Amanda&status=eq.open&select=id,carry_forward_reason,carry_forward_next_action,work_date',{method:'PATCH',prefer:'return=representation',body:JSON.stringify({carry_forward_reason:reason,carry_forward_next_action:next,carry_forward_logged_at:new Date().toISOString(),work_date:back})});
      if(!Array.isArray(changed)||!changed.some(x=>String(x.id)===id&&String(x.carry_forward_reason)===reason&&String(x.carry_forward_next_action)===next&&String(x.work_date).slice(0,10)===back))throw Error('Save could not be verified');
      q.carry_forward_reason=reason;q.carry_forward_next_action=next;q.work_date=back;toast_('Moved to '+fmtD(back),'success');await load(true);rerender();
    }catch(err){btn.disabled=false;msg.textContent='Not saved: '+String(err.message||err);}
  };
}
const shortD=d=>esc(fmtD(d).replace(/, \d{4}$/,''));
// What to do next, in one line: the whole assignment is one contact unless only written work is left.
// An agent who sent a lead and hasn't met Amanda yet: what they sent, who worked it, and what to ask (Nyny, Dec 30 2026).
// Loaded after the list itself, so it never holds the page up. A failed read keeps the last good one.
async function loadBriefs(){const was=JSON.stringify(S.data.briefs||null);await fetchSources(['briefs']);if(S.data.briefs&&JSON.stringify(S.data.briefs)!==was)rerender();}
const briefOf=k=>(Array.isArray(S.data.briefs)?S.data.briefs:[]).find(b=>b.agent_key===k)||null;
function briefHtml(i){
  const b=i.owner===EMP&&i.g!=='transaction'?briefOf(i.key):null;if(!b)return '';
  const n=Number(b.leads)||0,who=b.lp||'the loan partner';
  return '<div class="lead27"><div><b>Last lead '+esc(fmtD(b.last_lead).replace(/, \d{4}$/,''))+'</b>'+(n?' · '+n+' lead'+(n===1?'':'s')+' in the past year':'')+(b.lp?' · worked with '+esc(b.lp):'')+(b.buyer?' · buyer '+esc(b.buyer):'')+'</div>'+
    (b.lp?'':'<div>We don’t know which loan partner had this lead yet. Ask the team before you call.</div>')+
    (b.no_contact?'<div class="need">No phone or email yet. Get it from the loan partner, then add it to the profile.</div>':'')+
    '<ol><li>Thank them for the lead.</li><li>“How was your experience working with '+esc(who)+'? How was the communication?”</li><li>Book a New Realtor Meeting.</li></ol></div>';
}
function nextLine(i){
  const all=i.objectives||[i],talk=all.filter(ASN.isContact),first=nm(dn(i.agent)).replace(/^.*, /,'').split(' ')[0]||'them',l=i.last;
  const tried=l&&l.kind==='attempt'&&all.some(o=>o.tried)?' Last try '+shortD(l.date)+' was '+(/text/i.test(l.outcome)?'a text':/voicemail|vm/i.test(l.outcome)?'a voicemail':'not answered')+'.':'';
  const who=esc(first);
  if(talk.length){
    if(all.length>1)return 'Talk with '+who+' once and cover '+(all.length===2?'both':'all '+all.length)+'.'+tried;
    const o=all[0];return (o.need==='recovery'?'Talk with '+who+', then write down the recovery plan.':o.g==='campaign'?'Talk with '+who+' to finish '+esc((/Week \d/.exec(o.objective)||['this week’s touch'])[0])+'.':'Call '+who+'. If there is no answer, leave a message and set the next try.')+tried;
  }
  return esc(clean(i.action&&i.action.detail||i.objective));
}
function objectivesHtml(i){
  const all=i.objectives||[],done=i.done||[],later=i.upcoming||[];if(all.length<2&&!done.length&&!later.length)return '';
  const li=(o,c,t)=>'<li class="'+c+'">'+esc(clean(o.objective))+(t?' <small>'+t+'</small>':'')+'</li>';
  return '<ul class="objs" aria-label="What this contact covers">'+(all.length>1||done.length?all.map(o=>li(o,'',o.plannedFrom?'was '+shortD(o.plannedFrom)+', next try '+shortD(o.due):o.due<todayISO()?'due '+shortD(o.due):'')).join(''):'')+
    done.map(o=>li(o,'ok','done '+shortD(o.doneOn))).join('')+later.map(o=>li(o,'later',shortD(o.due))).join('')+'</ul>';
}
function taskRow(i){
  if(i.event)return '<div class="task g-meeting" data-key="'+esc(i.key)+'">'+avatar(i.agent)+'<div class="tx"><div class="t"><b>'+esc(i.agent)+'</b></div><div class="m"><b>'+esc(i.objective)+'</b><br>'+esc(i.detail||'')+'</div></div><div class="due'+(i.due<todayISO()?' late':'')+'"><b>'+(i.due<todayISO()?'Overdue':shortD(i.due))+'</b><small>'+esc(i.owner)+' · Open</small></div><div class="acts noprint"><button class="btn sm" data-done="'+esc(i.action.id)+'">Done</button></div></div>';
  // Every button acts on this agent: Log opens guided outreach for everything open with them; transaction calls go to the call log.
  const cq=(i.objectives||[i]).map(o=>o.queue).find(q=>q&&q.id),cfBtn=cq&&i.due<=todayISO()&&i.g!=='transaction'?'<button class="lnk" data-carry="'+esc(cq.id)+'" title="Explain why this can\'t be done yet and set the next action">Carry forward</button>':'';
  const single=(i.objectives||[i]).length===1;
  const btn=i.g==='transaction'?'<button class="btn sm" data-txopen="'+esc(i.txq||i.agent)+'">Call</button>':
    i.react&&single&&window.rmReactivation?'<button class="btn sm" data-react="'+esc(i.agent)+'">Log</button><button class="lnk" data-agent="'+esc(i.agent)+'">Profile</button>'+cfBtn:
    i.queue||i.legacy||!single?'<button class="btn sm" data-outreach="'+esc(i.agent)+'">Log</button><button class="lnk" data-agent="'+esc(i.agent)+'">Profile</button>'+cfBtn:
    '<button class="btn sm" data-outreach="'+esc(i.agent)+'"'+(i.action?' data-completes="'+esc(i.action.id)+'"':'')+'>Log</button>'+(i.action?'<button class="lnk" data-done="'+esc(i.action.id)+'" title="Mark done">Done</button>':'');
  const late=i.due<todayISO(),n=(i.objectives||[i]).length;
  const note=i.g==='transaction'||i.g==='weekly'?clean(i.reason):clean(String(i.reason||'').replace(/\s*\[[A-Z_]+:[^\]]*\]/g,'').replace(/^(Emergency|Critical) · /,''));
  const label=labelOf(i), why=i.g==='transaction'||i.g==='weekly'?'':whyHtml(i);
  const main=i.g==='transaction'||i.g==='weekly'?'<div class="m">'+esc(clean(i.objective))+(note?' · '+esc(note):'')+'</div>':
    '<div class="m"><b>'+esc(label)+'</b>'+(note&&note!==label?' · '+esc(note):'')+(n===1&&!i.react&&!(i.done||[]).length&&clean(i.objective)!==label?'<br>'+esc(clean(i.objective)):'')+'</div>'+objectivesHtml(i)+(briefHtml(i)||'<div class="m nx"><b>Next:</b> '+nextLine(i)+'</div>');
  return '<div class="task g-'+i.g+'" data-key="'+esc(i.key)+'">'+avatar(dn(i.agent),i.tier)+'<div class="tx"><div class="t"><a href="#" data-agent="'+esc(i.agent)+'">'+esc(dn(i.agent))+'</a>'+tierPill(i.tier)+(n>1?'<small class="muted"> '+n+' objectives, 1 contact</small>':'')+'</div>'+
    main+(why?'<details class="task-context"><summary>'+(RISKY.includes(i.g)?'What to try':'Outreach details')+'</summary>'+why+'</details>':'')+'</div><div class="due'+(late?' late':'')+'"><b>'+(i.g==='weekly'?'This week':late?'Overdue':shortD(i.due))+'</b>'+(i.originalDue?'<small>Originally '+esc(fmtD(i.originalDue))+' · '+((cfgVal('holidays',[])||[]).includes(i.originalDue)?'holiday':i.early?'done early by choice':i.movedFor==='meeting'?'moved for a meeting day':'PTO')+'</small>':'')+'<small>'+esc(i.owner)+' · '+(i.status==='in_progress'?'In progress':'Open')+'</small></div><div class="acts noprint">'+btn+'</div>'+(cq?carryHtml({queue:cq}):'')+'</div>';
}

// Why now · what value to bring · who else should be involved — from the agent's own signals, the open action and their last conversation.
const VALUE_BY={business_planning:'Offer a 2027 business plan session',growth:'Ask about upcoming listings and buyers; offer buyer education support',personal_touch:'A personal note or social media recognition',break_bread:'Invite to break bread',team_meeting:'Offer a team meeting or training',resources:'Bring marketing resources or market insights (co-marketing needs approval)',introduction:'Make a strategic introduction',resolve_concern:'Listen and resolve the concern',outreach:'Share a market update or a reason to work together this month',case_review:'Ask what has changed in their business and agree a recovery plan',nurture:'Light touch; respect their timing',monitor_referrals:'Watch for their next referral'};
function leadFor(i,s,fb){
  const sev=i.g==='emergency'||i.g==='critical',hi=s&&(s.tier==='Channel'||s.tier==='A');
  const r=fb&&String(fb.reduced_activity_reason||'');
  if(/service|communication/i.test(r))return 'Mack: '+r.toLowerCase()+' reported';
  if(sev&&hi)return 'Daniel: high-value relationship at '+(i.g==='emergency'?'emergency':'critical')+' risk';
  // Recovery severity alone does not require Director intervention.
  if(/another lender/i.test(r||''))return 'Director: working with another lender';
  return '';
}
// Best-fit actions for a partner who is slowing or cold, from the shared 20-action list.
const RISKY=['emergency','critical','cooling'];
function suggest(s){return window.RM27Arsenal?RM27Arsenal.pick(s,(S.data.profiles||[]).find(p=>key(p.agent_name)===key(s.agent_name)),lastMeaningful(s),todayISO()):[];}
function tryHtml(s){const a=suggest(s);return a.length?'<div class="try"><b>What to try</b><ol>'+a.map(x=>'<li><b>'+esc(x.name)+'.</b> '+esc(clean(x.steps))+'</li>').join('')+'</ol></div>':'';}
function whyHtml(i){
  if(i.g==='transaction'||i.g==='weekly')return '';
  const s=i.key&&S.byKey?S.byKey.get(i.key)||S.byName.get(i.key):null,a=i.action||{},fb=S.feedbackBy&&s?S.feedbackBy.get(s.agent_key):null;
  const why=[];
  if(a.detail&&a.action_type==='case_review')why.push(a.detail);
  else if(s&&s.days_since_referral!=null&&s.prior_monthly_avg>0)why.push(s.days_since_referral+' days since last referral (usually '+Number(s.prior_monthly_avg).toFixed(1)+' a month)');
  else if(i.reason&&!['promotion','emergency','critical'].includes(i.g)&&!i.legacy)why.push(clean(i.reason));
  const lm=s?lastMeaningful(s):null;if(lm)why.push('last real conversation '+fmtD(lm).replace(/, \d{4}$/,''));
  const val=a.action_type&&a.action_type!=='case_review'&&a.detail?a.detail:VALUE_BY[a.action_type]||(i.g==='promotion'?'Help them close the next deal: pipeline review or buyer support':i.react?'Give them a reason to send the next referral':'');
  const lead=leadFor(i,s,fb);
  const tryIt=s&&RISKY.includes(i.g)?tryHtml(s):'';
  if(!why.length&&!val&&!lead&&!tryIt&&!(fb&&fb.learned))return '';
  return tryIt+'<div class="why">'+(why.length?'<span><b>Why now:</b> '+esc(why.join(' · '))+'</span>':'')+(val&&!tryIt?'<span><b>Bring:</b> '+esc(clean(val))+'</span>':'')+(fb&&fb.learned?'<span><b>Last heard:</b> '+esc(String(fb.learned).slice(0,120))+'</span>':'')+(lead?'<span class="lead"><b>Involve</b> '+esc(lead)+'</span>':'')+'</div>';
}

// Always-visible status of the core call cadences, so they stay in sight even when all done.
function coreStatus(list){
  const M=S.data.morning,t=todayISO(),verified=!!(M&&M.exec&&M.exec.complete!==false);
  const n=g=>list.filter(i=>i.g===g&&i.due<=t).length; // same rule as Today's sections and the recap
  const calls=k=>txCalls(M,k);
  const part=(id,label,open,ok)=>'<button type="button" data-cadence="'+id+'" class="cs'+(open?' open':!ok?' wait':'')+'">'+esc(label)+' '+(open?'<b>'+open+' open</b>':ok?'✓':'· unavailable')+'</button>';
  return '<div class="corestat">'+part('nc','New contract calls',calls('contract'),!!(M&&M.tx))+part('ctc','CTC calls',calls('ctc'),!!(M&&M.tx))+part('campaign','4-week campaigns',n('campaign'),verified)+part('followup','Follow-ups',n('followup')+n('retry'),verified)+(!prospGoal(t).calls?'':(p=>'<button type="button" data-daily="prospecting" class="cs'+(!p?' wait':p.open?' open':'')+'">Prospecting '+(!p?'· unavailable':p.open?'<b>'+p.calls+' of '+p.goalCalls+'</b>':'✓')+'</button>')(prospNeed()))+'</div>';
}
// Use the same worklist and transaction source as Today's Work.
function recapOutstanding(day){
  if(day!==todayISO()){ // a late recap: prospecting is still on record for that day, the rest of the list is not
    const g=prospGoal(day),past=['No outstanding snapshot was saved for this past date.'];if(!g.calls)return past;if(!S.loaded)return ['Outstanding work is still loading.'];
    return past.concat(S.data.coldWeek&&S.data.prospecting?'Prospecting: '+S.data.coldWeek.filter(a=>String(a.act_date).slice(0,10)===day).length+' of '+g.calls+' calls, '+(prospMin(day)||0)+' of '+g.min+' minutes.':'Prospecting count unavailable.');
  }
  if(!S.loaded)return ['Outstanding work is still loading.'];
  const m=S.data.morning, due=plannedToday(day).filter(i=>dailyDue(i,day,EMP));
  const lines=[], add=(label,count)=>{if(count==null||count>0)lines.push(label+' — '+(count==null?'unavailable':count+' open'));};
  const tue=document.querySelector('#rm27Tuesday summary .n');
  const weekday=new Date(day+'T12:00:00Z').getUTCDay();
  if(weekday>=2&&weekday<=5)add('Tuesday listing-agent updates',tue&&/^\d+$/.test(tue.textContent.trim())?Number(tue.textContent):null);
  for(const [kind,label] of [['contract','New-contract calls'],['ctc','Clear-to-close calls']])
    add(label,txCalls(m,kind));
  const byGroup=new Map();
  for(const item of due){
    if(item.g==='transaction')continue;
    const label=labelOf(item);
    byGroup.set(label,(byGroup.get(label)||0)+1);
  }
  const sum=ASN.totals(due.filter(i=>i.g!=='transaction'));
  for(const [label,count] of byGroup)add(label,count);
  add('“Why did they go quiet?” answers',window.RM27Reasons?window.RM27Reasons.due():0);
  const pn=prospNeed();if(pn&&(pn.open||pn.goalCalls&&lines.length))lines.push('Prospecting: '+pn.calls+' of '+pn.goalCalls+' calls, '+pn.min+' of '+pn.goalMin+' minutes.');
  else if(!pn&&S.scope!=='team')lines.push('Prospecting count unavailable.');
  if(sum.assignments>1)lines.push('Agents to contact — '+sum.assignments+' in total');
  if(S.err.actions||S.err.morning||!m||!m.exec||m.exec.complete===false)lines.push('Some worklist sources are unavailable.');
  return lines.length?lines:['No outstanding items.'];
}
// The one set of numbers for today. The Director Tracker reads this instead of counting on its own.
function workloadToday(){
  if(!S.loaded)return null;const t=todayISO(),M=S.data.morning,T=window.RM27Tuesday,vm=T&&T.rules&&T.rules.state?T.rules.state():null;
  const due=plannedToday(t).filter(i=>dailyDue(i,t,EMP)),people=due.filter(i=>i.g!=='transaction'),sum=ASN.totals(people),calls=k=>txCalls(M,k);
  const slim=i=>({agent:dn(i.agent),name:i.agent,label:labelOf(i),due:i.due,late:i.due<t,objectives:(i.objectives||[i]).map(o=>clean(o.objective)),next:(i.event?esc(i.detail||''):nextLine(i)).replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&'),last:i.last?{kind:i.last.kind,date:i.last.date}:null});
  return {date:t,ready:!S.err.morning&&!S.err.actions&&!S.err.signals&&!!(M&&M.exec&&M.exec.complete!==false&&M.tx)&&!!(T&&T.ready&&T.ready()),total:due.length+tuesdayDue(),tuesday:T&&T.dueToday?T.dueToday():null,contract:calls('contract'),ctc:calls('ctc'),
    reasons:window.RM27Reasons?window.RM27Reasons.due():0,recaps:window.RM27Recap?window.RM27Recap.due():0,prospecting:prospNeed(),assignments:sum.assignments,objectives:sum.objectives,combined:sum.combined,overdue:people.filter(i=>i.due<t).length,
    groups:[...people.reduce((m,i)=>m.set(labelOf(i),(m.get(labelOf(i))||0)+1),new Map())].map(([label,n])=>({label,n})),deferred:plannedToday(t).filter(i=>i.availabilityDeferred&&i.due>t).map(i=>dn(i.agent)),weekly:plannedToday(t).filter(i=>i.g==='weekly').length,list:people.map(slim)};
}
/* ---------- Home ---------- */

// This tracker is Amanda's own accounts only. Nyny's accounts and the team view live in the Director Tracker.
function scopeToggle(){return '';}

/* ---------- drill-down drawer ---------- */
function drill(id){
  const t=todayISO(), ms=S.month||monthStart(t), me=monthEnd(ms), sig=scoped();
  let title='',rows=[],cols=['Agent','Tier','Owner','Detail'];
  const r=(s,detail)=>[s.agent_name,s.tier||'—',s.owner||'—',detail];
  if(id==='active'){title='Active Realtor partners';rows=sig.filter(s=>s.active_partner).map(s=>r(s,s.last_referral?'Last referral '+fmtD(s.last_referral):'Active per Power BI'));}
  else if(id==='leads'||id==='rleads'){const from=id==='leads'?leadWin().from:ms,to=id==='leads'?leadWin().to:me;title='Referred leads '+fmtD(from)+' – '+fmtD(to);const {per}=refsBetween(from,to,s=>S.scope==='team'||(s&&s.owner===EMP));rows=[...per].map(([k,n])=>{const s=S.byKey.get(k)||{agent_name:k};return r(s,n+' referred lead'+(n>1?'s':''));}).sort((a,b)=>parseInt(b[3])-parseInt(a[3]));}
  else if(id==='plans'||id.startsWith('plan:')){const st=id.split(':')[1]||'completed';title='Business planning · '+PLAN[st][0];rows=(S.data.plans||[]).filter(p=>p.status===st&&(S.scope==='team'||S.byKey.get(p.agent_key)?.owner===EMP)).map(p=>{const s=S.byKey.get(p.agent_key)||{agent_name:p.agent_name||p.agent_key};return r(s,(p.completed_on?'Completed '+fmtD(p.completed_on):p.scheduled_for?'Scheduled '+fmtD(p.scheduled_for):p.invited_on?'Invited '+fmtD(p.invited_on):'')+' · '+p.total_meetings+' meeting(s)');});}
  else if(id==='react'||id==='rreact'){const from=id==='react'?monthStart(t):ms,to=id==='react'?t:me;title='Verified reactivations';rows=reactivated(from,to).filter(x=>S.scope==='team'||id==='rreact'||x.s.owner===EMP).map(x=>r(x.s,'Referral '+fmtD(x.date)+' after '+x.gap+' days (previous '+fmtD(x.prev)+')'));}
  else if(id.startsWith('risk:')){const b=id.split(':')[1];title=Risk.CATEGORIES[b].label+(Risk.CATEGORIES[b].range?' · '+Risk.CATEGORIES[b].range:'');rows=(id.endsWith('team')?S.data.signals:sig).filter(s=>s.category===b).sort((a,b2)=>(b2.days_since_referral||0)-(a.days_since_referral||0)).map(s=>r(s,b==='insufficient_history'?s.evidence:Risk.explain(s)));}
  else if(id.startsWith('cases:')){const st=id.slice(6);title='Recovery · '+CASE_STATUS[st];rows=(S.data.cases||[]).filter(c=>c.recovery_status===st).map(c=>{const s=S.byName.get(key(c.agent_name))||{agent_name:c.agent_name};return r(s,(c.severity||'')+' · '+(c.next_action||''));});}
  else if(id.startsWith('meet:')){const ty=id.slice(5);title=ty+' · '+fmtD(ms)+' – '+fmtD(me);rows=(S.data.newRealtor||[]).filter(a=>a.act_type===ty&&a.act_date>=ms&&a.act_date<=me).map(a=>{const s=S.byName.get(key(a.agent_name))||{agent_name:a.agent_name};return r(s,fmtD(a.act_date)+' · '+(a.outcome||''));});}
  else if(id.startsWith('tier:')){const tr=id.slice(5);title='Tier '+tr;rows=(S.data.signals||[]).filter(s=>s.eligible&&s.tier===tr).map(s=>r(s,s.last_referral?'Last referral '+fmtD(s.last_referral):'No verified referral'));}
  else if(id.startsWith('strategy:')){const st=id.slice(9);title='Actions · '+st;rows=(S.data.actions||[]).filter(a=>a.strategy===st&&String(a.created_at).slice(0,10)>=ms&&String(a.created_at).slice(0,10)<=me).map(a=>{const s=S.byKey.get(a.agent_key)||{agent_name:a.agent_name};return r(s,a.title+' · '+a.owner+' · due '+fmtD(a.due_date)+' · '+a.status);});}
  else if(id.startsWith('outreach:')){const m=id.slice(9)==='meaningful';title=(m?'Meaningful conversations':'Attempts without a conversation')+' · '+fmtD(ms)+' – '+fmtD(me);rows=(S.data.outreach||[]).filter(o=>o.meaningful===m&&String(o.created_at).slice(0,10)>=ms&&String(o.created_at).slice(0,10)<=me).map(o=>{const s=S.byKey.get(o.agent_key)||{agent_name:o.agent_name};return r(s,o.outcome_group+' · '+o.outcome);});}
  else if(id.startsWith('reason:')){const re=id.slice(7);title='Documented reason · '+re;rows=(S.data.cases||[]).filter(c=>(c.reduced_activity_reason||'Not yet documented')===re).map(c=>{const s=S.byName.get(key(c.agent_name))||{agent_name:c.agent_name};return r(s,c.strategy||'No strategy yet');});}
  openDrawer(title,'<section><p class="muted">'+rows.length+' record'+(rows.length===1?'':'s')+'</p><div class="tw"><table><thead><tr>'+cols.map(c=>'<th>'+c+'</th>').join('')+'</tr></thead><tbody>'+rows.map(x=>'<tr class="click" data-agent="'+esc(x[0])+'"><td>'+esc(nm(x[0]))+'</td><td>'+esc(x[1])+'</td><td>'+esc(x[2])+'</td><td>'+esc(L.relabel(x[3]))+'</td></tr>').join('')+'</tbody></table></div></section>');
}
function monthEnd(ms){const d=new Date(ms+'T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+1);d.setUTCDate(0);const e=d.toISOString().slice(0,10);return e>todayISO()?todayISO():e;}
function openDrawer(title,body,sub){
  closeDrawer();const v=document.createElement('div');v.className='rm27-veil';v.id='rm27Drawer';
  v.innerHTML='<div class="rm27-drawer rm27" role="dialog" aria-modal="true" aria-label="'+esc(title)+'" style="padding:0;max-width:none"><div class="head"><div><h2>'+esc(title)+'</h2>'+(sub||'')+'</div><button class="x" data-close>Close</button></div><div class="body">'+body+'</div></div>';
  v.addEventListener('click',e=>{if(e.target===v||e.target.closest('[data-close]'))closeDrawer();});
  document.body.appendChild(v);v.querySelector('[data-close]').focus();
  document.addEventListener('keydown',escClose);
  return v;
}
function escClose(e){if(e.key==='Escape')closeDrawer();}
function closeDrawer(){const d=document.getElementById('rm27Drawer');if(d)d.remove();document.removeEventListener('keydown',escClose);}

/* ---------- Agent Directory ---------- */
const DIR_SORTS=[['risk','Quiet the longest'],['name','Agent name (A–Z)'],['name-desc','Agent name (Z–A)'],['last','Last name (A–Z)'],['last-desc','Last name (Z–A)'],['tier','Tier (Channel to C)'],['lp','Loan Partner (A–Z)'],['owner','Relationship owner (A–Z)']];
const DIR_SORT_KEY='rm_relationship_directory_sort_v1';
const validDirSort=v=>DIR_SORTS.some(([key])=>key===v)?v:'risk';
function readDirSort(){try{return validDirSort(localStorage.getItem(DIR_SORT_KEY))}catch(e){return 'risk'}}
const F={sort:readDirSort(),q:'',tier:'',lp:'',owner:'',risk:'',plan:'',active:'current',cat:'',goal:''};
function dirText(a,b,desc=false){
  a=String(a||'').trim();b=String(b||'').trim();
  if(!a||!b)return a?-1:b?1:0;
  return (desc?-1:1)*a.localeCompare(b,'en-US',{sensitivity:'base',numeric:true});
}
const dirName=s=>nm(s.display_name||s.agent_name);
function dirLast(s){const name=dirName(s);return name.includes(',')?name.split(',')[0].trim():name.replace(/\s+(?:Jr\.?|Sr\.?|II|III|IV|V)$/i,'').trim().split(/\s+/).at(-1)||'';}
const dirTier=s=>({channel:0,a:1,b:2,c:3})[String(s.tier||'').trim().toLowerCase()]??4;
const dirOwner=v=>/^(none|unassigned)$/i.test(String(v||'').trim())?'':v;
function compareDir(a,b,mode){
  const byName=dirText(dirName(a),dirName(b))||dirText(a.agent_name,b.agent_name);
  if(mode==='name'||mode==='name-desc')return dirText(dirName(a),dirName(b),mode==='name-desc')||byName;
  if(mode==='last'||mode==='last-desc')return dirText(dirLast(a),dirLast(b),mode==='last-desc')||byName;
  if(mode==='tier')return dirTier(a)-dirTier(b)||byName;
  if(mode==='lp')return dirText(dirOwner(a.lp),dirOwner(b.lp))||byName;
  if(mode==='owner')return dirText(dirOwner(a.owner),dirOwner(b.owner))||byName;
  return (Risk.CATEGORIES[a.category]?.rank??999)-(Risk.CATEGORIES[b.category]?.rank??999)||byName;
}
function dirRows(){
  return (S.data.signals||[]).filter(s=>{
    if(!inScope(s))return false;
    if(F.active==='current'&&s.category==='excluded'&&!/inactive relationship/i.test(s.exclusion||''))return false;
    if(F.active==='active'&&!s.active_partner)return false;if(F.active==='inactive'&&s.active_partner)return false;
    if(F.q&&!key(s.display_name+' '+s.agent_name).includes(key(F.q)))return false;
    if(F.tier&&(s.tier||'None')!==F.tier)return false;if(F.lp&&(s.lp||'None')!==F.lp)return false;if(F.owner&&(s.owner||'None')!==F.owner)return false;
    if(F.risk&&s.category!==F.risk)return false;if(F.plan){const ps=(S.planBy.get(s.agent_key)||{}).status||'not_approached';const grp={invited:'not_approached',deferred:'not_interested'}[ps]||ps;if(grp!==F.plan)return false;}
    if(F.cat&&(s.relationship_type||'realtor')!==F.cat)return false;
    if(F.goal){const g=goalFor(s);if(!g)return false;if(F.goal==='on'?!g.on:F.goal==='behind'?g.on:!g.miss.includes(F.goal))return false;}
    return true;
  }).sort((a,b)=>compareDir(a,b,F.sort));
}
function opt(v,l,sel){return '<option value="'+esc(v)+'"'+(v===sel?' selected':'')+'>'+esc(l)+'</option>';}
function relationshipStatusActions(s){
  if(s.category!=='excluded')return '';
  const reason=s.exclusion||'Reason unavailable';
  const inactive=/^inactive relationship\b/i.test(reason);
  return '<div class="muted sm">'+esc(reason)+'</div>'+(inactive?'<button type="button" class="btn ghost sm" data-reactivate-contact="'+esc(s.agent_name)+'">Reactivate relationship</button>':
    '<button type="button" class="lnk" data-edit-contact="'+esc(s.agent_name)+'">Review contact settings</button>');
}
let dirShown=25;
// Short next steps for the directory; the full task wording stays on the task itself.
const NEXT_SHORT={'Reach out and set a recovery plan':'Call and make a plan','Schedule another purposeful outreach attempt':'Try reaching them again','Arrange business planning':'Set up business planning','Say hello and get to know them':'Say hello','Thank them for the lead and book a New Realtor Meeting':'Thank them, book a meeting','Book the New Realtor Meeting':'Book the meeting','Check in and keep in touch':'Check in'};
function vDirectory(){
  if(!S.data.signals)return '<h2>Agent Directory</h2>'+unavailable('signals');
  const sig=S.data.signals, uniq=f=>[...new Set(sig.map(f))].sort();
  const rows=dirRows();
  return '<section class="hero slim"><div><h2>Agent Directory</h2></div></section><div class="filters noprint">'+
   '<input type="search" placeholder="Search agents" data-f="q" value="'+esc(F.q)+'" aria-label="Search agents">'+
   '<select data-f="risk" aria-label="Lead activity">'+opt('','Any lead activity',F.risk)+Object.keys(Risk.CATEGORIES).map(k=>opt(k,Risk.CATEGORIES[k].label,F.risk)).join('')+'</select>'+
   '<label>Sort by <select data-f="sort" aria-label="Sort agent directory">'+DIR_SORTS.map(([v,l])=>opt(v,l,F.sort)).join('')+'</select></label>'+
   '<details class="more"'+(F.tier||F.lp||F.owner||F.plan||F.cat||F.goal||F.active!=='current'?' open':'')+'><summary>More filters</summary><div class="filters">'+
   '<select data-f="tier" aria-label="Tier">'+opt('','All tiers',F.tier)+uniq(s=>s.tier||'None').map(v=>opt(v,v,F.tier)).join('')+'</select>'+
   '<select data-f="lp" aria-label="Loan Partner">'+opt('','All LPs',F.lp)+uniq(s=>s.lp||'None').map(v=>opt(v,v,F.lp)).join('')+'</select>'+
   '<select data-f="owner" aria-label="Relationship owner">'+opt('','All RMs',F.owner)+uniq(s=>s.owner||'None').map(v=>opt(v,v,F.owner)).join('')+'</select>'+
   '<select data-f="plan" aria-label="Business planning">'+opt('','All planning statuses',F.plan)+PLAN_PICK.map(k=>opt(k,PLAN[k][0],F.plan)).join('')+'</select>'+
   '<select data-f="active" aria-label="Status">'+opt('current','Current roster',F.active)+opt('active','Active partners',F.active)+opt('inactive','Not currently active',F.active)+opt('all','Everything incl. archived',F.active)+'</select>'+
   '<select data-f="goal" aria-label="Tier goals">'+opt('','All goal statuses',F.goal)+opt('on','On track',F.goal)+opt('behind','Behind (any)',F.goal)+Object.keys(MISS_LABEL).map(k=>opt(k,'Behind: '+MISS_LABEL[k],F.goal)).join('')+'</select>'+
   '<select data-f="cat" aria-label="Partner category">'+opt('','All categories',F.cat)+uniq(s=>s.relationship_type||'realtor').map(v=>opt(v,v.replace(/_/g,' '),F.cat)).join('')+'</select></div></details></div>'+
   '<p class="muted dirCount">'+rows.length+' agent'+(rows.length===1?'':'s')+'</p><div class="card tw"><table><thead><tr><th>Agent</th><th>Tier</th><th>Last lead</th><th>Owner</th><th>Next step</th></tr></thead><tbody>'+
   rows.slice(0,dirShown).map(s=>{const n=S.nextBy.get(s.agent_key),nt=n?L.relabel(n.title):'';
     return '<tr class="click" data-agent="'+esc(s.agent_name)+'"><td><span class="who">'+avatar(s.display_name,s.tier)+'<b>'+esc(nm(s.display_name))+'</b></span>'+(s.do_not_contact?' <span class="chip">Do not contact</span>':'')+'</td><td>'+(tierPill(s.tier)||'')+'</td><td><span class="leadSt '+s.category+'">'+esc(Risk.CATEGORIES[s.category].label)+'</span>'+relationshipStatusActions(s)+'</td><td'+(s.owner===EMP?' class="mine"':'')+'>'+esc(s.owner||'Unassigned')+'</td><td'+(nt?'':' class="none"')+'>'+esc(NEXT_SHORT[nt]||nt)+'</td></tr>';}).join('')+
   '</tbody></table></div>'+(rows.length>dirShown?'<button type="button" class="btn ghost dirMore" data-dirmore>Show more ('+(rows.length-dirShown)+' left)</button>':'')+dataQualityCard()+tools('directory');
}

/* ---------- Agent profile ---------- */
async function openProfile(name,openSection){
  if(!S.detail||S.detailLoading)await ensureDetail();
  const s=S.byName.get(key(name))||(S.data.signals||[]).find(x=>x.agent_key===key(name));
  if(!s){toast_('Agent not found in the shared directory','error');return;}
  const v=openDrawer(nm(s.display_name),'<p class="muted" style="padding:14px">Loading profile…</p>','<div class="muted">'+esc([s.tier&&('Tier '+s.tier),s.owner&&('RM '+s.owner),s.lp&&('LP '+s.lp)].filter(Boolean).join(' · '))+'</div>');
  let prof={},hist=[],moves=[];
  const enc=encodeURIComponent(s.agent_name);
  const [p,h,m]=await Promise.allSettled([api('agent_profiles?agent_name=eq.'+enc+'&select=*'),api('amanda_activities?agent_name=ilike.'+encodeURIComponent(s.agent_name)+'&select=id,act_type,act_date,outcome,notes,follow_up_date&order=act_date.desc,id.desc&limit=40'),api('tier_migrations?agent_name=ilike.'+encodeURIComponent(s.agent_name)+'&select=*&order=migration_date.desc.nullslast&limit=10')]);
  if(p.status==='fulfilled')prof=p.value[0]||{};if(h.status==='fulfilled')hist=h.value;if(m.status==='fulfilled')moves=m.value;
  if(!document.body.contains(v))return;
  const plan=S.planBy.get(s.agent_key)||{status:'not_approached'}, cs=S.caseBy.get(key(s.agent_name)), acts=S.openActions.filter(a=>a.agent_key===s.agent_key), outs=(S.data.outreach||[]).filter(o=>o.agent_key===s.agent_key);
  const refs=S.refsBy.get(s.agent_key)||[], months=[];for(let i=5;i>=0;i--){const d=new Date(todayISO()+'T12:00:00Z');d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()-i);const k=d.toISOString().slice(0,7);months.push([k,refs.filter(x=>x.startsWith(k)).length]);}
  const mx=Math.max(1,...months.map(x=>x[1]));
  const sec=(id,title,body)=>'<details data-sec="'+id+'"'+(openSection===id||(!openSection&&(id==='overview'||id==='contact'))?' open':'')+'><summary>'+esc(title)+'</summary>'+body+'</details>';
  const dl=pairs=>'<dl class="kv">'+pairs.filter(x=>x).map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+v+'</dd>').join('')+'</dl>';
  const body='<div class="qa noprint">'+[['logact','Log activity'],['outreach','Log outreach'],['meeting','Schedule meeting'],['planning','Business planning'],['personal','Personal touchpoint'],['commitment','Add commitment'],['concern','Flag concern'],['feedback','Capture feedback']].map(([k,l])=>'<button data-qa="'+k+'" data-name="'+esc(s.agent_name)+'">'+l+'</button>').join('')+'</div>'+
   (s.category==='excluded'?'<section><b>Not being tracked</b>'+relationshipStatusActions(s)+'</section>':'')+
   (s.do_not_contact?'<section><p class="err"><b>Do not contact.</b> '+esc(prof.outreach_suppressed_reason||'Outreach is suppressed for this agent.')+'</p></section>':'')+
   sec('contact','Contact',dl([['Phone',prof.phone?'<a href="tel:'+esc(String(prof.phone).replace(/[^0-9+]/g,''))+'">'+esc(prof.phone)+'</a>':'<span class="muted">Not on file</span>'],['Email',prof.email?'<a href="mailto:'+esc(prof.email)+'">'+esc(prof.email)+'</a>':'<span class="muted">Not on file</span>'],['Brokerage',esc(prof.brokerage||'—')],['Address',prof.address?esc(prof.address):'<span class="muted">Not on file</span>']])+'<p><button class="lnk" data-edit-contact="'+esc(s.agent_name)+'">Edit contact details</button></p>')+
   sec('overview','Relationship overview',dl([['Lead activity','<span class="chip '+s.category+'">'+esc(Risk.CATEGORIES[s.category].label)+'</span> '+esc(s.category==='excluded'?s.exclusion:Risk.explain(s))],['Active partner',s.active_partner?'Yes':'No'],['Last verified referral',s.last_referral?esc(fmtD(s.last_referral))+' ('+s.days_since_referral+' days)':'None verified'],['Last closing (Power BI)',esc(fmtD(s.latest_close))],['Last meaningful conversation',esc(fmtD(prof.last_meaningful_contact_date))],['Relationship owner',esc(s.owner||'Unassigned')],['Assigned LP',esc(s.lp||'—')],['Category',esc((s.relationship_type||'realtor').replace(/_/g,' '))],['Documented reason for slowdown',esc(prof.reduced_activity_reason||'Not documented yet')]]))+
   sec('planning','Business planning',planForm(s,plan))+
   sec('goals','Goals and loan partner',goalSection(s)+lpProfileForm(s))+
   sec('production','Production and trends',dl([['Tier (Power BI)',esc(s.tier||'—')],['Closings past year',esc(prof.closes_past_year??'—')],['Leads past year',esc(prof.total_leads_past_year??'—')]])+
     (moves.length?'<p class="muted">Tier movement: '+moves.map(x=>esc((x.from_tier||'no tier')+' → '+(x.to_tier||'no tier')+' '+fmtD(String(x.migration_date||x.created_at).slice(0,10)))).join(' · ')+'</p>':''))+
   sec('retention','Retention and recovery',caseForm(s,cs))+
   sec('preferences','Personal and business preferences',prefForm(s,prof))+
   sec('history','Relationship history',''+(outs.length?outs.slice(0,8).map(o=>'<p><b>'+esc(fmtD(String(o.created_at).slice(0,10)))+'</b> · '+esc(o.outcome_group+' · '+o.outcome)+(o.meaningful?' <span class="chip green">conversation</span>':' <span class="chip">attempt</span>')+(o.learned?'<br>Learned: '+esc(o.learned):'')+'</p>').join(''):'')+
     (hist.length?'<div class="tw"><table><tbody>'+hist.filter(x=>!/snapshot/i.test(x.act_type)).slice(0,25).map(x=>'<tr><td>'+esc(fmtD(x.act_date))+'</td><td>'+esc(L.relabel(x.act_type))+'</td><td>'+esc(x.outcome||'')+'</td><td class="hide-sm">'+esc(L.relabel(String(x.notes||'').replace(/\[[A-Z_]+:[^\]]*\]/g,'').slice(0,160)))+'</td></tr>').join('')+'</tbody></table></div>':'<p class="muted">No logged activity.</p>')+'<p><button class="btn ghost sm" data-legacy="history">Open full agent history</button></p>')+
   sec('commitments','Outstanding commitments',acts.length?acts.map(a=>'<div class="act"><b>'+esc(L.relabel(a.title))+'</b> <span class="chip">'+esc(a.kind.replace('_',' '))+'</span><div class="muted">'+esc(L.relabel(a.detail))+'</div><div class="muted">Owner '+esc(a.owner)+' · Due '+esc(fmtD(a.due_date))+(a.due_date<todayISO()?' <b class="err">overdue</b>':'')+'</div><div class="row noprint" style="margin-top:6px"><input placeholder="What was done (evidence)" data-ev="'+esc(a.id)+'" style="flex:1;min-width:180px"><button class="btn sm" data-complete="'+esc(a.id)+'">Complete</button><input type="date" data-resched="'+esc(a.id)+'" value="'+esc(a.due_date)+'" aria-label="Reschedule"></div></div>').join(''):'<p class="muted">No open commitments.</p>');
  v.querySelector('.body').innerHTML=body;
}
function planForm(s,p){
  const f=(n,l,t)=>'<label style="display:block;margin:6px 0">'+esc(l)+'<br>'+(t==='area'?'<textarea name="'+n+'">'+esc(p[n]||'')+'</textarea>':'<input name="'+n+'" type="'+(t||'text')+'" value="'+esc(p[n]||'')+'">')+'</label>';
  return '<form data-planform="'+esc(s.agent_name)+'"><p>Status: <span class="chip '+PLAN[p.status][1]+'">'+esc(PLAN[p.status][0])+'</span> · '+esc(p.total_meetings||0)+' meeting(s) this planning year'+(p.source==='Logged Business Planning activity'?' <span class="muted">(from logged activity)</span>':'')+'</p>'+
  '<label>Status<br><select name="status">'+(PLAN_PICK.includes(p.status)?PLAN_PICK:PLAN_PICK.concat(p.status)).map(k=>opt(k,PLAN[k][0],p.status)).join('')+'</select></label>'+
  '<div class="grid4" style="grid-template-columns:repeat(3,minmax(0,1fr))">'+f('invited_on','Invitation date','date')+f('scheduled_for','Scheduled meeting','date')+f('completed_on','Completed meeting','date')+f('leader','Meeting leader')+f('participants','Participants')+f('revisit_on','Revisit date (if deferred)','date')+f('owner','Assigned owner')+f('due_date','Next action due','date')+'</div>'+
  f('next_action','Next action')+f('business_goals','Realtor business goals','area')+f('growth_opportunities','Growth opportunities','area')+f('agreed_commitments','Agreed commitments','area')+
  '<button class="btn" type="submit">Save business planning</button></form>';
}
function caseForm(s,c){
  if(!c)return '<p class="muted">No open recovery case.</p>'+(s.category==='early_warning'||s.category==='needs_attention'?'<p>'+esc(Risk.explain(s))+'</p>':'');
  const manual=['action_needed','outreach_underway','recovery_plan_active','relationship_improving','closed_nurture'];
  return '<form data-caseform="'+esc(c.id)+'"><p><span class="chip '+esc(c.severity||'')+'">'+esc((c.severity||'').replace(/^./,x=>x.toUpperCase()))+'</span> case opened '+esc(fmtD(String(c.opened_at).slice(0,10)))+(c.origin&&/backlog/.test(c.origin)?' <span class="muted">(existing inactivity at go-live)</span>':'')+' · Status <b>'+esc(CASE_STATUS[c.recovery_status])+'</b>'+(c.recovered_referral_date?' · verified referral '+esc(fmtD(c.recovered_referral_date)):'')+'</p>'+
   '<dl class="kv"><dt>Owner</dt><dd>'+esc(c.owner||'—')+'</dd><dt>Initial action due</dt><dd>'+esc(fmtD(c.initial_action_due))+'</dd>'+(c.severity==='emergency'?'<dt>Director approval</dt><dd>'+(c.director_approved_at?'Approved by '+esc(c.director_approved_by)+' '+esc(fmtT(c.director_approved_at)):'<span class="warn">Waiting for Director review</span>')+'</dd><dt>Next internal review</dt><dd>'+esc(fmtD(c.next_review_due))+'</dd>':'')+(c.last_review_note?'<dt>Last review</dt><dd>'+esc(c.last_review_note)+'</dd>':'')+'</dl>'+
   '<label>Recovery objective<br><input name="objective" style="width:100%" value="'+esc(c.objective||'')+'" placeholder="e.g. Restore one referral per month by March"></label>'+
   '<label style="display:block;margin-top:6px">Reason for reduced activity<br><select name="reason"><option value="">Not documented yet</option>'+Act.REASONS.concat(/^Something else: /.test(c.reduced_activity_reason||'')?[c.reduced_activity_reason]:[]).map(r=>opt(r,r,c.reduced_activity_reason||'')).join('')+'</select></label>'+
   '<label style="display:block;margin-top:6px">Recovery strategy<br><textarea name="strategy">'+esc(c.strategy||'')+'</textarea></label>'+
   '<label style="display:block;margin-top:6px">LP involvement<br><input name="lp_involvement" style="width:100%" value="'+esc(c.lp_involvement||'')+'"></label>'+
   '<label style="display:block;margin-top:6px">Status<br><select name="recovery_status">'+(c.recovery_status==='recovered'?opt('recovered','Recovered (verified)','recovered'):'')+manual.map(k=>opt(k,CASE_STATUS[k],c.recovery_status)).join('')+'</select></label>'+
   '<label style="display:block;margin-top:6px">Internal progress review note<br><input name="review_note" style="width:100%" placeholder="What changed since the last review?"></label>'+
   '<button class="btn" type="submit">Save recovery case</button></form>';
}
function prefForm(s,p){
  const f=(n,l)=>'<label style="display:block;margin:6px 0">'+esc(l)+'<br><input name="'+n+'" style="width:100%" value="'+esc(p[n]||'')+'"></label>';
  return '<form data-prefform="'+esc(s.agent_name)+'">'+
   f('birthday','Birthday (MM/DD)')+f('business_anniversary','Business anniversary')+f('communication_preference','Preferred communication (channel, timing)')+f('partner_goals','Business goals')+f('professional_achievements','Professional achievements')+f('family_milestones','Family milestones they chose to share')+f('educational_interests','Educational interests')+f('marketing_interests','Marketing interests')+f('community_involvement','Community involvement')+
   '<button class="btn" type="submit">Save preferences</button></form>';
}

/* ---------- guided outreach ---------- */
// Quiet = no lead or closing in 60 days and nothing in process. A conversation with a quiet agent needs a reason; slower but active agents don't.
function quietDays(s){const last=[s.last_referral,s.latest_close].filter(Boolean).map(d=>String(d).slice(0,10)).sort().pop(),p=pipeMap().get(s.agent_key)||{};if(!s.eligible||!last||Number(p.active_contracts)||Number(p.preapproved))return 0;const n=Math.round((Date.parse(todayISO())-Date.parse(last))/864e5);return n>=60?n:0;}
const REASON_FROM={'Working with another lender':'Working with another lender','Working exclusively with another lender':'Working with another lender','Personal circumstances':'Personal circumstances','Reduced production or part-time':'Reduced production or part-time status','Retired or left industry':'Retirement or career change'};
const needsReason=(s,st)=>!!quietDays(s)&&st.group!=='Unable to connect'&&!/^(Requested no further outreach|Relationship re-established|Already working with another NFM loan officer)$/.test(st.outcome||'');
function openOutreach(name,opts={}){
  const s=S.byName.get(key(name))||(S.data.signals||[]).find(x=>x.agent_key===key(name));
  if(!s){toast_('Agent not found','error');return;}
  if(s.do_not_contact&&!opts.allowDnc){toast_('This agent asked for no further outreach. Only a relationship status change can be logged.','error');}
  const c=S.caseBy.get(key(s.agent_name)), st={group:null,outcome:null,actions:[],client_key:uid(),cover:{}};
  const asg=s.owner===EMP?assignmentFor(s.agent_name):null,owed=asg?asg.objectives.concat(asg.upcoming).filter(o=>o.g!=='promotion'):[];
  const coverKey=o=>o.action?o.action.id:o.g+'|'+o.objective;
  if(opts.completes&&!owed.some(o=>o.action&&o.action.id===opts.completes)){const a=S.openActions.find(x=>x.id===opts.completes);if(a)owed.unshift({g:'other',objective:a.title,action:a,need:'explicit',due:a.due_date});}
  const v=openDrawer('Log outreach · '+nm(s.display_name),'<div class="pad" style="padding:0 14px 20px"></div>','<div class="muted">'+esc([s.tier&&'Tier '+s.tier,Risk.CATEGORIES[s.category].label,s.days_since_referral!=null?s.days_since_referral+' days since last referral':null,c?'Open '+c.severity+' case':null].filter(Boolean).join(' · '))+'</div>');
  const pad=v.querySelector('.pad');
  const draw=()=>{
    const groups=Object.keys(Act.OUTCOMES).filter(g=>!s.do_not_contact||g==='Relationship status changed');
    let h='<p class="q">1. What happened?</p><div class="opts">'+groups.map(g=>'<button type="button" data-g="'+esc(g)+'" aria-pressed="'+(st.group===g)+'">'+esc(g)+'</button>').join('')+'</div>';
    if(st.group){h+='<div class="opts">'+Act.OUTCOMES[st.group].map(o=>'<button type="button" data-o="'+esc(o)+'" aria-pressed="'+(st.outcome===o)+'">'+esc(o)+'</button>').join('')+'</div>';}
    if(st.outcome){
      const meaningful=Act.isMeaningful(st.group,st.outcome);
      h+='<div class="row"><label>Date <input type="date" data-k="act_date" value="'+esc(st.act_date||todayISO())+'" max="'+todayISO()+'"></label>'+
        (st.group==='Connected'||st.group==='Unable to connect'?'<label>Activity type <select data-k="act_type">'+['Agent Talk-to','Reconnect Outreach','New Agent Follow-up','Retention Meeting','Holiday Outreach','Birthday Outreach','Market Update','Realtor Buddy Referral Ask','Agent Appreciation'].map(t=>opt(t,L.relabel(t==='Agent Talk-to'?'Partnership conversation':t),st.act_type||(s.category==='excluded'&&/inactive/i.test(s.exclusion||'')?'Reconnect Outreach':'Agent Talk-to'))).join('')+'</select></label>':'')+
        '<span class="chip '+(meaningful?'green':'')+'">'+(meaningful?'Conversation':'Attempt')+'</span></div>';
      h+='<p class="q">2. What did we learn?</p><textarea data-k="learned" placeholder="What did they share?">'+esc(st.learned||'')+'</textarea>';
      h+='<label>New build? <select data-k="new_build">'+opt('','Did not come up',st.new_build||'')+opt('YES','Yes, new build',st.new_build||'')+opt('NO','No, not a new build',st.new_build||'')+'</select></label>';
      if(st.group!=='Unable to connect'){const must=needsReason(s,st);h+='<label>'+(must?'<b>Why did they go quiet? (required)</b> <span class="muted">No lead or closing in '+quietDays(s)+' days</span>':'Reason for reduced activity')+'<br><select data-k="reason"><option value="">'+(must?'Pick a reason':'Not discussed')+'</option>'+(must&&window.RM27Reasons?window.RM27Reasons.CHOICES.map(c=>opt(c[0],c[1],st.reason||'')):Act.REASONS.concat(window.RM27Reasons?[window.RM27Reasons.OTHER]:[]).map(r=>opt(r,r,st.reason||''))).join('')+'</select></label>'+(st.reason==='Something else'?'<label style="display:block;margin-top:6px">What is the reason?<br><input data-k="reason_other" maxlength="300" style="width:100%" value="'+esc(st.reason_other||'')+'"></label>':'');}
      if(st.outcome==='Business planning completed'){h+='<div class="grid4" style="grid-template-columns:1fr 1fr">'+['participants:Participants','goals:Realtor business goals','growth:Growth opportunities','commitments:Agreed commitments'].map(x=>{const [k,l]=x.split(':');return '<label>'+l+'<br><textarea data-k="'+k+'">'+esc(st[k]||'')+'</textarea></label>';}).join('')+'</div>';}
      if(c&&meaningful){h+='<label style="display:block;margin-top:6px">Recovery strategy for this '+esc(c.severity)+' case<br><textarea data-k="strategy" placeholder="What we will do to restore the partnership">'+esc(st.strategy||c.strategy||'')+'</textarea></label>';}
      if(owed.length){const met=meaningful||st.group==='Relationship status changed';
        h+='<div class="cover"><p class="q">What does this take care of?</p>'+(met?owed.map((o,i)=>{if(!o.action&&!o.queue&&/growth opportunity/i.test(o.objective))return '<label>Next growth opportunity <small class="muted">fills in the missing growth plan; leave blank if it did not come up</small><br><input data-k="growth_opportunity" style="width:100%" maxlength="500" value="'+esc(st.growth_opportunity||'')+'"></label>';const auto=o.need==='contact'||o.need==='engine',on=auto||(st.cover[coverKey(o)]??false);
          return '<label class="row"><input type="checkbox" data-cover="'+i+'"'+(on?' checked':'')+(auto?' disabled':'')+'> <span>'+esc(clean(o.objective))+' <small class="muted">'+(auto?'covered by this conversation':o.need==='recovery'?'needs the recovery strategy below':'tick only if you covered it')+(o.due>todayISO()?' · due '+shortD(o.due):'')+'</small></span></label>';}).join(''):
          '<p class="muted">'+owed.length+' objective'+(owed.length===1?' stays':'s stay')+' open. A voicemail, text or no answer is an attempt; set the next try below.</p>')+'</div>';}
      h+='<p class="q">3. What are we doing next?</p><p class="muted">Recommended for "'+esc(st.outcome)+'". Keep the ones that fit; each becomes a real task.</p>'+
        st.actions.map((a,i)=>'<div class="act'+(a.on?'':' off')+'"><label class="row"><input type="checkbox" data-on="'+i+'"'+(a.on?' checked':'')+'> <b>'+esc(a.strategy||'Custom')+'</b></label><div class="g"><input data-a="'+i+'" data-f="title" value="'+esc(a.title)+'" aria-label="Action"><input data-a="'+i+'" data-f="owner" value="'+esc(a.owner)+'" aria-label="Owner"'+(a.type==='director_review'||a.type==='classification_review'?' readonly':'')+'><input type="date" data-a="'+i+'" data-f="due" value="'+esc(a.due)+'" aria-label="Due date"></div><input data-a="'+i+'" data-f="detail" value="'+esc(a.detail)+'" style="width:100%;margin-top:6px" aria-label="Details"><div class="fx">On save: '+esc(a.effect)+'</div></div>').join('')+
        '<button type="button" class="btn ghost sm" data-addcustom>+ Add a custom action</button>';
      h+='<p class="q">4. When and who owns it?</p><div class="row" style="margin-top:10px"><button class="btn" type="button" data-save>Save outreach</button><span data-msg></span></div>';
    }
    pad.innerHTML=h;
  };
  pad.addEventListener('click',e=>{
    const g=e.target.closest('[data-g]'),o=e.target.closest('[data-o]');
    if(g){st.group=g.dataset.g;st.outcome=null;st.actions=[];draw();}
    else if(o){st.outcome=o.dataset.o;st.reason=REASON_FROM[st.outcome]||'';st.actions=firstTalkNext(s,st.group,st.outcome,Act.recommend({outcome:st.outcome,risk:s.category,employee:EMP,today:todayISO()})).map((a,i)=>({...a,on:i===0}));draw();}
    else if(e.target.closest('[data-addcustom]')){st.actions.push({key:'custom'+st.actions.length,type:'custom',strategy:'',title:'',detail:'',owner:EMP,due:Act.addBusinessDays(todayISO(),3),effect:Act.ACTION_TYPES.custom.effect,on:true});draw();}
    else if(e.target.closest('[data-save]'))save(e.target.closest('[data-save]'));
  });
  pad.addEventListener('input',e=>{const t=e.target;if(t.dataset.k)st[t.dataset.k]=t.value;if(t.dataset.a!=null)st.actions[+t.dataset.a][t.dataset.f]=t.value;if(t.dataset.on!=null){st.actions[+t.dataset.on].on=t.checked;t.closest('.act').classList.toggle('off',!t.checked);}});
  pad.addEventListener('change',e=>{const t=e.target;if(t.dataset.cover!=null){st.cover[coverKey(owed[+t.dataset.cover])]=t.checked;return;}if(t.dataset.k)st[t.dataset.k]=t.value;if(t.dataset.k==='reason'){draw();const n=pad.querySelector('[data-k="reason_other"]')||pad.querySelector('[data-k="reason"]');if(n)n.focus();return;}if(t.dataset.on!=null){st.actions[+t.dataset.on].on=t.checked;t.closest('.act').classList.toggle('off',!t.checked);}if(t.dataset.a!=null)st.actions[+t.dataset.a][t.dataset.f]=t.value;});
  async function save(btn){
    const msg=pad.querySelector('[data-msg]');
    const RQ=window.RM27Reasons,noWhy=RQ&&(needsReason(s,st)||st.reason)?RQ.missing(st.reason,st.reason_other):'';
    const p=Act.payload({...st,reason:RQ?RQ.full(st.reason,st.reason_other):st.reason,agent_name:s.agent_name,employee:EMP,risk:s.category,days:s.days_since_referral,completes_action_id:'',actions:st.actions.filter(a=>a.on)});
    const met=Act.isMeaningful(st.group,st.outcome)||st.group==='Relationship status changed',ticked=met?owed.filter(o=>o.need==='contact'||st.cover[coverKey(o)]):[],plan=ticked.some(o=>o.need==='recovery')&&Act.isMeaningful(st.group,st.outcome);
    p.completes=ticked.filter(o=>o.action).map(o=>o.action.id);p.completes_queue=ticked.filter(o=>o.queue&&o.need==='explicit').map(o=>o.queue.id);p.growth_opportunity=met?String(st.growth_opportunity||'').trim():'';p.new_build=st.new_build||newBuildIn(st.learned);
    const errs=Act.validate(p);if(plan&&!String(p.strategy||c&&c.strategy||'').trim())errs.unshift('Write the recovery strategy, or untick the recovery plan.');if(noWhy)errs.unshift(noWhy);if(errs.length){msg.innerHTML='<span class="err">'+esc(errs[0])+'</span>';return;}
    btn.disabled=true;msg.textContent='Saving…';
    const thin=noteCheck(p);if(thin){btn.disabled=false;msg.innerHTML='<span class="err">'+esc(thin)+'</span>';return;}
    try{const r=await rpc('rm2027_save_outreach',{p});
      if(!r||!r.activity_id)throw new Error('Save was not confirmed');
      msg.innerHTML='<span>Saved · activity #'+esc(r.activity_id)+'</span>';
      toast_('Outreach saved with '+p.actions.length+' next action'+(p.actions.length>1?'s':''),'success');
      closeDrawer();window.dispatchEvent(new CustomEvent('rm-logged',{detail:{agent:s.agent_name}}));await load(true);rerender();
    }catch(err){btn.disabled=false;msg.innerHTML='<span class="err">Not saved: '+esc(err.message)+'. Your entries are still here — try again (it will not duplicate).</span>';}
  }
  draw();
}

// Quick log (tap and talk). Same rules, same save and same completion logic as the guided form above, with fewer fields.
const newBuildIn=t=>window.RM27Parse?window.RM27Parse.newBuild(t)||'':'';
function quickAgents(){
  const due=new Set(plannedToday(todayISO()).filter(i=>dailyDue(i,todayISO(),EMP)).map(i=>i.key));
  return (S.data.signals||[]).filter(s=>!s.do_not_contact&&(s.category!=='excluded'||/^inactive relationship/i.test(s.exclusion||''))).map(s=>({name:s.agent_name,display:nm(s.display_name||s.agent_name),key:s.agent_key,due:due.has(s.agent_key),mine:s.owner===EMP,lp:s.lp,owner:s.owner,tier:s.tier}));
}
function quickInfo(name){
  const s=S.byName.get(key(name));if(!s)return null;const c=S.caseBy.get(key(s.agent_name)),asg=s.owner===EMP?assignmentFor(s.agent_name):null,owed=asg?asg.objectives.concat(asg.upcoming).filter(o=>o.g!=='promotion'):[],p=S.profBy.get(key(s.agent_name))||{};
  return {name:s.agent_name,display:nm(s.display_name||s.agent_name),phone:p.phone||'',quiet:quietDays(s),plan:c&&owed.some(o=>o.need==='recovery')?{severity:c.severity,strategy:c.strategy||''}:null,
    also:owed.filter(o=>o.need==='explicit'&&(o.action||o.queue)).map(o=>({id:o.action?o.action.id:o.queue.id,queue:!o.action,label:clean(o.objective),due:o.due})),reasons:window.RM27Reasons?window.RM27Reasons.CHOICES:Act.REASONS.map(r=>[r,r])};
}
// After the first real conversation with an agent who sent a lead, the next step is the New Realtor Meeting. Booking or logging that meeting finishes it.
function firstTalkNext(s,group,outcome,list){
  if(!s||s.owner!==EMP||group!=='Connected'||outcome==='Already working with another NFM loan officer'||!briefOf(s.agent_key))return list;
  return [{key:'nrm',type:'outreach',strategy:'Strengthen team connection',title:'Book the New Realtor Meeting',detail:'They sent a lead and have talked with us. Get a New Realtor Meeting on the calendar.',owner:EMP,due:Act.addBusinessDays(todayISO(),2),effect:Act.ACTION_TYPES.outreach.effect}].concat(list);
}
const groupOf=o=>Object.keys(Act.OUTCOMES).find(g=>Act.OUTCOMES[g].includes(o));
const quickNext=(name,outcome)=>{const s=S.byName.get(key(name));return firstTalkNext(s,groupOf(outcome),outcome,Act.recommend({outcome,risk:s&&s.category,employee:EMP,today:todayISO()}))[0];};
// The full form writes its next steps as tasks, so its note explains what is going on. Quick log adds only a general task, so the words have to say what happens next.
const noteCheck=(p,quick)=>window.RM27Notes?window.RM27Notes.check({act_type:p.act_type||'Agent Talk-to',outcome:/unable to connect/i.test(p.group||'')?'Unable to connect':p.outcome,notes:p.learned,hasNext:!quick&&(p.actions||[]).length>0,follow_up_date:quick&&(p.actions||[])[0]?p.actions[0].due:''}):null;
async function quickSave(name,o){
  const s=S.byName.get(key(name));if(!s)throw new Error('Agent not found');
  const group=Object.keys(Act.OUTCOMES).find(g=>Act.OUTCOMES[g].includes(o.outcome)),met=Act.isMeaningful(group,o.outcome),info=quickInfo(name),asg=s.owner===EMP?assignmentFor(s.agent_name):null,owed=asg?asg.objectives.concat(asg.upcoming).filter(x=>x.g!=='promotion'):[];
  const act=quickNext(name,o.outcome),plan=met&&!!info.plan&&!!String(o.strategy||'').trim(),pick=new Set(o.also||[]);
  const RQ=window.RM27Reasons;if(met&&info.quiet&&RQ&&RQ.missing(o.reason,o.reasonOther))throw new Error(RQ.missing(o.reason,o.reasonOther));
  const p=Act.payload({client_key:o.key,agent_name:s.agent_name,employee:EMP,group,outcome:o.outcome,learned:o.note,reason:RQ?RQ.full(o.reason,o.reasonOther):o.reason||'',strategy:plan?String(o.strategy).trim():'',act_date:o.date||todayISO(),
    act_type:s.category==='excluded'?'Reconnect Outreach':'Agent Talk-to',risk:s.category,days:s.days_since_referral,actions:[{...act,due:o.follow||act.due}]});
  const ticked=met?owed.filter(x=>x.need==='contact'||x.need==='recovery'&&plan||x.need==='explicit'&&pick.has(x.action?x.action.id:x.queue&&x.queue.id)):[];
  p.completes=ticked.filter(x=>x.action).map(x=>x.action.id);p.completes_queue=ticked.filter(x=>x.queue&&x.need==='explicit').map(x=>x.queue.id);p.new_build=o.newBuild||'';
  const errs=Act.validate(p);if(errs.length)throw new Error(errs[0]);
  const thin=noteCheck(p,true);if(thin)throw new Error(thin);
  const r=await rpc('rm2027_save_outreach',{p});if(!r||!r.activity_id)throw new Error('Save was not confirmed');
  return r;
}
/* ---------- quick actions ---------- */
function quickAction(kind,name){
  const s=S.byName.get(key(name));if(!s)return;
  if(kind==='outreach')return openOutreach(name);
  if(kind==='planning')return openProfile(name,'planning');
  if(kind==='feedback')return openFeedback(name,'conversation');
  const cfg={meeting:{t:'Schedule meeting',k:'meeting',type:'break_bread',title:'Coffee or lunch meeting',strategy:'Strengthen team connection'},personal:{t:'Personal touchpoint',k:'action',type:'personal_touch',title:'Personal touchpoint',strategy:'Strengthen team connection'},commitment:{t:'Add commitment',k:'commitment',type:'resources',title:'',strategy:'Help grow their business'},concern:{t:'Flag concern',k:'resolution',type:'resolve_concern',title:'Resolve the Realtor\'s concern',strategy:'Listen and resolve'}}[kind];
  const v=openDrawer(cfg.t+' · '+nm(s.display_name),'<form class="pad" style="padding:14px" data-quick="'+kind+'">'+
   (kind==='meeting'?'<label>Meeting type<br><select name="title">'+['Coffee or lunch meeting','Team or office meeting','Business planning meeting','LP introduction meeting','Education or event'].map(x=>opt(x,x,'')).join('')+'</select></label>':'<label>Specific action<br><input name="title" style="width:100%" required value="'+esc(cfg.title)+'"></label>')+
   '<label style="display:block;margin-top:8px">Details / purpose<br><textarea name="detail" required></textarea></label>'+
   (kind==='concern'?'<label style="display:block;margin-top:8px">Concern type<br><select name="reason">'+opt('','Choose','')+['Service concerns','Communication concerns','Working with another lender','Lack of engagement'].map(r=>opt(r,r,'')).join('')+'</select></label><label class="row" style="margin-top:8px"><input type="checkbox" name="escalate"> Escalate to the Director</label>':'')+
   '<div class="row" style="margin-top:8px"><label>Owner<br><input name="owner" value="'+EMP+'" required></label><label>Due<br><input type="date" name="due" required value="'+esc(Act.addBusinessDays(todayISO(),kind==='concern'?1:3))+'"></label></div>'+
   '<div class="row" style="margin-top:12px"><button class="btn" type="submit">Save</button><span data-msg></span></div></form>');
  v.querySelector('form').addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.target),btn=e.target.querySelector('button[type=submit]'),msg=e.target.querySelector('[data-msg]');
    const base={client_key:uid(),agent_name:s.agent_name,kind:cfg.k,type:kind==='meeting'&&/business planning/i.test(f.get('title'))?'business_planning':cfg.type,strategy:cfg.strategy,title:f.get('title'),detail:f.get('detail'),owner:f.get('owner'),due:f.get('due'),reason:f.get('reason')||'',by:EMP};
    btn.disabled=true;msg.textContent='Saving…';
    try{const r=await rpc('rm2027_add_action',{p:base});if(!r||!r.id)throw new Error('Save was not confirmed');
      if(kind==='concern'&&f.get('escalate'))await rpc('rm2027_add_action',{p:{...base,client_key:base.client_key+':dir',kind:'director_request',type:'director_review',strategy:'Leadership intervention',title:'Director review of Realtor concern',owner:'Nyny',due:Act.addBusinessDays(todayISO(),1)}});
      if(base.type==='business_planning')await rpc('rm2027_save_business_plan',{p:{agent_name:s.agent_name,status:'scheduled',scheduled_for:base.due,owner:base.owner,by:EMP}});
      toast_('Saved','success');closeDrawer();await load(true);rerender();
    }catch(err){btn.disabled=false;msg.innerHTML='<span class="err">Not saved: '+esc(err.message)+'</span>';}});
}

/* ---------- Retention & Growth ---------- */
function vRetention(){
  const sig=scoped(), cases=(S.data.cases||[]).filter(c=>S.scope==='team'||c.owner===EMP||(S.byName.get(key(c.agent_name))||{}).owner===EMP);
  const plans=(S.data.plans||[]), eligible=(S.data.signals||[]).filter(s=>s.eligible), byStatus=k=>plans.filter(p=>p.status===k&&S.byKey.get(p.agent_key)&&S.byKey.get(p.agent_key).eligible!==false).length;
  const done=byStatus('completed'),inv=byStatus('invited'),sch=byStatus('scheduled'),approached=done+inv+sch+byStatus('not_interested')+byStatus('deferred');
  const totalMeet=plans.reduce((n,p)=>n+Number(p.total_meetings||0),0);
  const caseRows=list=>list.map(c=>{const s=S.byName.get(key(c.agent_name))||{};const nx=S.openActions.find(a=>a.case_id===c.id||a.agent_key===s.agent_key);
    return '<tr class="click" data-agent="'+esc(c.agent_name)+'" data-sec="retention"><td><b>'+esc(nm(s.display_name||c.agent_name))+'</b></td><td>'+esc(s.tier||'—')+'</td><td>'+esc(s.days_since_referral??c.days_at_open??'—')+'</td><td>'+esc(CASE_STATUS[c.recovery_status])+'</td><td class="hide-sm">'+esc(c.reduced_activity_reason||'Not documented')+'</td><td class="hide-sm">'+esc(c.strategy||'—')+'</td><td>'+esc(nx?L.relabel(nx.title):c.next_action||'—')+'</td><td>'+esc(nx?nx.owner:c.owner||'—')+'</td><td>'+esc(fmtD(nx?nx.due_date:c.initial_action_due))+'</td></tr>';}).join('');
  const em=cases.filter(c=>c.severity==='emergency'), cr=cases.filter(c=>c.severity==='critical');
  const head='<thead><tr><th>Agent</th><th>Tier</th><th>Days</th><th>Status</th><th class="hide-sm">Reason</th><th class="hide-sm">Strategy</th><th>Next action</th><th>Owner</th><th>Due</th></tr></thead>';
  const ew=sig.filter(s=>s.category==='early_warning'||s.category==='needs_attention').sort((a,b)=>b.days_since_referral-a.days_since_referral);
  const statusCounts=Object.keys(CASE_STATUS).map(k=>'<button data-drill="cases:'+k+'"><b>'+cases.filter(c=>c.recovery_status===k).length+'</b>'+esc(CASE_STATUS[k])+'</button>').join('');
  const opps=plans.filter(p=>p.growth_opportunities).map(p=>[p.agent_key,p.growth_opportunities]).concat((S.data.outreach||[]).filter(o=>o.outcome==='Growth opportunity identified').map(o=>[o.agent_key,o.learned||'Growth opportunity identified']));
  return '<section class="hero slim"><div><h2>Retention & Growth</h2></div>'+scopeToggle()+'</section>'+
   '<div class="card" style="margin-top:14px"><h3>Recovery progress</h3><div class="prio">'+statusCounts+'</div>'+(S.err.cases?unavailable('cases'):'')+
   '<h3 style="margin-top:10px">No lead in 90+ days <span class="muted" style="font-weight:400">— Director visibility, weekly internal review</span></h3>'+(em.length?'<div class="tw"><table>'+head+'<tbody>'+caseRows(em)+'</tbody></table></div>':'<p class="muted">None.</p>')+
   '<h3 style="margin-top:14px">No lead in 60–89 days</h3>'+(cr.length?'<div class="tw"><table>'+head+'<tbody>'+caseRows(cr)+'</tbody></table></div>':'<p class="muted">None.</p>')+'</div>'+
   '<details class="card"><summary>Early warning and needs attention ('+ew.length+')</summary>'+(ew.length?ew.map(s=>'<p><a href="#" data-agent="'+esc(s.agent_name)+'">'+esc(nm(s.display_name))+'</a> <span class="chip '+s.category+'">'+esc(Risk.CATEGORIES[s.category].label)+'</span><br><span class="muted">'+esc(Risk.explain(s))+'</span></p>').join(''):'<p class="muted">None.</p>')+'</details>'+
   '<div class="card"><h3>2027 business planning</h3><div class="grid5">'+
     [['plan:completed',done,'Agents completed (unique)'],['plan:invited',inv,'Invited / awaiting response'],['plan:scheduled',sch,'Meetings scheduled'],['',eligible.length?Math.round(done/eligible.length*100)+'%':'—','Completion rate (of '+eligible.length+' eligible)'],['',approached?Math.round(done/approached*100)+'%':'—','Conversion (completed ÷ approached)']].map(([d,n,l])=>'<div class="tile"'+(d?' role="button" tabindex="0" data-drill="'+d+'"':'')+'><b>'+n+'</b><span>'+esc(l)+'</span></div>').join('')+
     '</div><p class="muted">'+totalMeet+' total planning meetings (repeat meetings counted here, not in unique completions). Filter the Agent Directory by planning status for the full list.</p><button class="btn ghost sm" data-dirplan>Open planning list in Agent Directory</button></div>'+
   '<details class="card"><summary>Growth opportunities ('+opps.length+')</summary>'+(opps.length?opps.map(([k,t])=>{const s=S.byKey.get(k)||{agent_name:k};return '<p><a href="#" data-agent="'+esc(s.agent_name)+'">'+esc(nm(s.display_name||s.agent_name))+'</a> — '+esc(t)+'</p>';}).join(''):'<p class="muted">None documented yet.</p>')+'</details>'+
   '<details class="card"><summary>Verified reactivations (last 90 days)</summary>'+(()=>{const l=reactivated(new Date(Date.parse(todayISO())-90*864e5).toISOString().slice(0,10),todayISO());return l.length?l.map(x=>'<p><a href="#" data-agent="'+esc(x.s.agent_name)+'">'+esc(nm(x.s.display_name))+'</a> — referral '+esc(fmtD(x.date))+' after '+x.gap+' days</p>').join(''):'<p class="muted">None verified.</p>';})()+'</details>'+
   tools('retention');
}

/* ---------- Daily Work ---------- */
let dailyFilter='';

/* ---------- Reporting ---------- */
function vReporting(){
  const t=todayISO(), ms=S.month||monthStart(t), me=monthEnd(ms), sig=S.data.signals||[];
  const prevMs=(()=>{const d=new Date(ms+'T12:00:00Z');d.setUTCMonth(d.getUTCMonth()-1);return d.toISOString().slice(0,10);})();
  const latest=parseImport((S.data.importLog||[])[0]);
  const tiers=latest?{Channel:latest.Channel,A:latest.A,B:latest.B,C:latest.C}:null, total=tiers?Object.values(tiers).reduce((a,b)=>a+(b||0),0):null;
  const base={total:128,A:20,B:21,C:87};
  const inM=a=>a.act_date>=ms&&a.act_date<=me, acts=(S.data.newRealtor||[]).filter(inM);
  const cnt=ty=>acts.filter(a=>a.act_type===ty).length;
  const outs=(S.data.outreach||[]).filter(o=>String(o.created_at).slice(0,10)>=ms&&String(o.created_at).slice(0,10)<=me);
  const strat={};(S.data.actions||[]).filter(a=>String(a.created_at).slice(0,10)>=ms&&String(a.created_at).slice(0,10)<=me&&a.strategy).forEach(a=>strat[a.strategy]=(strat[a.strategy]||0)+1);
  const cases=S.data.cases||[], reasons={};cases.forEach(c=>{const r=c.reduced_activity_reason||'Not yet documented';reasons[r]=(reasons[r]||0)+1;});
  const react=S.data.referrals?reactivated(ms,me):[];
  const plans=S.data.plans||[];
  const md=m=>String(m.migration_date||m.created_at).slice(0,10), moves=(S.data.tierMoves||[]).filter(m=>md(m)>=ms&&md(m)<=me);
  const num=(v,d)=>v==null?'<span class="err">Unavailable</span>':'<a href="#" data-drill="'+d+'">'+v+'</a>';
  const riskRows=riskTable();
  const months=monthlyTiers();
  return '<section class="hero slim"><div><h2>Leadership report</h2><p class="sub">'+esc(new Date(ms+'T12:00:00Z').toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'}))+(me<monthEnd(ms)||ms===monthStart(t)?' · month to date':'')+'</p></div><div class="row noprint"><label>Month <input type="month" data-month value="'+esc(ms.slice(0,7))+'" max="'+esc(t.slice(0,7))+'"></label><button class="btn ghost sm" data-export>Export CSV</button><button class="btn ghost sm" data-print>Print / PDF</button></div></section>'+
  '<div class="card"><h3 class="q"><span class="qn">1</span>How are our Realtor relationships performing?</h3><dl class="kv">'+
    '<dt>Active Realtor partners (now)</dt><dd>'+num(S.data.signals?sig.filter(s=>s.active_partner).length:null,'active')+'</dd>'+
    '<dt>Contracts and closings</dt><dd>'+(latest?esc(latest.pipe)+' files in pipeline · '+esc(latest.closed)+' closings in the past 12 months <span class="muted">(Power BI, '+esc(fmtD(String((S.data.importLog||[])[0].imported_at).slice(0,10)))+')</span>':'<span class="err">Unavailable</span>')+'</dd>'+
    '<dt>A/B/C distribution</dt><dd>'+(tiers?['Channel','A','B','C'].map(k=>'<a href="#" data-drill="tier:'+k+'">'+k+' '+tiers[k]+'</a>').join(' · ')+' = '+total+' agents in the Power BI report':'<span class="err">Unavailable</span>')+'</dd>'+
    '<dt>vs Nov 19 baseline</dt><dd>'+(tiers?'Baseline 128 agents (20 A · 21 B · 87 C). Now '+total+' ('+(total-128>=0?'+':'')+(total-128)+' net portfolio growth): A '+signed(tiers.A-20)+' · B '+signed(tiers.B-21)+' · C '+signed(tiers.C-87):'—')+'</dd>'+
    '<dt>Tier movement this month</dt><dd>'+(moves.length?moves.map(m=>esc(nm(m.agent_name)+' '+(m.from_tier||'no tier')+' → '+(m.to_tier||'no tier'))).join(' · '):'None recorded')+'</dd>'+
    '<dt>New Realtor relationships</dt><dd>'+num(cnt('New Realtor Meeting'),'meet:New Realtor Meeting')+' new Realtor meetings</dd></dl>'+
    (months.length?'<details><summary>Monthly history (Power BI tier mix)</summary><div class="tw"><table><thead><tr><th>Month</th><th>Channel</th><th>A</th><th>B</th><th>C</th><th>Total</th></tr></thead><tbody>'+months.map(m=>'<tr><td>'+esc(m.month)+'</td><td>'+m.Channel+'</td><td>'+m.A+'</td><td>'+m.B+'</td><td>'+m.C+'</td><td>'+m.total+'</td></tr>').join('')+'</tbody></table></div></details>':'')+'</div>'+
  '<div class="card"><h3 class="q"><span class="qn">2</span>Which Realtors are slowing down or at risk?</h3><p>'+BANDS.map(b=>'<a href="#" data-drill="risk:'+b+':team">'+esc(Risk.CATEGORIES[b].label)+' '+sig.filter(s=>s.category===b).length+'</a>').join(' · ')+'</p>'+
    '<div class="tw"><table><thead><tr><th>Agent</th><th>Tier</th><th>Days since last referral</th><th>Feedback</th><th>Recovery strategy</th><th>Next action</th><th>Owner</th><th>Due date</th></tr></thead><tbody>'+riskRows.map(r=>'<tr class="click" data-agent="'+esc(r.agent)+'" data-sec="retention">'+[nm(r.display),r.tier,r.days,r.feedback,r.strategy,r.next,r.owner,fmtD(r.due)].map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div></div>'+
  '<div class="card"><h3 class="q"><span class="qn">3</span>What are we doing to prevent fallout?</h3><dl class="kv"><dt>Meaningful conversations</dt><dd>'+num(outs.filter(o=>o.meaningful).length,'outreach:meaningful')+' <span class="muted">(attempts without a conversation: '+num(outs.filter(o=>!o.meaningful).length,'outreach:attempt')+')</span></dd>'+
    '<dt>Meetings held</dt><dd>'+['Break Breads','Business Planning','Team Meeting','Strategic Partner Meeting','Retention Meeting'].map(ty=>esc(ty)+' '+num(cnt(ty),'meet:'+ty)).join(' · ')+'</dd>'+
    '<dt>Actions by strategy</dt><dd>'+(Object.keys(strat).length?Object.entries(strat).map(([k,n])=>esc(k)+' '+num(n,'strategy:'+k)).join(' · '):'None recorded this month')+'</dd>'+
    '<dt>Documented reasons</dt><dd>'+(Object.keys(reasons).length?Object.entries(reasons).sort((a,b)=>b[1]-a[1]).map(([k,n])=>esc(k)+' '+num(n,'reason:'+k)).join(' · '):'No open cases')+'</dd></dl>'+
    '</div>'+
  '<div class="card"><h3 class="q"><span class="qn">4</span>Which relationships are we recovering?</h3><p>'+Object.keys(CASE_STATUS).map(k=>esc(CASE_STATUS[k])+' '+num(cases.filter(c=>c.recovery_status===k).length,'cases:'+k)).join(' · ')+'</p>'+
    '<p>Verified reactivations this month: '+num(S.data.referrals?react.length:null,'rreact')+' <span class="muted">(new referral after 90+ days without one; counted when Velocify is uploaded)</span></p></div>'+
  '<div class="card"><h3 class="q"><span class="qn">5</span>How are we developing and growing partnerships?</h3><p>2027 business planning: <a href="#" data-drill="plan:completed">'+plans.filter(p=>p.status==='completed').length+' agents completed</a> · <a href="#" data-drill="plan:scheduled">'+plans.filter(p=>p.status==='scheduled').length+' scheduled</a> · <a href="#" data-drill="plan:invited">'+plans.filter(p=>p.status==='invited').length+' invited</a> · '+plans.reduce((n,p)=>n+Number(p.total_meetings||0),0)+' total meetings</p>'+
    (()=>{const T=targetsMap(),gs=(S.data.signals||[]).filter(x=>x.eligible).map(x=>goalFor(x,T)).filter(Boolean),on=gs.filter(g=>g.on).length,rp=ramp(),wr=rp.filter(x=>x.first),md=median(wr.map(x=>x.days)),fb=(S.data.feedback||[]).filter(f=>f.source==='pulse'&&f.feedback_date>=quarterStart(todayISO())),avg=fb.length?(fb.reduce((a,f)=>a+f.sentiment,0)/fb.length).toFixed(1):null;
      return '<p>Tier goals this quarter: <b>'+on+' of '+gs.length+'</b> agents on track'+(gs.length?' ('+Math.round(on/gs.length*100)+'%)':'')+' · '+['A','B','C'].map(k=>{const l=gs.filter(g=>g.tier===k||(k==='A'&&g.tier==='Channel'));return k+' '+l.filter(g=>g.on).length+'/'+l.length;}).join(' · ')+'</p>'+
        '<p>New partner ramp: '+rp.length+' met in the last 180 days, '+wr.length+' referred'+(md!=null?', median '+md+' days to first referral':'')+'.</p>'+
        '<p>Agent pulse this quarter: '+(avg?avg+' / 5 from '+fb.length+' agents':'none logged yet')+'.</p>';})()+
    '<p>Relationship development this month: '+['Break Breads','Team Meeting','Partner Meeting','Co-hosted Event'].map(ty=>esc(ty)+' '+num(cnt(ty),'meet:'+ty)).join(' · ')+'</p></div>'+
  snapshotsHtml()+(current==='reporting'?tools('reporting'):'');
}
const signed=n=>(n>=0?'+':'')+n;
function parseImport(r){if(!r)return null;const o={};String(r.source_app||'').split(';').forEach(p=>{const [k,v]=p.split('=');if(v!==undefined&&/^\d+$/.test(v))o[k]=+v;});return 'A' in o?o:null;}
function monthlyTiers(){const by=new Map();(S.data.importLog||[]).forEach(r=>{const m=String(r.imported_at).slice(0,7),p=parseImport(r);if(p&&!by.has(m))by.set(m,{month:m,Channel:p.Channel||0,A:p.A,B:p.B,C:p.C,total:(p.Channel||0)+p.A+p.B+p.C});});return [...by.values()].slice(0,12);}
function riskTable(){
  return (S.data.signals||[]).filter(s=>s.category==='critical'||s.category==='emergency'||s.category==='early_warning'||s.category==='needs_attention').sort((a,b)=>b.days_since_referral-a.days_since_referral).map(s=>{
    const c=S.caseBy.get(key(s.agent_name)), nx=S.nextBy.get(s.agent_key), fb=S.feedbackBy.get(s.agent_key);
    return {agent:s.agent_name,display:s.display_name,tier:s.tier||'—',days:s.days_since_referral,feedback:(()=>{const lf=latestFeedback(s.agent_key);return lf?lf.category+(lf.note?': '+lf.note:''):fb?fb.learned:(c&&c.reduced_activity_reason)||'Not yet captured';})(),strategy:c&&c.strategy||'Not yet set',next:nx?L.relabel(nx.title):'—',owner:nx?nx.owner:s.owner||'—',due:nx?nx.due_date:null,category:s.category};});
}
function snapshotsHtml(){const sn=S.data.snapshots||[];return '<details class="card"><summary>Monthly snapshots ('+sn.length+')</summary>'+(sn.length?'<div class="tw"><table><thead><tr><th>Month</th><th>Captured</th><th>Active partners</th><th>Early</th><th>Needs attention</th><th>Critical</th><th>Emergency</th><th>Plans completed</th></tr></thead><tbody>'+sn.map(x=>{const m=x.metrics||{},r=m.risk||{};return '<tr><td>'+esc(String(x.month).slice(0,7))+'</td><td>'+esc(fmtT(x.captured_at))+'</td><td>'+esc(m.active_partners)+'</td><td>'+esc(r.early_warning)+'</td><td>'+esc(r.needs_attention)+'</td><td>'+esc(r.critical)+'</td><td>'+esc(r.emergency)+'</td><td>'+esc(m.business_plans_completed)+'</td></tr>';}).join('')+'</tbody></table></div>':'')+'</details>';}
function exportCsv(){
  const rows=[['Agent','Tier','Days since last referral','Risk','Feedback','Recovery strategy','Next action','Owner','Due date']].concat(riskTable().map(r=>[nm(r.display),r.tier,r.days,Risk.CATEGORIES[r.category].label,r.feedback,r.strategy,r.next,r.owner,r.due||'']));
  const csv=rows.map(r=>r.map(v=>'"'+String(v==null?'':v).replace(/"/g,'""')+'"').join(',')).join('\r\n');
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='RM-leadership-report-'+(S.month||monthStart(todayISO())).slice(0,7)+'.csv';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},500);
}

/* ---------- events ---------- */
/* ---------- Director toolkit: tier goals, tier pipeline, workload, LP coverage, agent voice, ramp, forecast, data quality ---------- */
const FB_CATS=['Rates and pricing','Service and communication','Speed and turn times','Attention and relationship','Working with another lender','Market slowdown','Personal or business change','Positive feedback','Other'];
const NO_LP=v=>!v||/^(unassigned|__removed__|none)$/i.test(String(v).trim());
function cfgVal(k,d){const r=(S.data.config||[]).find(x=>x.key===k);return r?r.value:d;}
function quarterStart(t){const d=new Date(t+'T12:00:00Z');d.setUTCMonth(Math.floor(d.getUTCMonth()/3)*3,1);return d.toISOString().slice(0,10);}
function quarterEnd(qs){const d=new Date(qs+'T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+3,0);return d.toISOString().slice(0,10);}
const dayDiff=(a,b)=>Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/864e5);
function dn(name){const s=S.byName&&S.byName.get(key(name));return nm((s&&s.display_name)||name);}
function lastMeaningful(s){
  const p=S.profBy.get(key(s.agent_name))||{};let best=p.last_meaningful_contact_date||null;
  (S.data.outreach||[]).forEach(o=>{if(o.agent_key===s.agent_key&&o.meaningful){const d=String(o.created_at).slice(0,10);if(!best||d>best)best=d;}});
  (S.data.feedback||[]).forEach(f=>{if(f.agent_key===s.agent_key&&(!best||f.feedback_date>best))best=f.feedback_date;});
  return best;
}
function targetsMap(){return new Map((S.data.targets||[]).map(t=>[t.tier,t]));}
// Goal status for one agent against its tier targets (null when the tier has no target or the agent is not on the roster).
function goalFor(s,T){
  T=T||targetsMap();const tg=T.get(s.tier);if(!tg||!s.eligible)return null;
  const t=todayISO(),qs=quarterStart(t),qe=quarterEnd(qs),frac=Math.min(1,(dayDiff(qs,t)+1)/(dayDiff(qs,qe)+1));
  const last=lastMeaningful(s), since=last?dayDiff(last,t):null;
  const plan=S.planBy.get(s.agent_key), planDone=plan&&plan.status==='completed';
  const pulse=(S.data.feedback||[]).some(f=>f.agent_key===s.agent_key&&f.source==='pulse'&&f.feedback_date>=qs);
  const miss=[];
  if(since==null||since>tg.touch_days)miss.push('touch');
  if(tg.plan_required&&!planDone)miss.push('plan');
  if(tg.pulse_quarterly&&!pulse)miss.push('pulse');
  return {tier:s.tier,touchDays:tg.touch_days,last,since,planRequired:tg.plan_required,planDone,pulseRequired:tg.pulse_quarterly,pulse,miss,on:miss.length===0};
}
const MISS_LABEL={touch:'touch overdue',plan:'no 2027 plan',pulse:'pulse due'};

function goalSection(s){
  const g=goalFor(s);const tg=targetsMap().get(s.tier);
  if(!tg)return '<p class="muted">No targets are set for '+esc(s.tier?'tier '+s.tier:'agents without a tier')+'.</p>';
  if(!g)return '<p class="muted">Not on the current roster, so no goals are tracked.</p>';
  const row=(ok,label,detail)=>'<p>'+(ok?'✓':'•')+' <b>'+esc(label)+'</b> <span class="muted">'+esc(detail)+'</span></p>';
  return row(!g.miss.includes('touch'),'Meaningful touch every '+g.touchDays+' days',g.last?'last on '+fmtD(g.last)+' ('+g.since+' days ago)':'none on record')+
    (g.planRequired?row(g.planDone,'2027 business plan',g.planDone?'completed':'required for tier '+g.tier):'')+
    (g.pulseRequired?row(g.pulse,'Quarterly pulse',g.pulse?'logged this quarter':'not yet this quarter'):'');
}
// Tier pipeline from Power BI closings in the past 12 months against the tier cut-offs in use (A ≥ 4, B ≥ 2 by default).

function owners(){const set=new Set();(S.data.signals||[]).forEach(s=>{if(s.owner&&s.owner!=='Unassigned')set.add(s.owner);});(S.data.cases||[]).forEach(c=>c.owner&&set.add(c.owner));return [...set].sort();}
function workload(){
  const t=todayISO(),we=Act.addBusinessDays(t,4),cap=Number(cfgVal('first_steps_per_day',8));
  return owners().map(o=>{const ag=(S.data.signals||[]).filter(s=>s.owner===o&&s.eligible),acts=S.openActions.filter(a=>a.owner===o);
    return {owner:o,agents:ag.length,A:ag.filter(s=>s.tier==='A'||s.tier==='Channel').length,B:ag.filter(s=>s.tier==='B').length,C:ag.filter(s=>s.tier==='C').length,
      cases:(S.data.cases||[]).filter(c=>c.owner===o).length,today:acts.filter(a=>a.due_date===t).length,week:acts.filter(a=>a.due_date>=t&&a.due_date<=we).length,overdue:acts.filter(a=>a.due_date<t).length,
      last:acts.filter(a=>/^case:.*:(initial|director)$/.test(a.idempotency_key||'')).reduce((m,a)=>a.due_date>m?a.due_date:m,''),cap};});
}
function lpCoverage(){
  const sig=scoped().filter(s=>s.eligible&&s.relationship_type!=='strategic_partner'),t=todayISO(),from=new Date(Date.parse(t)-90*864e5).toISOString().slice(0,10);
  const per=new Map();sig.forEach(s=>{const lp=NO_LP(s.lp)?'Unassigned':s.lp;if(!per.has(lp))per.set(lp,{lp,agents:0,ab:0,active:0,refs:0});const r=per.get(lp);r.agents++;if(['A','B','Channel'].includes(s.tier))r.ab++;if(s.active_partner)r.active++;});
  const gaps=sig.filter(s=>NO_LP(s.lp)&&(s.active_partner||['A','B','Channel'].includes(s.tier))).sort((a,b)=>(['A','Channel'].includes(a.tier)?0:a.tier==='B'?1:2)-(['A','Channel'].includes(b.tier)?0:b.tier==='B'?1:2)||a.display_name.localeCompare(b.display_name));
  return {rows:[...per.values()].sort((a,b)=>(a.lp==='Unassigned')-(b.lp==='Unassigned')||b.agents-a.agents),gaps,roster:cfgVal('lp_roster',[])};
}
function pulseDue(){const T=targetsMap(),qs=quarterStart(todayISO());return scoped().filter(s=>s.eligible&&(T.get(s.tier)||{}).pulse_quarterly&&!(S.data.feedback||[]).some(f=>f.agent_key===s.agent_key&&f.source==='pulse'&&f.feedback_date>=qs)).sort((a,b)=>(a.tier==='B')-(b.tier==='B')||a.display_name.localeCompare(b.display_name));}
function latestFeedback(agentKey){return (S.data.feedback||[]).find(f=>f.agent_key===agentKey)||null;}
// New partners: first New Realtor Meeting in the last 180 days → plan → first referral → active (2+ referrals).
function ramp(){
  const t=todayISO(),from=new Date(Date.parse(t)-180*864e5).toISOString().slice(0,10),first=new Map();
  (S.data.rampMeetings||[]).forEach(a=>{const k=key(a.agent_name);if(!first.has(k)||a.act_date<first.get(k).date)first.set(k,{name:a.agent_name,date:a.act_date});});
  return [...first.values()].filter(x=>x.date>=from).map(x=>{const s=S.byName.get(key(x.name)),k=s?s.agent_key:key(x.name);
    const refs=(S.refsBy.get(k)||[]).filter(d=>d>=x.date),plan=S.planBy.get(k),age=dayDiff(x.date,t);
    if(!refs.length&&s&&s.last_referral&&s.last_referral>=x.date)refs.push(s.last_referral); // Power BI sees new leads between monthly uploads
    const stage=refs.length>=2?'Active (2+ referrals)':refs.length?'First referral':plan&&plan.status==='completed'?'Plan done':'Met';
    return {name:x.name,display:s?s.display_name:x.name,met:x.date,age,refs:refs.length,first:refs[0]||null,days:refs[0]?dayDiff(x.date,refs[0]):null,plan:plan?plan.status:'not_approached',stage,late:!refs.length&&age>90,owner:s&&s.owner};
  }).filter(r=>S.scope==='team'||!r.owner||r.owner===EMP).sort((a,b)=>b.met.localeCompare(a.met));
}
const median=a=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y),m=Math.floor(s.length/2);return s.length%2?s[m]:(s[m-1]+s[m])/2;};
// Forecast: month-end pace from business days, and next month from the last 3 full months (with last year's same month for context).

function addMonths(ms,k){const d=new Date(ms+'T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+k,1);return d.toISOString().slice(0,10);}
function dataQuality(){
  const sig=(S.data.signals||[]).filter(s=>s.eligible),prof=S.data.profiles||[],byPhone=new Map(),byEmail=new Map(),dups=[];
  const norm=v=>String(v||'').replace(/\D/g,'').slice(-10);
  prof.forEach(p=>{if([HIDDEN_PROFILE_MARKER,'__ROSTER_DELETE_V42__'].includes(p.display_name))return;const ph=norm(p.phone),em=String(p.email||'').trim().toLowerCase();if(ph.length===10){if(!byPhone.has(ph))byPhone.set(ph,[]);byPhone.get(ph).push(p);}if(em.includes('@')){if(!byEmail.has(em))byEmail.set(em,[]);byEmail.get(em).push(p);}});
  const seen=new Set();[[byPhone,'phone'],[byEmail,'email']].forEach(([m,why])=>m.forEach((l,v)=>{const names=[...new Set(l.map(p=>p.agent_name))];if(names.length>1){const k=names.sort().join('|');if(!seen.has(k)){seen.add(k);dups.push({names,why,value:v});}}}));
  const rosterKeys=new Set(sig.map(s=>key(s.agent_name)));
  return {dups:dups.filter(d=>d.names.some(n=>rosterKeys.has(key(n)))),
    noTier:sig.filter(s=>s.active_partner&&!s.tier),
    noPhone:sig.filter(s=>{const p=S.profBy.get(key(s.agent_name));return !p||!String(p.phone||'').trim();}),
    noEmail:sig.filter(s=>{const p=S.profBy.get(key(s.agent_name));return !p||!String(p.email||'').trim();}),
    noLp:sig.filter(s=>s.active_partner&&NO_LP(s.lp)&&s.relationship_type!=='strategic_partner'),
    nickname:sig.filter(s=>s.display_name&&key(s.display_name)!==key(s.agent_name))};
}
const nameList=(l,f)=>l.length?'<p>'+l.slice(0,60).map(x=>{const s=f?f(x):x;return '<a href="#" data-agent="'+esc(s.agent_name)+'">'+esc(nm(s.display_name||s.agent_name))+'</a>';}).join(' · ')+(l.length>60?' <span class="muted">+'+(l.length-60)+' more</span>':'')+'</p>':'<p class="muted">None.</p>';

/* --- Cards --- */
function goalsCard(){
  const T=targetsMap();if(!T.size)return '<div class="card"><h3>Tier goals</h3>'+(S.err.targets?unavailable('targets'):'<p class="muted">No tier targets set.</p>')+'</div>';
  const rows=['A','Channel','B','C'].filter(k=>T.has(k)).map(k=>{const l=scoped().filter(s=>s.tier===k&&s.eligible).map(s=>goalFor(s,T)).filter(Boolean),on=l.filter(g=>g.on).length,c=m=>l.filter(g=>g.miss.includes(m)).length,tg=T.get(k);
    return '<tr><td>'+tierPill(k)+'</td><td>touch '+tg.touch_days+'d'+(tg.plan_required?' · plan':'')+(tg.pulse_quarterly?' · pulse':'')+'</td><td><a href="#" data-goalf="'+k+':on">'+on+'</a> of '+l.length+(l.length?' <span class="muted">('+Math.round(on/l.length*100)+'%)</span>':'')+'</td><td>'+['touch','plan','pulse'].map(m=>c(m)?'<a href="#" data-goalf="'+k+':'+m+'">'+esc(MISS_LABEL[m])+' '+c(m)+'</a>':'').filter(Boolean).join(' · ')+'</td></tr>';}).join('');
  return '<div class="card" id="rm27Goals"><h3>Tier goals · this quarter</h3><div class="tw"><table><thead><tr><th>Tier</th><th>Target</th><th>On track</th><th>Behind on</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+''+'</div>';
}

function workloadCard(){
  const w=workload();if(!w.length)return '';
  return '<div class="card"><h3>Workload by relationship manager</h3><div class="tw"><table><thead><tr><th>Owner</th><th>Roster</th><th>A · B · C</th><th>Open cases</th><th>Due today</th><th>Due next 5 days</th><th>Overdue</th><th>First steps scheduled through</th></tr></thead><tbody>'+
    w.map(r=>'<tr><td><b>'+esc(r.owner)+'</b></td><td>'+r.agents+'</td><td>'+r.A+' · '+r.B+' · '+r.C+'</td><td>'+r.cases+'</td><td>'+r.today+'</td><td>'+r.week+'</td><td>'+(r.overdue?'<span class="err">'+r.overdue+'</span>':'0')+'</td><td>'+(r.last?esc(fmtD(r.last)):'—')+'</td></tr>').join('')+
    '</tbody></table></div></div>';
}
function lpCard(){
  const c=lpCoverage(),opts=['<option value="">Choose LP…</option>'].concat(c.roster.map(v=>'<option>'+esc(v)+'</option>')).join('');
  return '<div class="card"><h3>Loan partner coverage</h3><div class="tw"><table><thead><tr><th>Loan partner</th><th>Agents</th><th>A/B</th><th>Active</th></tr></thead><tbody>'+
    c.rows.map(r=>'<tr><td>'+(r.lp==='Unassigned'?'<span class="err">No LP</span>':'<b>'+esc(r.lp)+'</b>')+'</td><td>'+r.agents+'</td><td>'+r.ab+'</td><td>'+r.active+'</td></tr>').join('')+'</tbody></table></div>'+
    '<details'+(c.gaps.length?' open':'')+'><summary>Active or A/B agents with no loan partner ('+c.gaps.length+')</summary>'+(c.gaps.length?c.gaps.slice(0,40).map(s=>'<form class="lprow" data-lpform="'+esc(s.agent_name)+'"><a href="#" data-agent="'+esc(s.agent_name)+'">'+esc(nm(s.display_name))+'</a> '+tierPill(s.tier)+' <select name="lp" required aria-label="Loan partner">'+opts+'</select><button class="btn sm" type="submit">Assign</button></form>').join('')+(c.gaps.length>40?'<p class="muted">+'+(c.gaps.length-40)+' more</p>':''):'<p class="muted">Every active and A/B agent has a loan partner.</p>')+'</details></div>';
}
function voiceCard(){
  const due=pulseDue(),qs=quarterStart(todayISO()),fb=(S.data.feedback||[]).filter(f=>f.feedback_date>=qs&&(S.scope==='team'||((S.byKey.get(f.agent_key)||{}).owner===EMP))),themes={};
  fb.forEach(f=>themes[f.category]=(themes[f.category]||0)+1);const pulses=fb.filter(f=>f.source==='pulse'),avg=pulses.length?(pulses.reduce((a,f)=>a+f.sentiment,0)/pulses.length).toFixed(1):null;
  return '<div class="card"><h3>Agent voice</h3><p>'+(avg?'Pulse average this quarter: <b>'+avg+' / 5</b> from '+pulses.length+' agent'+(pulses.length===1?'':'s')+'. ':'No pulse scores yet this quarter. ')+fb.length+' feedback note'+(fb.length===1?'':'s')+' this quarter.</p>'+
    (Object.keys(themes).length?'<p class="muted">Themes: '+Object.entries(themes).sort((a,b)=>b[1]-a[1]).map(([k,n])=>esc(k)+' '+n).join(' · ')+'</p>':'')+
    '<details><summary>Quarterly pulse due ('+due.length+')</summary>'+(due.length?due.slice(0,50).map(s=>'<p><a href="#" data-agent="'+esc(s.agent_name)+'">'+esc(nm(s.display_name))+'</a> '+tierPill(s.tier)+' <button class="btn ghost sm" data-fb="'+esc(s.agent_name)+'" data-fbsrc="pulse">Log pulse</button></p>').join(''):'<p class="muted">All pulses logged this quarter.</p>')+'</details>'+
    (fb.length?'<details><summary>Latest feedback</summary>'+fb.slice(0,15).map(f=>'<p><a href="#" data-agent="'+esc(f.agent_name)+'">'+esc(dn(f.agent_name))+'</a> · '+esc(fmtD(f.feedback_date))+' · '+esc(f.category)+(f.sentiment?' · '+f.sentiment+'/5':'')+(f.note?'<br><span class="muted">'+esc(f.note)+'</span>':'')+'</p>').join('')+'</details>':'')+'</div>';
}
function rampCard(){
  const r=ramp(),withRef=r.filter(x=>x.first),med=median(withRef.map(x=>x.days)),late=r.filter(x=>x.late);
  return '<div class="card"><h3>New partner ramp · first 90 days</h3><p>'+r.length+' new partners met in the last 180 days · '+withRef.length+' have referred'+(med!=null?' · median <b>'+med+' days</b> from first meeting to first referral':'')+(late.length?' · <span class="err">'+late.length+' past 90 days with no referral</span>':'')+'</p>'+
    (r.length?'<div class="tw"><table><thead><tr><th>Agent</th><th>Met</th><th>Stage</th><th>2027 plan</th><th>First referral</th><th>Referrals</th></tr></thead><tbody>'+r.slice(0,40).map(x=>'<tr class="click" data-agent="'+esc(x.name)+'"><td><b>'+esc(nm(x.display))+'</b></td><td>'+esc(fmtD(x.met))+' <span class="muted">('+x.age+'d)</span></td><td>'+(x.late?'<span class="chip yellow">No referral yet</span>':esc(x.stage))+'</td><td>'+esc((PLAN[x.plan]||['—'])[0])+'</td><td>'+(x.first?esc(fmtD(x.first))+' <span class="muted">('+x.days+'d)</span>':'—')+'</td><td>'+x.refs+'</td></tr>').join('')+'</tbody></table></div>':(S.err.rampMeetings?unavailable('rampMeetings'):'<p class="muted">No new partner meetings in the last 180 days.</p>'))+'</div>';
}
function dataQualityCard(){
  const q=dataQuality();
  const dupHtml=q.dups.length?q.dups.slice(0,30).map(d=>'<p>'+d.names.map(n=>'<button class="btn ghost sm" data-edit-contact="'+esc(n)+'">Edit '+esc(nm(n))+'</button>').join(' and ')+' <span class="muted">share a '+esc(d.why)+'</span></p>').join(''):'<p class="muted">None.</p>';
  const n=q.dups.length+q.noTier.length+q.noLp.length;
  return '<details class="card"><summary>Data quality ('+n+' to review)</summary>'+
    '<h4>Possible duplicates ('+q.dups.length+')</h4>'+dupHtml+
    '<h4>Active partners with no tier ('+q.noTier.length+')</h4>'+nameList(q.noTier)+
    '<h4>Active partners with no loan partner ('+q.noLp.length+')</h4>'+nameList(q.noLp)+
    '<h4>Missing phone ('+q.noPhone.length+') · missing email ('+q.noEmail.length+')</h4>'+nameList(q.noPhone)+
    '<h4>Shown by a preferred name ('+q.nickname.length+')</h4>'+nameList(q.nickname,s=>({agent_name:s.agent_name,display_name:nm(s.display_name)+' ('+nm(s.agent_name)+')'}))+
    '<p><button class="btn ghost sm" data-legacy="contacts">Fix in Contacts</button></p></details>';
}
function feedbackForm(name,src){
  const s=S.byName.get(key(name))||{display_name:name};
  return '<form data-fbform="'+esc(name)+'" data-fbsrc="'+esc(src)+'"><p class="muted">'+(src==='pulse'?'Quarterly pulse: ask how the partnership is going and what one thing we could do better.':'Capture what the agent told you.')+'</p>'+
    '<label>Theme <select name="category" required>'+FB_CATS.map(c=>'<option>'+esc(c)+'</option>').join('')+'</select></label>'+
    '<label>How satisfied are they? '+(src==='pulse'?'(required)':'(optional)')+' <select name="sentiment"'+(src==='pulse'?' required':'')+'><option value="">—</option>'+[5,4,3,2,1].map(v=>'<option value="'+v+'">'+v+(v===5?' · very satisfied':v===1?' · very unhappy':'')+'</option>').join('')+'</select></label>'+
    '<label>In their words <textarea name="note" rows="3"></textarea></label><label>Date <input type="date" name="feedback_date" value="'+todayISO()+'" max="'+todayISO()+'"></label>'+
    '<button class="btn" type="submit">Save '+(src==='pulse'?'pulse':'feedback')+'</button></form>';
}
function lpProfileForm(s){const roster=cfgVal('lp_roster',[]);return '<form class="lprow" data-lpform="'+esc(s.agent_name)+'"><b>Loan partner:</b> '+(NO_LP(s.lp)?'<span class="err">None assigned</span>':esc(s.lp))+' <select name="lp" required aria-label="Loan partner"><option value="">Change to…</option>'+roster.filter(v=>v!==s.lp).map(v=>'<option>'+esc(v)+'</option>').join('')+'</select><button class="btn ghost sm" type="submit">Save</button></form>';}
function openFeedback(name,src){openDrawer((src==='pulse'?'Quarterly pulse · ':'Agent feedback · ')+dn(name),feedbackForm(name,src||'conversation'));}

/* ---------- Four primary sections: Today's Work · Scorecard · Monthly Goals · Relationship Portfolio ---------- */
const TODAY_SECTIONS=[
  {id:'commit',label:'Must Do',groups:['transaction','overdue','campaign','meeting','operational']},
  {id:'outreach',label:'Relationship Outreach',groups:['hello','emergency','critical','cooling','touch','nurture','promotion','planning','development','personal','prospecting','other']},
  {id:'followup',label:'Follow-ups',groups:['followup','retry']}];
function portfolioRows(scope){const rows=S.data.tierPortfolio||[];return (scope||S.goalScope||'team')==='team'?rows:rows.filter(r=>r.owner===(scope||S.goalScope));}
function pipeMap(){const m=new Map();((S.data.pipeline||{}).agents||[]).forEach(a=>m.set(a.agent_key,a));return m;}
function goalsRows(){return S.data.tierGoals&&S.data.tierGoals.length?S.data.tierGoals:null;}
function selMonth(){return S.goalMonth||monthStart(todayISO());}
function nextFor(agentKey){const a=S.openActions.find(x=>x.agent_key===agentKey&&x.kind!=='director_request');return a?{text:L.relabel(a.title),due:a.due_date,owner:a.owner}:null;}
function oppNext(o){const n=nextFor(o.row.agent_key);if(n)return n;const p=o.pipe||{};
  const text=o.type==='promote_contract'?'Support the pending closing with the agent and LP':o.type==='at_risk'?'Plan the next file before closings age out':o.type==='preapproved'?'Help the preapproved buyers get under contract':'Ask for the next referral that completes the move';
  return {text,due:p.next_est_close||Act.addBusinessDays(todayISO(),2),owner:o.row.owner};}
function listDrawer(title,rows,note){openDrawer(title,'<section>'+(note?'<p class="muted">'+esc(note)+'</p>':'')+'<p class="muted">'+rows.length+' record'+(rows.length===1?'':'s')+'</p><div class="tw"><table><thead><tr><th>Realtor</th><th>Tier</th><th>Owner</th><th>Detail</th></tr></thead><tbody>'+rows.map(x=>'<tr class="click" data-agent="'+esc(x.agent)+'"><td>'+esc(nm(x.display||x.agent))+'</td><td>'+esc(x.tier||'—')+'</td><td>'+esc(x.owner||'—')+'</td><td>'+esc(x.detail||'')+'</td></tr>').join('')+'</tbody></table></div></section>');}
function goalDrill(id){
  const rows=portfolioRows(),pm=pipeMap(),[kind,arg]=id.split(':'),scopeNote=S.goalScope==='team'?'CORE Team · every Realtor in the latest Power BI report':(S.goalScope+'’s assigned portfolio');
  const r=x=>({agent:x.agent_name,display:x.display_name,tier:x.tier,owner:x.owner,detail:x.closes+' funded closing'+(x.closes===1?'':'s')+' (12 months)'});
  if(kind==='tier'){const l=arg==='combinedA'?rows.filter(x=>x.tier==='A'||x.tier==='Channel'):rows.filter(x=>x.tier===arg);return listDrawer(arg==='combinedA'?'A and Channel partners':arg+' partners',l.sort((a,b)=>b.closes-a.closes).map(r),scopeNote);}
  if(kind==='proj'){const pj=RM27Tiers.projection(rows,pm).rows.filter(x=>arg==='combinedA'?(x.tier==='A'||x.tier==='Channel'):x.tier===arg);return listDrawer('Projected '+(arg==='combinedA'?'A and Channel':arg)+' at month end',pj.map(x=>({...r(x.row),detail:x.row.closes+' now → '+x.closes+' projected'})),'Projection: verified closings + active contracts expected to fund this month − closings ageing out of the rolling 12 months.');}
  if(kind==='move'){const ms=selMonth(),mv=RM27Tiers.movements(S.data.tierMoves,ms,RM27Tiers.monthEnd(ms)),l=mv[arg]||[];
    const keys=new Set(rows.map(x=>x.agent_key));const inScope=m=>S.goalScope==='team'||keys.has(key(m.agent_name));
    return listDrawer({up:'Promotions',down:'Demotions',removed:'Removed from the report',added:'Added to the report'}[arg],l.filter(inScope).map(m=>({agent:m.agent_name,tier:m.to_tier||'—',owner:(S.byName.get(key(m.agent_name))||{}).owner,detail:(m.from_tier||'no tier')+' → '+(m.to_tier||'no tier')+' · '+fmtD(String(m.migration_date||m.created_at).slice(0,10))})),scopeNote);}
  if(kind==='own'){const om=ownMoves(selMonth())||{in:[],out:[],changed:[]},l=om[arg]||[];return listDrawer({in:'Moved into this portfolio',out:'Moved out of this portfolio',changed:'Ownership changes'}[arg],l.map(({p,c})=>{const s=S.byKey.get(c.agent_key)||{};return {agent:s.agent_name||c.agent_key,display:s.display_name,tier:c.tier,owner:c.owner,detail:p.owner+' → '+c.owner};}),scopeNote);}
  if(kind==='risk'){const l=RM27Tiers.opportunities(rows,pm).filter(o=>o.types.includes('at_risk'));return listDrawer('At risk of dropping a tier',l.map(o=>({...r(o.row),detail:o.label})),scopeNote);}
  if(kind==='mismatch'){const l=(S.data.tierPortfolio||[]).filter(x=>x.level_mismatch);return listDrawer('Power BI level differs from closings',l.map(x=>({...r(x),detail:'Power BI level '+x.powerbi_level+' · closings say '+x.tier})),'Power BI is the source of truth. These need a look at the next upload.');}
}
function prospMin(day){const d=day||todayISO(),rm=S.scope==='team'?null:EMP;const l=(S.data.prospecting||[]).filter(x=>String(x.day).slice(0,10)===d&&(!rm||x.rm===rm));return S.data.prospecting?(l.length?l.reduce((a,x)=>a+x.minutes,0):null):null;}
function businessDays(from,to){let n=0;const hol=new Set(cfgVal('holidays',[]));for(let d=new Date(from+'T12:00:00Z');d.toISOString().slice(0,10)<=to;d.setUTCDate(d.getUTCDate()+1)){const w=d.getUTCDay(),k=d.toISOString().slice(0,10);if(w&&w<6&&!hol.has(k))n++;}return n;}
function ownMoves(ms){
  const pms=RM27Tiers.addMonths(ms,-1),prev=(S.data.monthMembers||[]).filter(m=>String(m.month).slice(0,10)===pms);
  if(!prev.length)return null;
  const curList=ms<monthStart(todayISO())?(S.data.monthMembers||[]).filter(m=>String(m.month).slice(0,10)===ms):(S.data.tierPortfolio||[]);
  if(!curList.length)return null;
  const cur=new Map(curList.map(m=>[m.agent_key,m])),sc=S.goalScope||'team',inL=[],outL=[],chg=[];
  prev.forEach(p=>{const c=cur.get(p.agent_key);if(!c||c.owner===p.owner)return;chg.push({p,c});if(sc!=='team'){if(c.owner===sc)inL.push({p,c});if(p.owner===sc)outL.push({p,c});}});
  return {in:inL,out:outL,changed:chg};
}
function scopeLabel(){return S.goalScope==='team'?'CORE Team':S.goalScope+'’s portfolio';}

/* --- Today's Work --- */
const AV=window.RM27Availability;
function availabilityDates(){return AV.map(cfgVal('amanda_availability',{}),S.data.availability||[]);}
// Prospecting is required every working day from Tuesday, January 5, 2027 (Director rule): both the calls and the minutes, scaled for partial days off.
const PROSP_START='2027-01-05';
function prospGoal(day){const a=day<PROSP_START?0:availability(day)||0;return {calls:Math.ceil(25*a),min:Math.round(60*a)};}
function prospNeed(){
  if(S.scope==='team'||!S.data.coldToday||!S.data.prospecting)return null;
  const g=prospGoal(todayISO()),goalCalls=g.calls,goalMin=g.min,calls=S.data.coldToday.length,min=prospMin()||0;
  return {calls,min,goalCalls,goalMin,open:goalCalls>0&&(calls<goalCalls||min<goalMin)};
}
const prospText=p=>p.calls+' of '+p.goalCalls+' calls · '+p.min+' of '+p.goalMin+' min';
function availability(day){return AV.available(day,availabilityDates(),cfgVal('holidays',[]));}
// First working day after an absence, even when a weekend or company holiday sits in between.
function backFromAbsence(t){const dates=availabilityDates();let d=AV.add(t,-1);for(let n=0;n<10;n++,d=AV.add(d,-1)){if(dates[d]===0)return true;if(AV.available(d,dates,cfgVal('holidays',[]))>0)return false;}return false;}
// Days off when Nyny is out too (her instruction): nobody covers, so dated work waits for Amanda's next working day and isn't late.
const NO_COVER=['2026-12-31','2027-01-04'];
const uncovered=d=>NO_COVER.includes(d)&&availability(d)===0;
function nextWorkday(d){let x=AV.add(d,1);for(let n=0;n<30&&!(availability(x)>0);n++)x=AV.add(x,1);return x;}
// Work dated on a weekend or company holiday belongs to the next open day and isn't late on it.
const closed=d=>AV.valid(d)&&AV.available(d,{},cfgVal('holidays',[]))===0;
function nextOpen(d){let x=AV.add(d,1);for(let n=0;n<30&&(closed(x)||uncovered(x));n++)x=AV.add(x,1);return x;}
const openDates=items=>items.map(i=>i.owner===EMP&&!['transaction','weekly','promotion'].includes(i.g)&&closed(i.due)?{...i,...(i.g==='overdue'&&nextOpen(i.due)>=todayISO()?{g:'followup',reason:'Follow-ups due'}:{}),originalDue:i.originalDue||i.due,due:nextOpen(i.due),availabilityDeferred:true}:i);
// Catch-up plan after time off (Nyny, Dec 30 2026): each agent has a day, kept in the shared settings, so the pileup is spread out.
// Appointments, campaign touches and anything Amanda logged or dated after the plan was made keep their own dates.
function catchUp(items){
  const p=cfgVal('amanda_catchup_plan',null);if(!p||!p.days)return items;
  return items.map(i=>{const d=p.days[i.key],own=i.originalDue||i.due,parts=i.objectives||[i],set=(p.campaigns||[]).includes(i.key); // campaign agents move only when named in the plan
    if(!d||i.owner!==EMP||i.event||(['transaction','weekly','promotion'].includes(i.g)||i.g==='campaign'&&!set)||d<own||d===i.due||i.last&&i.last.date>String(p.made).slice(0,10))return i;
    if(parts.some(o=>o.g==='campaign'&&!set||o.birthday||o.action&&(o.action.due_locked&&o.due<d||o.action.created_by!=='system'&&Date.parse(o.action.created_at)>Date.parse(p.made))))return i;
    return {...i,originalDue:own,due:d,availabilityDeferred:true};});
}
// The new date is fixed: the first working day after the day off. After that day the work can be late like anything else.
const holdUncovered=(items,t)=>items.map(i=>{if(i.owner!==EMP||i.g==='weekly'||i.g==='promotion'||!(uncovered(i.due)||uncovered(t)&&i.due<=t))return i;const due=nextWorkday(uncovered(t)&&i.due<t?t:i.due);return {...i,...(i.g==='overdue'&&due>=t?{g:'followup',reason:'Follow-ups due'}:{}),originalDue:i.originalDue||i.due,due,availabilityDeferred:true};});
const txCalls=(M,k)=>M&&M.tx?(uncovered(todayISO())?0:M.tx.calls.filter(c=>c.kind===k).length):null;
function dailyDue(i,t,owner){
  if(i.due>t||i.g==='weekly'||i.g==='promotion')return false;
  if(owner===EMP&&availability(t)===0)return !AV.flexible(i);
  return true;
}
// What each day already has to hold besides agent calls: prospecting, contract calls, Tuesday updates and the recap.
function dayNeeds(d,left){const t=todayISO(),now=left&&d===t,g=prospGoal(d),p=now?prospNeed():null,M=S.data.morning,T=window.RM27Tuesday,tue=new Date(d+'T12:00:00Z').getUTCDay()===2;
  const f=availabilityDates()[d],off=f>0&&f<1?(S.data.availability||[]).filter(b=>b.work_date===d&&b.block_type==='Partial workday').sort((x,y)=>String(y.updated_at||'').localeCompare(String(x.updated_at||''))).slice(0,1).map(b=>[AV.minutes(b.start_time),AV.minutes(b.end_time)]):[];
  return {off,prosp:p?Math.max(0,p.goalMin-p.min):g.min,contract:now?((txCalls(M,'contract')||0)+(txCalls(M,'ctc')||0))*10:30,tuesday:!tue?0:now&&T&&T.ready&&T.ready()?Math.min(60,T.dueToday()*5):60,recap:now&&window.RM27Recap&&!window.RM27Recap.due()?0:15};}
function roomFor(items,t,dates,plan){
  if(!window.RM27Calendar||!S.data.calendar||S.err.calendar||!S.data.config||S.err.config)return {items,moves:{}};
  const talked=new Set((S.data.recentActs||[]).filter(a=>a.act_date===t&&!/listing agent|buyer agent|holiday|birthday|prospect/i.test(a.act_type||'')).map(a=>key(a.agent_name)));
  const C=window.RM27Calendar,by=C.byDay(plan&&plan.rows||S.data.calendar),meet={},rooms={};Object.keys(by).filter(d=>d>=t).forEach(d=>{meet[d]=by[d].reduce((n,m)=>n+m.minutes,0);rooms[d]=C.room({...dayNeeds(d,d===t),prosp:prospGoal(d).min,recap:15,meetings:by[d]});});
  const memo={},fits=d=>memo[d]??(memo[d]=C.room({...dayNeeds(d),meetings:[]})); // Tuesdays hold an hour for listing-agent updates
  return AV.room(items,{meet,rooms,fits,dates,holidays:cfgVal('holidays',[])||[],saved:plan&&plan.saved||cfgVal('amanda_meeting_moves',{})||{},today:t,done:talked.size});
}
async function saveMoves(p){const v=await rpc('rm2027_save_meeting_moves',{p}),row=(S.data.config||[]).find(c=>c.key==='amanda_meeting_moves');if(row)row.value=v;else S.data.config.push({key:'amanda_meeting_moves',value:v});}
// The first device to see a crowded meeting day saves which calls gave way, so every device shows the same list.
async function keepRoom(){
  if(S.scope==='team'||['signals','actions','morning','config','calendar','availability','recentActs','queue'].some(n=>S.err[n]||!S.data[n]))return 0;
  const t=todayISO(),{items}=planningInputs(t),moves=roomFor(basePlan(items,t),t,availabilityDates()).moves,n=Object.keys(moves).length;if(!n)return 0;
  try{await saveMoves(moves);}catch(e){return 0;}
  return n;
}
function plannedWork(items,t,override){return roomFor(basePlan(items,t,override),t,override||availabilityDates()).items;}
function basePlan(items,t,override){
  const plan=cfgVal('amanda_pto_plan_20261221',{})||{};
  const withOriginal=items.map(i=>{const p=i.action&&i.action.due_date===i.due&&plan[i.action.id];return p&&p.original_due!==i.due?{...i,originalDue:p.original_due}:i;});
  return catchUp(openDates(holdUncovered(AV.schedule(withOriginal,override||availabilityDates(),cfgVal('holidays',[]),cfgVal('first_steps_per_day',8)),t)));
}
// Include future existing actions for capacity planning, but retain the normal Today visibility window.
function planningInputs(t,through){
  const base=worklist(EMP),keys=new Set(base.map(i=>i.key));
  // Reserve future capacity without letting future rows hide today's rows.
  const future=worklist(EMP,through||AV.add(t,366)).filter(i=>!keys.has(i.key));
  return {base,items:base.concat(future)};
}
function plannedToday(t){
  const {base,items}=planningInputs(t);
  const out=plannedWork(items,t);return out.slice(0,base.length).concat(out.slice(base.length).filter(i=>i.early&&i.due<=t)); // plus calls she chose to do early
}
// The seven company holidays, named by month so observed dates keep the right name.
function holidayName(d){const m=+d.slice(5,7),day=+d.slice(8);return m===1&&day<=3||m===12&&day===31?'New Year’s Day':m===1?'Martin Luther King Jr. Day':m===5?'Memorial Day':m===7?'Fourth of July':m===9?'Labor Day':m===11?'Thanksgiving Day':m===12?'Christmas Day':'Company holiday';}
function availabilityDrawer(){
  const t=todayISO(),dates=availabilityDates(),hol=cfgVal('holidays',[])||[],up=Object.entries(dates).filter(([d,f])=>d>=t&&f<1&&!hol.includes(d)).sort(([a],[b])=>a.localeCompare(b));
  const list=up.length?up.map(([d,f])=>'<div class="availability-row"><span><b>'+esc(fmtD(d))+'</b><small>'+ (f===0?'PTO':Math.round(f*8*100)/100+' hours available')+'</small></span><button type="button" class="btn ghost sm" data-av-edit="'+d+'">Edit / cancel</button></div>').join(''):'<p class="muted">No upcoming absences.</p>';
  const v=openDrawer('Manage availability','<section class="availability-section"><h3>Upcoming absences</h3>'+list+'</section><section class="availability-section"><h3>Add or change availability</h3><p class="muted">Enter approved time off only. Weekends and company holidays are excluded automatically.</p><form data-av-form><div class="availability-grid"><label>From<input type="date" name="from" required min="'+t+'" value="'+t+'"></label><label>Through<input type="date" name="to" required min="'+t+'" value="'+t+'"></label><label class="av-full">Availability<select name="mode"><option value="pto">Full day PTO</option><option value="partial">Partial workday</option><option value="working">Working day (cancel absence)</option></select></label><div class="availability-grid av-full" data-av-times hidden><label>Off from (ET)<input type="time" name="start" min="09:00" max="17:00" value="09:00"></label><label>Off until (ET)<input type="time" name="end" min="09:00" max="17:00" value="13:00"></label></div></div><div data-av-preview class="availability-preview" aria-live="polite"></div><div class="row"><button type="submit" class="btn">Save availability</button><span class="muted" data-av-msg role="status"></span></div></form></section><section class="availability-section"><h3>Company holidays</h3><div class="availability-holidays">'+hol.filter(d=>d>=t).map(d=>'<span>'+esc(fmtD(d))+' · '+esc(holidayName(d))+'</span>').join('')+'</div>'+(!hol.length?'<p class="muted">Company holiday calendar unavailable.</p>':'')+'</section>');
  const form=v.querySelector('[data-av-form]'),msg=form.querySelector('[data-av-msg]'),preview=form.querySelector('[data-av-preview]'),save=form.querySelector('[type=submit]');
  function values(){const f=Object.fromEntries(new FormData(form)),mode=f.mode;
    if(f.from<t||f.to<t)throw Error('Choose today or a future date.');
    if(mode==='partial'&&(!(AV.minutes(f.start)>=540&&AV.minutes(f.end)<=1020&&AV.minutes(f.end)>AV.minutes(f.start))||AV.minutes(f.end)-AV.minutes(f.start)>=480))throw Error('Choose a partial absence between 9 AM and 5 PM ET.');
    const days=AV.range(f.from,f.to,hol),fraction=mode==='working'?1:mode==='pto'?0:1-(AV.minutes(f.end)-AV.minutes(f.start))/480;
    return {f,days,fraction};}
  function update(){form.querySelector('[data-av-times]').hidden=form.elements.namedItem("mode").value!=='partial';try{if(S.err.availability||S.err.config||!S.data.availability)throw Error('Shared availability could not load. Refresh before saving.');const {days,fraction}=values(),next={...availabilityDates()};days.forEach(d=>next[d]=fraction);
    const through=AV.add(days[days.length-1],366),{items}=planningInputs(t,through),before=plannedWork(items,t),after=plannedWork(items,t,next),affected=after.filter((a,i)=>a.due!==before[i].due),coverage=after.filter(i=>i.due<=days[days.length-1]&&!AV.flexible(i)&&i.g!=='promotion'&&i.g!=='weekly'&&fraction<1);
    const by={};affected.forEach(i=>by[i.due]=(by[i.due]||0)+1);
    preview.innerHTML='<b>'+days.length+' working day'+(days.length!==1?'s':'')+'</b> · '+Math.round(60*fraction)+' prospecting min / '+Math.ceil(25*fraction)+' attempts per day.<p>'+affected.length+' flexible items rescheduled in the current workload. '+coverage.length+' currently outstanding time-sensitive items due by the end of this absence may require coverage.</p>'+Object.keys(by).sort().slice(0,8).map(d=>'<span class="chip">'+esc(fmtD(d))+' · '+by[d]+'</span> ').join('')+'<p class="muted sm">Original due dates and ownership stay unchanged. New reports may add coverage needs.</p>';save.disabled=false;}catch(err){preview.textContent=err.message;save.disabled=true;}}
  form.addEventListener('input',e=>{if(e.target.name==='from'&&form.elements.namedItem("to").value<form.elements.namedItem("from").value)form.elements.namedItem("to").value=form.elements.namedItem("from").value;update();});
  v.querySelectorAll('[data-av-edit]').forEach(b=>b.addEventListener('click',()=>{form.elements.namedItem("from").value=form.elements.namedItem("to").value=b.dataset.avEdit;const d=dates[b.dataset.avEdit];form.elements.namedItem("mode").value=d===0?'pto':'partial';const old=(S.data.availability||[]).filter(x=>x.work_date===b.dataset.avEdit&&x.block_type==='Partial workday').sort((a,b)=>String(b.updated_at).localeCompare(String(a.updated_at)))[0];if(old){form.elements.namedItem("start").value=old.start_time.slice(0,5);form.elements.namedItem("end").value=old.end_time.slice(0,5);}update();form.scrollIntoView({block:'nearest'});}));
  form.addEventListener('submit',async e=>{e.preventDefault();e.stopPropagation();if(save.disabled)return;save.disabled=true;msg.textContent='Saving…';try{const {f,days}=values(),fresh=await SOURCES.availability(),now=new Date().toISOString();
      const rows=days.map(d=>AV.row(d,f.mode,f.start,f.end,fresh.find(b=>b.id===AV.blockId(d)),now));
      const saved=await api('rm_day_blocks?on_conflict=id&select=id,work_date,block_type',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=representation'},body:rows});
      if(!Array.isArray(saved)||saved.length!==rows.length||rows.some(r=>!saved.some(x=>x.id===r.id&&x.block_type===r.block_type)))throw Error('Save was not confirmed.');
      S.data.availability=await SOURCES.availability();if(rows.some(r=>!S.data.availability.some(x=>x.id===r.id&&x.block_type===r.block_type)))throw Error('Saved, but refresh could not verify the records.');S.err.availability=null;rerender();availabilityDrawer();toast_('Availability saved','success');
    }catch(err){msg.textContent='Not verified: '+err.message;save.disabled=false;}});
  update();
}
/* --- Move C agents to B: this week's five, everyone one closing away, leads that are not closing, and handoffs to Nyny --- */
function lastTalks(){const m=new Map();(S.data.recentActs||[]).forEach(a=>{if(!RM27Lanes.talked(a))return;const k=key(a.agent_name);if(!m.has(k)||a.act_date>m.get(k))m.set(k,a.act_date);});
  (S.data.signals||[]).forEach(s=>{const d=lastMeaningful(s);if(d&&(!m.has(s.agent_key)||d>m.get(s.agent_key)))m.set(s.agent_key,String(d).slice(0,10));});return m;}
function growthPlan(){
  if(!window.RM27Lanes||!S.data.tierPortfolio)return null;
  const t=todayISO(),rows=S.data.tierPortfolio,skip=new Set();S.profBy.forEach((p,k)=>{if(p.lp_outreach_status==='nurture')skip.add(k);});
  const g=RM27Lanes.growth(rows,skip),talks=lastTalks(),byKey=new Map(rows.map(r=>[r.agent_key,r])),saved=((S.data.growthWeek||[])[0]||{}).agent_names;
  const picks=saved&&saved.length?saved.map(n=>byKey.get(key(n))).filter(r=>r&&r.owner===EMP&&Number(r.closes||0)<2):RM27Lanes.picks(g,k=>talks.get(k),t);
  return {g,talks,picks,saved:!!(saved&&saved.length),monday:RM27Lanes.monday(t),handoffs:S.data.ownerKeeps?RM27Lanes.handoffs(rows,S.data.ownerKeeps,t):[]};
}
// The first device to open the tracker each week saves the five, so they stay put all week. An existing list is never replaced.
async function saveGrowthWeek(){
  const p=S.data.growthWeek&&S.data.recentActs&&growthPlan();if(!p||p.saved||!p.picks.length)return;
  try{await api('rm_weekly_growth?on_conflict=owner,week_start',{method:'POST',headers:{Prefer:'resolution=ignore-duplicates,return=minimal'},body:{owner:EMP,week_start:p.monday,agent_names:p.picks.map(r=>r.agent_name)}});S.data.growthWeek=await SOURCES.growthWeek();}catch(e){}
}
function growthCard(){
  const p=growthPlan();if(!p||S.scope==='team')return '';
  const t=todayISO(),row=(r,wk)=>{const last=p.talks.get(r.agent_key),done=wk&&last&&last>=p.monday,contracts=(pipeMap().get(r.agent_key)||{}).active_contracts;
    return '<div class="task"><div class="tx"><div class="t"><a href="#" data-agent="'+esc(r.agent_name)+'">'+esc(nm(r.display_name||r.agent_name))+'</a></div><div class="m">'+(RM27Lanes.group(r)==='near'?'<b>1 closing from B</b>':esc((r.total_leads_past_year||0)+' leads, '+(r.closes||0)+' closings'))+(contracts?' · '+contracts+' under contract':'')+' · '+(done?'<span class="r27ok">Talked '+esc(fmtD(last).replace(/, \d{4}$/,''))+'</span>':last?'last talked '+esc(fmtD(last).replace(/, \d{4}$/,'')):'no conversation on record')+(wk&&!done?'<br>'+esc(RM27Lanes.ask(r)):'')+'</div></div><div class="acts noprint"><button class="btn'+(done?' ghost':'')+' sm" data-outreach="'+esc(r.agent_name)+'">Log</button></div></div>';};
  const talked=p.picks.filter(r=>(p.talks.get(r.agent_key)||'')>=p.monday).length,more=(title,l)=>l.length?'<details class="grp"><summary>'+title+' <span class="n">'+l.length+'</span></summary>'+l.map(r=>row(r)).join('')+'</details>':'';
  return '<div class="card" id="rm27CtoB"><div class="cardhead"><h3>Move C agents to B</h3><span class="muted">'+(p.picks.length?talked+' of '+p.picks.length+' talked with this week':'2 closings in 12 months makes a B')+'</span></div>'+
    p.handoffs.map(r=>'<p class="notice"><b>'+esc(nm(r.display_name||r.agent_name))+' reached '+r.closes+' closings.</b> Nice work. Nyny takes over at B, so introduce them to her this week.</p>').join('')+
    (p.picks.length?'<h4>This week’s '+p.picks.length+'</h4>'+p.picks.map(r=>row(r,true)).join(''):'<p class="muted">No C agents to focus on this week.</p>')+more('Everyone one closing from B',p.g.near)+more('Sending leads that aren’t closing',p.g.stuck)+
    (S.err.growthWeek||S.err.ownerKeeps?'<p class="warn">Part of this list could not load. <button class="lnk" data-act="reload">Retry</button></p>':'')+'</div>';
}
function vToday(){
  const t=todayISO(),raw=worklist(S.scope==='team'?null:EMP),all=S.scope==='team'?raw:plannedToday(t),wl=all.filter(i=>dailyDue(i,t,S.scope==='team'?null:EMP)),upcoming=all.filter(i=>i.g!=='weekly'&&i.g!=='promotion'&&!dailyDue(i,t,S.scope==='team'?null:EMP)),weekly=all.filter(i=>i.g==='weekly'),cb=growthPlan(),cbKeys=new Set(cb&&S.scope!=='team'?cb.g.near.concat(cb.g.stuck,cb.picks).map(r=>r.agent_key):[]),opportunities=all.filter(i=>i.g==='promotion'&&!cbKeys.has(i.key));
  const dueNow=wl.length,sum=ASN.totals(wl.filter(i=>i.g!=='transaction'&&!i.event)), cold=S.data.coldToday?S.data.coldToday.length:null,live=S.data.dailyActivities&&typeof window.rmDailyOutcomeRows==='function'&&typeof window.rmActivitySignals==='function'?window.rmDailyOutcomeRows(S.data.dailyActivities,'live').length:null;
  const sec=x=>{const items=wl.filter(i=>x.groups.includes(i.g));
    return '<details class="grp tsec t-'+x.id+'"><summary>'+esc(x.label)+'<span class="n">'+items.length+'</span></summary>'+(items.length?items.map(taskRow).join(''):'<p class="muted">Nothing due.</p>')+'</details>';};
  const body=TODAY_SECTIONS.map(sec).join('');
  const upcomingBody=(weekly.length?'<details class="grp"><summary>This week’s Realtor calls <span class="n">'+weekly.length+'</span></summary>'+weekly.map(taskRow).join('')+'</details>':'')+(upcoming.length?'<details class="grp"><summary>Upcoming / deferred work <span class="n">'+upcoming.length+'</span></summary>'+upcoming.map(taskRow).join('')+'</details>':'')+(opportunities.length?'<details class="grp"><summary>Growth opportunities <span class="n">'+opportunities.length+'</span></summary>'+opportunities.map(taskRow).join('')+'</details>':'');
  const joy=S.scope!=='team'&&window.RM27Joy&&availability(t)!==0?window.RM27Joy:null;
  return '<section class="hero'+(joy?' joyful':'')+'"><div><p class="hello">'+(joy?esc(joy.hello()):'Today’s Work')+'</p><h2 id="rm27Headline" data-n="'+dueNow+'">'+headline(dueNow+(S.scope==='team'?0:tuesdayDue()))+'</h2>'+(joy?joy.html():'')+'</div><div class="row">'+scopeToggle()+''+(window.RM27Calendar&&S.scope!=='team'?'':'<button type="button" class="btn ghost sm" data-availability>Manage availability</button>')+'</div></section>'+(S.scope!=='team'&&availability(t)===0?'<p class="muted">'+(uncovered(t)?'Everything due today waits for '+fmtD(nextWorkday(t))+'.':'Out of office. Time-sensitive commitments remain visible for coverage.')+'</p>':S.scope!=='team'&&availability(t)>0&&backFromAbsence(t)?'<p class="muted">Welcome back. Flexible work from your absence is spread across available working days.</p>':'')+
   (S.err.morning&&S.scope!=='team'?'<p class="warn">Transaction calls and campaign touches couldn\'t load here. <button class="lnk" data-act="reload">Retry</button></p>':'')+
   (window.RM27Calendar&&S.scope!=='team'?window.RM27Calendar.html():'')+
   '<div class="rm27-today-layout"><div class="rm27-today-main"><div class="card daily-focus"><h3 class="sec">Today’s priorities</h3>'+(sum.combined?'<p class="muted sm" id="rm27Combined">'+sum.assignments+' agent'+(sum.assignments===1?'':'s')+' to reach. Each one is listed once, with everything to cover on that call.</p>':'')+(S.scope==='team'?'':coreStatus(all.filter(i=>i.due<=t)))+(S.scope==='team'||!window.RM27Tuesday?'':window.RM27Tuesday.html())+(body||'<p class="muted">Nothing due in the next two business days.</p>')+(S.err.actions?unavailable('actions'):'')+'</div>'+(window.RM27Reasons&&S.scope!=='team'?window.RM27Reasons.html():'')+(window.RM27Recap&&S.scope!=='team'?window.RM27Recap.html():'')+growthCard()+(upcomingBody?'<div class="card upcoming-focus"><h3 class="sec">Coming up</h3>'+upcomingBody+'</div>':'')+'</div><aside class="rm27-today-side">'+
   '<div class="card" id="rm27Prospecting"><div class="cardhead"><h3>Prospecting</h3><span class="muted">'+(prospNeed()?.goalCalls?'<b class="'+(prospNeed().open?'r27miss':'r27ok')+'">'+prospText(prospNeed())+'</b><br>':'')+(t<PROSP_START?'Cold calls':availability(t)===0?'No daily requirement today':availability(t)===1?'60 min a day · 25+ cold-call attempts':Math.round(60*availability(t))+' min · '+Math.ceil(25*availability(t))+' attempts')+(cold==null||prospNeed()?.goalCalls?'':' · '+cold+' logged today')+(live==null?'':' · '+live+' live relationship calls')+(prospMin()==null||prospNeed()?.goalCalls?'':' · '+prospMin()+' min today')+'</span></div><form class="row" data-prospform style="margin-bottom:8px"><label class="muted" style="display:flex;gap:6px;align-items:center">Minutes today <input type="number" name="minutes" min="0" max="600" step="5" value="'+(prospMin()??'')+'" style="width:80px" aria-label="Prospecting minutes today"></label><button class="btn sm" type="submit">Save</button></form><div class="row"><button class="btn sm" data-legacy="log">Log calls</button><button class="btn ghost sm" data-legacy="pipeline">Prospecting list</button></div></div>'+
   '</aside></div>'+(window.RM27Prospecting?window.RM27Prospecting.html():'')+
   (window.RM27MoreLists&&S.scope!=='team'?'<details class="card"><summary>Additional worklists</summary>'+window.RM27MoreLists.html()+'</details>':'')+
   '<details class="card"><summary>Tuesday updates, CTC, new contracts and other tools</summary><div class="row" style="margin-top:8px">'+['tuesday','log','learn','followups'].filter(k=>document.getElementById('view-'+k)).map(k=>'<button class="btn ghost sm" data-legacy="'+k+'">'+esc(LEGACY_LABEL[k].replace(/ \(.*\)$/,''))+'</button>').join('')+'</div></details>'+
   freshLine();
}

/* --- Scorecard --- */
function scoreInputs(){
  const t=todayISO(),ms=monthStart(t),rows=S.data.tierPortfolio||[],keys=new Set(rows.map(r=>r.agent_key)); // the Power BI roster; manual tracker changes never alter the score
  const lw=leadWin(),leads=S.data.referrals?(S.data.referrals||[]).filter(r=>r.referral_date>=lw.from&&r.referral_date<=lw.to&&keys.has(r.agent_key)).length:null;
  const d=new Date(t+'T12:00:00Z'),dim=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();
  const c=RM27Tiers.counts(rows);let goal=S.data.tierGoals?.length?RM27Tiers.goalFor(t,S.data.tierGoals):null;
  return {tiers:S.data.tierPortfolio?{Channel:c.Channel,A:c.A,B:c.B}:null,goal,leadsMTD:S.data.tierPortfolio?leads:null,activeAgents:S.data.tierPortfolio?rows.length:null,dayOfMonth:lw.closed?+lw.to.slice(8):d.getUTCDate(),daysInMonth:lw.closed?+lw.to.slice(8):dim,leadLabel:lw.closed?lw.label:''};
}
function vScorecard(){
  const inp=scoreInputs(),sc=RM27Tiers.scorecard(inp),t=todayISO(),ms=monthStart(t);
  const pct=v=>v==null?'—':v+'%',goalNote=(inp.goal?'Tier goals for ':'No approved monthly goal loaded for ')+new Date(ms+'T12:00:00Z').toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'})+'.';
  const score=sc.total==null?'<b class="na">Incomplete</b><span>'+esc(sc.rows.length?'Some categories are unavailable':'Data unavailable')+'</span>':'<b>'+sc.total+'</b><span>of 100 · '+(sc.passed?'<span class="r27ok">passing</span>':'<span class="r27miss">below the 80 passing goal</span>')+'</span>';
  const rows=sc.rows.map(r=>'<tr><td><b>'+esc(r.category)+'</b><br><span class="muted">'+esc(r.label)+'</span><details class="how"><summary>How it’s calculated</summary>'+esc(r.how)+'</details></td><td>'+esc(r.actual)+'</td><td>'+esc(r.goal)+'</td><td>'+esc(r.remaining)+'</td><td>'+pct(r.pct)+'</td><td>'+r.weight+'</td><td><b>'+r.points+'</b></td></tr>').join('');
  // Standards (support the score; not additional points)
  const sig=S.data.signals||[],mine=s=>S.scope==='team'||s.owner===EMP,me=monthEnd(ms);
  const cold=S.data.coldToday?S.data.coldToday.length:null,lw=leadWin();
  const ab=(S.data.tierPortfolio||[]).filter(r=>['A','B','Channel'].includes(r.tier)&&(S.scope==='team'||r.owner===EMP));
  const abRetained=ab.filter(r=>{const sg=S.byKey.get(r.agent_key),d=sg&&sg.last_referral;return d&&d>=new Date(Date.parse(t)-90*864e5).toISOString().slice(0,10);}).length;
  const mv=RM27Tiers.movements(S.data.tierMoves,ms,me),react=S.data.referrals?reactivated(lw.from,lw.to).filter(x=>mine(x.s)).length:null;
  const actsDue=(S.data.actions||[]).filter(a=>(S.scope==='team'||a.owner===EMP)&&a.due_date>=ms&&a.due_date<=t&&a.kind!=='director_request');
  const onTime=actsDue.filter(a=>a.status==='done'&&String(a.completed_at||'').slice(0,10)<=a.due_date).length;
  const rp=ramp(),newMeet=(S.data.newRealtor||[]).filter(a=>a.act_type==='New Realtor Meeting'&&a.act_date>=ms).length;
  const plansMonth=(S.data.plans||[]).filter(p=>p.status==='completed'&&p.completed_on>=ms).length;
  const onboarding=rp.filter(x=>x.age<=90&&!x.refs&&(S.scope==='team'||x.owner===EMP||!x.owner)).length;
  const dg=cfgVal('daily_goals',{}),meetGoal=dg.new_meetings!=null?Number(dg.new_meetings)*businessDays(ms,me):null;
  const sg=cfgVal('standards_goals',{}),reactGoal=sg&&sg.reactivations!=null?Number(sg.reactivations):null;
  const tg=inp.goal,tc=inp.tiers,promoGoal=tg&&tc?Math.max(0,(tg.channel+tg.a_ex_channel)-(tc.Channel+tc.A))+Math.max(0,tg.b-tc.B):null;
  const mins=prospMin();
  const st=(label,actual,goal,how)=>{const a=actual==null||typeof actual==='string'?null:Number(actual),g=goal==null?null:Number(goal),p=a!=null&&g?Math.min(100,Math.round(a/g*100)):null;
    return '<tr><td><b>'+esc(label)+'</b><details class="how"><summary>How it’s measured</summary>'+esc(how)+'</details></td><td>'+(typeof actual==='string'?'<span class="muted">'+esc(actual)+'</span>':a==null?'<span class="muted">Not available</span>':esc(actual))+'</td><td>'+(g==null?'—':esc(goal))+'</td><td>'+(a!=null&&g!=null?Math.max(0,g-a):'—')+'</td><td>'+(p==null?'—':p+'%')+'</td></tr>';};
  const standards=st('Daily prospecting minutes',mins==null?0:mins,prospGoal(t).min||null,'Prospecting minutes logged today on Today’s Work.')+st('Daily cold-call attempts',cold,prospGoal(t).calls||null,'Cold-call attempts logged today on the Today board (prospecting goal: 60 minutes a day).')+
    st('Relationship retention (A/B/Channel with a referral in 90 days)',ab.length?abRetained:null,ab.length||null,'A/B/Channel partners with a referral in the last 90 days.')+
    st('Relationship development (promotions this month)',mv.up.length,promoGoal,'Tier promotions recorded this month from Power BI uploads. Goal: partners still needed to reach this month’s A/Channel and B goals.')+
    st('Relationship recovery (verified reactivations) · '+lw.label,react,reactGoal,'A new verified referral after 90+ days without one. Goal set by the Director in Director Hub.')+
    st('Follow-through (promised actions done on time)',actsDue.length?onTime:'Nothing due yet',actsDue.length||null,'Promised partner actions due this month that were completed on or before the due date.')+
    st('New relationships: new Realtor meetings',newMeet,meetGoal,'New Realtor meetings logged this month. Goal: '+(dg.new_meetings??1)+' per business day.')+
    st('New relationships: onboarding',onboarding,null,'New partners met in the last 90 days who have not referred yet.')+
    st('New relationships: 2027 plans completed',plansMonth,null,'Business planning meetings completed this month.');
  const band=b=>{const n=S.data.signals?scoped().filter(s=>s.category===b).length:null;const c=Risk.CATEGORIES[b];return '<div class="tile band-'+b+'" role="button" tabindex="0" data-drill="risk:'+b+'">'+(n==null?'<b class="na">—</b>':'<b>'+n+'</b>')+'<span>'+esc(c.label)+'</span></div>';};
  return '<section class="hero slim"><div><h2>Scorecard</h2><p class="sub">Official team scorecard · approved weights · '+esc(goalNote)+'</p></div>'+scopeToggle()+'</section>'+
   '<div class="card"><div class="scorehead"><div class="scorebig">'+score+'</div><p class="muted">Tier growth 50 (Channel 15 · A/Channel 15 · B 20) · active agent-to-lead ratio 30 · active agent count 20.</p></div>'+
   '<div class="tw"><table class="score"><thead><tr><th>Category</th><th>Actual</th><th>Goal</th><th>Remaining</th><th>Achieved</th><th>Weight</th><th>Points</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+(S.err.tierPortfolio?unavailable('tierPortfolio'):'')+'</div>'+
   '<details class="card"><summary>Standards · '+(S.scope==='team'?'whole team':EMP+'’s portfolio')+'</summary><div class="tw"><table class="score"><thead><tr><th>Standard</th><th>Actual</th><th>Goal</th><th>Remaining</th><th>Achieved</th></tr></thead><tbody>'+standards+'</tbody></table></div></details>'+
   '<div class="card"><div class="cardhead"><h3>Relationship health</h3><button class="info" style="position:static" data-info="risk" aria-label="How risk is calculated">i</button></div><div class="grid4">'+['needs_attention','critical','emergency','early_warning'].map(band).join('')+'</div></div>'+
   (directorOpen()?(rep=>'<details class="card" id="rm27LeadershipReport"><summary>Leadership report (five questions)</summary>'+rep.slice(rep.indexOf('</section>')+10)+'</details>')(vReporting()):'')+tools('scorecard');
}

/* --- Monthly Goals --- */
function vGoals(){
  const ms=selMonth(),me=RM27Tiers.monthEnd(ms),t=todayISO(),rows=portfolioRows(),pm=pipeMap(),g=RM27Tiers.goalFor(ms,goalsRows());
  const frozen=(S.data.monthActuals||[]).find(a=>String(a.month).slice(0,10)===ms&&a.scope===S.goalScope&&ms<monthStart(t));
  const now=RM27Tiers.counts(rows),cur=frozen?{Channel:frozen.channel,A:frozen.a_ex_channel,B:frozen.b,C:frozen.c,combinedA:frozen.channel+frozen.a_ex_channel,total:frozen.total}:now;
  const pms=RM27Tiers.addMonths(ms,-1),prevSnap=(S.data.monthActuals||[]).find(a=>String(a.month).slice(0,10)===pms&&a.scope===S.goalScope);
  const prevImport=(()=>{if(S.goalScope!=='team')return null;const l=(S.data.importLog||[]).filter(r=>String(r.imported_at).slice(0,10)<=RM27Tiers.monthEnd(pms)).map(r=>parseImport(r)).filter(Boolean);return l[0]||null;})();
  const prev=prevSnap?{Channel:prevSnap.channel,A:prevSnap.a_ex_channel,B:prevSnap.b,src:'month-end snapshot'}:prevImport?{Channel:prevImport.Channel||0,A:(prevImport.A||0)-(prevImport.Channel||0),B:prevImport.B||0,src:'last Power BI upload of '+new Date(pms+'T12:00:00Z').toLocaleDateString('en-US',{month:'long',timeZone:'UTC'})}:null;
  const pj=RM27Tiers.projection(rows,pm).counts,mv=RM27Tiers.movements(S.data.tierMoves,ms,me),keys=new Set(rows.map(r=>r.agent_key)),inScope=m=>S.goalScope==='team'||keys.has(key(m.agent_name));
  const up=mv.up.filter(inScope).length,down=mv.down.filter(inScope).length,removed=mv.removed.filter(inScope).length,added=mv.added.filter(inScope).length;
  const opps=RM27Tiers.opportunities(rows,pm),atRisk=opps.filter(o=>o.types.includes('at_risk')).length;
  const growthNow=cur.Channel+cur.A+cur.B,growthPrev=prev?prev.Channel+prev.A+prev.B:null;
  const tile=(label,k,actual,goal,prevV,proj)=>{const rem=goal==null?null:Math.max(0,goal-actual),p=goal?Math.min(100,Math.round(actual/goal*100)):null;
    return '<div class="gtile" role="button" tabindex="0" data-gdrill="tier:'+k+'"><span class="gl">'+esc(label)+'</span><b>'+actual+(goal!=null?'<small> / '+goal+'</small>':'')+'</b>'+(goal!=null?'<div class="bar"><i style="width:'+p+'%"></i></div><span class="gs">'+(rem?rem+' more needed · '+p+'%':'<span class="r27ok">Goal met</span>')+'</span>':'<span class="gs muted">No goal set</span>')+
      '<span class="gs muted">Last month '+(prevV==null?'—':prevV)+' · projected <a href="#" data-gdrill="proj:'+k+'">'+proj+'</a></span></div>';};
  const months=(goalsRows()||RM27Tiers.DEFAULT_GOALS).map(r=>String(r.month).slice(0,10));if(!months.includes(monthStart(t)))months.unshift(monthStart(t));
  const mName=m=>new Date(m+'T12:00:00Z').toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'});
  const oppRows=opps.slice(0,40).map(o=>{const n=oppNext(o),p=o.pipe||{};return '<tr class="click" data-agent="'+esc(o.row.agent_name)+'"><td><b>'+esc(nm(o.row.display_name))+'</b><br><span class="muted">'+esc(o.label)+'</span></td><td>'+tierPill(o.tier)+'</td><td>'+o.closes+'</td><td>'+(o.needed!=null&&o.needed>0?o.needed+' to '+(o.type==='at_risk'?'hold '+o.tier:o.target):'—')+'</td><td>'+[(p.active_contracts?p.active_contracts+' contract'+(p.active_contracts===1?'':'s'):''),(p.closing_this_month?p.closing_this_month+' this month':''),(p.preapproved?p.preapproved+' preapproved':''),(p.expiring_60?p.expiring_60+' ageing out':'')].filter(Boolean).join(' · ')+'</td><td>'+esc(o.row.lp||'—')+'</td><td>'+esc(n.text)+'</td><td>'+esc(fmtD(n.due))+'</td></tr>';}).join('');
  const P=(window.CoreOperatingPlan||{}).PLAN,q1=P&&P.q1,fb=(S.data.pipeline||{}).funded_by_month||{},q1Funded=['2027-01','2027-02','2027-03'].reduce((a,k)=>a+(fb[k]||0),0);
  const teamC=RM27Tiers.counts(S.data.tierPortfolio||[]),q1Refs=S.data.referrals?(S.data.referrals||[]).filter(r=>r.referral_date>='2027-01-01'&&r.referral_date<='2027-03-31').length:null;
  const nr='<span class="muted">Not yet reported</span>',cc=(S.data.coreCounts||[]).filter(x=>String(x.month).slice(0,10)>='2027-01-01'&&String(x.month).slice(0,10)<='2027-03-01');
  const csum=k=>{const l=cc.filter(x=>x.metric===k);return l.length?l.reduce((a,x)=>a+Number(x.value),0):null;};
  const clatest=k=>{const l=cc.filter(x=>x.metric===k).sort((a,b)=>String(b.month).localeCompare(String(a.month)));return l.length?l[0]:null;};
  const relLeads=csum('relationship_leads'),starts=csum('file_starts'),pre=csum('preapprovals'),preC=csum('preapproval_contracts'),ratio=pre?Math.round((preC||0)/pre*100):null;
  const intro=k=>{const x=clatest(k);return x?x.value+' <span class="muted">('+new Date(String(x.month).slice(0,10)+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',timeZone:'UTC'})+')</span>':nr;};
  const core=q1?[['Total file starts',starts==null?nr:starts,q1.starts],['Funded loans (verified)',t>='2027-01-01'?q1Funded:'<span class="muted">Starts January 1</span>',q1.funded],['Preapproval-to-contract events',ratio==null?nr:ratio+'% <span class="muted">('+(preC||0)+' of '+pre+')</span>',q1.preToContract+'%'],
    ['A/Channel partners (incl. Channel)',teamC.combinedA+' <span class="muted">('+teamC.Channel+' Channel)</span>',q1.A+' incl. '+q1.Channel+' Channel'],['B partners',teamC.B,q1.B],['Current-client introductions (monthly)',intro('current_client_intros'),P.referrals.currentMonthly],['Past-client introductions (monthly)',intro('past_client_intros'),P.referrals.pastMonthly]]:[];
  const revs=(S.data.goalRevisions||[]).filter(r=>String(r.month).slice(0,10)===ms);
  return '<section class="hero slim"><div><h2>Monthly Goals</h2><p class="sub">'+esc(scopeLabel())+'</p></div><div class="row noprint"><select data-gmonth aria-label="Month">'+months.map(m=>'<option value="'+m+'"'+(m===ms?' selected':'')+'>'+esc(mName(m))+'</option>').join('')+'</select><select data-gscope aria-label="Scope"><option value="team"'+(S.goalScope==='team'?' selected':'')+'>CORE Team</option><option value="Amanda"'+(S.goalScope==='Amanda'?' selected':'')+'>Amanda’s portfolio</option></select></div></section>'+
   (S.data.tierPortfolio?'':'<p class="warn">Tier portfolio unavailable — '+esc(S.err.tierPortfolio||'not loaded')+'</p>')+
   '<div class="card"><div class="cardhead"><h3>'+esc(mName(ms))+' tier goals</h3><span class="muted">'+(g?esc(g.source):'No goal for this month')+(frozen?' · month-end':'')+'</span></div>'+
   '<div class="gtiles">'+tile('Channel (10+ closings)','Channel',cur.Channel,S.goalScope==='team'&&g?g.channel:null,prev&&prev.Channel,pj.Channel)+tile('A excluding Channel (4–9)','A',cur.A,S.goalScope==='team'&&g?g.a_ex_channel:null,prev&&prev.A,pj.A)+tile('A/Channel combined','combinedA',cur.combinedA,S.goalScope==='team'&&g?g.combinedA:null,prev&&prev.Channel+prev.A,pj.combinedA)+tile('B (2–3 closings)','B',cur.B,S.goalScope==='team'&&g?g.b:null,prev&&prev.B,pj.B)+'</div>'+
   '<div class="gfacts"><span>Net tier growth <b>'+(growthPrev==null?'—':(growthNow-growthPrev>=0?'+':'')+(growthNow-growthPrev))+'</b>'+(prev?' <span class="muted">vs '+esc(prev.src)+'</span>':'')+'</span><span><a href="#" data-gdrill="move:up">Promotions <b>'+up+'</b></a></span><span><a href="#" data-gdrill="move:down">Demotions <b>'+down+'</b></a></span><span><a href="#" data-gdrill="move:removed">Removed <b>'+removed+'</b></a></span><span><a href="#" data-gdrill="move:added">Added <b>'+added+'</b></a></span>'+(()=>{const om=ownMoves(ms);if(!om)return '';return S.goalScope==='team'?'<span><a href="#" data-gdrill="own:changed">Ownership changes <b>'+om.changed.length+'</b></a></span>':'<span><a href="#" data-gdrill="own:in">Moved in <b>'+om.in.length+'</b></a></span><span><a href="#" data-gdrill="own:out">Moved out <b>'+om.out.length+'</b></a></span>';})()+'<span><a href="#" data-gdrill="risk:x">At risk of dropping a tier <b>'+atRisk+'</b></a></span>'+((S.data.tierPortfolio||[]).some(x=>x.level_mismatch)?'<span><a href="#" data-gdrill="mismatch:x" class="err">Power BI level mismatches <b>'+(S.data.tierPortfolio||[]).filter(x=>x.level_mismatch).length+'</b></a></span>':'<span class="muted">Power BI levels match closings ✓</span>')+'</div>'+
   '<details><summary>Goal schedule and revisions</summary><div class="tw"><table><thead><tr><th>Month</th><th>Channel</th><th>A excl. Channel</th><th>B</th><th>Source</th></tr></thead><tbody>'+(goalsRows()||RM27Tiers.DEFAULT_GOALS).map(r=>'<tr'+(String(r.month).slice(0,10)===ms?' class="sel"':'')+'><td>'+esc(mName(String(r.month).slice(0,10)))+'</td><td>'+r.channel+'</td><td>'+r.a_ex_channel+'</td><td>'+r.b+'</td><td>'+esc(r.source||'')+'</td></tr>').join('')+'</tbody></table></div>'+
     (revs.length?'<p class="muted">Revisions for '+esc(mName(ms))+': '+revs.map(r=>esc(fmtD(String(r.revised_at).slice(0,10))+' by '+r.revised_by+' — '+r.reason)).join(' · ')+'</p>':'')+
     (directorOpen()?'<p><button class="btn ghost sm" data-goaledit="'+ms+'">Change '+esc(mName(ms))+' goals</button></p>':'')+'</details></div>'+
   '<div class="card"><div class="cardhead"><h3>Tier growth opportunities</h3><span class="muted">'+opps.length+' · most actionable first</span></div>'+(opps.length?'<div class="tw"><table><thead><tr><th>Realtor</th><th>Tier</th><th>Funded closings</th><th>Closings needed</th><th>Active pipeline</th><th>LP</th><th>Next action</th><th>Due</th></tr></thead><tbody>'+oppRows+'</tbody></table></div>'+(opps.length>40?'<p class="muted">Showing the top 40.</p>':''):'<p class="muted">No opportunities in this scope.</p>')+
     (S.err.pipeline?'<p class="warn">Pipeline signals unavailable — '+esc(S.err.pipeline)+'</p>':'')+'</div>'+
   (q1?'<div class="card"><h3>CORE Team Q1 2027 goals</h3><div class="tw"><table><thead><tr><th>Goal</th><th>Actual</th><th>Q1 target</th></tr></thead><tbody>'+core.map(([l,a,g])=>'<tr><td>'+esc(l)+'</td><td>'+a+'</td><td>'+esc(g)+'</td></tr>').join('')+'</tbody></table></div></div>':'')+
   goalsCard()+rampCard();
}

async function renderDir(){const h=document.getElementById('rm27DirBody');if(!h){return render('portfolio');}const d=vDirectory();h.innerHTML=d.includes('</section>')?d.slice(d.indexOf('</section>')+10):d;}
async function editGoal(ms){
  const g=RM27Tiers.goalFor(ms,goalsRows())||{channel:0,a_ex_channel:0,b:0};
  openDrawer('Change goals · '+new Date(ms+'T12:00:00Z').toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'}),'<form data-goalform="'+ms+'" style="display:grid;gap:10px;padding:14px"><label>Channel <input type="number" min="0" name="channel" value="'+g.channel+'" required></label><label>A excluding Channel <input type="number" min="0" name="a_ex_channel" value="'+g.a_ex_channel+'" required></label><label>B <input type="number" min="0" name="b" value="'+g.b+'" required></label><label>Reason <input name="reason" required></label><button class="btn" type="submit">Save goals</button></form>');
}
function metricTiles(){
  const sig=scoped(),t=todayISO(),ms=monthStart(t),sigOk=!!S.data.signals,refOk=!!S.data.referrals;
  const active=sigOk?sig.filter(s=>s.active_partner).length:null;
  const lw=leadWin();
  const planDone=S.data.plans?(S.data.plans||[]).filter(p=>p.status==='completed'&&(S.scope==='team'||(S.byKey.get(p.agent_key)||{}).owner===EMP)).length:null;
  const react=refOk&&sigOk?reactivated(lw.from,lw.to).filter(r=>S.scope==='team'||r.s.owner===EMP).length:null;
  const tile=(id,v,label,drill,err)=>'<div class="tile metric m-'+id+'" role="button" tabindex="0" data-drill="'+drill+'">'+infoBtn(id)+(v==null?'<b class="na">Unavailable</b><span>'+esc(label)+'</span><span class="err">'+esc(err||'Could not load')+'</span>':'<b>'+v+'</b><span>'+esc(label)+'</span>')+'</div>';
  return '<div class="grid4 three">'+tile('active',active,'Active partners','active',S.err.signals)+tile('plans',planDone,'Business plans done','plans',S.err.plans)+tile('react',react,'Reactivated · '+lw.label,'react',S.err.referrals||S.err.signals)+'</div>';
}
/* --- Relationship Portfolio --- */
function vPortfolio(){
  const sig=scoped(),band=b=>{const n=S.data.signals?sig.filter(s=>s.category===b).length:null;const c=Risk.CATEGORIES[b];return '<div class="tile band-'+b+'" role="button" tabindex="0" data-drill="risk:'+b+'">'+(n==null?'<b class="na">—</b>':'<b>'+n+'</b>')+'<span>'+esc(c.label)+'</span></div>';};
  const ret=vRetention(),retBody=ret.slice(ret.indexOf('</section>')+10);
  const dir=vDirectory(),dirBody=dir.includes('</section>')?dir.slice(dir.indexOf('</section>')+10):dir;
  return '<section class="hero slim"><div><h2>Realtor Relationships</h2></div>'+scopeToggle()+'</section>'+
   '<div class="card portfolio-overview"><h3 class="sec">Portfolio overview</h3>'+metricTiles()+'<h3 class="sec risk-heading">Last lead from each agent</h3><div class="grid4">'+['needs_attention','critical','emergency','early_warning'].map(band).join('')+'</div></div>'+
   '<div class="rm27-relationship-tools">'+(S.scope==='team'||!window.RM27Reconnect?'':window.RM27Reconnect.html())+(window.RM27Contacts?window.RM27Contacts.html():'')+'</div>'+
   '<div class="directory-heading"><h3 class="sec">Agent directory</h3></div><div id="rm27DirBody">'+dirBody+'</div>'+
   '<details class="card"'+(S.portOpen==='retention'?' open':'')+' data-psec="retention"><summary>Retention and recovery</summary>'+retBody+'</details>'+
   '<details class="card" data-psec="lp"><summary>Loan partner coverage</summary>'+lpCard()+'</details>'+
   '<details class="card" data-psec="voice"><summary>Agent voice and quarterly pulse</summary>'+voiceCard()+'</details>'+
   '<details class="card" data-psec="workload"><summary>Workload by relationship manager</summary>'+workloadCard()+'</details>';
}

async function onClick(e){
  const t=e.target;
  const info=t.closest('[data-info]');if(info){e.preventDefault();e.stopPropagation();const tile=info.closest('.tile')||info.parentNode;const old=tile.querySelector('.pop');document.querySelectorAll('.rm27 .pop').forEach(p=>p.remove());if(!old){tile.style.position='relative';tile.insertAdjacentHTML('beforeend',infoHtml(info.dataset.info));}return;}
  if(!t.closest('.pop'))document.querySelectorAll('.rm27 .pop').forEach(p=>p.remove());
  const rx=t.closest('[data-react]');if(rx&&rx.closest('.rm27')){e.preventDefault();try{window.rmReactivation.open('all',rx.dataset.react);}catch(err){window.switchTab('week');}return;}
  if(t.closest('a[data-stop]'))return;
  const fbb=t.closest('[data-fb]');if(fbb&&fbb.closest('.rm27')){e.preventDefault();return openFeedback(fbb.dataset.fb,fbb.dataset.fbsrc||'conversation');}
  const gd=t.closest('[data-gdrill]');if(gd&&gd.closest('.rm27')){e.preventDefault();e.stopPropagation();return goalDrill(gd.dataset.gdrill);}
  const ge=t.closest('[data-goaledit]');if(ge&&ge.closest('.rm27')){e.preventDefault();return editGoal(ge.dataset.goaledit);}
  const gf=t.closest('[data-goalf]');if(gf&&gf.closest('.rm27')){e.preventDefault();const [tr,m]=gf.dataset.goalf.split(':');Object.assign(F,{q:'',tier:tr,risk:'',plan:'',lp:'',owner:S.scope==='team'?'':EMP,active:'current',cat:'',goal:m});return go('directory');}
  const av=t.closest('[data-availability]');if(av&&av.closest('.rm27')){e.preventDefault();return availabilityDrawer();}
  const cadence=t.closest('[data-cadence]');if(cadence&&cadence.closest('.rm27')){e.preventDefault();const k=cadence.dataset.cadence;if(k==='nc'||k==='ctc'){window.RM27Sections?.filterType(k);return go('transactions');}const mine=k==='campaign'?['campaign']:['followup','retry'],byDue=(a,b)=>String(a.due).localeCompare(String(b.due)),plan=plannedToday(todayISO()),items=plan.filter(i=>mine.includes(i.g)&&i.due<=todayISO()).sort(byDue),later=k==='campaign'?plan.filter(i=>i.g===k&&i.due>todayISO()).sort(byDue):[],also=plan.filter(i=>!mine.includes(i.g)&&i.due<=todayISO()&&(i.related||[]).some(o=>mine.includes(o.g)));
    return openDrawer(k==='campaign'?'4-week campaigns':'Follow-ups',(items.length?items.map(taskRow).join(''):'<p class="muted">No outstanding tasks due today.</p>')+(also.length?'<h4>Covered by another assignment today</h4>'+also.map(taskRow).join(''):'')+(later.length?'<h4>Coming up</h4>'+later.map(taskRow).join(''):''));}
  const txo=t.closest('[data-txopen]');if(txo&&txo.closest('.rm27')){e.preventDefault();if(window.RM27Sections&&window.RM27Sections.focus)window.RM27Sections.focus(txo.dataset.txopen);return go('transactions');}
  if(t.closest('#rm27Contacts'))return;
  const cfb=t.closest('[data-carry]');if(cfb&&cfb.closest('.rm27')){e.preventDefault();const q=CARRY.get(cfb.dataset.carry),box=cfb.closest('.task')&&cfb.closest('.task').querySelector('[data-carry-box="'+CSS.escape(cfb.dataset.carry)+'"]');if(q&&box)carryEditor(box,q);return;}
  const reactivate=t.closest('[data-reactivate-contact]');
  if(reactivate&&reactivate.closest('.rm27')){
    if(reactivate.disabled)return;
    const name=reactivate.dataset.reactivateContact;
    if(!window.confirm('Reactivate the relationship with '+name+'?'))return;
    await window.rmV456ReactivateContact(encodeURIComponent(name),reactivate);
    if(typeof rmInvalidateReads==='function')rmInvalidateReads();
    await load(true);
    if(reactivate.closest('#rm27Drawer')){closeDrawer();await openProfile(name);}
    await renderDir();
    return;
  }
  if(t.closest('[data-dirmore]')){e.preventDefault();dirShown+=50;return renderDir();}
  const edit=t.closest('[data-edit-contact]');
  if(edit&&edit.closest('.rm27')){
    const name=edit.dataset.editContact;
    edit.disabled=true;
    try{
      await window.loadContacts();
      if(window.rmContactLoadState!=='ready')throw Error('Contacts could not be loaded. Please retry.');
      closeDrawer();
      if(allContacts.some(c=>c.agent_name===name&&!c._activityOnly))window.openContactsEdit(name);
      else if(allContacts.some(c=>c.agent_name===name&&c._activityOnly))await window.openContactModal(name);
      else throw Error('This profile is no longer in Contacts. Refresh the directory to see the latest records.');
    }catch(error){toast_(error.message,'error');}
    finally{edit.disabled=false;}
    return;
  }
  const el=t.closest('[data-drill],[data-agent],[data-legacy],[data-go],[data-daily],[data-outreach],[data-done],[data-qa],[data-complete],[data-act],[data-export],[data-print],[data-dirplan]');
  if(!el||!el.closest('.rm27'))return;
  if(el.matches('a'))e.preventDefault();
  if(el.dataset.drill)return drill(el.dataset.drill);
  if(el.dataset.outreach!==undefined){closeDrawer();if(window.RM27Quick&&window.RM27Quick.phone())return window.RM27Quick.open({agent:el.dataset.outreach});return openOutreach(el.dataset.outreach,{completes:el.dataset.completes});}
  if(el.dataset.qa==='logact'){const n=el.dataset.name;closeDrawer();window.switchTab('log');setTimeout(()=>{const i=document.getElementById('agentInput');if(i){i.value=n;i.dispatchEvent(new Event('input',{bubbles:true}));i.focus();}},150);return;}
  if(el.dataset.qa)return quickAction(el.dataset.qa,el.dataset.name);
  if(el.dataset.agent){return openProfile(el.dataset.agent,el.dataset.sec);}
  if(el.dataset.legacy){closeDrawer();if(el.dataset.legacy==='contacts'&&window.RM27Contacts)return window.RM27Contacts.open();return window.switchTab(el.dataset.legacy);}
  if(el.dataset.go)return go(el.dataset.go);
  if(el.dataset.daily!==undefined){dailyFilter='';go('today');if(el.dataset.daily==='prospecting')setTimeout(()=>{const p=document.getElementById('rm27Prospecting');if(p)p.scrollIntoView();},50);return;}
  if(el.dataset.act==='reload'){S.loaded=false;try{rmInvalidateReads();}catch(err){}return render(current);}
  if(el.dataset.export!==undefined)return exportCsv();
  if(el.dataset.print!==undefined)return window.print();
  if(el.dataset.dirplan!==undefined){F.plan='';F.active='current';go('directory');return;}
  if(el.dataset.done){const ev=prompt('What was completed? (required)');if(!ev||!ev.trim())return;const act=(S.data.actions||[]).find(x=>x.id===el.dataset.done)||{};try{const pp={id:el.dataset.done,status:'done',evidence:ev,by:EMP};if(act.kind==='director_request'){if(!window.RM27DirectorSession)throw new Error('Director sign-in required');await window.RM27DirectorSession.withSession(tok=>rpc('rm2027_update_action',{p:{...pp,by:'Nyny',session:tok}}));}else await rpc('rm2027_update_action',{p:pp});toast_('Marked done','success');await load(true);rerender();}catch(err){toast_('Not saved: '+err.message,'error');}return;}
  if(el.dataset.complete){const inp=document.querySelector('[data-ev="'+el.dataset.complete+'"]');const ev=inp&&inp.value.trim();if(!ev){inp&&inp.focus();toast_('Describe what was done first','error');return;}
    el.disabled=true;try{await rpc('rm2027_update_action',{p:{id:el.dataset.complete,status:'done',evidence:ev,by:EMP}});toast_('Completed','success');const nmA=document.querySelector('#rm27Drawer [data-qa]');await load(true);rerender();if(nmA)openProfile(nmA.dataset.name,'commitments');}catch(err){el.disabled=false;toast_('Not saved: '+err.message,'error');}}
}
document.addEventListener('change',async e=>{
  const t=e.target;if(!t.closest||!t.closest('.rm27'))return;
  if(t.matches('[data-f]')&&t.closest('.filters')){if(t.dataset.f==='sort'){F.sort=validDirSort(t.value);try{localStorage.setItem(DIR_SORT_KEY,F.sort)}catch(e){}}else F[t.dataset.f]=t.value;dirShown=25;return renderDir();}
  if(t.matches('[data-gmonth]')){S.goalMonth=t.value;return render('goals');}
  if(t.matches('[data-gscope]')){S.goalScope=t.value;return render('goals');}
  if(t.matches('[data-month]')){S.month=t.value?t.value+'-01':null;return render('reporting');}
  if(t.matches('[data-resched]')){try{await rpc('rm2027_update_action',{p:{id:t.dataset.resched,status:'open',due_date:t.value,by:EMP}});toast_('Due date updated','success');await load(true);rerender();}catch(err){toast_('Not saved: '+err.message,'error');}}
});
let qTimer;document.addEventListener('input',e=>{const t=e.target;if(t.matches&&t.matches('.filters [data-f="q"]')){clearTimeout(qTimer);qTimer=setTimeout(()=>{F.q=t.value;dirShown=25;renderDir().then(()=>{const i=document.querySelector('.filters [data-f="q"]');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length);}});},250);}});
document.addEventListener('submit',async e=>{
  const f=e.target;if(!f.closest||!f.closest('.rm27'))return;
  const btn=f.querySelector('button[type=submit]');
  const data=Object.fromEntries(new FormData(f).entries());
  let fn,p;
  if(f.dataset.planform){fn='rm2027_save_business_plan';p={...data,agent_name:f.dataset.planform,by:EMP};}
  else if(f.dataset.caseform){fn='rm2027_update_case';p={...data,id:f.dataset.caseform,by:EMP};}
  else if(f.dataset.prefform){fn='rm2027_save_preferences';p={...data,agent_name:f.dataset.prefform};}
  else if(f.dataset.fbform){fn='rm2027_save_feedback';p={...data,agent_name:f.dataset.fbform,source:f.dataset.fbsrc||'conversation',by:EMP,client_key:'rm27fb-'+Date.now().toString(36)+Math.random().toString(36).slice(2,8)};}
  else if(f.dataset.goalform){e.preventDefault();btn.disabled=true;try{if(!window.RM27DirectorSession)throw new Error('Director sign-in is not available');await window.RM27DirectorSession.withSession(tok=>rpc('rm2027_set_tier_goal',{p:{...data,month:f.dataset.goalform,by:'Nyny',session:tok}}));toast_('Goals saved','success');closeDrawer();await load(true);rerender();}catch(err){btn.disabled=false;toast_('Not saved: '+err.message,'error');}return;}
  else if(f.hasAttribute('data-prospform')){fn='rm2027_log_prospecting';p={minutes:Number(data.minutes||0),rm:EMP};}
  else if(f.dataset.lpform){fn='rm2027_assign_lp';p={lp:data.lp,agent_name:f.dataset.lpform,by:EMP};}
  else return;
  e.preventDefault();btn.disabled=true;const old=btn.textContent;btn.textContent='Saving…';
  try{const r=await rpc(fn,{p});if(!r)throw new Error('Save was not confirmed');toast_('Saved','success');if(f.dataset.fbform)closeDrawer();const name=f.dataset.planform||f.dataset.prefform||(document.querySelector('#rm27Drawer [data-qa]')||{}).dataset?.name;const sec=f.closest('details')&&f.closest('details').dataset.sec;await load(true);rerender();if(name)openProfile(name,sec);}
  catch(err){btn.disabled=false;btn.textContent=old;toast_('Not saved: '+err.message,'error');}
});

/* ---------- boot ---------- */
function boot(){
  if(!Risk||!Act)return console.warn('RM 2027 modules missing');
  if(!document.getElementById('view-scorecard')||typeof window.switchTab!=='function')return setTimeout(boot,300);
  buildShell();
  const h=(location.hash||'').slice(1), start=TABS.some(t=>t[0]===h)||OLD_TAB[h]?h:'home';
  go(start);
  load().then(()=>{updateBadge();});
  // Saved #director links open the PIN-protected Director Hub.
  if(h==='director'||new URLSearchParams(location.search).get('director')==='1'){let n=0;const o=setInterval(()=>{const d=document.getElementById('directorHubNav');if(d&&d.dataset.ready){clearInterval(o);d.click();}else if(++n>40)clearInterval(o);},150);}
  setInterval(()=>{if(document.visibilityState==='visible'&&!document.getElementById('rm27Drawer')&&!document.querySelector('.rm27 :focus')&&!(window.RM27Prospecting&&window.RM27Prospecting.busy())){load(true).then(rerender);}},5*60*1000);
}
// Today's Work refreshes from its own engine; a save anywhere reloads it.
let execTimer=0;['rm-transaction-saved','rm-exec-open-work'].forEach(ev=>window.addEventListener(ev,()=>{clearTimeout(execTimer);execTimer=setTimeout(async()=>{if(!S.loaded||!window.RM27Today)return;try{S.data.morning=await window.RM27Today.load(true);S.err.morning=null;}catch(e){}if(['today','home','daily'].includes(current))rerender();else updateBadge();},600);}));
// Someone (or another device) saved a shared record: refresh quietly unless Amanda is in the middle of something.
let liveTimer=0;window.addEventListener('rm-shared-data-changed',function live(e){clearTimeout(liveTimer);const idle=S.loaded&&!S.loading&&document.visibilityState==='visible'&&!document.getElementById('rm27Drawer')&&!document.querySelector('.rm27 :focus')&&!(window.RM27Prospecting&&window.RM27Prospecting.busy());
  if(!idle){liveTimer=setTimeout(()=>live(e),15000);return;}if(Date.now()-S.loadStart<6000){liveTimer=setTimeout(()=>live(e),6000);return;}load(true).then(rerender);});
// Coming back to a page that has been in the background refreshes anything older than five minutes.
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&S.loaded&&Date.now()-S.loadStart>5*60*1000)window.dispatchEvent(new CustomEvent('rm-shared-data-changed'));});
// A save made on this page shows up right away: refresh in the background, and again when the section is opened.
let ownTimer=0,ownDirty=false;
async function ownRefresh(){clearTimeout(ownTimer);if(!ownDirty||!S.loaded)return;if(S.loading){ownTimer=setTimeout(ownRefresh,800);return;}ownDirty=false;await load(true).catch(()=>{ownDirty=true;});if(['today','portfolio','scorecard'].includes(current)&&!document.getElementById('rm27Drawer')&&!document.querySelector('.rm27 :focus')&&!(window.RM27Prospecting&&window.RM27Prospecting.busy()))rerender();else updateBadge();}
['rm-own-write','rm-transaction-saved'].forEach(ev=>window.addEventListener(ev,()=>{ownDirty=true;clearTimeout(ownTimer);ownTimer=setTimeout(ownRefresh,1500);}));
// What the calendar card needs: her meetings, each day's calls, and a preview of what a new meeting would move.
const calendarApi={rpc,uid,dn,esc,fmtD,openDrawer,closeDrawer,nm,key,
  rows:()=>S.data.calendar,failed:()=>S.err.calendar||(!S.data.calendar?'Could not load':null),today:todayISO,add:AV.add,off:d=>availability(d)===0,holiday:d=>(cfgVal('holidays',[])||[]).includes(d)?holidayName(d):'',acts:()=>S.data.recentActs||[],eventTask:g=>(S.openActions||[]).find(a=>a.idempotency_key==='event:'+g),
  days(plan){const t=todayISO(),{items}=planningInputs(t),r=roomFor(basePlan(items,t),t,availabilityDates(),plan),by={},on=d=>by[d]||(by[d]={calls:[],moved:[]});
    r.items.forEach(i=>{if(!AV.isCall(i))return;const d=i.due<t?t:i.due;on(d).calls.push({name:dn(i.agent),agent:i.agent,key:i.key,early:!!i.early});if(i.movedFor==='meeting')on(i.movedFrom).moved.push({name:dn(i.agent),to:i.due});});
    // Calls from the next two weeks that can be done sooner, soonest first.
    const later=r.items.filter(i=>AV.isCall(i)&&AV.flexible(i)&&!i.early&&i.due>t).sort((a,b)=>a.due.localeCompare(b.due)||String(a.key).localeCompare(String(b.key)));
    return {by,offers:(d,n,skip)=>later.filter(i=>i.due>d&&i.due<=AV.add(d,14)&&!skip.has(i.key)).slice(0,n).map(i=>({key:i.key,name:dn(i.agent),due:i.due,from:i.movedFrom||i.due}))};},
  needs:dayNeeds,nowMin(){const d=new Date(new Date().toLocaleString('en-US',{timeZone:'America/New_York'}));return d.getHours()*60+d.getMinutes();},saved:()=>cfgVal('amanda_meeting_moves',{})||{},
  async take(k,from,to){await saveMoves({[k]:from===to?null:{from,to,early:to<from}});rerender();},async putBack(k){await saveMoves({[k]:null});rerender();},
  async refresh(){await fetchSources(['calendar','actions','config']);derive();const n=await keepRoom();rerender();return n;}};
window.RM2027={calendar:calendarApi,load,state:S,go,recapOutstanding,workloadToday,assignmentFor,assignmentSet,openProfile,openOutreach,worklist,riskTable,quick:{agents:quickAgents,info:quickInfo,next:quickNext,save:quickSave,refresh:async()=>{await load(true);rerender();}},availability:day=>S.data.config&&S.data.availability&&!S.err.config&&!S.err.availability?availability(day):null,icon:g=>ICON[g]||ICON.other};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(boot,0));else setTimeout(boot,0);
})();
