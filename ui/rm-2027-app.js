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
const TABS=[['home','Home'],['directory','Agent Directory'],['retention','Retention & Growth'],['daily','Daily Work'],['reporting','Reporting']];
const VIEW=k=>'rm27'+k;
const LEGACY_PARENT={week:'daily',log:'daily',tuesday:'daily',followups:'daily',learn:'daily',portfolio:'directory',pipeline:'daily',contacts:'directory',history:'directory',reconnect:'retention',growth:'retention',scorecard:'reporting',feed:'reporting',standard:'reporting',network:'reporting'};
const LEGACY_LABEL={week:'Today board (calls, CTC, new contracts, prospecting pace)',log:'Log activity (all activity types)',tuesday:'Tuesday Updates',followups:'Follow-ups',learn:'Scripts + Training',portfolio:'Portfolio health',pipeline:'New Agents pipeline',contacts:'Contacts & ownership',history:'Full agent history',reconnect:'Reconnect (reactivation portfolio)',growth:'Tier history',scorecard:'My Scorecard',feed:'Activity feed',standard:'Operating standard',network:'Network activity'};
const PLAN={not_approached:['Not approached',''],invited:['Invited / awaiting response','yellow'],scheduled:['Scheduled','blue'],completed:['Completed','green'],not_interested:['Not interested',''],deferred:['Deferred','']};
const CASE_STATUS={action_needed:'Action needed',outreach_underway:'Outreach underway',recovery_plan_active:'Recovery plan active',relationship_improving:'Relationship improving',recovered:'Recovered',closed_nurture:'Closed / long-term nurture'};
const BANDS=['early_warning','needs_attention','critical','emergency'];
const S={scope:'mine',data:{},err:{},loaded:false,loading:null,month:null};

/* ---------- utils ---------- */
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const todayISO=()=>{const d=new Date(new Date().toLocaleString('en-US',{timeZone:'America/New_York'}));return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
const monthStart=iso=>iso.slice(0,7)+'-01';
const fmtD=iso=>{if(!iso)return '—';const d=new Date(String(iso).slice(0,10)+'T12:00:00Z');return isNaN(d)?esc(iso):d.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});};
const fmtT=iso=>{if(!iso)return 'unknown';const d=new Date(iso);return isNaN(d)?'unknown':d.toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/New_York'})+' ET';};
const nm=s=>{s=String(s||'');return s===s.toUpperCase()?s.toLowerCase().replace(/\b([a-z])/g,c=>c.toUpperCase()):s;};
const key=s=>String(s||'').toLowerCase().replace(/\u00a0/g,' ').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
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
  referrals:()=>all('rm2027_referrals?select=agent_key,referral_date,lead_key'),
  config:()=>api('rm_retention_config?select=key,value'),
  batches:()=>api('powerbi_import_batches?select=as_of,created_at,status,row_count,file_name&order=created_at.desc&limit=1'),
  importLog:()=>api('powerbi_import_log?select=imported_at,source_app,rows_processed&order=imported_at.desc&limit=400'),
  velocity:()=>api('velocify_leads?select=created_at&order=created_at.desc&limit=1'),
  profiles:()=>all('agent_profiles?select=agent_name,display_name,phone,email,brokerage,address,birthday,business_anniversary,last_meaningful_contact_date,partner_goals,communication_preference'),
  queue:()=>all('rm_work_queue?owner=eq.Amanda&status=eq.open&select=id,agent_name,activity_type,reason,source,work_date,week_start&order=work_date.asc'),
  snapshots:()=>api('rm_monthly_snapshots?select=*&order=month.desc&limit=24'),
  tierMoves:()=>api('tier_migrations?select=*&order=migration_date.desc.nullslast&limit=200'),
  newRealtor:()=>all('amanda_activities?act_type=in.(New%20Realtor%20Meeting,Break%20Breads,Break%20Bread,Business%20Planning,Team%20Meeting,Strategic%20Partner%20Meeting,Partner%20Meeting,Co-hosted%20Event,Retention%20Meeting)&act_date=gte.2026-10-01&select=id,agent_name,act_type,act_date,outcome'),
  morning:async()=>{
    // Use the Today board's own open-work list and transaction outcome checks.
    if(typeof window.rmReadOpenTransactionCalls!=='function'||typeof window.rmRefreshExecutionCoaching!=='function')throw new Error('Today board worklist is not available');
    // Wait for the Today board's fully verified list; a partial one would show work as missing.
    const fresh=()=>window.rmExecOpenWork&&window.rmExecOpenWork.date===todayISO()&&window.rmExecOpenWork.loaded;
    const done=()=>fresh()&&window.rmExecOpenWork.complete;
    if(!fresh()){try{await window.rmRefreshExecutionCoaching();}catch(e){}}
    // Brief wait for the verified list on first load; after that the 'rm-exec-open-work' listener updates the page when it arrives.
    for(let i=0;i<(window.rmExecOpenWork?0:40)&&!done();i++)await new Promise(r=>setTimeout(r,250));
    if(!fresh())throw new Error('Today board worklist did not load');
    const tx=await window.rmReadOpenTransactionCalls();
    let react=null;try{if(window.rmReactivation&&typeof window.rmReactivation.load==='function'){const st=await window.rmReactivation.load();if(st&&st.loaded&&!st.error)react=st.rows;}}catch(e){}
    return {exec:window.rmExecOpenWork,tx,react};
  },
  recentActs:()=>all('amanda_activities?act_date=gte.'+new Date(Date.now()-120*864e5).toISOString().slice(0,10)+'&act_type=neq.Cold%20Calls&select=agent_name,act_date'),
  coldToday:()=>api('amanda_activities?act_type=eq.Cold%20Calls&act_date=eq.'+todayISO()+'&select=id')
};
async function load(force){
  if(S.loading&&!force)return S.loading;
  S.loading=(async()=>{
    S.syncResult=null;
    try{S.syncResult=await rpc('rm2027_sync_cases');S.err.sync=null;}catch(e){S.err.sync=e.message;}
    const names=Object.keys(SOURCES);
    const res=await Promise.allSettled(names.map(n=>SOURCES[n]()));
    res.forEach((r,i)=>{const n=names[i];if(r.status==='fulfilled'){S.data[n]=r.value;S.err[n]=null;}else{S.err[n]=r.reason&&r.reason.message||'Could not load';if(!(n in S.data))S.data[n]=null;}});
    try{if(S.data.signals)S.snap=await rpc('rm2027_capture_snapshot',{});}catch(e){S.err.snapshot=e.message;}
    S.loadedAt=new Date().toISOString();S.loaded=true;derive();
  })().finally(()=>{S.loading=null;});
  return S.loading;
}
function derive(){
  const D=S.data, sig=D.signals||[];
  S.byKey=new Map(sig.map(s=>[s.agent_key,s]));
  S.byName=new Map(sig.map(s=>[key(s.agent_name),s]));
  S.planBy=new Map((D.plans||[]).map(p=>[p.agent_key,p]));
  S.caseBy=new Map();(D.cases||[]).forEach(c=>S.caseBy.set(key(c.agent_name),c));
  S.openActions=(D.actions||[]).filter(a=>a.status==='open'||a.status==='in_progress');
  S.nextBy=new Map();S.openActions.forEach(a=>{if(!S.nextBy.has(a.agent_key))S.nextBy.set(a.agent_key,a);});
  S.profBy=new Map((D.profiles||[]).map(p=>[key(p.agent_name),p]));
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
function refsBetween(from,to,filter){let n=0;const per=new Map();(S.data.referrals||[]).forEach(r=>{if(r.referral_date>=from&&r.referral_date<=to){const s=S.byKey.get(r.agent_key);if(filter&&!filter(s))return;n++;per.set(r.agent_key,(per.get(r.agent_key)||0)+1);}});return {n,per};}

/* ---------- metric definitions (info controls) ---------- */
const DEF={
  active:{t:'Active Realtor partners',m:'Partners with current business under the team definition.',c:'Power BI Active Partner flag (lead or closing in the last 90 days at the latest import) or a verified Velocify referral in the last 90 days.',s:'Power BI import + Velocify referred leads',x:'Archived, merged, removed, do-not-contact, inactive-relationship and strategic-partner records.',src:['batches','velocity']},
  leads:{t:'Referred leads month-to-date',m:'Referred leads received this month.',c:'Unique Velocify lead keys dated this month; duplicate rows count once; bad/fake/test leads excluded.',s:'Velocify referred leads',x:'Leads with no referral partner.',src:['velocity']},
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
  return '<div class="pop" role="dialog"><b>'+esc(d.t)+'</b><dl><dt>What it means</dt><dd>'+esc(d.m)+'</dd><dt>How it is calculated</dt><dd>'+esc(d.c)+'</dd><dt>Data source</dt><dd>'+esc(d.s)+'</dd><dt>Exclusions</dt><dd>'+esc(d.x)+'</dd><dt>Last successful refresh</dt><dd>Velocify '+esc(fmtT(f.velocify))+' · Power BI '+esc(fmtT(f.pbi))+(f.pbiAsOf?' (report as of '+esc(fmtD(f.pbiAsOf))+')':'')+' · Loaded '+esc(fmtT(S.loadedAt))+'</dd></dl></div>';}
function freshLine(){const f=freshness();return '<p class="fresh">Velocify referrals updated '+(f.staleV?'<span class="stale">':'')+esc(fmtT(f.velocify))+(f.staleV?' — stale</span>':'')+' · Power BI report '+(f.staleP?'<span class="stale">':'')+esc(f.pbiAsOf?fmtD(f.pbiAsOf):'unavailable')+(f.staleP?' — stale</span>':'')+' · Page loaded '+esc(fmtT(S.loadedAt))+' <button class="btn ghost sm noprint" data-act="reload">Refresh</button></p>';}

/* ---------- shell ---------- */
let current='home';
function buildShell(){
  if(document.getElementById('rm27Nav'))return;
  document.body.classList.add('rm27-on');
  const nav=document.createElement('nav');nav.id='rm27Nav';nav.setAttribute('aria-label','RM Tracker');
  nav.innerHTML=TABS.map(([k,l])=>'<button type="button" data-rm27tab="'+k+'">'+esc(l)+(k==='daily'?'<span class="rm27-count" id="rm27DailyCount" hidden></span>':'')+'</button>').join('');
  const crumb=document.createElement('div');crumb.id='rm27Crumb';
  const anchor=document.querySelector('.tabs')||document.querySelector('.header');
  anchor.parentNode.insertBefore(nav,anchor.nextSibling);nav.parentNode.insertBefore(crumb,nav.nextSibling);
  // Always-visible actions: log activity, add an agent, prospecting.
  const quick=document.createElement('div');quick.id='rm27Quick';
  quick.innerHTML='<button type="button" class="primary" data-quick="log">+ Log activity</button><button type="button" data-quick="add">+ Add agent</button><button type="button" data-quick="prospect">Prospecting</button>';
  nav.parentNode.insertBefore(quick,crumb);
  quick.addEventListener('click',e=>{const b=e.target.closest('[data-quick]');if(!b)return;closeDrawer();
    if(b.dataset.quick==='log')return window.switchTab('log');
    if(b.dataset.quick==='prospect')return window.switchTab('pipeline');
    if(typeof window.openAddAgentModal==='function')window.openAddAgentModal();else window.switchTab('contacts');});
  const first=document.getElementById('view-week');
  TABS.forEach(([k])=>{const v=document.createElement('div');v.className='view';v.id='view-'+VIEW(k);v.innerHTML='<div class="rm27"><p class="muted">Loading…</p></div>';first.parentNode.insertBefore(v,first);});
  nav.addEventListener('click',e=>{const b=e.target.closest('[data-rm27tab]');if(b)go(b.dataset.rm27tab);});
  crumb.addEventListener('click',e=>{if(e.target.closest('[data-back]'))go(LEGACY_PARENT[document.body.getAttribute('data-rm-tab')]||'home');});
  const orig=window.switchTab;
  window.switchTab=function(name){const r=orig.apply(this,arguments);try{syncNav(document.body.getAttribute('data-rm-tab')||name);}catch(e){}return r;};
  document.addEventListener('click',onClick);
  // Keep the protected Director Hub entry (PIN-gated) reachable: move it from the hidden legacy nav into this bar.
  const adopt=()=>{const d=document.getElementById('directorHubNav');if(d&&d.parentNode!==nav){d.style.cssText='';d.className='rm27-dh';nav.appendChild(d);}return !!d;};
  if(!adopt()){let n=0;const t=setInterval(()=>{if(adopt()||++n>60)clearInterval(t);},500);}
}
function syncNav(name){
  const prim=String(name).startsWith('rm27')?name.slice(4):LEGACY_PARENT[name]||null;
  if(prim)current=prim;
  document.querySelectorAll('#rm27Nav [data-rm27tab]').forEach(b=>{if(b.dataset.rm27tab===current)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
  const crumb=document.getElementById('rm27Crumb');
  if(LEGACY_PARENT[name]){crumb.style.display='block';crumb.innerHTML='<button type="button" data-back>‹ '+esc(TABS.find(t=>t[0]===LEGACY_PARENT[name])[1])+'</button>/ '+esc(LEGACY_LABEL[name]||name);}
  else crumb.style.display='none';
}
function go(k){window.switchTab(VIEW(k));render(k);try{history.replaceState(null,'','#'+k);}catch(e){}window.scrollTo(0,0);}
async function render(k){
  const host=document.querySelector('#view-'+VIEW(k)+' .rm27');if(!host)return;
  if(!S.loaded){host.innerHTML='<p class="muted">Loading the latest shared records…</p>';await load();}
  host.innerHTML=({home:vHome,directory:vDirectory,retention:vRetention,daily:vDaily,reporting:vReporting}[k])();
  updateBadge();
}
function rerender(){if(TABS.some(t=>t[0]===current)&&document.getElementById('view-'+VIEW(current)).classList.contains('active'))render(current);updateBadge();}
function tools(area){const items=Object.keys(LEGACY_PARENT).filter(k=>LEGACY_PARENT[k]===area&&document.getElementById('view-'+k));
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
function greeting(){const h=Number(new Date().toLocaleString('en-US',{hour:'numeric',hour12:false,timeZone:'America/New_York'}));return h<12?'Good morning':h<17?'Good afternoon':'Good evening';}
const clean=v=>L.clean?L.clean(L.relabel(v)):L.relabel(v);

/* ---------- worklist ---------- */
const GROUP_ORDER=['transaction','campaign','followup','emergency','critical','overdue','weekly','meeting','planning','personal','development','operational','prospecting','other'];
const MUST_DO=['transaction','campaign','followup','weekly'];
const GROUP_LABEL={transaction:'Transaction calls',campaign:'4-week campaign touches',followup:'Follow-ups due',weekly:'Weekly Realtor calls',emergency:'Emergency recovery',critical:'Critical recovery',overdue:'Overdue commitment',meeting:'Scheduled relationship activity',planning:'Business planning',personal:'Personal touchpoint',development:'Relationship development',operational:'Required operational activity',prospecting:'Prospecting',other:'Next action'};
function worklist(owner){
  const t=todayISO(), soon=Act.addBusinessDays(t,2), items=[];
  S.openActions.forEach(a=>{
    if(owner&&a.owner!==owner)return;
    if(a.due_date>soon&&!(a.kind==='director_request'))return;
    const s=S.byKey.get(a.agent_key), c=S.caseBy.get(key(a.agent_name));
    const g=c&&c.severity==='emergency'?'emergency':c&&c.severity==='critical'?'critical':a.due_date<t?'overdue':a.kind==='meeting'||a.kind==='introduction'?'meeting':a.kind==='planning'?'planning':a.action_type==='personal_touch'?'personal':'development';
    items.push({g,agent:a.agent_name,key:a.agent_key,tier:s&&s.tier,reason:c?(c.severity==='emergency'?'Emergency':'Critical')+' · '+(s&&s.days_since_referral!=null?s.days_since_referral+' days since last referral':'recovery case'):a.kind==='director_request'?'Director request':GROUP_LABEL[g],
      objective:a.title,detail:a.action_type==='case_review'?(s&&s.last_referral?'Last referral '+fmtD(s.last_referral):''):a.detail,owner:a.owner,due:a.due_date,status:a.status,action:a});
  });
  if(!owner||owner===EMP){
    const prof=S.data.profiles||[], soonBday=[];for(let i=0;i<=7;i++){const d=new Date(Date.parse(t)+i*864e5);soonBday.push(String(d.getUTCMonth()+1).padStart(2,'0')+'/'+String(d.getUTCDate()).padStart(2,'0'));}
    prof.forEach(p=>{const b=String(p.birthday||'').replace('-','/').slice(0,5);const s=S.byName.get(key(p.agent_name));if(!s||s.category==='excluded'||s.owner!==EMP||!soonBday.includes(b))return;
      if(S.openActions.some(a=>a.agent_key===s.agent_key&&a.action_type==='personal_touch'))return;
      items.push({g:'personal',agent:s.agent_name,key:s.agent_key,tier:s.tier,reason:'Birthday '+b,objective:'Recognize their birthday with a personal note',detail:'',owner:EMP,due:t,status:'open',birthday:true});});
    if(!(S.data.morning&&S.data.morning.exec))(S.data.queue||[]).forEach(q=>{if(q.work_date>t)return;items.push({g:/reactivation/i.test(q.source||'')?'development':'operational',agent:q.agent_name,key:key(q.agent_name),reason:(q.source||'Work queue')+(q.reason?' · '+String(q.reason).split(' | ')[0]:''),objective:q.activity_type||'Scheduled relationship work',owner:EMP,due:q.work_date,status:'open',queue:q});});
  }
  if(!owner||owner===EMP){
    const M=S.data.morning;
    if(M&&M.tx)M.tx.calls.forEach(c=>{const sk=S.byName&&S.byName.get(key(c.agent));
      items.push({g:'transaction',agent:c.agent,key:key(c.agent),tier:sk&&sk.tier,objective:(c.kind==='ctc'?'CTC call':'New contract call')+' · '+c.role+' agent',reason:[c.property,c.closeDate?'closing '+fmtD(c.closeDate).replace(/, \d{4}$/,''):''].filter(Boolean).join(' · '),owner:EMP,due:todayISO(),status:'open',legacy:true});});
    if(M&&M.exec){
      const E=M.exec, t0=todayISO();
      const put=(q,forced)=>{const type=String(q.Category||q.activity_type||'');const name=q.agent_name||q['Agent / Item']||'';
        const g=forced||(/4.week|campaign|conversion/i.test(type)?'campaign':/weekly realtor|weekly.*call/i.test(type)?'weekly':/reconnect|reactivation/i.test(type+' '+(q.source||''))?'development':/follow.up|partner touch/i.test(type)?'followup':'operational');
        let obj=q['Next Action']||type||'Scheduled relationship work';
        if(g==='campaign'){const w=/Week (\d)/.exec(obj+' '+(q.reason||''));obj=w?'Week '+w[1]+' relationship touch':'4-week campaign touch';}
        if(g==='weekly')obj='Weekly sales topic call';
        if(g==='followup')obj='Promised follow-up';
        const sk=S.byName&&S.byName.get(key(name));
        items.push({g,agent:name,key:key(name),tier:sk&&sk.tier,objective:obj,reason:String(q.reason||'').split(' | ')[0],owner:EMP,due:q.work_date||t0,status:'open',legacy:true,queue:q.id?q:null});};
      const reactLive=Array.isArray(M.react);
      E.overdue.concat(E.dueToday,E.review).filter(q=>!(reactLive&&/reactivation/i.test(String(q.source||'')+' '+String(q.activity_type||'')))).forEach(q=>put(q));
      // Reactivation outreach: same rule as the Today board's Reactivation panel (live accounts with outreach due today or overdue)
      if(reactLive)M.react.filter(x=>(x.ledger&&(x.ledger.status==='reactivation'||x.ledger.status==='ready_for_lp'))&&(x.open||[]).some(t=>t.work_date&&t.work_date<=t0)).forEach(x=>{
        const sk=S.byName&&S.byName.get(key(x.name));
        items.push({g:'development',agent:x.name,key:key(x.name),tier:sk&&sk.tier,objective:'Reactivation outreach',reason:clean(String(x.next||'')),owner:EMP,due:x.open[0].work_date,status:'open',legacy:true,react:true});});
      E.weekly.forEach(q=>put(q,'weekly'));
      (E.campaigns||[]).filter(q=>!q.work_date||q.work_date<=t0).forEach(q=>put(q,'campaign'));
    }
  }
  // Completed work: anything logged for the agent on or after the day an item was due (or after a task was created) means it was worked.
  const lastLog=new Map();(S.data.recentActs||[]).forEach(a=>{const k=key(a.agent_name);if(a.act_date&&(!lastLog.has(k)||a.act_date>lastLog.get(k)))lastLog.set(k,a.act_date);});
  const worked=i=>{if(i.g==='transaction'||i.react||(i.action&&i.action.kind==='director_request'))return false;const l=lastLog.get(i.key);if(!l)return false;
    const from=i.action?String(i.action.created_at||'').slice(0,10)||i.due:i.due;return !!from&&l>=from;};
  const badName=i=>!String(i.agent||'').trim()||/^(none|null|undefined)(\s+(none|null|undefined))?$/i.test(String(i.agent).trim());
  // One row per agent (transaction calls stay per file); the highest-priority item wins and the rest are counted on it.
  const sorted=items.filter(i=>!badName(i)&&!worked(i)).sort((a,b)=>GROUP_ORDER.indexOf(a.g)-GROUP_ORDER.indexOf(b.g)||String(a.due).localeCompare(String(b.due)));
  const keep=new Map(),out=[];
  sorted.forEach(i=>{const k=i.g==='transaction'?'tx|'+i.key+'|'+i.objective+'|'+i.reason:i.key;
    if(keep.has(k)){const w=keep.get(k);if(i.g!=='weekly')w.more=(w.more||0)+1;return;}keep.set(k,i);out.push(i);});
  return out;
}
function updateBadge(){const el=document.getElementById('rm27DailyCount');if(!el||!S.loaded)return;const n=worklist(EMP).filter(i=>i.due<=todayISO()&&i.g!=='weekly').length;el.hidden=!n;el.textContent=n;}
function taskRow(i){
  // Every button acts on this agent: Log opens guided outreach for them; transaction calls go to the call log on the Today board.
  const btn=i.react&&window.rmReactivation?'<button class="btn sm" data-react="'+esc(i.agent)+'">Log</button><button class="lnk" data-agent="'+esc(i.agent)+'">Profile</button>':
    i.g==='transaction'?'<button class="btn sm" data-legacy="week">Call</button>':
    i.queue||i.legacy?'<button class="btn sm" data-outreach="'+esc(i.agent)+'">Log</button><button class="lnk" data-agent="'+esc(i.agent)+'">Profile</button>':
    '<button class="btn sm" data-outreach="'+esc(i.agent)+'"'+(i.action?' data-completes="'+esc(i.action.id)+'"':'')+'>Log</button>'+(i.action?'<button class="lnk" data-done="'+esc(i.action.id)+'" title="Mark done">Done</button>':'');
  const late=i.due<todayISO();
  const note=i.g==='emergency'||i.g==='critical'?clean(i.reason).replace(/^(Emergency|Critical) · /,''):i.birthday||i.legacy?clean(String(i.reason||'').replace(/\s*\[[A-Z_]+:[^\]]*\]/g,'')):'';
  return '<div class="task g-'+i.g+'">'+avatar(i.agent,i.tier)+'<div class="tx"><div class="t"><a href="#" data-agent="'+esc(i.agent)+'">'+esc(nm(i.agent))+'</a>'+tierPill(i.tier)+(i.more?'<small class="muted" title="Other open items for this agent are folded into this one"> +'+i.more+' more</small>':'')+'</div>'+
    '<div class="m">'+esc(clean(i.objective))+(note?' · '+esc(note):'')+'</div></div><div class="due'+(late?' late':'')+'"><b>'+(i.g==='weekly'?'This week':late?'Overdue':esc(fmtD(i.due).replace(/, \d{4}$/,'')))+'</b><small>'+esc(i.owner)+' · '+(i.status==='in_progress'?'In progress':'Open')+'</small></div><div class="acts noprint">'+btn+'</div></div>';
}

// Always-visible status of the core call cadences, so they stay in sight even when all done.
function coreStatus(list){
  const M=S.data.morning; if(!M||!M.tx||!M.exec)return '';
  const n=g=>list.filter(i=>i.g===g).length;
  const calls=k=>M.tx.calls.filter(c=>c.kind===k).length;
  const ok=M.exec.complete!==false;
  const part=(label,open,verified)=>'<span class="cs'+(open?' open':!verified?' wait':'')+'">'+esc(label)+' '+(open?'<b>'+open+' open</b>':verified?'✓':'· checking…')+'</span>';
  return '<div class="corestat">'+part('New contract calls',calls('contract'),true)+part('CTC calls',calls('ctc'),true)+part('4-week campaigns',n('campaign'),ok)+part('Follow-ups',n('followup'),ok)+'</div>';
}
/* ---------- Home ---------- */
function vHome(){
  const sig=scoped(), t=todayISO(), ms=monthStart(t), wl=worklist(S.scope==='team'?null:EMP).filter(i=>i.due<=Act.addBusinessDays(t,2)||i.g==='emergency'||i.g==='critical');
  const counts={};wl.forEach(i=>counts[i.g]=(counts[i.g]||0)+1);
  const pr=['emergency','critical','overdue','meeting','planning','personal','development','operational'].filter(g=>counts[g]).map(g=>'<button class="pc pc-'+g+'" data-daily="'+g+'"><span class="ic">'+ICON[g]+'</span><b>'+counts[g]+'</b>'+esc(GROUP_LABEL[g])+'</button>').join('')+'<button class="pc pc-prospecting" data-daily="prospecting"><span class="ic">'+ICON.prospecting+'</span><b>60 min</b>Prospecting · 25+ calls</button>';
  const sigOk=!!S.data.signals, refOk=!!S.data.referrals;
  const active=sigOk?sig.filter(s=>s.active_partner).length:null;
  const leads=refOk&&sigOk?refsBetween(ms,t,s=>S.scope==='team'||(s&&s.owner===EMP)).n:null;
  const planDone=S.data.plans?(S.data.plans||[]).filter(p=>p.status==='completed'&&(S.scope==='team'||(S.byKey.get(p.agent_key)||{}).owner===EMP)).length:null;
  const react=refOk&&sigOk?reactivated(ms,t).filter(r=>S.scope==='team'||r.s.owner===EMP).length:null;
  const tile=(id,v,label,drill,err)=>'<div class="tile metric m-'+id+'" role="button" tabindex="0" data-drill="'+drill+'">'+infoBtn(id)+(v==null?'<b class="na">Unavailable</b><span>'+esc(label)+'</span><span class="err">'+esc(err||'Could not load')+'</span>':'<b>'+v+'</b><span>'+esc(label)+'</span>')+'</div>';
  const band=b=>{const n=sigOk?sig.filter(s=>s.category===b).length:null;const c=Risk.CATEGORIES[b];return '<div class="tile band-'+b+'" role="button" tabindex="0" data-drill="risk:'+b+'">'+(n==null?'<b class="na">Unavailable</b>':'<b>'+n+'</b>')+'<span>'+esc(c.label)+'</span><small>'+esc(c.range||'')+'</small></div>';};
  const insuff=sigOk?sig.filter(s=>s.category==='insufficient_history').length:0;
  const top=wl.slice(0,5);
  const must=wl.filter(i=>MUST_DO.includes(i.g)&&i.g!=='weekly'), rest=wl.filter(i=>!MUST_DO.includes(i.g));
  const dueNow=wl.filter(i=>i.due<=t&&i.g!=='weekly').length;
  const mustCounts=MUST_DO.filter(g=>counts[g]&&g!=='weekly').map(g=>counts[g]+' '+GROUP_LABEL[g].toLowerCase()).join(' · ');
  return '<section class="hero"><div><p class="hello">'+esc(greeting())+(S.scope==='team'?'':', '+EMP)+'</p><h2>'+(dueNow?dueNow+' thing'+(dueNow===1?'':'s')+' need you today':'You\'re all caught up')+'</h2></div>'+scopeToggle()+'</section>'+
  (S.scope==='team'?'':'<div class="card mustdo"><div class="cardhead"><h3>Must do today</h3>'+(mustCounts?'<span class="muted">'+esc(mustCounts)+'</span>':'')+'</div>'+coreStatus(wl)+
    (S.err.morning?'<p class="warn">Transaction calls and campaign touches couldn\'t load here. <button class="lnk" data-legacy="week">Open Today board</button></p>':
     must.length?must.slice(0,8).map(taskRow).join('')+(must.length>8?'<p><button class="lnk" data-go="daily">See all '+must.length+'</button></p>':''):(S.data.morning&&S.data.morning.exec&&S.data.morning.exec.complete===false?'<p class="muted">Still checking the Today board…</p>':'<p class="muted">No transaction calls, campaign touches or follow-ups due.</p>'))+(counts.weekly?'<p class="wk"><button class="lnk" data-daily="weekly">'+counts.weekly+' weekly Realtor call'+(counts.weekly===1?'':'s')+' this week →</button></p>':'')+'</div>')+
  '<div class="card"><div class="cardhead"><h3>Relationships to recover and grow</h3>'+(rest.length>4?'<button class="lnk" data-go="daily">Open Daily Work</button>':'')+'</div>'+(rest.length?rest.slice(0,4).map(taskRow).join(''):'<p class="muted">Nothing due right now.</p>')+'</div>'+
  '<div class="grid4">'+tile('active',active,'Active partners','active',S.err.signals)+tile('leads',leads,'Referred leads this month','leads',S.err.referrals||S.err.signals)+tile('plans',planDone,'Business plans done','plans',S.err.plans)+tile('react',react,'Reactivated this month','react',S.err.referrals||S.err.signals)+'</div>'+
  '<div class="card" style="margin-top:14px"><div class="cardhead"><h3>Relationship health</h3><button class="info" style="position:static" data-info="risk" aria-label="How risk is calculated">i</button></div><div class="grid4">'+['early_warning','needs_attention','critical','emergency'].map(band).join('')+'</div></div>'+
  (S.err.sync?'<p class="warn">Recovery cases could not be refreshed. <button class="lnk" data-act="reload">Try again</button></p>':'')+freshLine();
}
function scopeToggle(){return '<div class="row noprint"><select data-scope aria-label="Scope"><option value="mine"'+(S.scope==='mine'?' selected':'')+'>My portfolio</option><option value="team"'+(S.scope==='team'?' selected':'')+'>Whole team</option></select></div>';}

/* ---------- drill-down drawer ---------- */
function drill(id){
  const t=todayISO(), ms=S.month||monthStart(t), me=monthEnd(ms), sig=scoped();
  let title='',rows=[],cols=['Agent','Tier','Owner','Detail'];
  const r=(s,detail)=>[s.agent_name,s.tier||'—',s.owner||'—',detail];
  if(id==='active'){title='Active Realtor partners';rows=sig.filter(s=>s.active_partner).map(s=>r(s,s.last_referral?'Last referral '+fmtD(s.last_referral):'Active per Power BI'));}
  else if(id==='leads'||id==='rleads'){const from=id==='leads'?monthStart(t):ms,to=id==='leads'?t:me;title='Referred leads '+fmtD(from)+' – '+fmtD(to);const {per}=refsBetween(from,to,s=>S.scope==='team'||(s&&s.owner===EMP));rows=[...per].map(([k,n])=>{const s=S.byKey.get(k)||{agent_name:k};return r(s,n+' referred lead'+(n>1?'s':''));}).sort((a,b)=>parseInt(b[3])-parseInt(a[3]));}
  else if(id==='plans'||id.startsWith('plan:')){const st=id.split(':')[1]||'completed';title='Business planning · '+PLAN[st][0];rows=(S.data.plans||[]).filter(p=>p.status===st).map(p=>{const s=S.byKey.get(p.agent_key)||{agent_name:p.agent_name||p.agent_key};return r(s,(p.completed_on?'Completed '+fmtD(p.completed_on):p.scheduled_for?'Scheduled '+fmtD(p.scheduled_for):p.invited_on?'Invited '+fmtD(p.invited_on):'')+' · '+p.total_meetings+' meeting(s)');});}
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
const F={q:'',tier:'',lp:'',owner:'',risk:'',plan:'',active:'current',cat:''};
function dirRows(){
  return (S.data.signals||[]).filter(s=>{
    if(F.active==='current'&&s.category==='excluded'&&!/inactive relationship/i.test(s.exclusion||''))return false;
    if(F.active==='active'&&!s.active_partner)return false;if(F.active==='inactive'&&s.active_partner)return false;
    if(F.q&&!key(s.display_name+' '+s.agent_name).includes(key(F.q)))return false;
    if(F.tier&&(s.tier||'None')!==F.tier)return false;if(F.lp&&(s.lp||'None')!==F.lp)return false;if(F.owner&&(s.owner||'None')!==F.owner)return false;
    if(F.risk&&s.category!==F.risk)return false;if(F.plan&&((S.planBy.get(s.agent_key)||{}).status||'not_approached')!==F.plan)return false;
    if(F.cat&&(s.relationship_type||'realtor')!==F.cat)return false;return true;
  }).sort((a,b)=>(Risk.CATEGORIES[a.category].rank-Risk.CATEGORIES[b.category].rank)||String(a.display_name).localeCompare(b.display_name));
}
function opt(v,l,sel){return '<option value="'+esc(v)+'"'+(v===sel?' selected':'')+'>'+esc(l)+'</option>';}
function vDirectory(){
  if(!S.data.signals)return '<h2>Agent Directory</h2>'+unavailable('signals');
  const sig=S.data.signals, uniq=f=>[...new Set(sig.map(f))].sort();
  const rows=dirRows();
  return '<section class="hero slim"><div><h2>Agent Directory</h2></div></section><div class="filters noprint">'+
   '<input type="search" placeholder="Search agents" data-f="q" value="'+esc(F.q)+'" aria-label="Search agents">'+
   '<select data-f="tier" aria-label="Tier">'+opt('','All tiers',F.tier)+uniq(s=>s.tier||'None').map(v=>opt(v,v,F.tier)).join('')+'</select>'+
   '<select data-f="risk" aria-label="Relationship risk">'+opt('','All risk levels',F.risk)+Object.keys(Risk.CATEGORIES).map(k=>opt(k,Risk.CATEGORIES[k].label,F.risk)).join('')+'</select>'+
   '<details class="more"'+(F.lp||F.owner||F.plan||F.cat||F.active!=='current'?' open':'')+'><summary>More filters</summary><div class="filters">'+   '<select data-f="lp" aria-label="Loan Partner">'+opt('','All LPs',F.lp)+uniq(s=>s.lp||'None').map(v=>opt(v,v,F.lp)).join('')+'</select>'+
   '<select data-f="owner" aria-label="Relationship owner">'+opt('','All RMs',F.owner)+uniq(s=>s.owner||'None').map(v=>opt(v,v,F.owner)).join('')+'</select>'+
   '<select data-f="plan" aria-label="Business planning">'+opt('','All planning statuses',F.plan)+Object.keys(PLAN).map(k=>opt(k,PLAN[k][0],F.plan)).join('')+'</select>'+
   '<select data-f="active" aria-label="Status">'+opt('current','Current roster',F.active)+opt('active','Active partners',F.active)+opt('inactive','Not currently active',F.active)+opt('all','Everything incl. archived',F.active)+'</select>'+
   '<select data-f="cat" aria-label="Partner category">'+opt('','All categories',F.cat)+uniq(s=>s.relationship_type||'realtor').map(v=>opt(v,v.replace(/_/g,' '),F.cat)).join('')+'</select></div></details></div>'+
   '<p class="muted">'+rows.length+' agents</p><div class="card tw" style="padding:4px 8px"><table><thead><tr><th>Agent</th><th>Tier</th><th class="hide-sm">Assigned LP</th><th class="hide-sm">Contact</th><th>Relationship</th><th>Last referral</th><th class="hide-sm">Business planning</th><th class="hide-sm">Next action</th></tr></thead><tbody>'+
   rows.slice(0,400).map(s=>{const p=S.planBy.get(s.agent_key),ps=p?p.status:'not_approached',n=S.nextBy.get(s.agent_key);
     return '<tr class="click" data-agent="'+esc(s.agent_name)+'"><td><span class="who">'+avatar(s.display_name,s.tier)+'<b>'+esc(nm(s.display_name))+'</b></span>'+(s.do_not_contact?' <span class="chip">Do not contact</span>':'')+'</td><td>'+(tierPill(s.tier)||'—')+'</td><td class="hide-sm">'+esc(s.lp||'—')+'</td><td class="hide-sm contact">'+contactCell(S.profBy.get(key(s.agent_name)))+'</td><td><span class="chip '+s.category+'">'+esc(Risk.CATEGORIES[s.category].label)+'</span>'+(s.active_partner?'':' <span class="muted" style="font-size:11.5px">not active</span>')+'</td><td>'+(s.last_referral?esc(fmtD(s.last_referral))+'<br><span class="muted">'+s.days_since_referral+' days</span>':'<span class="muted">None verified</span>')+'</td><td class="hide-sm"><span class="chip '+PLAN[ps][1]+'">'+esc(PLAN[ps][0])+'</span></td><td class="hide-sm">'+(n?esc(L.relabel(n.title))+'<br><span class="muted">'+esc(n.owner)+' · '+esc(fmtD(n.due_date))+'</span>':'<span class="muted">—</span>')+'</td></tr>';}).join('')+
   '</tbody></table>'+(rows.length>400?'<p class="muted">Showing the first 400. Narrow the search to see more.</p>':'')+'</div>'+tools('directory');
}

function contactCell(p){p=p||{};const ph=String(p.phone||'').trim(),em=String(p.email||'').trim();
  if(!ph&&!em)return '<span class="muted">Not on file</span>';
  return (ph?'<a href="tel:'+esc(ph.replace(/[^0-9+]/g,''))+'" data-stop>'+esc(ph)+'</a>':'')+(ph&&em?'<br>':'')+(em?'<a href="mailto:'+esc(em)+'" data-stop>'+esc(em)+'</a>':'');}
/* ---------- Agent profile ---------- */
async function openProfile(name,openSection){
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
  const body='<div class="qa noprint">'+[['logact','Log activity'],['outreach','Log outreach'],['meeting','Schedule meeting'],['planning','Business planning'],['personal','Personal touchpoint'],['commitment','Add commitment'],['concern','Flag concern']].map(([k,l])=>'<button data-qa="'+k+'" data-name="'+esc(s.agent_name)+'">'+l+'</button>').join('')+'</div>'+
   (s.do_not_contact?'<section><p class="err"><b>Do not contact.</b> '+esc(prof.outreach_suppressed_reason||'Outreach is suppressed for this agent.')+'</p></section>':'')+
   sec('contact','Contact',dl([['Phone',prof.phone?'<a href="tel:'+esc(String(prof.phone).replace(/[^0-9+]/g,''))+'">'+esc(prof.phone)+'</a>':'<span class="muted">Not on file</span>'],['Email',prof.email?'<a href="mailto:'+esc(prof.email)+'">'+esc(prof.email)+'</a>':'<span class="muted">Not on file</span>'],['Brokerage',esc(prof.brokerage||'—')],['Address',prof.address?esc(prof.address):'<span class="muted">Not on file</span>']])+'<p><button class="lnk" data-legacy="contacts">Edit contact details</button></p>')+
   sec('overview','Relationship overview',dl([['Relationship risk','<span class="chip '+s.category+'">'+esc(Risk.CATEGORIES[s.category].label)+'</span> '+esc(s.category==='excluded'?s.exclusion:Risk.explain(s))],['Active partner',s.active_partner?'Yes':'No'],['Last verified referral',s.last_referral?esc(fmtD(s.last_referral))+' ('+s.days_since_referral+' days)':'None verified'],['Last closing (Power BI)',esc(fmtD(s.latest_close))],['Last meaningful conversation',esc(fmtD(prof.last_meaningful_contact_date))],['Relationship owner',esc(s.owner||'Unassigned')],['Assigned LP',esc(s.lp||'—')],['Category',esc((s.relationship_type||'realtor').replace(/_/g,' '))],['Documented reason for slowdown',esc(prof.reduced_activity_reason||'Not documented yet')]]))+
   sec('planning','Business planning',planForm(s,plan))+
   sec('production','Production and trends',dl([['Tier (Power BI)',esc(s.tier||'—')],['Closings past year',esc(prof.closes_past_year??'—')],['Leads past year',esc(prof.total_leads_past_year??'—')],['Referrals last 30 days',esc(s.referrals_30)],['Referrals prior 90 days',esc(s.referrals_prior_90)+' (avg '+esc(s.prior_monthly_avg)+'/month)']])+
     '<div class="bar" aria-label="Verified referrals by month">'+months.map(([k,n])=>'<div style="text-align:center"><i style="height:'+Math.round(n/mx*48+2)+'px" title="'+n+'"></i><small class="muted">'+k.slice(5)+'</small></div>').join('')+'</div>'+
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
  '<label>Status<br><select name="status">'+Object.keys(PLAN).map(k=>opt(k,PLAN[k][0],p.status)).join('')+'</select></label>'+
  '<div class="grid4" style="grid-template-columns:repeat(3,minmax(0,1fr))">'+f('invited_on','Invitation date','date')+f('scheduled_for','Scheduled meeting','date')+f('completed_on','Completed meeting','date')+f('leader','Meeting leader')+f('participants','Participants')+f('revisit_on','Revisit date (if deferred)','date')+f('owner','Assigned owner')+f('due_date','Next action due','date')+'</div>'+
  f('next_action','Next action')+f('business_goals','Realtor business goals','area')+f('growth_opportunities','Growth opportunities','area')+f('agreed_commitments','Agreed commitments','area')+
  '<button class="btn" type="submit">Save business planning</button></form>';
}
function caseForm(s,c){
  if(!c)return '<p class="muted">No open recovery case. Cases open automatically at 60 days of verified referral inactivity and escalate to emergency at 90 days.</p>'+(s.category==='early_warning'||s.category==='needs_attention'?'<p>'+esc(Risk.explain(s))+'</p>':'');
  const manual=['action_needed','outreach_underway','recovery_plan_active','relationship_improving','closed_nurture'];
  return '<form data-caseform="'+esc(c.id)+'"><p><span class="chip '+esc(c.severity||'')+'">'+esc((c.severity||'').replace(/^./,x=>x.toUpperCase()))+'</span> case opened '+esc(fmtD(String(c.opened_at).slice(0,10)))+(c.origin&&/backlog/.test(c.origin)?' <span class="muted">(existing inactivity at go-live)</span>':'')+' · Status <b>'+esc(CASE_STATUS[c.recovery_status])+'</b>'+(c.recovered_referral_date?' · verified referral '+esc(fmtD(c.recovered_referral_date)):'')+'</p>'+
   '<dl class="kv"><dt>Owner</dt><dd>'+esc(c.owner||'—')+'</dd><dt>Initial action due</dt><dd>'+esc(fmtD(c.initial_action_due))+'</dd>'+(c.severity==='emergency'?'<dt>Director approval</dt><dd>'+(c.director_approved_at?'Approved by '+esc(c.director_approved_by)+' '+esc(fmtT(c.director_approved_at)):'<span class="warn">Waiting for Director review</span>')+'</dd><dt>Next internal review</dt><dd>'+esc(fmtD(c.next_review_due))+'</dd>':'')+(c.last_review_note?'<dt>Last review</dt><dd>'+esc(c.last_review_note)+'</dd>':'')+'</dl>'+
   '<label>Recovery objective<br><input name="objective" style="width:100%" value="'+esc(c.objective||'')+'" placeholder="e.g. Restore one referral per month by March"></label>'+
   '<label style="display:block;margin-top:6px">Reason for reduced activity<br><select name="reason"><option value="">Not documented yet</option>'+Act.REASONS.map(r=>opt(r,r,c.reduced_activity_reason||'')).join('')+'</select></label>'+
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
function openOutreach(name,opts={}){
  const s=S.byName.get(key(name))||(S.data.signals||[]).find(x=>x.agent_key===key(name));
  if(!s){toast_('Agent not found','error');return;}
  if(s.do_not_contact&&!opts.allowDnc){toast_('This agent asked for no further outreach. Only a relationship status change can be logged.','error');}
  const c=S.caseBy.get(key(s.agent_name)), st={group:null,outcome:null,actions:[],client_key:uid()};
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
      if(st.group!=='Unable to connect'){h+='<label>Reason for reduced activity<br><select data-k="reason"><option value="">Not discussed</option>'+Act.REASONS.map(r=>opt(r,r,st.reason||'')).join('')+'</select></label>';}
      if(st.outcome==='Business planning completed'){h+='<div class="grid4" style="grid-template-columns:1fr 1fr">'+['participants:Participants','goals:Realtor business goals','growth:Growth opportunities','commitments:Agreed commitments'].map(x=>{const [k,l]=x.split(':');return '<label>'+l+'<br><textarea data-k="'+k+'">'+esc(st[k]||'')+'</textarea></label>';}).join('')+'</div>';}
      if(c&&meaningful){h+='<label style="display:block;margin-top:6px">Recovery strategy for this '+esc(c.severity)+' case<br><textarea data-k="strategy" placeholder="What we will do to restore the partnership">'+esc(st.strategy||c.strategy||'')+'</textarea></label>';}
      h+='<p class="q">3. What are we doing next?</p><p class="muted">Recommended for "'+esc(st.outcome)+'". Keep the ones that fit; each becomes a real task.</p>'+
        st.actions.map((a,i)=>'<div class="act'+(a.on?'':' off')+'"><label class="row"><input type="checkbox" data-on="'+i+'"'+(a.on?' checked':'')+'> <b>'+esc(a.strategy||'Custom')+'</b></label><div class="g"><input data-a="'+i+'" data-f="title" value="'+esc(a.title)+'" aria-label="Action"><input data-a="'+i+'" data-f="owner" value="'+esc(a.owner)+'" aria-label="Owner"'+(a.type==='director_review'||a.type==='classification_review'?' readonly':'')+'><input type="date" data-a="'+i+'" data-f="due" value="'+esc(a.due)+'" aria-label="Due date"></div><input data-a="'+i+'" data-f="detail" value="'+esc(a.detail)+'" style="width:100%;margin-top:6px" aria-label="Details"><div class="fx">On save: '+esc(a.effect)+'</div></div>').join('')+
        '<button type="button" class="btn ghost sm" data-addcustom>+ Add a custom action</button>';
      h+='<p class="q">4. When and who owns it?</p><p class="muted">Each action above has its own owner and due date.</p><div class="row" style="margin-top:10px"><button class="btn" type="button" data-save>Save outreach</button><span data-msg></span></div>';
    }
    pad.innerHTML=h;
  };
  pad.addEventListener('click',e=>{
    const g=e.target.closest('[data-g]'),o=e.target.closest('[data-o]');
    if(g){st.group=g.dataset.g;st.outcome=null;st.actions=[];draw();}
    else if(o){st.outcome=o.dataset.o;st.actions=Act.recommend({outcome:st.outcome,risk:s.category,employee:EMP,today:todayISO()}).map((a,i)=>({...a,on:i===0}));draw();}
    else if(e.target.closest('[data-addcustom]')){st.actions.push({key:'custom'+st.actions.length,type:'custom',strategy:'',title:'',detail:'',owner:EMP,due:Act.addBusinessDays(todayISO(),3),effect:Act.ACTION_TYPES.custom.effect,on:true});draw();}
    else if(e.target.closest('[data-save]'))save(e.target.closest('[data-save]'));
  });
  pad.addEventListener('input',e=>{const t=e.target;if(t.dataset.k)st[t.dataset.k]=t.value;if(t.dataset.a!=null)st.actions[+t.dataset.a][t.dataset.f]=t.value;if(t.dataset.on!=null){st.actions[+t.dataset.on].on=t.checked;t.closest('.act').classList.toggle('off',!t.checked);}});
  pad.addEventListener('change',e=>{const t=e.target;if(t.dataset.k)st[t.dataset.k]=t.value;if(t.dataset.on!=null){st.actions[+t.dataset.on].on=t.checked;t.closest('.act').classList.toggle('off',!t.checked);}if(t.dataset.a!=null)st.actions[+t.dataset.a][t.dataset.f]=t.value;});
  async function save(btn){
    const msg=pad.querySelector('[data-msg]');
    const p=Act.payload({...st,agent_name:s.agent_name,employee:EMP,risk:s.category,days:s.days_since_referral,completes_action_id:opts.completes||'',actions:st.actions.filter(a=>a.on)});
    const errs=Act.validate(p);if(errs.length){msg.innerHTML='<span class="err">'+esc(errs[0])+'</span>';return;}
    btn.disabled=true;msg.textContent='Saving…';
    try{const r=await rpc('rm2027_save_outreach',{p});
      if(!r||!r.activity_id)throw new Error('Save was not confirmed');
      msg.innerHTML='<span>Saved · activity #'+esc(r.activity_id)+'</span>';
      toast_('Outreach saved with '+p.actions.length+' next action'+(p.actions.length>1?'s':''),'success');
      closeDrawer();await load(true);rerender();
    }catch(err){btn.disabled=false;msg.innerHTML='<span class="err">Not saved: '+esc(err.message)+'. Your entries are still here — try again (it will not duplicate).</span>';}
  }
  draw();
}

/* ---------- quick actions ---------- */
function quickAction(kind,name){
  const s=S.byName.get(key(name));if(!s)return;
  if(kind==='outreach')return openOutreach(name);
  if(kind==='planning')return openProfile(name,'planning');
  const cfg={meeting:{t:'Schedule meeting',k:'meeting',type:'break_bread',title:'Coffee or lunch meeting',strategy:'Strengthen team connection'},personal:{t:'Personal touchpoint',k:'action',type:'personal_touch',title:'Personal touchpoint',strategy:'Strengthen team connection'},commitment:{t:'Add commitment',k:'commitment',type:'resources',title:'',strategy:'Help grow their business'},concern:{t:'Flag concern',k:'resolution',type:'resolve_concern',title:'Resolve the Realtor\'s concern',strategy:'Listen and resolve'}}[kind];
  const v=openDrawer(cfg.t+' · '+nm(s.display_name),'<form class="pad" style="padding:14px" data-quick="'+kind+'">'+
   (kind==='meeting'?'<label>Meeting type<br><select name="title">'+['Coffee or lunch meeting','Team or office meeting','Business planning meeting','LP introduction meeting','Education or event'].map(x=>opt(x,x,'')).join('')+'</select></label>':'<label>Specific action<br><input name="title" style="width:100%" required value="'+esc(cfg.title)+'"></label>')+
   '<label style="display:block;margin-top:8px">Details / purpose<br><textarea name="detail" required></textarea></label>'+
   (kind==='concern'?'<label style="display:block;margin-top:8px">Concern type<br><select name="reason">'+opt('','Choose','')+['Service concerns','Communication concerns','Working with another lender','Lack of engagement','Unknown'].map(r=>opt(r,r,'')).join('')+'</select></label><label class="row" style="margin-top:8px"><input type="checkbox" name="escalate"> Escalate to the Director</label>':'')+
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
   '<div class="grid4">'+BANDS.map(b=>'<div class="tile band-'+b+'" role="button" tabindex="0" data-drill="risk:'+b+'"><b>'+(S.data.signals?sig.filter(s=>s.category===b).length:'—')+'</b><span>'+esc(Risk.CATEGORIES[b].label+' · '+Risk.CATEGORIES[b].range)+'</span></div>').join('')+'</div>'+
   '<div class="card" style="margin-top:14px"><h3>Recovery progress</h3><div class="prio">'+statusCounts+'</div>'+(S.err.cases?unavailable('cases'):'')+
   '<h3 style="margin-top:10px">Emergency · 90+ days <span class="muted" style="font-weight:400">— Director visibility, weekly internal review</span></h3>'+(em.length?'<div class="tw"><table>'+head+'<tbody>'+caseRows(em)+'</tbody></table></div>':'<p class="muted">None.</p>')+
   '<h3 style="margin-top:14px">Critical · 60–89 days</h3>'+(cr.length?'<div class="tw"><table>'+head+'<tbody>'+caseRows(cr)+'</tbody></table></div>':'<p class="muted">None.</p>')+'</div>'+
   '<details class="card"><summary>Early warning and needs attention ('+ew.length+')</summary>'+(ew.length?ew.map(s=>'<p><a href="#" data-agent="'+esc(s.agent_name)+'">'+esc(nm(s.display_name))+'</a> <span class="chip '+s.category+'">'+esc(Risk.CATEGORIES[s.category].label)+'</span><br><span class="muted">'+esc(Risk.explain(s))+'</span></p>').join(''):'<p class="muted">None.</p>')+'</details>'+
   '<div class="card"><h3>2027 business planning</h3><div class="grid5">'+
     [['plan:completed',done,'Agents completed (unique)'],['plan:invited',inv,'Invited / awaiting response'],['plan:scheduled',sch,'Meetings scheduled'],['',eligible.length?Math.round(done/eligible.length*100)+'%':'—','Completion rate (of '+eligible.length+' eligible)'],['',approached?Math.round(done/approached*100)+'%':'—','Conversion (completed ÷ approached)']].map(([d,n,l])=>'<div class="tile"'+(d?' role="button" tabindex="0" data-drill="'+d+'"':'')+'><b>'+n+'</b><span>'+esc(l)+'</span></div>').join('')+
     '</div><p class="muted">'+totalMeet+' total planning meetings (repeat meetings counted here, not in unique completions). Filter the Agent Directory by planning status for the full list.</p><button class="btn ghost sm" data-dirplan>Open planning list in Agent Directory</button></div>'+
   '<details class="card"><summary>Growth opportunities ('+opps.length+')</summary>'+(opps.length?opps.map(([k,t])=>{const s=S.byKey.get(k)||{agent_name:k};return '<p><a href="#" data-agent="'+esc(s.agent_name)+'">'+esc(nm(s.display_name||s.agent_name))+'</a> — '+esc(t)+'</p>';}).join(''):'<p class="muted">None documented yet. Growth opportunities come from planning meetings and outreach outcomes.</p>')+'</details>'+
   '<details class="card"><summary>Verified reactivations (last 90 days)</summary>'+(()=>{const l=reactivated(new Date(Date.parse(todayISO())-90*864e5).toISOString().slice(0,10),todayISO());return l.length?l.map(x=>'<p><a href="#" data-agent="'+esc(x.s.agent_name)+'">'+esc(nm(x.s.display_name))+'</a> — referral '+esc(fmtD(x.date))+' after '+x.gap+' days</p>').join(''):'<p class="muted">None verified.</p>';})()+'</details>'+tools('retention');
}

/* ---------- Daily Work ---------- */
let dailyFilter='';
function vDaily(){
  const list=worklist(S.scope==='team'?null:EMP).filter(i=>!dailyFilter||i.g===dailyFilter);
  const groups=GROUP_ORDER.filter(g=>list.some(i=>i.g===g));
  const cold=S.data.coldToday?S.data.coldToday.length:null;
  const grp=g=>{const items=list.filter(i=>i.g===g);return '<details class="grp g-'+g+'"'+((MUST_DO.includes(g)&&g!=='weekly')||items.length<=8||dailyFilter===g?' open':'')+'><summary><span class="ic">'+(ICON[g]||ICON.other)+'</span>'+esc(GROUP_LABEL[g])+'<span class="n">'+items.length+'</span></summary>'+items.map(taskRow).join('')+'</details>';};
  return '<section class="hero slim"><div><h2>Daily Work</h2></div>'+scopeToggle()+'</section>'+
   (S.err.morning&&S.scope!=='team'?'<p class="warn">Transaction calls and campaign touches couldn\'t load here. <button class="lnk" data-legacy="week">Open Today board</button></p>':'')+
   '<div class="card">'+(S.scope==='team'?'':coreStatus(list))+(groups.length?groups.map(grp).join(''):'<p class="muted">Nothing due in the next two business days.</p>')+(S.err.actions?unavailable('actions'):'')+'</div>'+
   '<div class="card" id="rm27Prospecting"><div class="cardhead"><h3>Prospecting</h3><span class="muted">60 min a day · 25+ calls · 100 referred leads a month · 80% scorecard'+(cold==null?'':' · '+cold+' session'+(cold===1?'':'s')+' today')+'</span></div><div class="row"><button class="btn sm" data-legacy="week">Open Today board</button><button class="btn ghost sm" data-legacy="log">Log calls</button></div></div>'+
   '<details class="card"><summary>Tuesday updates, CTC, new contracts and other tools</summary><div class="row" style="margin-top:8px">'+['week','tuesday','log','learn','followups'].filter(k=>document.getElementById('view-'+k)).map(k=>'<button class="btn ghost sm" data-legacy="'+k+'">'+esc(LEGACY_LABEL[k].replace(/ \(.*\)$/,''))+'</button>').join('')+'</div></details>';
}

/* ---------- Reporting ---------- */
function vReporting(){
  const t=todayISO(), ms=S.month||monthStart(t), me=monthEnd(ms), sig=S.data.signals||[];
  const prevMs=(()=>{const d=new Date(ms+'T12:00:00Z');d.setUTCMonth(d.getUTCMonth()-1);return d.toISOString().slice(0,10);})();
  const leads=S.data.referrals?refsBetween(ms,me).n:null, prevLeads=S.data.referrals?refsBetween(prevMs,monthEnd(prevMs)).n:null;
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
    '<dt>Referred leads this month</dt><dd>'+num(leads,'rleads')+(prevLeads!=null?' <span class="muted">vs '+prevLeads+' last month</span>':'')+'</dd>'+
    '<dt>Contracts and closings</dt><dd>'+(latest?esc(latest.pipe)+' files in pipeline · '+esc(latest.closed)+' closings in the past 12 months <span class="muted">(Power BI, '+esc(fmtD(String((S.data.importLog||[])[0].imported_at).slice(0,10)))+')</span>':'<span class="err">Unavailable</span>')+'</dd>'+
    '<dt>A/B/C distribution</dt><dd>'+(tiers?['Channel','A','B','C'].map(k=>'<a href="#" data-drill="tier:'+k+'">'+k+' '+tiers[k]+'</a>').join(' · ')+' = '+total+' agents in the Power BI report':'<span class="err">Unavailable</span>')+'</dd>'+
    '<dt>vs Nov 19 baseline</dt><dd>'+(tiers?'Baseline 128 agents (20 A · 21 B · 87 C). Now '+total+' ('+(total-128>=0?'+':'')+(total-128)+' net portfolio growth): A '+signed(tiers.A-20)+' · B '+signed(tiers.B-21)+' · C '+signed(tiers.C-87):'—')+'</dd>'+
    '<dt>Tier movement this month</dt><dd>'+(moves.length?moves.map(m=>esc(nm(m.agent_name)+' '+(m.from_tier||'no tier')+' → '+(m.to_tier||'no tier'))).join(' · '):'None recorded')+'</dd>'+
    '<dt>New Realtor relationships</dt><dd>'+num(cnt('New Realtor Meeting'),'meet:New Realtor Meeting')+' new Realtor meetings</dd></dl>'+
    (months.length?'<details><summary>Monthly history (Power BI tier mix, referred leads)</summary><div class="tw"><table><thead><tr><th>Month</th><th>Channel</th><th>A</th><th>B</th><th>C</th><th>Total</th><th>Referred leads</th></tr></thead><tbody>'+months.map(m=>'<tr><td>'+esc(m.month)+'</td><td>'+m.Channel+'</td><td>'+m.A+'</td><td>'+m.B+'</td><td>'+m.C+'</td><td>'+m.total+'</td><td>'+(S.data.referrals?refsBetween(m.month+'-01',monthEnd(m.month+'-01')).n:'—')+'</td></tr>').join('')+'</tbody></table></div></details>':'')+'</div>'+
  '<div class="card"><h3 class="q"><span class="qn">2</span>Which Realtors are slowing down or at risk?</h3><p>'+BANDS.map(b=>'<a href="#" data-drill="risk:'+b+':team">'+esc(Risk.CATEGORIES[b].label)+' '+sig.filter(s=>s.category===b).length+'</a>').join(' · ')+'</p>'+
    '<div class="tw"><table><thead><tr><th>Agent</th><th>Tier</th><th>Days since last referral</th><th>Feedback</th><th>Recovery strategy</th><th>Next action</th><th>Owner</th><th>Due date</th></tr></thead><tbody>'+riskRows.map(r=>'<tr class="click" data-agent="'+esc(r.agent)+'" data-sec="retention">'+[nm(r.display),r.tier,r.days,r.feedback,r.strategy,r.next,r.owner,fmtD(r.due)].map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div></div>'+
  '<div class="card"><h3 class="q"><span class="qn">3</span>What are we doing to prevent fallout?</h3><dl class="kv"><dt>Meaningful conversations</dt><dd>'+num(outs.filter(o=>o.meaningful).length,'outreach:meaningful')+' <span class="muted">(attempts without a conversation: '+num(outs.filter(o=>!o.meaningful).length,'outreach:attempt')+')</span></dd>'+
    '<dt>Meetings held</dt><dd>'+['Break Breads','Business Planning','Team Meeting','Strategic Partner Meeting','Retention Meeting'].map(ty=>esc(ty)+' '+num(cnt(ty),'meet:'+ty)).join(' · ')+'</dd>'+
    '<dt>Actions by strategy</dt><dd>'+(Object.keys(strat).length?Object.entries(strat).map(([k,n])=>esc(k)+' '+num(n,'strategy:'+k)).join(' · '):'None recorded this month')+'</dd>'+
    '<dt>Documented reasons</dt><dd>'+(Object.keys(reasons).length?Object.entries(reasons).sort((a,b)=>b[1]-a[1]).map(([k,n])=>esc(k)+' '+num(n,'reason:'+k)).join(' · '):'No open cases')+'</dd></dl>'+
    '</div>'+
  '<div class="card"><h3 class="q"><span class="qn">4</span>Which relationships are we recovering?</h3><p>'+Object.keys(CASE_STATUS).map(k=>esc(CASE_STATUS[k])+' '+num(cases.filter(c=>c.recovery_status===k).length,'cases:'+k)).join(' · ')+'</p>'+
    '<p>Verified reactivations this month: '+num(S.data.referrals?react.length:null,'rreact')+' <span class="muted">(new referral after 90+ days without one)</span></p></div>'+
  '<div class="card"><h3 class="q"><span class="qn">5</span>How are we developing and growing partnerships?</h3><p>2027 business planning: <a href="#" data-drill="plan:completed">'+plans.filter(p=>p.status==='completed').length+' agents completed</a> · <a href="#" data-drill="plan:scheduled">'+plans.filter(p=>p.status==='scheduled').length+' scheduled</a> · <a href="#" data-drill="plan:invited">'+plans.filter(p=>p.status==='invited').length+' invited</a> · '+plans.reduce((n,p)=>n+Number(p.total_meetings||0),0)+' total meetings</p>'+
    '<p>Relationship development this month: '+['Break Breads','Team Meeting','Partner Meeting','Co-hosted Event'].map(ty=>esc(ty)+' '+num(cnt(ty),'meet:'+ty)).join(' · ')+'</p></div>'+
  snapshotsHtml()+tools('reporting');
}
const signed=n=>(n>=0?'+':'')+n;
function parseImport(r){if(!r)return null;const o={};String(r.source_app||'').split(';').forEach(p=>{const [k,v]=p.split('=');if(v!==undefined&&/^\d+$/.test(v))o[k]=+v;});return 'A' in o?o:null;}
function monthlyTiers(){const by=new Map();(S.data.importLog||[]).forEach(r=>{const m=String(r.imported_at).slice(0,7),p=parseImport(r);if(p&&!by.has(m))by.set(m,{month:m,Channel:p.Channel||0,A:p.A,B:p.B,C:p.C,total:(p.Channel||0)+p.A+p.B+p.C});});return [...by.values()].slice(0,12);}
function riskTable(){
  return (S.data.signals||[]).filter(s=>s.category==='critical'||s.category==='emergency'||s.category==='early_warning'||s.category==='needs_attention').sort((a,b)=>b.days_since_referral-a.days_since_referral).map(s=>{
    const c=S.caseBy.get(key(s.agent_name)), nx=S.nextBy.get(s.agent_key), fb=S.feedbackBy.get(s.agent_key);
    return {agent:s.agent_name,display:s.display_name,tier:s.tier||'—',days:s.days_since_referral,feedback:fb?fb.learned:(c&&c.reduced_activity_reason)||'Not yet captured',strategy:c&&c.strategy||'Not yet set',next:nx?L.relabel(nx.title):'—',owner:nx?nx.owner:s.owner||'—',due:nx?nx.due_date:null,category:s.category};});
}
function snapshotsHtml(){const sn=S.data.snapshots||[];return '<details class="card"><summary>Monthly snapshots ('+sn.length+')</summary>'+(sn.length?'<div class="tw"><table><thead><tr><th>Month</th><th>Captured</th><th>Active partners</th><th>Referred leads</th><th>Early</th><th>Needs attention</th><th>Critical</th><th>Emergency</th><th>Plans completed</th></tr></thead><tbody>'+sn.map(x=>{const m=x.metrics||{},r=m.risk||{};return '<tr><td>'+esc(String(x.month).slice(0,7))+'</td><td>'+esc(fmtT(x.captured_at))+'</td><td>'+esc(m.active_partners)+'</td><td>'+esc(m.referred_leads_mtd)+'</td><td>'+esc(r.early_warning)+'</td><td>'+esc(r.needs_attention)+'</td><td>'+esc(r.critical)+'</td><td>'+esc(r.emergency)+'</td><td>'+esc(m.business_plans_completed)+'</td></tr>';}).join('')+'</tbody></table></div>':'')+'<p class="muted">Saved automatically each month, starting December 2026.</p></details>';}
function exportCsv(){
  const rows=[['Agent','Tier','Days since last referral','Risk','Feedback','Recovery strategy','Next action','Owner','Due date']].concat(riskTable().map(r=>[nm(r.display),r.tier,r.days,Risk.CATEGORIES[r.category].label,r.feedback,r.strategy,r.next,r.owner,r.due||'']));
  const csv=rows.map(r=>r.map(v=>'"'+String(v==null?'':v).replace(/"/g,'""')+'"').join(',')).join('\r\n');
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='RM-leadership-report-'+(S.month||monthStart(todayISO())).slice(0,7)+'.csv';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},500);
}

/* ---------- events ---------- */
async function onClick(e){
  const t=e.target;
  const info=t.closest('[data-info]');if(info){e.preventDefault();e.stopPropagation();const tile=info.closest('.tile')||info.parentNode;const old=tile.querySelector('.pop');document.querySelectorAll('.rm27 .pop').forEach(p=>p.remove());if(!old){tile.style.position='relative';tile.insertAdjacentHTML('beforeend',infoHtml(info.dataset.info));}return;}
  if(!t.closest('.pop'))document.querySelectorAll('.rm27 .pop').forEach(p=>p.remove());
  const rx=t.closest('[data-react]');if(rx&&rx.closest('.rm27')){e.preventDefault();try{window.rmReactivation.open('all',rx.dataset.react);}catch(err){window.switchTab('week');}return;}
  if(t.closest('a[data-stop]'))return;
  const el=t.closest('[data-drill],[data-agent],[data-legacy],[data-go],[data-daily],[data-outreach],[data-done],[data-qa],[data-complete],[data-act],[data-export],[data-print],[data-dirplan]');
  if(!el||!el.closest('.rm27'))return;
  if(el.matches('a'))e.preventDefault();
  if(el.dataset.drill)return drill(el.dataset.drill);
  if(el.dataset.outreach!==undefined){closeDrawer();return openOutreach(el.dataset.outreach,{completes:el.dataset.completes});}
  if(el.dataset.qa==='logact'){const n=el.dataset.name;closeDrawer();window.switchTab('log');setTimeout(()=>{const i=document.getElementById('agentInput');if(i){i.value=n;i.dispatchEvent(new Event('input',{bubbles:true}));i.focus();}},150);return;}
  if(el.dataset.qa)return quickAction(el.dataset.qa,el.dataset.name);
  if(el.dataset.agent){return openProfile(el.dataset.agent,el.dataset.sec);}
  if(el.dataset.legacy){closeDrawer();return window.switchTab(el.dataset.legacy);}
  if(el.dataset.go)return go(el.dataset.go);
  if(el.dataset.daily!==undefined){dailyFilter=el.dataset.daily==='prospecting'?'':el.dataset.daily;go('daily');if(el.dataset.daily==='prospecting')setTimeout(()=>{const p=document.getElementById('rm27Prospecting');if(p)p.scrollIntoView();},50);return;}
  if(el.dataset.act==='reload'){S.loaded=false;return render(current);}
  if(el.dataset.export!==undefined)return exportCsv();
  if(el.dataset.print!==undefined)return window.print();
  if(el.dataset.dirplan!==undefined){F.plan='';F.active='current';go('directory');return;}
  if(el.dataset.done){const ev=prompt('What was completed? (required)');if(!ev||!ev.trim())return;try{await rpc('rm2027_update_action',{p:{id:el.dataset.done,status:'done',evidence:ev,by:EMP}});toast_('Marked done','success');await load(true);rerender();}catch(err){toast_('Not saved: '+err.message,'error');}return;}
  if(el.dataset.complete){const inp=document.querySelector('[data-ev="'+el.dataset.complete+'"]');const ev=inp&&inp.value.trim();if(!ev){inp&&inp.focus();toast_('Describe what was done first','error');return;}
    el.disabled=true;try{await rpc('rm2027_update_action',{p:{id:el.dataset.complete,status:'done',evidence:ev,by:EMP}});toast_('Completed','success');const nmA=document.querySelector('#rm27Drawer [data-qa]');await load(true);rerender();if(nmA)openProfile(nmA.dataset.name,'commitments');}catch(err){el.disabled=false;toast_('Not saved: '+err.message,'error');}}
}
document.addEventListener('change',async e=>{
  const t=e.target;if(!t.closest||!t.closest('.rm27'))return;
  if(t.matches('[data-scope]')){S.scope=t.value;return rerender();}
  if(t.matches('[data-f]')&&t.closest('.filters')){F[t.dataset.f]=t.value;const pos=t.selectionStart;render('directory');return;}
  if(t.matches('[data-month]')){S.month=t.value?t.value+'-01':null;return render('reporting');}
  if(t.matches('[data-resched]')){try{await rpc('rm2027_update_action',{p:{id:t.dataset.resched,status:'open',due_date:t.value,by:EMP}});toast_('Due date updated','success');await load(true);rerender();}catch(err){toast_('Not saved: '+err.message,'error');}}
});
let qTimer;document.addEventListener('input',e=>{const t=e.target;if(t.matches&&t.matches('.filters [data-f="q"]')){clearTimeout(qTimer);qTimer=setTimeout(()=>{F.q=t.value;render('directory').then(()=>{const i=document.querySelector('.filters [data-f="q"]');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length);}});},250);}});
document.addEventListener('submit',async e=>{
  const f=e.target;if(!f.closest||!f.closest('.rm27'))return;
  const btn=f.querySelector('button[type=submit]');
  const data=Object.fromEntries(new FormData(f).entries());
  let fn,p;
  if(f.dataset.planform){fn='rm2027_save_business_plan';p={...data,agent_name:f.dataset.planform,by:EMP};}
  else if(f.dataset.caseform){fn='rm2027_update_case';p={...data,id:f.dataset.caseform,by:EMP};}
  else if(f.dataset.prefform){fn='rm2027_save_preferences';p={...data,agent_name:f.dataset.prefform};}
  else return;
  e.preventDefault();btn.disabled=true;const old=btn.textContent;btn.textContent='Saving…';
  try{const r=await rpc(fn,{p});if(!r)throw new Error('Save was not confirmed');toast_('Saved','success');const name=f.dataset.planform||f.dataset.prefform||(document.querySelector('#rm27Drawer [data-qa]')||{}).dataset?.name;const sec=f.closest('details')&&f.closest('details').dataset.sec;await load(true);rerender();if(name)openProfile(name,sec);}
  catch(err){btn.disabled=false;btn.textContent=old;toast_('Not saved: '+err.message,'error');}
});

/* ---------- boot ---------- */
function boot(){
  if(!Risk||!Act)return console.warn('RM 2027 modules missing');
  if(typeof directorMode==='function'&&directorMode())return; // Director route keeps its own view
  if(!document.getElementById('view-week')||typeof window.switchTab!=='function')return setTimeout(boot,300);
  buildShell();
  const h=(location.hash||'').slice(1), start=TABS.some(t=>t[0]===h)?h:'home';
  go(start);
  load().then(()=>{updateBadge();});
  setInterval(()=>{if(document.visibilityState==='visible'&&!document.getElementById('rm27Drawer')&&!document.querySelector('.rm27 :focus')){load(true).then(rerender);}},5*60*1000);
}
let execTimer=0;window.addEventListener('rm-exec-open-work',()=>{clearTimeout(execTimer);execTimer=setTimeout(async()=>{if(!S.loaded||!window.rmExecOpenWork)return;try{S.data.morning={exec:window.rmExecOpenWork,tx:await window.rmReadOpenTransactionCalls()};S.err.morning=null;}catch(e){}if(current==='home'||current==='daily')rerender();else updateBadge();},400);});
window.RM2027={load,state:S,go,openProfile,openOutreach,worklist,riskTable};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(boot,0));else setTimeout(boot,0);
})();
