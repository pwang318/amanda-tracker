(function(){
'use strict';
const STYLE = `
#rmGrowthHome{margin:12px 0 18px;padding:17px;background:#f3eefb;border:2px solid #ad96d4;border-radius:15px;color:#36224e}
#rmGrowthHome h2{font-size:18px;margin:0 0 4px}#rmGrowthHome p{margin:4px 0 12px;font-size:12px;line-height:1.5}
.rmGrowthHomeActions{display:flex;gap:8px;flex-wrap:wrap}
.rmGrowBtn{padding:9px 12px;border:0;border-radius:9px;background:#573281;color:white;font-weight:700;cursor:pointer;font-family:inherit}
.rmGrowBtn.alt{background:white;color:#573281;border:1px solid #a996c6}
#view-growth-command{max-width:1170px}
.rmGrowTop{background:linear-gradient(110deg,#43215f,#7855a3);color:#fff;border-radius:15px;padding:20px;margin-bottom:14px}
.rmGrowTop h2{margin:0 0 6px;font-size:25px}
.rmGrowTop p{margin:0;font-size:13px;line-height:1.5;color:#f2e8fa}
.rmGrowNotice{background:#fff3dc;border-left:4px solid #b78021;border-radius:8px;padding:10px 12px;font-size:12px;margin:10px 0}
.rmGrowStatGrid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:12px 0}
.rmGrowStat{background:#fff;border:1px solid #e7dcef;border-radius:10px;padding:13px;cursor:pointer}.rmGrowStat:hover,.rmGrowStat:focus{outline:2px solid #7855a3;outline-offset:2px}
.rmGrowStat strong{display:block;font-size:23px;color:#533078}.rmGrowStat span{font-size:11px;color:#63536f}
.rmGrowNav{display:flex;flex-wrap:wrap;gap:7px;margin:12px 0}
.rmGrowNav button{background:#fff;border:1px solid #cbbbdc;padding:10px 13px;border-radius:9px;cursor:pointer;font-family:inherit}
.rmGrowNav button.active{background:#573281;color:#fff}
.rmGrowList{background:#fff;border:1px solid #e6dceb;border-radius:12px;padding:14px;margin-top:10px}
.rmGrowList h3{font-size:17px;margin:0 0 7px}
.rmGrowTableWrap{overflow:auto}
.rmGrowTable{border-collapse:collapse;width:100%;min-width:560px}.rmGrowList>summary{cursor:pointer;font-weight:700}.rmGrowTop{background:#fff;color:#43215f;border:1px solid #e6dceb;padding:14px}.rmGrowTop p{color:#63536f}
.rmGrowTable th,.rmGrowTable td{padding:10px 8px;text-align:left;border-bottom:1px solid #eee9f3;font-size:12px;vertical-align:top}
.rmGrowTable th{color:#533878;background:#f5effa}
.rmGrowTable tr:last-child td{border:0}
.rmGrowAgentLink{background:none;border:0;padding:0;color:#52318a;font:inherit;font-weight:750;text-align:left;text-decoration:underline;text-decoration-color:#c7b0df;text-underline-offset:3px;cursor:pointer}.rmGrowAgentLink:hover{color:#301757;text-decoration-color:#301757}.rmGrowAgentLink:focus-visible{outline:2px solid #7855a3;outline-offset:3px;border-radius:3px}
.rmGrowSmall{font-size:11px;color:#6b597b}
.rmGrowFilters{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}
.rmGrowFilters input,.rmGrowFilters select{font-size:12px;padding:9px;border:1px solid #d2c6dc;border-radius:8px;background:white}
.rmGrowFilters input{flex:1;min-width:150px}.rmGrowHelp{font-size:12px;line-height:1.6;color:#5b4971;margin:10px 0}.rmGrowHelp strong{color:#36224e}#rmGrowAdminAudit{margin:8px 0}#rmGrowAdminAudit summary{cursor:pointer;font-size:11px;color:#675578}#rmGrowMeta{padding:9px 12px;font-size:11px;margin-top:7px}
.rmGrowSteps{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}
.rmGrowSteps>div{background:#f5f0fa;border-radius:10px;padding:12px;font-size:12px;line-height:1.5}
@media(max-width:720px){.rmGrowStatGrid{grid-template-columns:repeat(2,1fr)}.rmGrowSteps{grid-template-columns:1fr}}
`;
const escape=(s)=>String(s===null||s===undefined?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key=s=>String(s||'').trim().toLowerCase().replace(/\s+/g,' ');
const rmNameLabel=value=>{
 const original=String(value||'').trim();
 if(typeof window.rmFormatPartnerName==='function')return window.rmFormatPartnerName(original);
 // Change presentation only: never alter IDs, source names or matching keys.
 return original.split(/(\s+|-|')/).map(part=>{
  if(!part||/^\s+$/.test(part)||part==='-'||part==="'")return part;
  if(/^(II|III|IV|Jr\.?|Sr\.?)$/i.test(part))return part.toUpperCase().replace('JR.','Jr.').replace('SR.','Sr.');
  if(part===part.toUpperCase()||part===part.toLowerCase()){
   const lower=part.toLocaleLowerCase('en-US');
   return lower.charAt(0).toLocaleUpperCase('en-US')+lower.slice(1);
  }
  return part;
 }).join('');
};
const date=s=>String(s||'').slice(0,10);
const todayKey=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const validDay=v=>/^\d{4}-\d{2}-\d{2}$/.test(date(v))&&Number.isFinite(Date.parse(date(v)+'T12:00:00'));
const dueType=p=>{const candidates=[date(p.growth_opportunity_deadline),date(p.followup)].filter(d=>validDay(d)&&d>='2026-12-07');if(!candidates.length)return 'none';const earliest=[...candidates].sort()[0],today=todayKey();return earliest<today?'overdue':earliest===today?'today':'future'};
const dueDate=p=>[date(p.growth_opportunity_deadline),date(p.followup)].filter(d=>validDay(d)&&d>='2026-12-07').sort()[0]||'';
const protectionReasons=p=>{const reasons=[];if(p.competitor_risk_flag)reasons.push('Competitor risk');if(p.daysNoLead===null)reasons.push('Last referral unknown — verify history');else if(p.daysNoLead>=90)reasons.push('90-day referral gap — review status');else if(p.daysNoLead>=60)reasons.push('Approaching 90-day referral cutoff ('+p.daysNoLead+' days)');else if(p.daysNoLead>=30)reasons.push('No lead in '+p.daysNoLead+' days');const contact=daysSince(p.last_contact);if(contact===null)reasons.push('Meaningful contact not recorded');else if(contact>=30)reasons.push('No meaningful contact in '+contact+' days');if(p.referral_leakage_notes)reasons.push('Referral leakage documented');if(p.satisfaction_rating!=null&&p.satisfaction_rating!==''&&Number.isFinite(Number(p.satisfaction_rating))&&Number(p.satisfaction_rating)<=2)reasons.push('Review low satisfaction rating');if(['overdue','today'].includes(dueType(p)))reasons.push('Follow-up or growth commitment due');if(reasons.length&&!String(p.recovery_plan||'').trim())reasons.push('Recovery plan missing');return reasons};
const attentionReason=p=>{const reasons=[];const due=dueType(p);if(due==='overdue')reasons.push('Overdue commitment or follow-up');else if(due==='today')reasons.push('Due today');if(p.competitor_risk_flag)reasons.push('Competitor/retention risk');if(p.daysNoLead===null)reasons.push('Last lead needs verification');else if(p.daysNoLead>=30)reasons.push('No recorded lead in '+p.daysNoLead+' days');const contact=daysSince(p.last_contact);if(contact===null)reasons.push('Meaningful contact not recorded');else if(contact>=30)reasons.push('No meaningful contact in '+contact+' days');if(p.closings===1)reasons.push('One closing away from B threshold');if(!String(p.next_growth_opportunity||'').trim())reasons.push('No growth action saved');return reasons.join(' · ')||'Maintain referral relationship'};
const todayRank=p=>{const due=dueType(p);return (due==='overdue'?10000:due==='today'?8000:0)+(p.competitor_risk_flag?4000:0)+(daysSince(p.last_contact)===null||daysSince(p.last_contact)>=30?900:0)+(p.closings===1?1200:0)+(p.daysNoLead!==null&&p.daysNoLead>=90?2400:p.daysNoLead!==null&&p.daysNoLead>=60?1900:p.daysNoLead!==null&&p.daysNoLead>=30?700:0)+(p.daysNoLead===null?300:0)+(!String(p.next_growth_opportunity||'').trim()?200:0)+p.score};
const safeNumber=n=>n===null||n===undefined||n===''||!Number.isFinite(Number(n))?null:Math.max(0,Number(n));
const state={breadHistory:[],faceEvents:[],loggedFollowups:[],profiles:[],rows:[],ownerMap:{},migrations:[],view:'protect',search:'',sort:'priority',tier:'all',loading:false,loaded:false,lastSeen:null,importLog:null};
const getTier=p=>{const t=String(p.powerbi_level||p.tier||'').trim().toUpperCase();return ['C','B','A','CHANNEL'].includes(t)?(t==='CHANNEL'?'Channel':t):null};
const getOwner=p=>{const v=String(state.ownerMap[key(p.agent_name)]?.rm||'').trim();return /^amanda$/i.test(v)?'Amanda':/^nyny$/i.test(v)?'Nyny':v&&!/^(__removed__|unassigned)$/i.test(v)?v:'Unassigned'};
function daysSince(value){const v=date(value);if(!/^\d{4}-\d{2}-\d{2}$/.test(v))return null;const t=Date.parse(v+'T12:00:00');return Number.isFinite(t)?Math.max(0,Math.floor((Date.now()-t)/86400000)):null}
function action(p){if(dueType(p)==='overdue')return 'Overdue: complete the agreed follow-up, confirm the next referral step, and log the result';
if(dueType(p)==='today')return 'Due today: contact the agent, confirm the commitment, and log the next step';
if(p.competitor_risk_flag)return 'Protect: identify the issue, agree on a recovery action and follow-up date';
if(p.daysNoLead!==null&&p.daysNoLead>=30)return 'Re-engage: ask about active buyers, where referrals are going and how we can earn the next one';
if(p.daysNoLead===null)return 'Verify referral history and ask about current buyer activity';
if(daysSince(p.last_contact)===null||daysSince(p.last_contact)>=30)return 'Reconnect: ask about service, buyer pipeline and any lender concerns; agree on a dated next step';
if(p.next_growth_opportunity)return 'Follow through: '+p.next_growth_opportunity;
if(p.closings>0&&p.tier==='C')return 'Review current pipeline and the next closing opportunity';
if(p.leads>0)return 'Review referred buyers, conversion blockers, and next referral';
return 'Ask about upcoming buyers and agree on a dated referral goal';}
function score(p){return (p.tier==='C'?40:0)+(p.closings===1?35:0)+(p.high_potential_flag?18:0)+(p.leads?Math.min(p.leads,15):0)+(p.competitor_risk_flag?20:0)+(p.daysNoLead!==null&&p.daysNoLead>=30?25:0);}
function normalize(){
const seen=new Set(),out=[];
const latestStamp=state.profiles.map(p=>date(p.powerbi_last_seen_at)).filter(Boolean).sort().at(-1)||null;
for(const p of state.profiles){
if(!latestStamp||date(p.powerbi_last_seen_at)!==latestStamp)continue;
const k=key(p.agent_name),tier=getTier(p);
if(!k||seen.has(k)||k.startsWith('__')||p.display_name==='__HIDDEN__'||p.do_not_contact===true||p.relationship_status==='inactive'||p.lp_outreach_status==='nurture'||p.relationship_type==='strategic_partner')continue;
if(tier!=='C')continue;
seen.add(k);
const rm=getOwner(p),closes=safeNumber(p.closes_past_year),leads=safeNumber(p.total_leads_past_year),daysNoLead=daysSince(p.latest_lead_date);
const r={name:rmNameLabel(typeof resolvedDisplayName==='function'?resolvedDisplayName(p.agent_name):(typeof displayName==='function'?displayName(p.display_name||p.agent_name):(p.display_name||p.agent_name))),sourceName:p.agent_name,tier,rm,lp:state.ownerMap[k]?.lp||'Unassigned',satisfaction_rating:p.satisfaction_rating,closings:closes,leads,daysNoLead,latestLead:date(p.latest_lead_date),latestClose:date(p.latest_close_date),competitor_risk_flag:!!p.competitor_risk_flag,high_potential_flag:!!p.high_potential_flag,next_growth_opportunity:p.next_growth_opportunity||'',growth_opportunity_deadline:p.growth_opportunity_deadline||'',partner_pain_points:p.partner_pain_points||'',referral_leakage_notes:p.referral_leakage_notes||'',recovery_plan:p.recovery_plan||'',last_contact:date(p.last_meaningful_contact_date),followup:date(p.next_rm_followup),migration:state.migrations.find(m=>key(m.agent_name)===k)};
r.score=score(r);r.action=action(r);out.push(r);
}
state.rows=out;state.lastSeen=state.profiles.map(p=>p.powerbi_last_seen_at).filter(Boolean).sort().at(-1)||null;
}
async function refresh(){
if(state.loading)return;state.loading=true;setStatus('Loading authoritative shared agent records…');
try{
if(typeof sbFetch!=='function'||typeof rm470LoadAllProfiles!=='function')throw Error('Shared RM data client is unavailable.');
const [profiles,owners,migrations]=await Promise.all([
rm470LoadAllProfiles({priority:'today'}),
sbFetch('agent_assignments?select=agent_name,rm,lp&limit=2000',{priority:'today'}),
sbFetch('tier_migrations?select=agent_name,from_tier,to_tier,migration_date&order=migration_date.desc&limit=300')
]);
if(!Array.isArray(profiles)||!Array.isArray(owners)||!Array.isArray(migrations))throw Error('The shared source returned incomplete data.');
state.profiles=profiles;state.ownerMap=Object.fromEntries(owners.filter(x=>x.agent_name).map(o=>[key(o.agent_name),o]));state.migrations=migrations;normalize();state.loaded=true;setStatus('');render();window.dispatchEvent(new Event('rm-growth-updated'));void refreshWeekly();
state.importLog=null;try{const imports=await sbFetch('powerbi_import_log?select=imported_at,source_app,rows_processed,errors&order=imported_at.desc&limit=1');if(Array.isArray(imports)&&imports.length)state.importLog=imports[0];}catch(e){console.warn('Import reconciliation ledger unavailable',e)}
try { const [breads,events,logged]=await Promise.all([
 sbFetch('break_breads?select=agent_name,date,logged_by&order=date.desc&limit=2000'),
 sbFetch('face_time_events?select=agent_name,event_date,status,rm&order=event_date.desc&limit=2000'),
 sbFetch('amanda_activities?select=agent_name,follow_up_date,created_at&follow_up_date=not.is.null&order=created_at.desc&limit=3000')
 ]);state.breadHistory=Array.isArray(breads)?breads:[];state.faceEvents=Array.isArray(events)?events:[];state.loggedFollowups=Array.isArray(logged)?logged:[];}
 catch(e){state.breadHistory=[];state.faceEvents=[];state.loggedFollowups=[];console.warn('Meeting and follow-up history unavailable',e)}
 render();window.dispatchEvent(new Event('rm-growth-updated'));void loadReferralTrend().then(()=>{renderRecoveryCases();window.dispatchEvent(new Event('rm-growth-updated'))});
}catch(e){state.loaded=false;state.rows=[];state.profiles=[];state.lastSeen=null;state.importLog=null;setStatus('Could not verify live shared data. No saved totals are being shown. '+(e.message||'Retry refresh.'));render();}
finally{state.loading=false;if(!state.loaded)window.dispatchEvent(new Event('rm-growth-updated'));}
}
function setStatus(msg){const n=document.getElementById('rmGrowStatus');if(n)n.textContent=msg}
function filtered(){
let rows=state.rows;
if(state.view==='grow')rows=rows.filter(r=>r.tier==='C');
if(state.view==='protect')rows=rows.filter(r=>r.rm==='Amanda'&&protectionReasons(r).length>0);
if(state.view==='convert')rows=rows.filter(r=>r.rm==='Amanda'&&r.leads>0);
if(state.view==='near')rows=rows.filter(r=>r.closings===1);
if(state.view==='missing')rows=rows.filter(r=>!String(r.next_growth_opportunity||'').trim());


if(state.search)rows=rows.filter(r=>r.name.toLowerCase().includes(state.search.toLowerCase()));
const comparisons={
 priority:(a,b)=>todayRank(b)-todayRank(a),
 'leads-desc':(a,b)=>(b.leads??-1)-(a.leads??-1),
 'leads-asc':(a,b)=>(a.leads??Infinity)-(b.leads??Infinity),
 'closings-desc':(a,b)=>(b.closings??-1)-(a.closings??-1),
 'closings-asc':(a,b)=>(a.closings??Infinity)-(b.closings??Infinity),
 'lastlead-desc':(a,b)=>(b.daysNoLead??-1)-(a.daysNoLead??-1),
 'lastlead-asc':(a,b)=>(a.daysNoLead??Infinity)-(b.daysNoLead??Infinity),
 'name':(a,b)=>a.name.localeCompare(b.name)
};
const compare=comparisons[state.sort]||comparisons.priority;
return [...rows].sort((a,b)=>compare(a,b)||a.name.localeCompare(b.name));
}
function cell(row,value){const el=document.createElement('td');el.textContent=String(value===null||value===undefined?'—':value);row.append(el);return el}
function stats(){
const all=state.rows,near=all.filter(r=>r.closings===1),protect=all.filter(r=>r.rm==='Amanda'&&protectionReasons(r).length>0),missing=all.filter(r=>!String(r.next_growth_opportunity||'').trim());
return [['Need attention',protect.length,'protect'],['Close to B',near.length,'near'],['Missing next step',missing.length,'missing'],['All active C agents',all.length,'grow']];
}


let rmInviteRows=[],rmInviteSelected=null;
function rmInvitePlannerRender(){
 const panel=document.getElementById('rmInvitePlanner');if(!panel)return;
 const tbody=panel.querySelector('tbody'),caption=panel.querySelector('.rmInviteCount');if(!tbody||!caption)return;
 tbody.replaceChildren();
 if(!state.loaded){caption.textContent='Load current profiles to see invitations.';return;}
 const today=todayKey(),latest=date(state.lastSeen),seen=new Set(),history=new Map(),scheduled=new Map(),contactDates=new Map();
 for(const a of state.loggedFollowups){const k=key(a.agent_name),dt=date(a.follow_up_date);if(k&&dt>=today&&(!contactDates.has(k)||dt<contactDates.get(k)))contactDates.set(k,dt)}
 for(const b of state.breadHistory){const k=key(b.agent_name),d=date(b.date);if(k&&d&&(!history.has(k)||d>history.get(k)))history.set(k,d)}
 for(const e of state.faceEvents){
  const k=key(e.agent_name),d=date(e.event_date),s=String(e.status||'').toLowerCase();
  if(k&&d>=today&&!/cancel|complete|held|done/.test(s)&&(!scheduled.has(k)||d<scheduled.get(k)))scheduled.set(k,d);
  if(k&&d<=today&&/complete|held|done/.test(s)&&(!history.has(k)||d>history.get(k)))history.set(k,d);
 }
 rmInviteRows=state.profiles.filter(p=>{
  const k=key(p.agent_name);if(getOwner(p)!=='Amanda'||!k||seen.has(k)||date(p.powerbi_last_seen_at)!==latest||getTier(p)!=='C'||p.do_not_contact===true||p.relationship_status==='inactive'||p.lp_outreach_status==='nurture'||p.display_name==='__HIDDEN__'||p.relationship_type==='strategic_partner')return false;
  seen.add(k);return true;
 }).map(p=>{const k=key(p.agent_name),last=history.get(k)||'',next=scheduled.get(k)||date(p.next_meeting_date),contact=date(p.last_meaningful_contact_date);
 const nextContact=[date(p.next_rm_followup),contactDates.get(k)||''].filter(x=>validDay(x)&&x>=today).sort()[0]||'';
  return {p,name:rmNameLabel(p.display_name||p.agent_name),last,next:next>=today?next:'',nextContact,contact,days:last?daysSince(last):null,leads:Number(p.total_leads_past_year)||0,closes:Number(p.closes_past_year)||0};
 });
 const search=key(panel.querySelector('#rmInviteSearch')?.value),status=panel.querySelector('#rmInviteFilter')?.value||'all',sort=panel.querySelector('#rmInviteSort')?.value||'urgent';
 const candidates=rmInviteRows.filter(x=>(!search||key(x.name).includes(search))&&(status==='all'||(status==='unscheduled'?!x.next:!!x.next)));
 candidates.sort(sort==='az'?(a,b)=>a.name.localeCompare(b.name):sort==='scheduled'?(a,b)=>(a.next||'9999').localeCompare(b.next||'9999'): (a,b)=>Number(!!a.next)-Number(!!b.next)||(b.days??9999)-(a.days??9999)||b.leads-a.leads||a.name.localeCompare(b.name));
 const unscheduled=rmInviteRows.filter(x=>!x.next).length;
 caption.textContent=unscheduled+' C agents without a future meeting recorded · '+candidates.length+' matching of '+rmInviteRows.length+' C partners.';
 for(const x of candidates){
  const tr=document.createElement('tr'),name=document.createElement('td'),btn=document.createElement('button');
  btn.className='rmGrowAgentLink';btn.type='button';btn.textContent=x.name;btn.onclick=()=>{if(window.rmGrowthDeepDive?.edit)window.rmGrowthDeepDive.edit(x.p.agent_name)};name.append(btn);tr.append(name);
  for(const v of [x.last||'Not recorded',x.next||'Not scheduled',x.nextContact||'Not scheduled',x.contact||'Not recorded',x.closes===1?'Close to B':x.leads>0?'Existing referral partner':'Build relationship']){
   const td=document.createElement('td');td.textContent=v;tr.append(td);
  }
  const act=document.createElement('td');
  for(const kind of ['Book','Log']){
   const b=document.createElement('button');b.type='button';b.className='rmGrowBtn'+(kind==='Log'?' alt':'');b.textContent=kind;b.style.margin='2px';b.onclick=()=>rmInviteOpen(kind,x);act.append(b);
  }
  tr.append(act);tbody.append(tr);
 }
 for(const row of tbody.rows)Array.from(row.cells).slice(1,6).forEach((c,i)=>c.dataset.field=panel.querySelectorAll('th')[i+1].textContent);
 partnerPages(tbody);
 if(!candidates.length)caption.textContent='No C-agent relationships match the selected filters.';
}
function rmInviteOpen(mode,item){
 rmInviteSelected={mode,item};const form=document.getElementById('rmInviteForm');if(!form)return;
 form.hidden=false;form.querySelector('#rmInviteAgent').textContent=mode+' · '+item.name;
 form.querySelector('#rmInviteDate').value=mode==='Book'?(item.next||item.nextContact||todayKey()):todayKey();form.querySelector('#rmInviteDate').min=mode==='Book'?todayKey():'';
 form.querySelector('#rmInviteType').value='Break Bread';form.querySelector('#rmInviteNotes').value='';
 form.querySelector('#rmInviteSave').textContent=mode==='Book'?'Save visit booking':'Log completed visit';
 form.querySelector('#rmInviteResult').textContent='';form.scrollIntoView({behavior:'smooth',block:'nearest'});
}
async function rmInviteSave(){
 if(!rmInviteSelected)return;
 const form=document.getElementById('rmInviteForm'),{mode,item}=rmInviteSelected;
 const dateValue=form.querySelector('#rmInviteDate').value,type=form.querySelector('#rmInviteType').value,notes=form.querySelector('#rmInviteNotes').value.trim();
 const result=form.querySelector('#rmInviteResult'),save=form.querySelector('#rmInviteSave');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(dateValue)||mode==='Book'&&dateValue<todayKey()){result.textContent='Choose a valid visit date.';return}
 if(mode==='Log'&&!notes){result.textContent='Enter a short visit outcome before logging.';return}
 if(mode==='Book'&&rmInviteRows.some(r=>key(r.p.agent_name)===key(item.p.agent_name)&&r.next===dateValue)){result.textContent='A visit is already scheduled on that date.';return}
 save.disabled=true;result.textContent='Saving to shared Face Time records…';
 try{
  const agent_name=item.p.agent_name;
  const payload={agent_name,event_date:dateValue,rm:'Amanda',status:mode==='Book'?'scheduled':'completed',created_by:'Amanda',notes:type+(notes?' · '+notes:'')};
  const out=await sbFetch('face_time_events?select=id',{method:'POST',prefer:'return=representation',body:JSON.stringify(payload)});
  if(!Array.isArray(out)||!out[0]?.id)throw Error('The visit save was not confirmed.');
  // One shared visit event per action; do not duplicate the event into assignment queues.
  result.textContent=mode==='Book'?'Visit booked and saved.':'Visit logged successfully.';
  form.hidden=true;rmInviteSelected=null;await refresh();
 }catch(e){result.textContent='Unable to confirm the save: '+String(e.message||e)}
 finally{save.disabled=false}
}


function prioritySuggestions(rows){
 return rows.filter(r=>r.rm==='Amanda'&&r.tier==='C'&&Number.isFinite(r.closings))
 .sort((a,b)=>Math.max(0,2-a.closings)-Math.max(0,2-b.closings)||(b.leads??-1)-(a.leads??-1)||a.name.localeCompare(b.name)).slice(0,10);
}

const weekMonday=d=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()-(x.getUTCDay()+6)%7);return x.toISOString().slice(0,10)};
const shiftDate=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
const easternToday=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const isLiveRelationship=a=>{
 if(/snapshot|lp tuesday file update|internal|funded unit/i.test(String(a.act_type||'')))return false;
 const o=String(a.outcome||'').toLowerCase(),t=String(a.act_type||'');
 if(/voicemail|no answer|no response|cancel|no.show|reschedul|meeting scheduled|meeting booked|appointment scheduled|text sent|email sent/i.test(o)&&!/^talked with agent \+ sent follow-up text$/i.test(o))return false;
 if(/meeting|break bread|business planning/i.test(t))return /\bheld\b|\bcompleted\b|^positive$/i.test(o);
 if(!/talked|spoke|connected|meaningful conversation|^positive$/i.test(o))return false;
 try{return Boolean(window.rmActivitySignals?.(a)?.liveCall)||(/^talked|^connected|^spoke/.test(o)&&/call|outreach|follow.up|agent talk.to|listing agent update/i.test(t)&&!/📱|✉/.test(String(a.notes||'').slice(0,8)))}catch{return false}
};
const keyedLeads=rows=>[...new Map(rows.filter(x=>String(x.lead_key||'').trim()).map(x=>[String(x.lead_key).trim().toUpperCase(),x])).values()];
const distinctContacts=(names,activity)=>new Set(activity.filter(isLiveRelationship).map(a=>key(a.agent_name)).filter(k=>names.some(n=>key(n)===k)));
const recoveryDay=value=>value&&String(value).includes('T')?new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value)):date(value);
const recoveryStage=(c,activity,leads)=>{
 const after=recoveryDay(c.opened_at),actions=activity.filter(a=>key(a.agent_name)===key(c.agent_name)&&date(a.act_date)>=after);
 const follow=actions.filter(isLiveRelationship);
 const actionDay=c.recovery_action_at?recoveryDay(c.recovery_action_at):null;
 const evidence=actionDay&&leads!==null?keyedLeads(leads).filter(l=>key(l.referral_partner_name)===key(c.agent_name)&&date(l.date_added)>actionDay):[];
 return {stage:evidence.length?'Verified retention':c.recovery_action_at?(leads===null?'Recovery action · evidence unavailable':'Recovery action completed · awaiting business'):follow.length?'Meaningful conversation':actions.some(a=>/call|outreach|talk.to|follow.up/i.test(a.act_type||''))?'Outreach attempted':'Risk identified',evidence,actions,follow};
};
let rotationHistory=null;
let weeklyState={week:weekMonday(easternToday()),record:null,loaded:false,busy:false,activity:null,leads:null,cases:null,caseActivity:null,caseLeads:null,error:'',draft:null};
async function paged(path,options={}){
 let out=[];for(let offset=0;offset<20000;offset+=1000){const rows=await sbFetch(path+'&limit=1000&offset='+offset,options);if(!Array.isArray(rows))throw Error('Shared source unavailable');out.push(...rows);if(rows.length<1000)return out;}throw Error('Source exceeds safe page limit; narrower period required');
}
function amandaOnly(rows){return rows.filter(a=>typeof window.isAmandaDailyActivity==='function'?window.isAmandaDailyActivity(a):(typeof window.activityCreditsPerson==='function'?window.activityCreditsPerson(a,'Amanda'):false))}
async function refreshWeekly(){
 if(weeklyState.busy){weeklyState.refreshPending=true;return}weeklyState.busy=true;const week=weeklyState.week;weeklyState.error='';
 try{
 const end=shiftDate(week,6),today=easternToday(),from=[week,shiftDate(today,-60)].sort()[0],through=[end,today].sort().at(-1);
 const activityRead=paged('amanda_activities?select=id,agent_name,act_type,act_date,outcome,notes,follow_up_date,created_at&act_date=gte.'+from+'&act_date=lte.'+through+'&order=id.asc',{priority:'today'});
 const [records,act,leads,cases]=await Promise.allSettled([
 sbFetch('rm_weekly_growth?owner=eq.Amanda&week_start=eq.'+week+'&select=owner,week_start,agent_names,revision,updated_at&limit=1',{priority:'today'}),
 activityRead,
 paged('velocify_leads?select=lead_key,referral_partner_name,date_added&date_added=gte.'+week+'&date_added=lte.'+end+'&order=id.asc'),
 paged('rm_recovery_cases?select=id,agent_name,opened_at,risk_type,next_action,followup_date,recovery_action_at,closed_at,verified_referral_date,revision&order=id.asc',{priority:'today'})
 ]);
 if(weeklyState.week!==week)return;
 const good=x=>x.status==='fulfilled'&&Array.isArray(x.value);
 rotationHistory=good(act)?amandaOnly(act.value).filter(a=>date(a.act_date)<=today):null;
 window.dispatchEvent(new Event('rm-weekly-results-updated'));
 if(!good(records))throw Error('Weekly selection unavailable; no changes can be saved');
 // Create the current week's selection once, on the first verified load. The database
 // primary key arbitrates concurrent devices; never overwrite an existing selection.
 if(!records.value.length&&week===weekMonday(easternToday())&&state.loaded){
  const suggested=prioritySuggestions(state.rows).map(p=>p.sourceName);
  if(suggested.length){
   try{await sbFetch('rm_weekly_growth',{method:'POST',body:JSON.stringify({owner:'Amanda',week_start:week,agent_names:suggested}),prefer:'return=representation'})}catch(e){console.warn('Weekly initialization requires verification')}
   const saved=await sbFetch('rm_weekly_growth?owner=eq.Amanda&week_start=eq.'+week+'&select=owner,week_start,agent_names,revision,updated_at&limit=1');
   if(!Array.isArray(saved)||!saved.length)throw Error('Automatic weekly selection not confirmed; refresh to retry.');
   records.value=saved;
  }
 }
 if(weeklyState.week!==week)return;
 const previousRevision=weeklyState.record?.revision;weeklyState.record=records.value[0]||null;if(previousRevision!==weeklyState.record?.revision)weeklyState.draft=null;weeklyState.loaded=true;
 rotationHistory=good(act)?amandaOnly(act.value).filter(a=>date(a.act_date)<=today):null;weeklyState.activity=rotationHistory===null?null:rotationHistory.filter(a=>date(a.act_date)>=week&&date(a.act_date)<=end);weeklyState.leads=good(leads)?keyedLeads(leads.value):null;weeklyState.cases=good(cases)?cases.value:null;
 weeklyState.caseActivity=null;weeklyState.caseLeads=null;
 if(weeklyState.cases?.length){
  const first=weeklyState.cases.map(x=>recoveryDay(x.opened_at)).sort()[0];
  const [a,l]=await Promise.allSettled([paged('amanda_activities?select=id,agent_name,act_type,act_date,outcome,notes,follow_up_date&act_date=gte.'+first+'&order=id.asc'),paged('velocify_leads?select=lead_key,referral_partner_name,date_added&date_added=gte.'+first+'&order=id.asc')]);
  weeklyState.caseActivity=good(a)?amandaOnly(a.value):null;weeklyState.caseLeads=good(l)?keyedLeads(l.value):null;
 }else if(weeklyState.cases){weeklyState.caseActivity=[];weeklyState.caseLeads=[]}
 }catch(e){weeklyState.error=e.message||'Shared weekly data unavailable';weeklyState.loaded=false;weeklyState.record=null;weeklyState.draft=null}
 finally{weeklyState.busy=false;renderPrioritySuggestions();renderRecoveryCases();window.dispatchEvent(new Event('rm-weekly-results-updated'));if(weeklyState.refreshPending){weeklyState.refreshPending=false;void refreshWeekly()}}
}
function selectWeek(value){if(!validDay(value))return;const week=weekMonday(value);if(week!==weeklyState.week){weeklyState.week=week;weeklyState.record=null;weeklyState.loaded=false;weeklyState.draft=null;}renderPrioritySuggestions();void refreshWeekly()}
function weeklyResult(){
 if(!weeklyState.loaded||!state.loaded)return {ready:false};
 const names=weeklyState.record?.agent_names||[],contact=weeklyState.activity===null?null:distinctContacts(names,weeklyState.activity);
 const profiles=new Map(state.profiles.map(p=>[key(p.agent_name),p]));
 const plans=names.filter(n=>{const p=profiles.get(key(n));return p&&String(p.next_growth_opportunity||'').trim()&&validDay(p.growth_opportunity_deadline)});
 const cases=weeklyState.cases?.map(c=>({...c,...recoveryStage(c,weeklyState.caseActivity||[],weeklyState.caseLeads)}))||null;
 return {ready:true,week:weeklyState.week,names,plans,contact:contact===null?null:[...contact],cases,activityVerified:weeklyState.activity!==null,referrals:weeklyState.leads,caseActivityVerified:weeklyState.caseActivity!==null};
}
async function saveWeeklySelection(names){
 if(!weeklyState.loaded||weeklyState.busy||weeklyState.week<weekMonday(easternToday()))throw Error('Refresh the current or future week before editing.');
 if(names.length>10||new Set(names).size!==names.length)throw Error('Select no more than ten distinct agents.');
 const record=weeklyState.record,body=record?{agent_names:names}:{owner:'Amanda',week_start:weeklyState.week,agent_names:names};
 const path=record?'rm_weekly_growth?owner=eq.Amanda&week_start=eq.'+weeklyState.week+'&revision=eq.'+record.revision:'rm_weekly_growth';
 const result=await sbFetch(path,{method:record?'PATCH':'POST',body:JSON.stringify(body),prefer:'return=representation'});
 if(!Array.isArray(result)||result.length!==1||JSON.stringify(result[0].agent_names)!==JSON.stringify(names))throw Error('Save not confirmed; another device may have edited this week. Refresh.');
 weeklyState.record=result[0];weeklyState.draft=null;
 await refreshWeekly();
}
function node(tag,copy){const e=document.createElement(tag);if(copy!==undefined)e.textContent=copy;return e}
function actionBtn(copy,cb){const e=node('button',copy);e.type='button';e.className='rmGrowBtn alt';e.onclick=cb;return e}
function renderPrioritySuggestions(){
 const anchor=document.getElementById('rmGrowBrief');if(!anchor)return;
 let section=document.getElementById('rmSuggestedTop10');
 if(!section){section=node('details');section.id='rmSuggestedTop10';section.className='rmGrowList';anchor.after(section)}
 section.replaceChildren();
 const result=weeklyResult(),names=weeklyState.draft||weeklyState.record?.agent_names||[];
 const summary=node('summary',result.ready?'Top 10 · '+result.names.length+'/10 selected · '+result.plans.length+'/10 plans · '+(result.contact===null?'Unavailable':result.contact.length+'/5 live agents'):'Top 10 · shared weekly selection');section.append(summary);
 const controls=node('div');controls.className='rmGrowFilters';
 const weekInput=node('input');weekInput.type='date';weekInput.value=weeklyState.week;weekInput.setAttribute('aria-label','Week starting Monday');weekInput.onchange=()=>selectWeek(weekInput.value);
 controls.append(weekInput,actionBtn('Refresh week',()=>refreshWeekly()));section.append(controls);
 if(!state.loaded||!weeklyState.loaded){section.append(node('p',weeklyState.error||'Checking shared selection, activity and referral records…'));return}
 const editable=weeklyState.week>=weekMonday(easternToday()),candidates=state.rows.filter(p=>p.rm==='Amanda'),profiles=new Map(state.profiles.map(p=>[key(p.agent_name),p]));
 section.append(node('p','The current week is automatically populated on first verified load. Adjust and save only if needed. Existing plans and real activity logs count automatically; no duplicate logging. Historical selection is preserved; plan text reflects the latest shared profile. Other owners remain visible in All C Partners.'));
 const selection=node('div');selection.style.cssText='display:grid;gap:6px';
 const draft=[...names];function change(next){weeklyState.draft=next;renderPrioritySuggestions()}
 if(editable){
 const select=node('select');select.setAttribute('aria-label','Add priority agent');const first=node('option','Add an assigned C agent…');first.value='';select.append(first);
 for(const p of candidates.filter(x=>!draft.includes(x.sourceName)).sort((a,b)=>(b.closings??-1)-(a.closings??-1)||(b.leads??-1)-(a.leads??-1))){const o=node('option',p.name+' · '+(p.closings===null?'Closings unknown':Math.max(0,2-p.closings)+' to B'));o.value=p.sourceName;select.append(o)}
 select.disabled=draft.length>=10;select.onchange=()=>{if(select.value&&draft.length<10)change([...draft,select.value])};
 const use=actionBtn('Use ranked suggestions',()=>change(prioritySuggestions(state.rows).map(p=>p.sourceName)));
 const save=actionBtn('Save weekly selection',async()=>{save.disabled=true;try{await saveWeeklySelection(draft)}catch(e){status.textContent=e.message;save.disabled=false}});
 const status=node('p',weeklyState.draft?'Unsaved selection — save to share across devices.':'Saved selections are shared across devices.');status.setAttribute('role','status');
 controls.append(select,use,save);section.append(status);
 }else section.append(node('p','Historical week is read-only.'));
 for(const n of draft){
 const p=profiles.get(key(n)),r=state.rows.find(x=>x.sourceName===n),live=result.contact?.includes(key(n)),ref=result.referrals===null?null:result.referrals.filter(l=>key(l.referral_partner_name)===key(n)).length;
 const row=node('div');row.style.cssText='display:grid;gap:4px;border-top:1px solid #eee9f3;padding:8px 0;overflow-wrap:anywhere';
 row.append(node('strong',(r?.name||rmNameLabel(n))+' · '+(p?getTier(p)||'Tier unavailable':'Profile unavailable')+' · '+(p?.closes_past_year==null?'Closings unavailable':Math.max(0,2-Number(p.closes_past_year))+' closings to B')));
 const owner=state.ownerMap[key(n)];row.append(node('small','RM '+(owner?.rm||'Unassigned')+' · LP '+(owner?.lp||'Unassigned')+' · '+(ref===null?'Referrals unavailable':ref+' referrals this week')+' · '+(result.contact===null?'Conversation unavailable':live?'Live conversation logged':'No live conversation logged')));
 if(r)row.append(node('small','Suggested plan: '+(r.closings===1?'Review the next closing with '+r.lp+' and identify a buyer introduction.':'Review referred buyer outcomes with '+r.lp+' and agree on the next introduction.')+' Goal: a qualified introduction or dated commitment.'));row.append(node('small','Last meaningful contact: '+(p?.last_meaningful_contact_date||'Not recorded')+' · Plan: '+(p?.next_growth_opportunity||'Not documented')+' · Due: '+(p?.growth_opportunity_deadline||'Not set')));
 const buttons=node('div');buttons.className='rmGrowthHomeActions';buttons.append(actionBtn('Open plan',()=>window.rmGrowthDeepDive?.edit(n)));
 if(editable)buttons.append(actionBtn('Remove',()=>change(draft.filter(x=>x!==n))));row.append(buttons);selection.append(row);
 }
 if(!draft.length)selection.append(node('p','No priority agents selected for this week.'));section.append(selection);
}

function protectionAdvice(p){
 if(p.competitor_risk_flag)return {action:'Identify why referrals are going elsewhere; agree on a recovery commitment.',conversation:'What is another lender doing that we could improve? What would earn your next introduction?',outcome:'Specific service commitment and dated follow-up'};
 if(p.satisfaction_rating!=null&&p.satisfaction_rating!==''&&Number(p.satisfaction_rating)<=2)return {action:'Clarify the service concern and coordinate resolution.',conversation:'What has not met your expectations, and what would make the experience better?',outcome:'Documented concern, responsible owner and follow-up'};
 if(p.active)return {action:p.active.next_action,conversation:'Has the agreed recovery action addressed your concern? What still needs attention?',outcome:'Complete agreed action; verify subsequent business separately'};
 if(p.daysNoLead!==null&&p.daysNoLead>=60)return {action:'Reconnect about the referral gap and current buyer pipeline.',conversation:'How is your buyer pipeline looking? What has changed since our last referral?',outcome:'Buyer introduction or dated next step'};
 return {action:'Review outstanding commitments and current buyer needs.',conversation:'What buyers or financing challenges are you working through right now?',outcome:'Specific commitment and next contact date'};
}
function protectionCandidates(){
 if(!state.loaded)return [];
 const cases=weeklyState.cases||[];
 const latest=state.lastSeen;
 const seen=new Set(),out=[];
 for(const p of state.profiles){
  const name=String(p.agent_name||''),k=key(name);
  if(!k||seen.has(k)||getOwner(p)!=='Amanda'||p.do_not_contact===true||p.relationship_status==='inactive'||p.lp_outreach_status==='nurture'||p.display_name==='__HIDDEN__'||p.relationship_type==='strategic_partner')continue;
  const active=cases.find(c=>key(c.agent_name)===k&&!c.closed_at);
  if(!active&&(!latest||p.powerbi_last_seen_at!==latest||!getTier(p)))continue;
  seen.add(k);
  const r={sourceName:name,name:rmNameLabel(p.display_name||name),tier:getTier(p)||'Unknown',rm:'Amanda',lp:state.ownerMap[k]?.lp||'Unassigned',daysNoLead:daysSince(p.latest_lead_date),last_contact:date(p.last_meaningful_contact_date),competitor_risk_flag:p.competitor_risk_flag,referral_leakage_notes:p.referral_leakage_notes,satisfaction_rating:p.satisfaction_rating,recovery_plan:p.recovery_plan,followup:date(p.next_rm_followup),growth_opportunity_deadline:p.growth_opportunity_deadline,next_growth_opportunity:p.next_growth_opportunity};
  const reasons=protectionReasons(r).filter(x=>!/unknown|not recorded|plan missing/i.test(x));
  const trend=state.referralTrend?.get(k);
  if(trend&&trend.prior>=2&&trend.recent<trend.prior/2)reasons.push('Referral activity declining: '+trend.recent+' vs '+trend.prior+' in prior 90 days');
  if(active&&!reasons.length)reasons.push('Open recovery case');
  const substantive=Boolean(active||r.competitor_risk_flag||String(r.referral_leakage_notes||'').trim()||(r.satisfaction_rating!=null&&r.satisfaction_rating!==''&&Number(r.satisfaction_rating)<=2)||(r.daysNoLead!==null&&r.daysNoLead>=60)||(daysSince(r.last_contact)!==null&&daysSince(r.last_contact)>=30)||['overdue','today'].includes(dueType(r))||(trend&&trend.prior>=2&&trend.recent<trend.prior/2));
  if(!substantive)continue;
  if(!reasons.length)reasons.push('Open recovery case');
  const priority=(r.competitor_risk_flag?100:0)+(r.satisfaction_rating!=null&&Number(r.satisfaction_rating)<=2?120:0)+(r.daysNoLead>=90?70:r.daysNoLead>=60?55:r.daysNoLead>=30?25:0)+(active&&active.followup_date<easternToday()?90:0)+(['overdue','today'].includes(dueType(r))?45:0)+(r.referral_leakage_notes?35:0)+(daysSince(r.last_contact)>=30?15:0)+(trend&&trend.prior>=2&&trend.recent<trend.prior/2?40:0);
  out.push({...r,reasons,priority,active});
 }
 return out.sort((a,b)=>b.priority-a.priority||a.name.localeCompare(b.name));
}
async function loadReferralTrend(){
 state.referralTrend=null;
 try{
  const today=easternToday(),split=shiftDate(today,-90),from=shiftDate(today,-180);
  const rows=keyedLeads(await paged('velocify_leads?select=lead_key,referral_partner_name,date_added&date_added=gte.'+from+'&date_added=lte.'+today+'&order=id.asc'));
  const map=new Map();for(const l of rows){const k=key(l.referral_partner_name),d=date(l.date_added);if(!k||!d)continue;const c=map.get(k)||{recent:0,prior:0};if(d>=split)c.recent++;else c.prior++;map.set(k,c)}
  state.referralTrend=map;
 }catch(e){state.referralTrend=null}
}

const riskKinds=['Referral gap','Competitor risk','Service concern','Overdue contact','Declining referrals','Other relationship risk'];
const recoveryActions=['Call agent','Schedule meeting','Escalate service concern','Coordinate referral with LP','Confirm recovery action','Review verified business'];
function renderRecoveryCases(){
 const anchor=document.getElementById('rmSuggestedTop10');if(!anchor)return;
 let section=document.getElementById('rmRecoveryLifecycle');if(!section){section=node('details');section.id='rmRecoveryLifecycle';section.className='rmGrowList';anchor.after(section)}
 section.replaceChildren();
 const result=weeklyResult(),cases=result.cases;
 section.append(node('summary',cases?'Recovery cases · '+cases.filter(c=>!c.closed_at&&!c.evidence.length).length+' unresolved · '+cases.filter(c=>c.evidence.length||c.closed_at).length+' verified retention':'Recovery cases · shared status'));
 if(!result.ready||!cases){section.append(node('p','Recovery records unavailable. Refresh; do not interpret this as no risk.'));return}
 section.append(node('p','A call is not retention. Verified retention requires a distinct Velocify referral dated after the saved recovery action. Same-day referrals are not credited without timestamp evidence.'));
 const select=node('select');select.setAttribute('aria-label','Select at-risk agent');const blank=node('option','Choose assigned agent…');blank.value='';select.append(blank);
 const candidates=state.profiles.filter(p=>getOwner(p)==='Amanda'&&p.do_not_contact!==true&&p.relationship_status!=='inactive'&&p.display_name!=='__HIDDEN__'&&!cases.some(c=>!c.closed_at&&key(c.agent_name)===key(p.agent_name)));
 for(const p of candidates.sort((a,b)=>a.agent_name.localeCompare(b.agent_name))){const o=node('option',rmNameLabel(p.agent_name));o.value=state.ownerMap[key(p.agent_name)]?.agent_name||p.agent_name;select.append(o)}
 const choose=(values,selected)=>{const e=node('select');for(const v of values){const o=node('option',v);o.value=v;e.append(o)}e.value=selected||values[0];return e};
 const risk=choose(riskKinds),next=choose(recoveryActions),due=node('input');due.type='date';due.value=easternToday();due.setAttribute('aria-label','Recovery follow-up date');
 const feedback=node('p');feedback.setAttribute('role','status');
 const create=actionBtn('Open recovery case',async()=>{if(!select.value||!due.value){feedback.textContent='Choose an agent and follow-up date.';return}create.disabled=true;try{const rows=await sbFetch('rm_recovery_cases',{method:'POST',prefer:'return=representation',body:JSON.stringify({agent_name:select.value,risk_type:risk.value,next_action:next.value,followup_date:due.value})});if(!rows?.[0]?.id)throw Error('Shared save not confirmed');await refreshWeekly()}catch(e){feedback.textContent=e.message;create.disabled=false}});
 const form=node('div');form.className='rmGrowFilters';form.append(select,risk,next,due,create);section.append(form,feedback);
 const riskList=node('details');riskList.open=true;const riskRows=protectionCandidates();riskList.append(node('summary','Start with the top five · '+riskRows.length+' assigned partners to review'));if(state.referralTrend===null)riskList.append(node('small','Referral trend source unavailable; decline is not assumed.'));
 for(const [index,p] of riskRows.entries()){const row=node('div');row.style.cssText='display:grid;gap:4px;border-top:1px solid #eee9f3;padding:8px 0';row.append(node('strong',p.name+' · '+p.tier+' · LP '+p.lp),node('small',p.reasons.join(' · ')));const advice=protectionAdvice(p);row.append(node('small','Do: '+advice.action),node('small','Ask: '+advice.conversation),node('small','Goal: '+advice.outcome+' · Follow-up: '+(p.active?.followup_date||p.followup||'Set after conversation')));if(p.active)row.append(node('small','Open recovery case · '+p.active.next_action+' · '+p.active.followup_date));else row.append(actionBtn('Start recovery',()=>{select.value=state.ownerMap[key(p.sourceName)]?.agent_name||p.sourceName;risk.value=p.competitor_risk_flag?'Competitor risk':p.satisfaction_rating!=null&&Number(p.satisfaction_rating)<=2?'Service concern':p.reasons.some(x=>x.startsWith('Referral activity declining'))?'Declining referrals':p.daysNoLead!==null&&p.daysNoLead>=30?'Referral gap':'Overdue contact';next.value=risk.value==='Service concern'?'Escalate service concern':'Call agent';due.value=easternToday();form.scrollIntoView({block:'center'});select.focus()}));row.append(actionBtn('View plan',()=>window.rmGrowthDeepDive?.edit(p.sourceName)));if(index<5)riskList.append(row);else{let more=riskList.querySelector('details');if(!more){more=node('details');more.append(node('summary','Additional at-risk partners'));riskList.append(more)}more.append(row)}}section.append(riskList);
 for(const c of cases){
 const row=node('div');row.style.cssText='display:grid;gap:5px;border-top:1px solid #eee9f3;padding:10px 0';
 row.append(node('strong',rmNameLabel(c.agent_name)+' · '+c.risk_type),node('small',(c.closed_at?'Verified retention · archived '+date(c.closed_at):c.stage)+' · Opened '+date(c.opened_at)+' · '+(c.evidence.length?c.evidence.length+' subsequent keyed referrals':c.verified_referral_date?'Verified referral '+c.verified_referral_date:'No subsequent business verified')));
 if(!result.caseActivityVerified)row.append(node('small','Activity history unavailable; outreach stage cannot be verified.'));
 const p=state.profiles.find(x=>key(x.agent_name)===key(c.agent_name));row.append(node('small','Recovery plan: '+(p?.recovery_plan||'Not documented')+' · Last meaningful contact '+(p?.last_meaningful_contact_date||'Unknown')));
 if(c.closed_at){section.append(row);continue}
 const controls=node('div');controls.className='rmGrowFilters';
 const next=choose(recoveryActions,c.next_action),due=node('input');due.type='date';due.value=c.followup_date;due.setAttribute('aria-label','Next recovery follow-up date');const status=node('small');
 async function save(mark){const patch={next_action:next.value,followup_date:due.value};if(mark)patch.recovery_action_at=new Date().toISOString();const rows=await sbFetch('rm_recovery_cases?id=eq.'+encodeURIComponent(c.id)+'&revision=eq.'+c.revision,{method:'PATCH',prefer:'return=representation',body:JSON.stringify(patch)});if(!rows?.length)throw Error('Not saved; refresh this record before retrying');await refreshWeekly()}
 const saveBtn=actionBtn('Save next step',async()=>{saveBtn.disabled=true;try{await save(false)}catch(e){status.textContent=e.message;saveBtn.disabled=false}});
 controls.append(next,due,saveBtn,actionBtn('Open recovery plan',()=>window.rmGrowthDeepDive?.edit(c.agent_name)));
 if(!c.recovery_action_at){const mark=actionBtn('Record completed recovery action',async()=>{if(!p?.recovery_plan?.trim()){status.textContent='Document the recovery plan in the agent profile first.';return}mark.disabled=true;try{await save(true)}catch(e){status.textContent=e.message;mark.disabled=false}});controls.append(mark)}
 if(c.evidence.length){const archive=actionBtn('Archive verified retention',async()=>{archive.disabled=true;try{const result=await sbFetch('rm_recovery_cases?id=eq.'+encodeURIComponent(c.id)+'&revision=eq.'+c.revision,{method:'PATCH',prefer:'return=representation',body:JSON.stringify({closed_at:new Date().toISOString()})});if(!result?.[0]?.closed_at||!result[0].verified_referral_date)throw Error('Verified archive not confirmed');await refreshWeekly()}catch(e){status.textContent=e.message;archive.disabled=false}});controls.append(archive)}
 row.append(controls,status);section.append(row);
 }
}

function partnerPages(body){
 const wrap=body.closest('.rmGrowTableWrap');if(!wrap)return;
 const pager=wrap.parentNode.querySelector('.partnerPager')||document.createElement('div');
 pager.className='partnerPager';wrap.after(pager);
 const rows=Array.from(body.rows),size=6;
 let index=0;
 function paintPage(){
  rows.forEach((r,i)=>r.classList.toggle('partnerOffPage',Math.floor(i/size)!==index));
  pager.replaceChildren();if(rows.length<=size)return;
  for(const step of [-1,1]){
   const b=document.createElement('button');b.type='button';b.className='rmGrowBtn alt';
   b.textContent=step<0?'← Previous':'Next →';b.disabled=step<0?!index:(index+1)*size>=rows.length;
   b.onclick=()=>{index+=step;paintPage();wrap.scrollIntoView({block:'nearest'})};pager.append(b);
   if(step<0)pager.append(document.createTextNode((index*size+1)+'–'+Math.min(rows.length,(index+1)*size)+' of '+rows.length));
  }
 }
 paintPage();
}
function partnerLayout(page,inviteDetails,priorities){
 const id=s=>document.getElementById(s);
 const style=document.createElement('style');
 style.textContent=`
 .rmGroupSubnav[data-group="portfolio"]{flex-wrap:wrap!important;gap:5px!important}
 .rmGroupSubnav[data-group="portfolio"] button{font-size:14px!important;min-height:38px}
 #view-growth-command .rmGrowTop,#view-growth-command .rmGrowList{padding:16px!important;border-radius:14px!important;margin:0 0 12px!important}
 #view-growth-command .rmGrowTop{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px}
 #view-growth-command .rmGrowTop h2{font-size:21px!important;margin:0}
 #view-growth-command :is(.rmGrowSmall,.rmGrowHelp,summary,.rmGrowBtn,.rmGrowNav button,input,select,.rmGrowTable td){font-size:14px!important;line-height:1.5!important}
 #view-growth-command :is(.rmGrowBtn,.rmGrowNav button){min-height:36px}
 #view-growth-command .rmGrowNav{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0}
 #view-growth-command .rmGrowNav button{border-radius:20px!important;padding:6px 14px!important}
 #view-growth-command #rmGrowBrief{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(min(230px,100%),1fr))}
 #view-growth-command .partnerPick{border-radius:12px;padding:15px;background:#f7f5fd;color:#373049;display:flex;flex-direction:column;gap:6px}
 #view-growth-command .partnerPick b{font-size:17px;color:#231e41}
 #view-growth-command .partnerPick small{font-size:12px;color:#684495;font-weight:700}
 #view-growth-command .partnerPick div{margin-top:auto;display:flex;gap:6px;flex-wrap:wrap;padding-top:8px}
 #view-growth-command .partnerPager{display:flex;gap:14px;align-items:center;justify-content:center;font-size:13px}
 #view-growth-command .partnerPager:not(:empty){margin-top:10px}
 #view-growth-command .partnerPager button:disabled{opacity:.45}
 #view-growth-command .partnerOffPage,#view-growth-command #rmFaceTimeJump,#view-growth-command #rmGrowPortfolio,#view-growth-command #rmGrowViewExplain,#view-growth-command #rmGrowViewCount,#view-growth-command #rmGrowCleanSummary,#view-growth-command #rmGrowStats,#view-growth-command .partnerSchedule>summary,#view-growth-command:not(.partnerFace)>.partnerSchedule,#view-growth-command.partnerFace>:not(.partnerSchedule,.rmGroupSubnav,#rmGrowStatus,.rmGrowTop):not([role=dialog]){display:none!important}
 #view-growth-command .rmGrowTable td{padding:10px!important;vertical-align:middle!important}
 #view-growth-command .rmGrowTable td details summary{cursor:pointer;color:#62438d}
 #view-growth-command .rmGrowTable td:last-child{min-width:140px}
 #view-growth-command .rmGrowTable td button{margin:3px!important}
 #view-growth-command .rmGrowTable :is(td,th){overflow-wrap:anywhere;white-space:normal!important}
 #view-growth-command .rmGrowFilters>*{min-width:0!important;max-width:100%}
 #view-growth-command .partnerSchedule{padding:0!important;border:0!important}
 #view-growth-command .partnerSchedule #rmInvitePlanner>h3{display:none}
 #view-growth-command .rmGrowList>summary{cursor:pointer}
 #view-growth-command .partnerTools{margin:12px 0}
 #view-growth-command .partnerTools summary{padding:10px;color:#593687;cursor:pointer}
 #view-portfolio :is(.pf390-tagline,.pf390-stat-label,.pf390-stat-note,.pf390-nav button,.pf390-person-row,.pf390-work-head small),#view-history #historyResult button,#view-growth #growthMovementPanel span{font-size:14px!important;line-height:1.45!important}
 #view-portfolio .pf390-nav{display:flex;flex-wrap:wrap!important}
 #view-portfolio .pf390-stat-grid{gap:12px!important}
 #view-history #historyResult>div:nth-child(2){display:grid!important;grid-template-columns:repeat(auto-fit,minmax(min(245px,100%),1fr))!important;gap:8px;max-height:48vh;overflow:auto}
 #view-growth #growthMovementPanel>.card>div:not(.card-title){max-height:46vh;overflow:auto}
 #view-portfolio .pf390-work-grid{display:block!important}
 #view-portfolio details.pf390-work-card{margin-bottom:9px}
 #view-portfolio summary.pf390-work-head{cursor:pointer}
 #view-portfolio summary.pf390-work-head:after{content:'+';font-size:18px}
 #view-portfolio details[open]>summary.pf390-work-head:after{content:'−'}
 #view-portfolio summary.pf390-work-head>div{flex:1}
 #view-growth-command.partnerFace .rmGroupSubnav [data-route="face"]{background:white!important;box-shadow:0 1px 4px #37245526}
 #view-growth-command.partnerFace .rmGroupSubnav [data-route="growth-command"]{background:transparent!important;box-shadow:none!important}
 #view-portfolio .pf390-work-card{max-height:62vh;overflow:auto}
 #view-portfolio .pf390-work-head{position:sticky;top:0;background:white;z-index:1}
 @media(max-width:900px){
 #view-growth-command .rmGrowTable,#view-growth-command .rmGrowTable tbody{display:block!important;min-width:0!important;width:100%!important}
 #view-growth-command .rmGrowTable thead{display:none}
 #view-growth-command .rmGrowTable tr:not(.partnerOffPage){display:block!important;border:1px solid #e7e1ef;border-radius:12px;margin:10px 0;padding:8px}
 #view-growth-command .rmGrowTable tr td{display:block!important;padding:4px!important;width:auto!important;border:0!important}
 #view-growth-command .rmGrowTable td[data-field]:before{content:attr(data-field)'  ';font-weight:600;color:#6b5b7b}
 #view-growth-command .rmGrowFilters{display:flex!important;flex-wrap:wrap}
 #view-growth-command .rmGrowFilters>*{width:100%!important}
 #view-growth-command .rmGrowNav button{flex:auto}
 #view-portfolio .pf390-work-grid{grid-template-columns:1fr!important}
 }
 `;document.head.append(style);
 const head=page.querySelector('.rmGrowTop');
 head.querySelector('p')?.remove();head.append(id('rmGrowRefresh'));id('rmGrowRefresh').textContent='Refresh';
 const tools=document.createElement('details');tools.className='partnerTools';
 tools.innerHTML='<summary>Reports & data checks</summary>';
 page.append(tools);tools.append(id('rmGrowExistingGrowth'),id('rmGrowAdminAudit'));
 const list=id('rmGrowRows').closest('section');list.querySelector('h3').textContent='Browse partners';
 const nav=page.querySelector('.rmGrowNav');list.querySelector('h3').after(nav);
 const labels={protect:'Protect',grow:'All C partners',convert:'Opportunities',near:'Close to B',missing:'No next step'};
 for(const b of nav.children)b.textContent=labels[b.dataset.view];
 priorities.querySelector('h3').textContent='Who to call first';
 inviteDetails.classList.add('partnerSchedule');
 id('rmInvitePlanner').querySelector('.rmGrowHelp').textContent='Choose an agent to book a visit or log a meeting.';
 const mode=face=>{
   page.classList.toggle('partnerFace',face);inviteDetails.open=face;
   head.querySelector('h2').textContent=face?'Face time':'Protect & grow';
   for(const b of page.querySelectorAll('.rmGroupSubnav button')){
    if(b.dataset.route===(face?'face':'growth-command'))b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
   }
 };
 mode(false);
 page.partnerMode=mode;
 document.addEventListener('click',e=>{
  const b=e.target.closest?.('.rmGroupSubnav button');
  if(b&&['face','growth-command'].includes(b.dataset.route))mode(b.dataset.route==='face');
 },true);
 new MutationObserver(()=>{if(page.classList.contains('partnerFace')&&!page.classList.contains('active'))mode(false)}).observe(page,{attributes:true,attributeFilter:['class'],attributeOldValue:true});
}

function render(){
rmInvitePlannerRender();renderPrioritySuggestions();renderRecoveryCases();
const grid=document.getElementById('rmGrowStats'),tbody=document.getElementById('rmGrowRows'),subtitle=document.getElementById('rmGrowSubtitle'),brief=document.getElementById('rmGrowBrief'),meta=document.getElementById('rmGrowMeta');
if(!grid||!tbody)return;grid.replaceChildren();tbody.replaceChildren();
if(!state.loaded){const count=document.getElementById('rmGrowViewCount');if(count)count.textContent='Live C-agent count unavailable.';meta.textContent='Live data unavailable. Refresh to retry.';const clean=document.getElementById('rmGrowCleanSummary');if(clean)clean.textContent='Unable to verify current C-agent counts. Refresh shared data.';subtitle.textContent='No unverified production counts displayed.';brief.textContent='Today’s priorities require current shared data.';return}
const latest=state.lastSeen?new Date(state.lastSeen).toLocaleString():'not available';
const stamped=state.profiles.filter(p=>date(p.powerbi_last_seen_at)===date(state.lastSeen)),stampedC=stamped.filter(p=>getTier(p)==='C');
const importRow=state.importLog,raw=importRow?Number(importRow.rows_processed):null;
const importDate=date(importRow&&importRow.imported_at),stampDate=date(state.lastSeen);
const receiptCurrent=Boolean(importDate&&stampDate&&importDate===stampDate);
const excluded=raw===null?null:raw-stamped.length;
const nov9Approved=receiptCurrent&&stampDate==='2026-11-09'&&raw===136&&stamped.length===132
 &&stamped.filter(p=>getTier(p)==='A').length===16
 &&stamped.filter(p=>getTier(p)==='B').length===21
 &&stamped.filter(p=>getTier(p)==='C').length===95;
const verified=receiptCurrent&&raw!==null&&Number.isFinite(raw)&&excluded>=0;
const warning=nov9Approved?'November 9 import reconciled: four approved source-row exclusions.'
 :!verified?' RECONCILIATION REQUIRED: latest import receipt or stamped profile batch not verified; do not use these as official Power BI totals.'
 :excluded>0?' RECONCILIATION REQUIRED: '+excluded+' source-row exclusion'+(excluded===1?'':'s')+' must be reviewed before treating import totals as official.'
 :' Import receipt matches the latest stamped profile count.';
meta.textContent='Data verification · '+latest+' · '+stamped.length+' stamped profiles; '+stampedC.length+' stamped C profiles; '+(importRow?raw+' imported rows':'import receipt unavailable')+'. '+warning+' Inactive, hidden and non-C profiles excluded.';
const summary=document.getElementById('rmGrowCleanSummary');if(summary)summary.textContent=state.rows.length+' active C relationships · Review growth, protect those at risk, and follow referrals through to business.';
stats().forEach(([label,value,target])=>{const c=document.createElement('div');c.className='rmGrowStat';c.setAttribute('role','button');c.tabIndex=0;c.setAttribute('aria-label','View '+label);const activate=()=>view(target);c.addEventListener('click',activate);c.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();activate()}});const strong=document.createElement('strong');strong.textContent=value;const sub=document.createElement('span');sub.textContent=label;c.append(strong,sub);grid.append(c)});
const list=filtered();const viewLabel={grow:'All active C partners',protect:'Need Attention',convert:'Referral Opportunities',near:'Close to B',missing:'Missing Next Step'};const viewCount=document.getElementById('rmGrowViewCount');if(viewCount)viewCount.textContent=(viewLabel[state.view]||'Selected view')+': '+list.length+' of '+state.rows.length+' active C agents. These are filtered groups, not missing records.';const sortTitle={priority:'today’s follow-ups and relationship risk','leads-desc':'most annual leads','leads-asc':'fewest annual leads','closings-desc':'most annual closings','closings-asc':'fewest annual closings','lastlead-desc':'longest since last lead','lastlead-asc':'shortest since last lead',name:'agent name'};subtitle.textContent=list.length+' relationships · Sorted by '+(sortTitle[state.sort]||'priority')+'. Counts may overlap across views.';
for(const p of list){
const tr=document.createElement('tr');const agentCell=cell(tr,'');const agentLink=document.createElement('button');agentLink.type='button';agentLink.className='rmGrowAgentLink';agentLink.textContent=p.name+' · '+p.tier;agentLink.setAttribute('aria-label','Open '+p.name+' agent plan');agentLink.addEventListener('click',()=>{try{if(!window.rmGrowthDeepDive?.edit||window.rmGrowthDeepDive.edit(p.sourceName)===false)throw Error('Plan editor unavailable');}catch(e){setStatus('Could not open '+p.name+' plan. Refresh shared data.')}});agentCell.append(agentLink);const ownership=document.createElement('div');ownership.className='rmGrowSmall';ownership.textContent='RM: '+p.rm+' · LP: '+p.lp+(p.rm==='Amanda'?'':' · Coordinate with owner');agentCell.append(ownership);cell(tr,(p.leads??'—')+' leads / '+(p.closings??'—')+' closes'+(p.closings===1?' · 1 more for B':''));cell(tr,p.daysNoLead===null?'Lead date unknown':p.daysNoLead+' days since lead');
const actionCell=cell(tr,'');
const detail=document.createElement('details'),reason=document.createElement('summary');
reason.textContent=attentionReason(p).split(' · ')[0];detail.append(reason,document.createTextNode(p.rm==='Amanda'?p.action:'Coordinate with assigned RM before outreach.'));actionCell.append(detail);const next=document.createElement('div');next.className='rmGrowSmall';next.textContent='Last meaningful contact: '+(p.last_contact||'Not recorded')+' · Next: '+(p.next_growth_opportunity||'Not documented')+' · Due: '+(dueDate(p)||'Not set');detail.append(next);if(p.partner_pain_points){const d=document.createElement('div');d.className='rmGrowSmall';d.textContent='Known blocker: '+p.partner_pain_points;detail.append(d)}
const td=document.createElement('td');const btn=document.createElement('button');btn.className='rmGrowBtn alt';btn.textContent='Plan';btn.addEventListener('click',()=>{try{if(window.rmGrowthDeepDive&&typeof window.rmGrowthDeepDive.edit==='function'){const opened=window.rmGrowthDeepDive.edit(p.sourceName);if(opened===false)throw Error('Agent record could not be opened');}else throw Error('Agent plan editor is unavailable. Refresh this page.');}catch(e){setStatus('Could not open '+p.name+' plan: '+(e.message||'Unknown error'));}});const log=document.createElement('button');log.className='rmGrowBtn alt';log.textContent='Log';log.setAttribute('aria-label','Log activity for '+p.name);log.style.marginLeft='5px';td.append(btn,log);log.addEventListener('click',()=>{if(typeof prefillActivityLog==='function')prefillActivityLog(p.sourceName);else switchTab('log')});tr.append(td);tbody.append(tr);
if(p.rm!=='Amanda')log.remove();
}
if(!list.length){const tr=document.createElement('tr');const td=document.createElement('td');td.colSpan=5;td.textContent='No relationships match this view. Try a different filter.';tr.append(td);tbody.append(tr)}
partnerPages(tbody);subtitle.textContent=list.length+' partners · '+(sortTitle[state.sort]||'priority');
const owned=state.rows.filter(p=>p.rm==='Amanda'),focus=[...owned].filter(p=>protectionReasons(p).length||p.closings===1||!p.next_growth_opportunity).sort((a,b)=>todayRank(b)-todayRank(a)||a.name.localeCompare(b.name)).slice(0,3);
brief.replaceChildren();
for(const p of focus){
 const card=document.createElement('article');card.className='partnerPick';
 const lp=document.createElement('small'),name=document.createElement('b'),reason=document.createElement('span'),actions=document.createElement('div');
 lp.textContent='LP · '+(p.lp==='__REMOVED__'?'Unassigned':p.lp);name.textContent=p.name;
 reason.textContent=dueType(p)==='overdue'?'Follow up · due '+dueDate(p):dueType(p)==='today'?'Follow up today':p.competitor_risk_flag?'Check for service concerns':p.closings===1?'One closing away from B':!p.last_contact?'Check the last conversation':'Reconnect about buyer needs';
 const log=actionBtn('Log activity',()=>typeof prefillActivityLog==='function'?prefillActivityLog(p.sourceName):switchTab('log'));
 const plan=actionBtn('Open plan',()=>{if(!window.rmGrowthDeepDive?.edit||window.rmGrowthDeepDive.edit(p.sourceName)===false)setStatus('Unable to open plan. Refresh and retry.')});
 log.className='rmGrowBtn';plan.className='rmGrowBtn alt';actions.append(log,plan);card.append(lp,name,reason,actions);brief.append(card);
}
if(!focus.length)brief.textContent='No priority calls flagged.';
const home=document.getElementById('rmGrowHomeHint');if(home)home.textContent=owned.filter(r=>r.tier==='C'&&r.closings===1).length+' C agents with 1 close · '+owned.filter(r=>r.daysNoLead!==null&&r.daysNoLead>=30).length+' with 30+ days since last lead. Open the work order →';
}
function view(v){document.getElementById('view-growth-command')?.partnerMode?.(false);state.view=v;document.querySelectorAll('.rmGrowNav button').forEach(b=>b.classList.toggle('active',b.dataset.view===v));const desc={grow:'All C Partners: grow relationships with a clear referral goal and a dated next step.',protect:'Need Attention: agents with referral or meaningful-contact gaps of 30+ days, missing history, competitor flags or due commitments. These are review signals, not confirmed lost partners. Call to understand their buyer pipeline, resolve service issues, agree on a referral opportunity, and schedule follow-up.',convert:'Referral Opportunities: C agents who have referred at least one lead in the past year. Coordinate with their loan partner to move qualified buyers forward and ask for the next referral.',near:'Close to B: C agents with one annual closing. One additional verified closing would meet the two-closing B threshold, subject to official tier rules.',missing:'Missing Next Step: C agents without a saved next growth opportunity. Set a specific buyer/referral action and due date.'};const expl=document.getElementById('rmGrowViewExplain');if(expl)expl.textContent=desc[v]||desc.grow;render();}

/* Compact daily activity overview. Independent of work queue: only real activity, not imported transaction triggers. */
const rmActivityEscape=s=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','"':'&quot;'}[ch]));
const rmActivityToday=easternToday;

function rmActivityCardCreate(){
 const home=document.getElementById('view-week');
 if(!home||document.getElementById('rmActivityTodayCard'))return;
 const css=document.createElement('style');css.id='rmCompactActivityStyles';css.textContent=`
 #rmActivityTodayCard{background:#fff;border:1px solid #e7e7eb;border-radius:12px;margin:9px 0;padding:11px 13px;color:#24252e;box-shadow:none}
 #rmActivityTodayCard .rmActHead{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
 #rmActivityTodayCard h2{font-size:14px;margin:0;font-weight:700;letter-spacing:-.02em}
 #rmActivityTodayCard .rmActMeta{font-size:11px;color:#747780}
 #rmActivityTodayCard .rmActActions{display:flex;gap:6px;flex-wrap:wrap}
 #rmActivityTodayCard .rmActRefresh{border:1px solid #e3e1e9;border-radius:8px;padding:6px 9px;color:#57466e;background:white;cursor:pointer;font-size:11px;font-weight:600}
 #rmActivityTodayCard .rmActStats{display:flex;align-items:center;gap:5px 13px;flex-wrap:wrap;margin:9px 0 2px}
 #rmActivityTodayCard .rmActStat{display:inline-flex;align-items:baseline;gap:4px;padding:0;border:0;background:none}
 #rmActivityTodayCard .rmActStat strong{font-size:16px;color:#383042}
 #rmActivityTodayCard .rmActStat span{font-size:11px;color:#70717c}
 #rmActivityTodayCard .rmActDetails{border-top:1px solid #eeeef1;margin-top:9px;padding-top:2px}
 #rmActivityTodayCard .rmActDetails summary{cursor:pointer;font-size:11px;font-weight:650;padding:7px 1px;color:#66537b}
 #rmActivityTodayCard .rmActItems{margin:0;padding:0;list-style:none;max-height:none;overflow:visible}
 #rmActivityTodayCard .rmActItems>li:not(.rmActDetailRow){display:flex;gap:12px;align-items:baseline;justify-content:space-between;border-top:1px solid #f0f0f2;padding:9px 3px;font-size:12px;line-height:1.4}
 #rmActivityTodayCard .rmActItems time{white-space:nowrap;color:#777984;font-size:11px;font-variant-numeric:tabular-nums}
 #rmActivityTodayCard .rmActItems small{color:#747580;font-size:11px}
 #rmActivityTodayCard .rmActAgent{font:inherit;font-size:12px;font-weight:700;color:#554270;background:none;border:0;padding:0;cursor:pointer;text-align:left;text-decoration:underline;text-decoration-color:#d5ccdf;text-underline-offset:3px}
 #rmActivityTodayCard .rmActAgent:hover{color:#382d49;text-decoration-color:currentColor}
 #rmActivityTodayCard .rmActAgent:focus-visible{outline:2px solid #816a9a;outline-offset:3px;border-radius:3px}
 #rmActivityTodayCard .rmActDetailPanel{background:#f8f8fa;border:1px solid #e6e6eb;border-radius:10px;margin:3px 0 10px;padding:14px 16px;font-size:12px}
 #rmActivityTodayCard .rmActDetailPanel[hidden]{display:none!important}
 #rmActivityTodayCard .rmActDetailTitle{font-size:14px;font-weight:700;color:#282833;margin:0 0 8px}
 #rmActivityTodayCard .rmActDetailGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 14px}
 #rmActivityTodayCard .rmActDetailGrid strong{display:block;color:#666875;font-size:10px;margin-bottom:3px}
 #rmActivityTodayCard .rmActDetailGrid span{display:block;overflow-wrap:anywhere;color:#292b34}
 #rmActivityTodayCard .rmActDetailNotes{border-top:1px solid #e7e7ec;margin-top:11px;padding-top:10px;overflow-wrap:anywhere;color:#292b34;line-height:1.55}#rmActivityTodayCard .rmActDetailNotes div{margin-top:5px;white-space:pre-wrap;line-height:1.6;font-size:12px}#rmActivityTodayCard .rmActDetailNotes strong{color:#555968;font-size:11px}#rmActivityTodayCard .rmActDetailRow{list-style:none;padding:0!important;border:0!important;display:block!important}#rmActivityTodayCard .rmActItems>li.rmActSelected{background:#faf9fc;border-radius:7px}
 #rmActivityTodayCard .rmActDetailClose{border:1px solid #dedee6;border-radius:7px;background:#fff;font-size:11px;color:#534568;padding:5px 9px;cursor:pointer;float:right}
 @media(max-width:620px){#rmActivityTodayCard .rmActDetailGrid{grid-template-columns:1fr}}

 #rmActivityTodayCard #rmActUpdated{padding:8px 0 2px}
 @media(max-width:620px){#rmActivityTodayCard .rmActHead{align-items:flex-start}#rmActivityTodayCard .rmActStats{gap:6px 11px}#rmActivityTodayCard .rmActItems li{display:block}#rmActivityTodayCard .rmActItems time{display:block;margin-top:3px}}
 `;document.head.appendChild(css);
 const card=document.createElement('section');card.id='rmActivityTodayCard';card.setAttribute('aria-label',"Amanda's activity today");
 card.innerHTML='<div class="rmActHead"><div><h2>Amanda’s Activity Today</h2><div class="rmActMeta" id="rmActDate"></div></div><div class="rmActActions"><button type="button" class="rmActRefresh" id="rmActRefresh">Refresh</button><button type="button" class="rmActRefresh" id="rmActFaceTime">Face Time · C Partners ↗</button></div></div><div class="rmActStats" id="rmActStats"></div><details class="rmActDetails" id="rmActDetails"><summary id="rmActDetailsLabel">View recent activity</summary><ul class="rmActItems" id="rmActItems"><li>Loading today’s activity…</li></ul><div class="rmActMeta" id="rmActUpdated"></div></details>';
 home.insertBefore(card,home.firstChild);
 rmActivityMountInWorkday();
 card.querySelector('#rmActRefresh').addEventListener('click',rmActivityCardLoad);
 card.querySelector('#rmActFaceTime').addEventListener('click',()=>window.rmGrowthCommand?.openFaceTime());
 rmActivityCardLoad();
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)rmActivityCardLoad()});
 window.addEventListener('focus',rmActivityCardLoad);
}

function rmActivityMountInWorkday(){
 const card=document.getElementById('rmActivityTodayCard');
 const plan=document.getElementById('rmExecutionPlan');
 if(!card||!plan)return;
 // Activity belongs in the real Today snapshot, not the hidden legacy view root.
 const supporting=plan.querySelector('#execSupporting');if(supporting){if(card.parentElement!==supporting)supporting.append(card);card.hidden=false;card.style.removeProperty('display');return;}
 const quick=plan.querySelector('#execQuickLog');
 if(quick&&card.previousElementSibling!==quick)quick.after(card);
 else if(!quick&&card.parentElement!==plan)plan.prepend(card);
 card.hidden=false;card.style.removeProperty('display');
}
window.addEventListener('rm-execution-plan-ready',rmActivityMountInWorkday);
window.addEventListener('rm-work-queue-changed',rmActivityMountInWorkday);
let rmActivityBusy=false;
async function rmActivityCardLoad(){
 const card=document.getElementById('rmActivityTodayCard');if(!card||rmActivityBusy)return;
 const today=rmActivityToday();card.querySelector('#rmActDate').textContent=today;
 const list=card.querySelector('#rmActItems'),stats=card.querySelector('#rmActStats');
 if(typeof sbFetch!=='function'){list.innerHTML='<li>Shared activity data is unavailable.</li>';return}
 rmActivityBusy=true;
 try{
 const rows=await sbFetch('amanda_activities?select=id,agent_name,act_type,act_date,outcome,created_at,notes,follow_up_date&act_date=eq.'+today+'&order=created_at.desc&limit=1000');
 if(!Array.isArray(rows))throw Error('The shared activity service did not return a list.');
 const items=rows.filter(a=>{
  const t=String(a.act_type||'').trim().toLowerCase(),n=String(a.notes||'');
  return t!=='funded unit snapshot'&&!/transaction snapshot|clear to close|new contract/.test(t)&&!n.includes('[TXN_TRIGGER]')&&!n.includes('[TXN_SNAPSHOT]')&&!n.includes('[TXN_SUPPRESSED]');
 });
 const calls=items.filter(a=>/call|talk.to|outreach|check.in|listing agent update/.test(String(a.act_type||'').toLowerCase()));
 const conversations=items.filter(a=>/connected|talked|positive|spoke|conversation|reached/.test(String(a.outcome||'').toLowerCase()));
 const meetings=items.filter(a=>/meeting|break bread|business planning/.test(String(a.act_type||'').toLowerCase()));
 const followups=items.filter(a=>/follow.up|check.in|reconnect/.test(String(a.act_type||'').toLowerCase()));
 stats.innerHTML=[['Calls logged',calls.length],['Conversations',conversations.length],['Meetings',meetings.length],['Follow-ups',followups.length]].map(([label,n])=>'<div class="rmActStat"><strong>'+n+'</strong><span>'+label+'</span></div>').join('');
 
 const formatLoggedTime=value=>{
  const raw=String(value||'').trim().replace(' ','T');
  if(!raw)return 'Time unavailable';
  // Database created_at is stored as a UTC timestamp without a timezone suffix.
  const stamped=/Z$|[+-]\d{2}:?\d{2}$/.test(raw)?raw:raw+'Z';
  const timestamp=new Date(stamped);
  if(Number.isNaN(timestamp.getTime()))return 'Time unavailable';
  return timestamp.toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
 };

 const visible=items.slice(0,5);
 list.innerHTML=visible.length?visible.map((a,i)=>'<li><span><button type="button" class="rmActAgent" data-activity-index="'+i+'" aria-expanded="false" aria-label="View activity details for '+rmActivityEscape(a.agent_name||'Agent')+'">'+rmActivityEscape(typeof rmNameLabel==='function'?rmNameLabel(a.agent_name||'Agent'):(a.agent_name||'Agent'))+'</button> · '+rmActivityEscape(a.act_type||'Activity')+'<div><small>'+rmActivityEscape(a.outcome||'Logged')+'</small></div></span><time>'+rmActivityEscape(formatLoggedTime(a.created_at))+'</time></li>').join(''):'<li class="rmActEmpty">No activity logged today yet.</li>';
 const humanNotes=value=>{
   const raw=String(value||'').trim();
   const context=[...raw.matchAll(/\[UPDATE_KIND:([^\]]+)\]/gi)].map(match=>match[1].trim()).filter(Boolean);
   // Remove machine-only tracking fields; they stay intact in the saved activity record.
   const message=raw.replace(/\[[A-Z][A-Z0-9_]*(?::[^\]]*)?\]/gi,' ').replace(/\s+/g,' ').replace(/^\s*(?:TT|VM)\s*[-:]\s*/i,'').trim();
   return {message:message||'No conversation notes recorded.',context:context[0]||''};
 };
 list.querySelectorAll('[data-activity-index]').forEach(button=>{
  button.addEventListener('click',()=>{
   const current=list.querySelector('.rmActDetailRow');
   const wasOpen=button.getAttribute('aria-expanded')==='true';
   if(current)current.remove();
   list.querySelectorAll('[data-activity-index]').forEach(el=>{el.setAttribute('aria-expanded','false');el.closest('li')?.classList.remove('rmActSelected')});
   if(wasOpen)return;
   const a=visible[Number(button.dataset.activityIndex)];
   if(!a)return;
   const label=typeof rmNameLabel==='function'?rmNameLabel(a.agent_name||'Agent'):(a.agent_name||'Agent');
   const formatDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(String(d||''))?new Date(d+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'Not scheduled';
   const notes=humanNotes(a.notes);
   const detailRow=document.createElement('li');
   detailRow.className='rmActDetailRow';
   const detailPanel=document.createElement('section');
   detailPanel.className='rmActDetailPanel';
   detailPanel.setAttribute('aria-label','Logged activity details for '+label);
   detailPanel.innerHTML='<button type="button" class="rmActDetailClose" aria-label="Close activity details">Close ×</button>'+
     '<h3 class="rmActDetailTitle">'+rmActivityEscape(label)+'</h3>'+
     '<div class="rmActDetailGrid">'+
     '<div><strong>Activity</strong><span>'+rmActivityEscape(a.act_type||'Not recorded')+'</span></div>'+
     '<div><strong>Outcome</strong><span>'+rmActivityEscape(a.outcome||'Not recorded')+'</span></div>'+
     '<div><strong>Logged</strong><span>'+rmActivityEscape(formatLoggedTime(a.created_at))+'</span></div>'+
     '<div><strong>Next follow-up</strong><span>'+rmActivityEscape(formatDate(a.follow_up_date))+'</span></div></div>'+
     (notes.context?'<div class="rmActDetailNotes"><strong>Transaction update</strong><div>'+rmActivityEscape(notes.context)+'</div></div>':'')+
     '<div class="rmActDetailNotes"><strong>Conversation notes / next steps</strong><div>'+rmActivityEscape(notes.message)+'</div></div>';
   detailRow.appendChild(detailPanel);
   button.closest('li').after(detailRow);
   button.setAttribute('aria-expanded','true');
   button.closest('li').classList.add('rmActSelected');
   detailPanel.querySelector('.rmActDetailClose').addEventListener('click',()=>{detailRow.remove();button.setAttribute('aria-expanded','false');button.closest('li')?.classList.remove('rmActSelected');button.focus()});
  });
 });
 card.querySelector('#rmActDetailsLabel').textContent='Recent activity · '+visible.length+' of '+items.length+' logged';
 card.querySelector('#rmActUpdated').textContent='From shared activity log · '+items.length+' logged activities today';
 }catch(e){list.innerHTML='<li>Could not load today’s activity. Use Refresh activity to try again.</li>';stats.innerHTML='';}
 finally{rmActivityBusy=false;}
}

function create(){
if(document.getElementById('rmGrowthHome'))return;
const style=document.createElement('style');style.textContent=STYLE;document.head.append(style);
const home=document.getElementById('view-week');if(!home)return;
rmActivityCardCreate();
const box=document.createElement('section');box.id='rmGrowthHome';box.innerHTML='<h2>📈 Grow & Protect Agent Business</h2><p>All active C partners only. Grow C → B opportunities, protect existing C relationships, and convert referrals into business. Meetings are activities—not the outcome.</p><p id="rmGrowHomeHint">Open the growth work order for live priorities →</p><div class="rmGrowthHomeActions"><button class="rmGrowBtn" id="rmGrowHomeOpen">Open Growth Work Order</button><button class="rmGrowBtn alt" id="rmGrowHomePortfolio">Portfolio Health</button><button class="rmGrowBtn alt" id="rmGrowHomeRefresh">Refresh priorities</button></div>';
box.hidden=true;home.insertBefore(box,home.firstChild); // Avoid duplicating the daily relationship reminder
let nav=document.querySelector('.tab[data-tab="growth"]');if(nav){const newnav=document.createElement('div');newnav.className='tab';newnav.dataset.tab='growth-command';newnav.title='Live growth, retention, conversion and weekly action plan';newnav.innerHTML='<span class="nav-num">↑</span><span>Grow + Protect</span>';nav.before(newnav);nav.hidden=true;nav.setAttribute('aria-hidden','true');nav.style.display='none';newnav.addEventListener('click',()=>open());
 const faceNav=document.createElement('div');faceNav.className='tab rmFaceTimeNav';faceNav.setAttribute('role','button');faceNav.tabIndex=0;
 faceNav.title='Amanda C-account Break Bread and Office Visit schedule';
 faceNav.innerHTML='<span class="nav-num">◷</span><span>Face Time · C Partners</span>';
 newnav.after(faceNav);
 faceNav.addEventListener('click',()=>openFaceTime());
 faceNav.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openFaceTime()}});
}
const target=document.getElementById('view-growth');if(!target)return;
const page=document.createElement('div');page.className='view';page.id='view-growth-command';page.innerHTML='<div class="rmGrowTop"><h2>Protect & Grow Relationships</h2><p>Start with relationships that need attention. Resolve concerns, earn referrals and agree on the next step.</p></div><div class="rmGrowthHomeActions"><button id="rmGrowRefresh" class="rmGrowBtn">↻ Refresh shared data</button><button id="rmGrowPortfolio" class="rmGrowBtn alt">Portfolio health</button><button id="rmGrowExistingGrowth" class="rmGrowBtn alt">Tier results</button></div><p class="rmGrowSmall" id="rmGrowStatus" role="status"></p><p id="rmGrowCleanSummary" class="rmGrowHelp">Loading live C-agent priorities…</p><details id="rmGrowAdminAudit"><summary>Data verification · admin details</summary><div class="rmGrowNotice" id="rmGrowMeta">Checking live data…</div></details><div id="rmGrowStats" class="rmGrowStatGrid"></div><div class="rmGrowNav"><button data-view="protect" class="active">Protect relationships</button><button data-view="grow">All C partners</button><button data-view="convert">Referral Opportunities</button><button data-view="near">Close to B</button><button data-view="missing">Missing Next Step</button></div><p id="rmGrowViewExplain" class="rmGrowHelp" role="status">Protect relationships: review referral gaps, contact gaps, competitor concerns and due commitments.</p><p id="rmGrowViewCount" class="rmGrowHelp" aria-live="polite">Showing all active C agents.</p><section class="rmGrowList"><h3>Priority relationships</h3><p id="rmGrowSubtitle" class="rmGrowSmall">Refresh to load.</p><div class="rmGrowFilters"><input id="rmGrowSearch" type="search" placeholder="Search agent names…" aria-label="Search growth agents"><select id="rmGrowSort" aria-label="Sort C-agent relationships"><option value="priority">Sort: Recommended priority</option><option value="closings-desc">Closings: most first</option><option value="closings-asc">Closings: fewest first</option><option value="leads-desc">Leads: most first</option><option value="leads-asc">Leads: fewest first</option><option value="lastlead-desc">Days since lead: longest</option><option value="lastlead-asc">Days since lead: shortest</option><option value="name">Agent name: A to Z</option></select><button class="rmGrowBtn alt" id="rmGrowExport">Export visible CSV</button></div><div class="rmGrowTableWrap"><table class="rmGrowTable"><thead><tr><th>Agent</th><th>12-month business</th><th>Last lead</th><th>Why this agent / next action</th><th>Actions</th></tr></thead><tbody id="rmGrowRows"></tbody></table></div></section><section class="rmGrowList"><h3>Today’s Top Priorities</h3><div id="rmGrowBrief" class="rmGrowSmall">Loads with shared source.</div></section><details class="rmGrowList"><summary>30 / 60 / 90 growth framework</summary><div class="rmGrowSteps"><div><b>30 days — discover</b><p>Confirm buyer demand, identify service and conversion blockers, and set a dated referral commitment.</p></div><div><b>60 days — convert</b><p>Follow qualified referrals through preapproval and contracts. Coordinate with the correct LP on barriers.</p></div><div><b>90 days — measure</b><p>Review actual referrals, closings, retained activity, and verified tier movement; reset the plan.</p></div></div><p class="rmGrowSmall">Production and last-lead figures reflect shared agent profiles, not a complete loan-level conversion funnel. Review LP Tracker for individual buyer status. Contact history and outreach reasons must be logged through the existing RM workflow.</p></details>';
target.after(page);const priorities=page.querySelector('#rmGrowBrief')?.closest('section');const statsGrid=page.querySelector('#rmGrowStats');if(priorities&&statsGrid)statsGrid.before(priorities);
const invite=document.createElement('section');invite.id='rmInvitePlanner';invite.className='rmGrowList';invite.innerHTML='<h3>Face Time · Break Breads & Office Visits</h3><p class="rmGrowHelp">Who should Amanda invite next? Shows active C agents, prior Break Breads and upcoming meetings from shared records. Click a name to open their plan. No calls are automatically assigned.</p><p class="rmInviteCount rmGrowSmall">Loading current relationships…</p><div class="rmGrowFilters"><input id="rmInviteSearch" type="search" placeholder="Search agents…" aria-label="Search C-agent Face Time"><select id="rmInviteFilter"><option value="all">All C partners</option><option value="unscheduled">Needs scheduling</option><option value="scheduled">Already scheduled</option></select><select id="rmInviteSort"><option value="urgent">Sort: most urgent</option><option value="scheduled">Next booked date</option><option value="az">Agent A–Z</option></select></div><div class="rmGrowTableWrap"><table class="rmGrowTable"><thead><tr><th>Agent</th><th>Last visit</th><th>Next meeting</th><th>Next contact</th><th>Last meaningful contact</th><th>Why prioritize</th><th>Action</th></tr></thead><tbody></tbody></table></div><p class="rmGrowSmall">Next contact comes from a saved follow-up date. A growth deadline is not automatically treated as a promised contact date.</p>';
page.append(invite);const inviteDetails=document.createElement('details');inviteDetails.className='rmGrowList';const inviteSummary=document.createElement('summary');inviteSummary.textContent='Face Time & meeting scheduling';inviteDetails.append(inviteSummary);invite.before(inviteDetails);inviteDetails.append(invite);
const top=page.querySelector('.rmGrowTop');
const faceNav=document.createElement('button');faceNav.type='button';faceNav.id='rmFaceTimeJump';
faceNav.className='rmGrowBtn';faceNav.textContent='Face Time · C Partners';
faceNav.setAttribute('aria-label','Open Face Time scheduling for C partners');
faceNav.onclick=()=>{inviteDetails.open=true;invite.scrollIntoView({behavior:'smooth',block:'start'});const search=invite.querySelector('#rmInviteSearch');if(search)search.focus({preventScroll:true})};
top?.after(faceNav);

const visitForm=document.createElement('section');visitForm.id='rmInviteForm';visitForm.className='rmGrowList';visitForm.hidden=true;
visitForm.innerHTML='<h3 id="rmInviteAgent">Visit</h3><div class="rmGrowFilters"><label>Date <input id="rmInviteDate" type="date" required></label><label>Visit type <select id="rmInviteType"><option>Break Bread</option><option>Office Visit</option><option>Agent Lunch</option></select></label></div><label>Notes / visit outcome <textarea id="rmInviteNotes" rows="2" style="width:100%;min-height:75px" placeholder="Purpose, outcome, or next step"></textarea></label><div class="rmGrowthHomeActions"><button class="rmGrowBtn" type="button" id="rmInviteSave">Save</button><button class="rmGrowBtn alt" type="button" id="rmInviteCancel">Cancel</button></div><p id="rmInviteResult" role="status" class="rmGrowHelp"></p>';
invite.after(visitForm);partnerLayout(page,inviteDetails,priorities);
for(const id of ['rmInviteSearch','rmInviteFilter','rmInviteSort'])document.getElementById(id)?.addEventListener(id==='rmInviteSearch'?'input':'change',rmInvitePlannerRender);
document.getElementById('rmInviteSave').onclick=rmInviteSave;
document.getElementById('rmInviteCancel').onclick=()=>{visitForm.hidden=true;rmInviteSelected=null};


document.getElementById('rmGrowHomeOpen').onclick=open;
document.getElementById('rmGrowHomePortfolio').onclick=()=>switchTab('portfolio');
document.getElementById('rmGrowHomeRefresh').onclick=()=>refresh();
document.getElementById('rmGrowPortfolio').onclick=()=>switchTab('portfolio');
document.getElementById('rmGrowExistingGrowth').onclick=()=>{const panel=document.getElementById('gdMigrations');if(panel){panel.closest('details').open=true;panel.scrollIntoView({behavior:'smooth',block:'start'});}else setStatus('Tier results are loading. Refresh the page to retry.');};
document.getElementById('rmGrowRefresh').onclick=refresh;
document.querySelectorAll('.rmGrowNav button').forEach(b=>b.addEventListener('click',()=>view(b.dataset.view)));
document.getElementById('rmGrowSearch').addEventListener('input',e=>{state.search=e.target.value;render()});document.getElementById('rmGrowSort').addEventListener('change',e=>{state.sort=e.target.value;render()});

document.getElementById('rmGrowExport').addEventListener('click',()=>{const rows=[['Agent','Tier','Owner','Leads past year','Closings past year','Closings to B','Days since last lead','Suggested action','Source'],...filtered().map(p=>[p.name,p.tier,p.rm,p.leads??'',p.closings??'',p.closings===1?1:p.closings===0?2:'verify',p.daysNoLead??'',p.action,'Shared agent profile'])];const csv=rows.map(r=>r.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(',')).join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv'})),a=document.createElement('a');a.href=url;a.download='rm-growth-work-order.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});
setTimeout(()=>{if(!state.loaded&&!state.loading)refresh()},3500);
}
function open(){document.getElementById('view-growth-command')?.partnerMode?.(false);if(typeof switchTab==='function'){switchTab('growth-command');if(!state.loaded)refresh();}else location.href='./c-to-b-opportunities.html'}
function openFaceTime(){
 open();document.getElementById('view-growth-command')?.partnerMode?.(true);
 const tryFocus=()=>{const el=document.getElementById('rmInvitePlanner');if(el){const details=el.closest('details');if(details)details.open=true;document.getElementById('view-growth-command')?.scrollIntoView({block:'start'});document.getElementById('rmInviteSearch')?.focus({preventScroll:true})}};
 tryFocus();
 setTimeout(tryFocus,250);
}

function rotationResult(today=easternToday()){
 if(!state.loaded||rotationHistory===null)return {ready:false};
 const monday=weekMonday(today),month=today.slice(0,7)+'-01',weekNames=new Set((weeklyState.week===monday?weeklyState.record?.agent_names:[])?.map(key)||[]);
 const risks=new Map(protectionCandidates().map(p=>[key(p.sourceName),p])),profiles=new Map();
 for(const p of state.profiles){
  const k=key(p.agent_name),tier=getTier(p);
  if(!k||profiles.has(k)||getOwner(p)!=='Amanda'||!tier||date(p.powerbi_last_seen_at)!==date(state.lastSeen)||p.do_not_contact===true||p.relationship_status==='inactive'||p.lp_outreach_status==='nurture'||p.display_name==='__HIDDEN__'||p.relationship_type==='strategic_partner')continue;
  profiles.set(k,p);
 }
 const contact=new Map();
 for(const a of rotationHistory){
  const k=key(a.agent_name),day=date(a.act_date);
  if(!profiles.has(k)||!day||day>today||/snapshot|lp tuesday file update|internal|funded unit/i.test(a.act_type||''))continue;
  const live=isLiveRelationship(a),attempt=live||(/call|outreach|follow.up|agent talk.to|listing agent update/i.test(a.act_type||'')&&/voicemail|no answer|no response|text sent|email sent|attempt|meeting scheduled/i.test(a.outcome||''));
  if(!attempt)continue;
  const v=contact.get(k)||{attempts:[],live:[]};
  v.attempts.push(a);if(live)v.live.push(a);contact.set(k,v);
 }
 const rows=[];
 for(const [k,p] of profiles){
  const v=contact.get(k)||{attempts:[],live:[]},risk=risks.get(k),tier=getTier(p),cadence=tier==='A'||tier==='Channel'?14:tier==='B'?21:30;
  const lastLive=[date(p.last_meaningful_contact_date),...v.live.map(a=>date(a.act_date))].filter(d=>d&&d<=today).sort().at(-1)||'';
  const lastAttempt=v.attempts.map(a=>date(a.act_date)).sort().at(-1)||'';
  const latestRecord=v.attempts.slice().sort((a,b)=>date(b.act_date).localeCompare(date(a.act_date))||String(b.created_at||'').localeCompare(String(a.created_at||''))||String(b.id||'').localeCompare(String(a.id||'')))[0];
  const loggedDue=date(latestRecord?.follow_up_date),profileDue=date(p.next_rm_followup),growthDue=date(p.growth_opportunity_deadline),recoveryDue=date(risk?.active?.followup_date);
  // The latest recorded follow-up supersedes stale routine dates, not an independent open recovery commitment.
  const routineDue=loggedDue||[profileDue,growthDue].filter(d=>d&&(!lastLive||d>lastLive)).sort()[0]||'';
  const due=[routineDue,recoveryDue].filter(Boolean).sort()[0]||'';
  const urgent=Boolean(due&&due<=today);
  const liveWeek=v.live.filter(a=>date(a.act_date)>=monday),liveMonth=v.live.filter(a=>date(a.act_date)>=month);
  const attemptedWeek=v.attempts.filter(a=>date(a.act_date)>=monday),attemptedMonth=v.attempts.filter(a=>date(a.act_date)>=month);
  const gap=lastLive?Math.max(0,Math.round((Date.parse(today)-Date.parse(lastLive))/86400000)):null;
  const selected=weekNames.has(k),reason=urgent?'Promised follow-up due '+due:risk?risk.reasons.join(' · '):selected&&!liveWeek.length?'Selected growth agent — meaningful conversation still needed':gap===null?'No verified recent meaningful contact':gap>=cadence?gap+' days since meaningful contact':'Portfolio coverage';
  // A completed live conversation moves a routine partner down; a promised due action always overrides rotation.
  const eligible=lastAttempt!==today&&(urgent||!liveWeek.length&&(Boolean(risk)||selected||gap===null||gap>=cadence));
  const advice=risk?protectionAdvice(risk):selected||(tier==='C'&&Number(p.closes_past_year)===1)?{action:'Review growth plan and next buyer opportunity',conversation:'What buyers are you working with and how can we help secure the next closing?',outcome:'Buyer introduction or dated growth commitment'}:{action:'Reconnect and ask for current buyer pipeline',conversation:'How is business and where can we help with your next buyer?',outcome:'Meaningful conversation and specific next step'};
  rows.push({name:rmNameLabel(p.display_name||p.agent_name),sourceName:p.agent_name,tier,closings:p.closes_past_year==null?null:Number(p.closes_past_year),leads:p.total_leads_past_year==null?null:Number(p.total_leads_past_year),latestLead:date(p.latest_lead_date),latestClose:date(p.latest_close_date),sourceDate:date(p.powerbi_last_seen_at),nextDate:due,nextMeeting:date(p.next_meeting_date),growthPlan:p.next_growth_opportunity||'',partnerGoals:p.partner_goals||'',phone:p.phone||'',email:p.email||'',latestNote:latestRecord?.notes||'',latestNoteDate:date(latestRecord?.act_date),latestNoteOutcome:latestRecord?.outcome||'',lp:state.ownerMap[k]?.lp||'Unassigned',lastLive,lastAttempt,gap,cadence,urgent,eligible,risk:Boolean(risk),selected,reason,...advice,liveWeek,liveMonth,attemptedWeek,attemptedMonth,priority:(urgent?100000:0)+(risk?1000+Math.min(risk.priority,300):0)+(selected&&!liveWeek.length?700:0)+(gap===null?300:Math.min(gap,180)*4)-(attemptedWeek.length*80)});
 }
 rows.sort((a,b)=>b.priority-a.priority||a.name.localeCompare(b.name));
 return {ready:true,rows,queue:rows.filter(x=>x.eligible),tiers:['Channel','A','B','C'].map(t=>{const r=rows.filter(x=>x.tier===t);return {tier:t,total:r.length,attemptedWeek:r.filter(x=>x.attemptedWeek.length).length,liveWeek:r.filter(x=>x.liveWeek.length).length,attemptedMonth:r.filter(x=>x.attemptedMonth.length).length,liveMonth:r.filter(x=>x.liveMonth.length).length,overdue:r.filter(x=>x.gap===null||x.gap>=x.cadence).length,repeated:r.filter(x=>x.attemptedWeek.length>1).length}})};
}

function dashboardSummary(){if(!state.loaded)return {ready:false};const ranked=state.rows.filter(p=>p.rm==='Amanda').sort((a,b)=>todayRank(b)-todayRank(a)||a.name.localeCompare(b.name));const protection=protectionCandidates();const growth=ranked.filter(p=>p.closings===1);const describe=p=>({name:p.name,sourceName:p.sourceName,reason:(p.reasons||protectionReasons(p)).join(' · '),action:p.action||p.active?.next_action||'Review the risk, record recovery action and follow-up date'});return {ready:true,sourceDate:state.lastSeen,protectionCount:protection.length,growthCount:growth.length,referralCount:ranked.filter(p=>p.leads>0).length,missingCount:ranked.filter(p=>!String(p.next_growth_opportunity||'').trim()).length,protection:protection.slice(0,5).map(p=>({...describe(p),tier:p.tier,followup:p.active?.followup_date||p.followup||null,action:protectionAdvice(p).action,conversation:protectionAdvice(p).conversation,outcome:protectionAdvice(p).outcome})),growth:growth.slice(0,2).map(p=>({...describe(p),reason:'One verified annual closing away from B',action:'Coordinate with the assigned LP on the next buyer or closing opportunity.'}))};}
window.rmGrowthCommand={refresh,refreshRotation:()=>state.loaded?refreshWeekly():refresh(),open,openFaceTime,mountActivityCard:rmActivityMountInWorkday,view,state,dashboardSummary,rotationResult,weeklyResult,refreshWeekly,selectWeek,openWeekly:()=>{open();const panel=document.getElementById('rmSuggestedTop10');if(panel){panel.open=true;panel.scrollIntoView({block:'start'})}},openRecovery:()=>{open();const panel=document.getElementById('rmRecoveryLifecycle');if(panel){panel.open=true;panel.scrollIntoView({block:'start'})}}};// The LP Power BI import is the sole source. Poll its small receipt, not the entire portfolio.
let importCheckBusy=false,lastImportCheck=0;
async function checkSharedPowerBi(){
 if(document.hidden||state.loading||importCheckBusy||Date.now()-lastImportCheck<60000)return;
 importCheckBusy=true;lastImportCheck=Date.now();
 try{
  if(!state.loaded){await refresh();return}
  const logs=await sbFetch('powerbi_import_log?select=imported_at,source_app,errors&source_app=like.core-team-tracker%25&order=imported_at.desc&limit=1');
  const newest=logs?.[0];if(newest&&String(newest.errors||'0')==='0'&&Date.parse(newest.imported_at)>Date.parse(state.lastSeen||0))await refresh();
 }catch(e){/* Keep the last verified portfolio visible while the database reconnects. */}
 finally{importCheckBusy=false}
}
setInterval(checkSharedPowerBi,90000);
window.addEventListener('focus',()=>{if(state.loaded){void checkSharedPowerBi();if(document.getElementById('view-growth-command')?.classList.contains('active'))refreshWeekly()}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void checkSharedPowerBi()});window.addEventListener('rm-work-queue-changed',()=>{if(state.loaded)refreshWeekly()});if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',create);else create();
})();