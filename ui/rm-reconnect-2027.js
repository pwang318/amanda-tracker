/* RM 2027 Reconnect list — Phase 3b of retiring the old layer.
 * "Catch before they fall off": Amanda's C / ungraded Realtors 60–89 days since a referral, plus the 90+ day
 * reactivation list, shown inside Realtor Relationships. Rules copied verbatim from the old Reconnect screen:
 *   - before each load the 60–89 day list is refreshed from shared Power BI (rmV454SyncAtRisk, unchanged)
 *   - reconnect_agents ordered by grade then days; internal LO and strategic partners excluded
 *   - same status / grade / stage / sort / search filters and Hot-Warm-Cold labels by tier
 *   - same saves: Log outreach (+ marked contacted), Mark contacted, Undo/Restore, Remove (reason),
 *     bulk mark contacted / snooze / remove; edit contact opens the shared contact editor
 * Exposes window.RM27Reconnect = {load, list, summary, html, actions…}. */
(function(root){
'use strict';
const TABLE='reconnect_agents';
const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const lc=s=>(s||'').trim().toLowerCase();
const G={get strategicAffiliates(){return typeof WP76_STRATEGIC_AFFILIATE_NAMES!=='undefined'?WP76_STRATEGIC_AFFILIATE_NAMES:new Set();},
  get NOTES_REQUIRED_TYPES(){return typeof NOTES_REQUIRED_TYPES!=='undefined'?NOTES_REQUIRED_TYPES:[];},get NOTES_MANDATORY_NO_MIN(){return typeof NOTES_MANDATORY_NO_MIN!=='undefined'?NOTES_MANDATORY_NO_MIN:[];},
  get MIN(){return typeof MIN_NOTE_WORDS!=='undefined'?MIN_NOTE_WORDS:10;},get ACT_TYPE_OPTIONS(){return typeof ACT_TYPE_OPTIONS!=='undefined'?ACT_TYPE_OPTIONS:'<option>Reconnect Outreach</option>';}};
const INTERNAL=new Set(['jennifer galik']);
const internal=n=>INTERNAL.has(lc(n));
const words=s=>typeof root.countWords==='function'?root.countWords(s):String(s||'').trim().split(/\s+/).filter(Boolean).length;
const today=()=>typeof root.today==='function'?root.today():new Date().toISOString().slice(0,10);
const toast=(m,t,d)=>{try{root.toast&&root.toast(m,t,d)}catch(e){}};
const proper=s=>typeof root.properCase==='function'?root.properCase(s):s;
const cleanNote=n=>typeof root.v301CleanVisibleActivityNote==='function'?root.v301CleanVisibleActivityNote(n):n;
const sb=(p,o)=>root.sbFetch(p,o);
const shownNote=n=>String(cleanNote(n)||'').replace(/\[[A-Z0-9_]+(?::[^\]]*)?\]/g,' ').replace(/\s+/g,' ').trim();

const RC_SORTS=[['stage','Catch before fall-off first'],['grade','Grade, then days silent'],['days_desc','Days (longest first)'],['days_asc','Days (newest first)'],['closes','Closes past year'],['name','Agent name (A–Z)'],['name-desc','Agent name (Z–A)']];
const RC_SORT_KEY='rm_relationship_reconnect_sort_v1';
function validRcSort(v){return RC_SORTS.some(([key])=>key===v)?v:'stage'}
function readRcSort(){try{return validRcSort(localStorage.getItem(RC_SORT_KEY))}catch(e){return 'stage'}}
const R={data:[],inactive:new Set(),strategic:new Set(),profiles:null,lpTouch:{},loaded:false,error:null,uploaded:null,
  f:{grade:'all',urgency:'all',status:'active',sort:readRcSort(),q:''},sel:new Set(),open:null,mode:null,limit:60};

async function load(){
  try{
    if(typeof root.rmV454SyncAtRisk==='function')await root.rmV454SyncAtRisk();
    const [rows,lpCalls]=await Promise.all([sb(TABLE+'?select=*&order=grade.asc.nullslast,days_since.desc&limit=500'),sb('call_logs?select=agent_name,call_date,lp&order=call_date.desc&limit=2000').catch(()=>[])]);
    try{R.profiles=null;const roster=await root.rm470LoadAllProfiles();const m=new Map();for(const p of roster){const k=String(p.agent_name||'').trim().replace(/\s+/g,' ').toLowerCase();if(k)m.set(k,m.has(k)?null:p);}R.profiles=m;
      R.inactive=new Set(roster.filter(r=>r.relationship_status==='inactive').map(r=>lc(r.agent_name)));
      R.strategic=new Set(roster.filter(r=>String(r.relationship_type||'').toLowerCase()==='strategic_partner').map(r=>lc(r.agent_name)));G.strategicAffiliates.forEach(n=>R.strategic.add(n));}
    catch(e){R.inactive=new Set();R.strategic=new Set(G.strategicAffiliates);}
    R.lpTouch={};(lpCalls||[]).forEach(c=>{const k=lc(c.agent_name);if(!R.lpTouch[k]){const days=c.call_date?Math.round((new Date()-new Date(c.call_date+'T12:00:00'))/86400000):null;R.lpTouch[k]={lp:c.lp,date:c.call_date,days};}});
    R.data=(rows||[]).filter(r=>!internal(r.agent_name)&&!R.strategic.has(lc(r.agent_name)));
    R.uploaded=((rows||[]).find(r=>r.uploaded_at)||{}).uploaded_at||null;R.loaded=true;R.error=null;
  }catch(e){R.error=e.message||'Could not load';}
  return R;
}
const rosterOff=r=>internal(r.agent_name)||R.inactive.has(lc(r.agent_name))||R.strategic.has(lc(r.agent_name));
function summary(){
  const active=R.data.filter(r=>(r.status==='active'||!r.status)&&(!r.grade||r.grade==='C')&&!rosterOff(r));
  return {total:active.length,atRisk:active.filter(r=>Number(r.days_since)>=60&&Number(r.days_since)<90).length,contacted:R.data.filter(r=>r.status==='contacted').length,removed:R.data.filter(r=>r.status==='removed').length};
}
function list(f){
  f=f||R.f;let l=[...R.data];
  if(f.status==='active')l=l.filter(r=>(!r.status||r.status==='active')&&!rosterOff(r));
  else if(f.status==='contacted')l=l.filter(r=>r.status==='contacted');
  else if(f.status==='removed')l=l.filter(r=>r.status==='removed');
  else l=l.filter(r=>!((!r.status||r.status==='active')&&rosterOff(r)));
  if(f.grade!=='all'){if(f.grade==='U')l=l.filter(r=>!r.grade);else l=l.filter(r=>r.grade===f.grade);}
  l=l.filter(r=>r.status==='removed'||r.status==='contacted'||!r.grade||r.grade==='C');
  if(f.urgency==='at_risk')l=l.filter(r=>Number(r.days_since)>=60&&Number(r.days_since)<90);else if(f.urgency==='reactivate')l=l.filter(r=>Number(r.days_since)>=90);
  const q=(f.q||'').toLowerCase();if(q)l=l.filter(r=>(r.agent_name||'').toLowerCase().includes(q)||(r.email||'').toLowerCase().includes(q));
  const go={Channel:0,A:1,B:2,C:3,null:4,undefined:4};
  if(f.sort==='stage')l.sort((a,b)=>{const sa=Number(a.days_since)>=60&&Number(a.days_since)<90?0:1,sb2=Number(b.days_since)>=60&&Number(b.days_since)<90?0:1;return sa-sb2||(sa===0?(b.days_since||0)-(a.days_since||0):(b.closes_past_year||0)-(a.closes_past_year||0)||(a.days_since||0)-(b.days_since||0));});
  else if(f.sort==='grade')l.sort((a,b)=>{const gd=(go[a.grade]??3)-(go[b.grade]??3);return gd!==0?gd:(b.days_since||0)-(a.days_since||0);});
  else if(f.sort==='days_desc')l.sort((a,b)=>(b.days_since||0)-(a.days_since||0));
  else if(f.sort==='days_asc')l.sort((a,b)=>(a.days_since||0)-(b.days_since||0));
  else if(f.sort==='closes')l.sort((a,b)=>(b.closes_past_year||0)-(a.closes_past_year||0));
  else if(f.sort==='name'||f.sort==='name-desc')l.sort((a,b)=>(f.sort==='name-desc'?-1:1)*String(a.agent_name||'').localeCompare(String(b.agent_name||''),'en-US',{sensitivity:'base',numeric:true}));
  const active=l.filter(r=>!r.status||r.status==='active'),contacted=l.filter(r=>r.status==='contacted'),removed=l.filter(r=>r.status==='removed');
  const groups=[];
  if(active.length){
    if(f.sort==='stage'){const risk=active.filter(r=>Number(r.days_since)>=60&&Number(r.days_since)<90),re=active.filter(r=>Number(r.days_since)>=90),other=active.filter(r=>Number(r.days_since)<60||!Number.isFinite(Number(r.days_since)));
      if(risk.length)groups.push(['Catch before they fall off · 60–89 days',risk,'active']);if(re.length)groups.push(['Reactivate · 90+ days',re,'active']);if(other.length)groups.push(['Review',other,'active']);}
    else if(f.sort==='grade'){[['A','A-tier — highest priority'],['B','B-tier'],['C','C-tier — lower priority, work these last']].forEach(([g,t])=>{const x=active.filter(r=>r.grade===g);if(x.length)groups.push([t,x,'active']);});const u=active.filter(r=>!r.grade);if(u.length)groups.push(['No tier set',u,'active']);}
    else groups.push(['',active,'active']);
  }
  if(contacted.length&&(f.status==='all'||f.status==='contacted'))groups.push(['Contacted this cycle',contacted,'contacted']);
  if(removed.length&&(f.status==='all'||f.status==='removed'))groups.push(['Removed / no engage',removed,'removed']);
  return groups;
}
const BOUNDS={Channel:{hot:60,warm:120},A:{hot:60,warm:120},B:{hot:90,warm:150},C:{hot:120,warm:180}};
function daysLabel(days,grade){if(!days)return ['No date','cold'];const b=BOUNDS[grade]||BOUNDS.C;if(days<=b.hot)return [days+'d overdue','hot'];if(days<=b.warm)return [days+'d due soon','warm'];return [days+'d','cold'];}

/* ---- saves (same records as before) ---- */
const now=()=>new Date().toISOString();
const row=id=>R.data.find(r=>r.id===id);
async function patch(id,body){await sb(TABLE+'?id=eq.'+id,{method:'PATCH',prefer:'return=minimal',body:JSON.stringify(body)});const r=row(id);if(r)Object.assign(r,body);}
const markContacted=id=>patch(id,{status:'contacted',contacted_at:now()});
const markActive=id=>patch(id,{status:'active',contacted_at:null,removed_reason:null});
const remove=(id,reason)=>patch(id,{status:'removed',removed_reason:reason||null,removed_at:now()});
async function saveLog(id,agentName,v,confirmFn){
  const actType=v.type,outcome=v.outcome,fu=v.followup||null,notes=String(v.notes||'').trim()||null;confirmFn=confirmFn||(m=>root.confirm(m));
  if(!outcome)throw new Error('Select an outcome first.');
  if(outcome==='Requires follow-up'&&!fu)throw new Error('Set a follow-up date.');
  if(outcome==='Needs manager attention'&&words(notes)<G.MIN)throw new Error("Explain what's being escalated (min "+G.MIN+' words).');
  if(G.NOTES_REQUIRED_TYPES.indexOf(actType)>=0&&words(notes)<G.MIN)throw new Error(actType+' needs notes (min '+G.MIN+' words).');
  if(G.NOTES_MANDATORY_NO_MIN.indexOf(actType)>=0&&words(notes)<1)throw new Error(actType+' needs a note before saving.');
  // Checked before anything is written, so a refused note never marks the agent contacted.
  const thin=root.RM27Notes&&root.RM27Notes.check({act_type:actType,outcome,notes,follow_up_date:fu});if(thin)throw new Error(thin);
  try{const ex=await sb('amanda_activities?agent_name=ilike.'+encodeURIComponent(agentName)+'&act_type=eq.'+encodeURIComponent(actType)+'&act_date=eq.'+today()+'&limit=1');
    if(ex&&ex.length>0&&!confirmFn('⚠️ '+actType+' is already logged for '+agentName+' today.\n\nIf this was the SAME touch, cancel and edit the existing activity instead of creating a duplicate.\n\nLog another separate activity anyway?'))return false;}
  catch(e){console.warn('Reconnect duplicate check could not run:',e);}
  const stamp=now();
  await Promise.all([sb('amanda_activities',{method:'POST',body:JSON.stringify({agent_name:agentName,act_type:actType,act_date:today(),outcome,follow_up_date:fu,notes})}),
    sb(TABLE+'?id=eq.'+id,{method:'PATCH',prefer:'return=minimal',body:JSON.stringify({status:'contacted',contacted_at:stamp})})]);
  const r=row(id);if(r){r.status='contacted';r.contacted_at=stamp;}
  try{root.loadWeek&&root.loadWeek();}catch(e){}try{root.dispatchEvent(new Event('rm-exec-open-work'));}catch(e){}
  return true;
}
async function bulk(kind,ids,arg){
  if(kind==='contacted'){const t=now();await Promise.all(ids.map(id=>sb(TABLE+'?id=eq.'+id,{method:'PATCH',prefer:'return=minimal',body:JSON.stringify({status:'contacted',contacted_at:t})})));ids.forEach(id=>{const r=row(id);if(r){r.status='contacted';r.contacted_at=t;}});}
  if(kind==='remove'){const t=now();await Promise.all(ids.map(id=>sb(TABLE+'?id=eq.'+id,{method:'PATCH',prefer:'return=minimal',body:JSON.stringify({status:'removed',removed_at:t})})));ids.forEach(id=>{const r=row(id);if(r)r.status='removed';});}
  if(kind==='snooze'){const names=ids.map(id=>(row(id)||{}).agent_name).filter(Boolean);for(const n of names)await root.snoozeAgent(n,arg);}
}
function snoozeDate(input){const p=String(input||'').trim().toLowerCase();const lds=d=>typeof root.localDateStr==='function'?root.localDateStr(d):d.toISOString().slice(0,10);
  if(p==='tomorrow')return lds(new Date(Date.now()+86400000));
  if(p==='thursday'){const dow=new Date().getDay();const diff=((4-dow)+7)%7||7;return lds(new Date(Date.now()+diff*86400000));}
  if(/^\d{4}-\d{2}-\d{2}$/.test(p))return p;return null;}

/* ---- UI inside Realtor Relationships ---- */
function contactHtml(r){
  const k=String(r.agent_name||'').trim().replace(/\s+/g,' ').toLowerCase();
  if(!R.profiles)return '<span class="muted">Contact details unavailable — refresh</span>';
  if(R.profiles.has(k)&&!R.profiles.get(k))return '<span class="muted">Multiple matching profiles — verify in Contacts</span>';
  const p=R.profiles.get(k);if(p&&(p.do_not_contact||p.relationship_status==='inactive'||p.display_name==='__HIDDEN__'))return '<span class="muted">Contact restricted — review profile</span>';
  const phone=String(p?p.phone||'':r.phone||'').trim(),email=String(p?p.email||'':r.email||'').trim(),dial=phone.replace(/[^0-9+]/g,'');
  const pOk=/^\+?\d{7,15}$/.test(dial),eOk=/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email);
  return (pOk?'<a href="tel:'+esc(dial)+'">'+esc(phone)+'</a> · <a href="sms:'+esc(dial)+'">Text</a>':'<span class="muted">No phone</span>')+' · '+(eOk?'<a href="mailto:'+esc(email)+'">'+esc(email)+'</a>':'<span class="muted">No email</span>')+' <button class="lnk" type="button" data-rca="contact" data-id="'+r.id+'">Edit</button>';
}
function rowHtml(r,st){
  const [dl,dc]=daysLabel(r.days_since,r.grade),lt=R.lpTouch[lc(r.agent_name)],id=r.id;
  const last=r.last_interaction_type?(r.last_interaction_type+(r.last_interaction_date?' — '+r.last_interaction_date:'')):'No prior interaction';
  const closes=r.closes_past_year?r.closes_past_year+' close'+(r.closes_past_year!==1?'s':'')+(r.volume_past_year?' / $'+Number(r.volume_past_year).toLocaleString():''):'';
  const name=typeof root.resolvedDisplayName==='function'?root.resolvedDisplayName(r.agent_name):r.agent_name;
  let acts='';
  if(st!=='removed'){acts+='<button class="btn sm" type="button" data-rca="log" data-id="'+id+'">Log outreach</button>';acts+=st!=='contacted'?'<button class="btn ghost sm" type="button" data-rca="contacted" data-id="'+id+'">Mark contacted</button>':'<button class="btn ghost sm" type="button" data-rca="active" data-id="'+id+'">Undo</button>';acts+='<button class="btn ghost sm danger" type="button" data-rca="remove" data-id="'+id+'">Remove</button>';}
  else acts='<button class="btn ghost sm" type="button" data-rca="active" data-id="'+id+'">Restore</button>';
  let h='<div class="rc27-row" data-rcid="'+id+'">'+(st!=='removed'?'<input type="checkbox" class="rc27-sel" data-id="'+id+'"'+(R.sel.has(id)?' checked':'')+' aria-label="Select '+esc(r.agent_name)+'">':'<span></span>')+
    '<div class="rc27-main"><div><b>'+esc(root.rmFormatPartnerName?root.rmFormatPartnerName(name):name)+'</b> <span class="chip">'+esc(r.grade||'?')+'</span> <span class="chip rc27-'+dc+'">'+esc(dl)+'</span>'+(st==='contacted'?' <span class="chip green">✓ Contacted</span>':'')+(st==='removed'?' <span class="chip">Removed</span>':'')+'</div>'+
    '<div class="muted sm">Last lead: '+esc(last)+(closes?' · '+esc(closes):'')+' · '+(lt?'LP ('+esc(lt.lp)+'): '+lt.days+'d ago':'LP: no calls logged')+'</div>'+
    (st!=='removed'?'<div class="sm">'+contactHtml(r)+'</div>':'')+(shownNote(r.notes)?'<div class="muted sm">'+esc(shownNote(r.notes))+'</div>':'')+'</div><div class="rc27-act">'+acts+'</div>';
  if(R.open===id&&R.mode==='log')h+='<div class="rc27-form"><label>Activity<select data-rcf="type">'+G.ACT_TYPE_OPTIONS+'</select></label><label>Outcome<select data-rcf="outcome"><option value="">Outcome…</option><option>Positive</option><option>Meeting Scheduled</option><option>Requires follow-up</option><option>Needs manager attention</option><option>Remove / No Further Contact</option></select></label><label>Follow-up<input type="date" data-rcf="followup"></label><label class="full">Notes<textarea rows="2" data-rcf="notes" placeholder="Pull up RETR first — mention a recent sale in your opener"></textarea></label><div class="full row"><button class="btn sm" type="button" data-rca="savelog" data-id="'+id+'">Save &amp; mark contacted</button><button class="btn ghost sm" type="button" data-rca="cancel">Cancel</button><span class="errc sm" data-rcerr></span></div></div>';
  if(R.open===id&&R.mode==='remove')h+='<div class="rc27-form"><label class="full">Reason (optional — moved, retired, DNC…)<input data-rcf="reason"></label><div class="full row"><button class="btn sm danger" type="button" data-rca="confirmremove" data-id="'+id+'">Confirm remove</button><button class="btn ghost sm" type="button" data-rca="cancel">Cancel</button></div></div>';
  return h+'</div>';
}
function bodyHtml(){
  if(!R.loaded&&!R.error)return '<p class="muted">Loading the reconnect list…</p>';
  if(R.error)return '<p class="err">The reconnect list could not load — '+esc(R.error)+'. <button class="lnk" type="button" data-rca="reload">Try again</button></p>';
  const s=summary(),f=R.f,sel=(k,opts)=>'<select data-rcfilter="'+k+'"'+(k==='sort'?' aria-label="Sort reconnect list"':'')+'>'+opts.map(([v,l])=>'<option value="'+v+'"'+(f[k]===v?' selected':'')+'>'+l+'</option>').join('')+'</select>';
  const groups=list(),recent=R.data.filter(r=>r.status==='contacted').sort((a,b)=>String(b.contacted_at||'').localeCompare(String(a.contacted_at||''))).slice(0,5);
  let shown=0;const body=groups.map(([t,rows,st])=>{const part=rows.slice(0,Math.max(0,R.limit-shown));shown+=part.length;return part.length?(t?'<h4 class="rc27-sec">'+esc(t)+' ('+rows.length+')</h4>':'')+part.map(r=>rowHtml(r,st)).join(''):'';}).join('');
  const total=groups.reduce((a,g)=>a+g[1].length,0);
  return '<div class="grid4 rc27-sum"><div class="tile static"><b>'+s.total+'</b><span>On the list</span></div><div class="tile static"><b>'+s.atRisk+'</b><span>At risk · 60–89 days</span></div><div class="tile static"><b>'+s.contacted+'</b><span>Contacted this cycle</span></div><div class="tile static"><b>'+s.removed+'</b><span>Removed / no engage</span></div></div>'+
    '<div class="filters rc27-filters">'+sel('grade',[['all',"Amanda's C / ungraded"],['C','C-tier only'],['U','Ungraded']])+sel('urgency',[['all','All stages'],['at_risk','At risk — 60–89 days'],['reactivate','Reactivate — 90+ days']])+sel('status',[['active','Active only'],['contacted','Contacted'],['removed','Removed'],['all','Show all']])+sel('sort',RC_SORTS)+
    '<input type="search" data-rcfilter="q" placeholder="Search agent or email" value="'+esc(f.q)+'"><button class="btn ghost sm" type="button" data-rca="upload">Upload reconnect list</button><input type="file" accept=".xlsx,.xls" hidden id="rc27File"><span class="muted sm" id="rmV454UploadStatus">'+(R.uploaded?'Last synced '+esc(new Date(R.uploaded).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})):'')+'</span></div>'+
    (R.sel.size?'<div class="rc27-bulk"><b>'+R.sel.size+' selected</b><button class="btn sm" type="button" data-rca="bulkcontacted">Mark contacted</button><button class="btn ghost sm" type="button" data-rca="bulksnooze">Snooze…</button><button class="btn ghost sm danger" type="button" data-rca="bulkremove">Remove</button><button class="lnk" type="button" data-rca="clearsel">Clear</button></div>':'<div class="rc27-bulk quiet"><button class="lnk" type="button" data-rca="selectall">Select all visible</button></div>')+
    (recent.length?'<div class="rc27-undo muted sm">Recently marked contacted: '+recent.map(r=>'<button class="lnk" type="button" data-rca="active" data-id="'+r.id+'">Undo '+esc(proper(r.agent_name))+'</button>').join(' · ')+'</div>':'')+
    (body||'<p class="muted">No agents match these filters.</p>')+(total>shown?'<button class="btn ghost sm" type="button" data-rca="more">Show more ('+(total-shown)+')</button>':'');
}
function html(){const s=R.loaded?summary():null;return '<details class="card rc27" id="rm27Reconnect"'+(root.__rm27OpenReconnect?' open':'')+'><summary><h3>Reconnect list</h3><span class="muted">'+(s?s.atRisk+' to catch before they fall off · '+s.total+' on the list':'Catch Realtors before they fall off')+'</span></summary><div id="rm27ReconnectBody">'+(R.loaded||R.error?bodyHtml():'<p class="muted">Loading…</p>')+'</div></details>';}
function drafting(){const f=document.querySelector('#rm27Reconnect .rc27-form');return !!f&&([...f.querySelectorAll('input,textarea')].some(x=>String(x.value||'').trim())||f.contains(document.activeElement));}
function paint(force){const b=document.getElementById('rm27ReconnectBody');if(b&&(force||!drafting()))b.innerHTML=bodyHtml();const sm=document.querySelector('#rm27Reconnect > summary .muted');if(sm&&R.loaded){const s=summary();sm.textContent=s.atRisk+' to catch before they fall off · '+s.total+' on the list';}}
let loading=null;async function refresh(){if(loading)return loading;loading=load().finally(()=>{loading=null;});await loading;paint(false);}

document.addEventListener('click',async e=>{
  const b=e.target.closest&&e.target.closest('[data-rca]');if(!b||!b.closest('#rm27Reconnect'))return;e.preventDefault();
  const a=b.dataset.rca,id=b.dataset.id?Number(b.dataset.id):null,r=id!=null?row(id):null;
  try{
    if(a==='reload'){R.error=null;R.loaded=false;paint(true);return refresh();}
    if(a==='more'){R.limit+=60;return paint(true);}
    if(a==='cancel'){R.open=null;R.mode=null;return paint(true);}
    if(a==='log'||a==='remove'){R.open=id;R.mode=a;paint(true);const s=document.querySelector('#rm27Reconnect [data-rcid="'+id+'"] [data-rcf="type"]');if(s)s.value='Reconnect Outreach';return;}
    if(a==='contact'){if(typeof root.openContactModal!=='function')return;const k=String(r.agent_name||'').trim().replace(/\s+/g,' ').toLowerCase();if(!R.profiles||(R.profiles.has(k)&&!R.profiles.get(k)))return;const p=R.profiles.get(k);root._contactSaveCallback=()=>refresh();return root.openContactModal(p?p.agent_name:r.agent_name,p?undefined:r.phone,p?undefined:r.email);}
    if(a==='upload'){const i=document.getElementById('rc27File');if(i){i.onchange=async()=>{await root.rmV454ImportFile(i);await refresh();};i.click();}return;}
    if(a==='selectall'){document.querySelectorAll('#rm27Reconnect .rc27-sel').forEach(c=>R.sel.add(Number(c.dataset.id)));return paint(true);}
    if(a==='clearsel'){R.sel.clear();return paint(true);}
    b.disabled=true;
    if(a==='contacted'){await markContacted(id);toast('Marked as contacted ✓','success');}
    if(a==='active'){await markActive(id);toast('Back on the active Reconnect list ✓','success');}
    if(a==='confirmremove'){const box=b.closest('[data-rcid]');await remove(id,(box.querySelector('[data-rcf="reason"]')||{}).value.trim()||null);R.open=null;toast('Removed from reconnect list ✓','success');}
    if(a==='savelog'){const box=b.closest('[data-rcid]'),v=n=>(box.querySelector('[data-rcf="'+n+'"]')||{}).value||'';
      try{const ok=await saveLog(id,r.agent_name,{type:v('type'),outcome:v('outcome'),followup:v('followup'),notes:v('notes')});if(!ok){b.disabled=false;return;}R.open=null;toast(r.agent_name+' logged + marked contacted ✓','success');}
      catch(err){const s=box.querySelector('[data-rcerr]');if(s)s.textContent=err.message;b.disabled=false;return;}}
    const ids=[...R.sel];
    if(a==='bulkcontacted'){if(!ids.length||!root.confirm('Mark '+ids.length+' agent'+(ids.length!==1?'s':'')+' as contacted?')){b.disabled=false;return;}await bulk('contacted',ids);toast(ids.length+' marked as contacted ✓','success');R.sel.clear();}
    if(a==='bulkremove'){if(!ids.length||!root.confirm('Remove '+ids.length+' agent'+(ids.length!==1?'s':'')+' from the reconnect list? This can be undone individually via Restore.')){b.disabled=false;return;}await bulk('remove',ids);toast(ids.length+' removed ✓','success');R.sel.clear();}
    if(a==='bulksnooze'){const p=root.prompt('Snooze '+ids.length+' agent'+(ids.length!==1?'s':'')+' until when? Type: tomorrow, thursday, or a date like 2026-08-20');if(!p){b.disabled=false;return;}const d=snoozeDate(p);if(!d){toast("Didn't understand that date — try tomorrow, thursday, or YYYY-MM-DD",'error');b.disabled=false;return;}await bulk('snooze',ids,d);toast(ids.length+' agent'+(ids.length!==1?'s':'')+' snoozed until '+(typeof root.fmtDate==='function'?root.fmtDate(d):d),'success');R.sel.clear();}
    paint(true);
  }catch(err){toast('Failed: '+(err.message||err),'error');b.disabled=false;}
});
document.addEventListener('change',e=>{const t=e.target;if(!t.closest||!t.closest('#rm27Reconnect'))return;
  if(t.matches('.rc27-sel')){const id=Number(t.dataset.id);t.checked?R.sel.add(id):R.sel.delete(id);return paint(true);}
  if(t.matches('[data-rcfilter]')&&t.tagName==='SELECT'){if(t.dataset.rcfilter==='sort'){if(drafting()){t.value=R.f.sort;toast('Finish or cancel the current note before changing the sort.','warning');return;}R.f.sort=validRcSort(t.value);try{localStorage.setItem(RC_SORT_KEY,R.f.sort)}catch(_){}}else R.f[t.dataset.rcfilter]=t.value;R.limit=60;R.sel.clear();paint(true);}});
let qt;document.addEventListener('input',e=>{const t=e.target;if(!t.matches||!t.matches('#rm27Reconnect input[data-rcfilter="q"]'))return;clearTimeout(qt);qt=setTimeout(()=>{R.f.q=t.value;R.limit=60;const pos=t.selectionStart;paint(true);const i=document.querySelector('#rm27Reconnect input[data-rcfilter="q"]');if(i){i.focus();try{i.setSelectionRange(pos,pos);}catch(_){}}},250);});
document.addEventListener('toggle',e=>{if(e.target&&e.target.id==='rm27Reconnect'&&e.target.open&&!R.loaded&&!loading)refresh();},true);

root.loadReconnect=root.loadReconnect||(()=>refresh()); // the shared contact editor and imports call this after a save
root.RM27Reconnect={load,refresh,list,summary,html,paint,saveLog,markContacted,markActive,remove,bulk,snoozeDate,state:R,daysLabel};
})(window);
