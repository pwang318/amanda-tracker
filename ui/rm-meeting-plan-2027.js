(function(){
'use strict';
const iso=(d=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
const heldMeeting=a=>/\bheld\b|\bcompleted\b|^positive$/i.test(String(a.outcome||''))&&!/not held|cancel|no.show|reschedul|scheduled|booked/i.test(String(a.outcome||''));
function partnerLabel(n){return typeof window.rmFormatPartnerName==='function'?window.rmFormatPartnerName(n):String(n||'Agent not recorded')}
const nameKey=s=>String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'');
const scheduledActivity=a=>/meeting scheduled|meeting booked|appointment scheduled/i.test(String(a.outcome||''))&&!!String(a.agent_name||'').trim();
function meetingFamily(a){return String(a.act_type||'').toLowerCase().trim().replace(/break breads?$/,'break bread')}
function linkBookedToHeld(booked,held){
 const used=new Set(),matched=[];
 const sorted=booked.slice().sort((a,b)=>String(a.follow_up_date||'').localeCompare(String(b.follow_up_date||'')));
 for(const b of sorted){
  const target=String(b.follow_up_date||'').slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(target)||!b.agent_name)continue;
  const matches=held.filter(x=>{
   if(!x.id||used.has(x.id)||nameKey(x.agent_name)!==nameKey(b.agent_name)||meetingFamily(x)!==meetingFamily(b))return false;
   const delta=(Date.parse(String(x.act_date).slice(0,10)+'T12:00:00Z')-Date.parse(target+'T12:00:00Z'))/86400000;
   return delta>=-7&&delta<=14&&String(x.act_date).slice(0,10)>=String(b.act_date).slice(0,10);
  }).sort((a,b)=>Math.abs(Date.parse(a.act_date)-Date.parse(target))-Math.abs(Date.parse(b.act_date)-Date.parse(target)));
  const h=matches[0];if(h){used.add(h.id);matched.push({booked:b,held:h})}
 }
 return matched;
}
function meetingRecommendations(activities,d=iso()){
 const growth=window.rmGrowthCommand, result=growth?.rotationResult?.(),st=growth?.state;
 if(!result?.ready||!st?.loaded)return null;
 const byName=new Map(), blocked=new Set(), owners=new Map();
 for(const o of Object.values(st.ownerMap||{})){
  const k=nameKey(o.agent_name);if(!k)continue;
  if(String(o.rm||'').trim().toLowerCase()!=='amanda')blocked.add(k);
  else owners.set(k,o);
 }
 for(const p of st.profiles||[]){const k=nameKey(p.agent_name);if(!k)continue;if(byName.has(k))blocked.add(k);else byName.set(k,p)}
 const acts=activities.filter(a=>String(a.act_date||'').slice(0,10)<=d);
 const meetingActs=acts.filter(a=>/^(Break Breads?|Business Planning|Strategic Partner Meeting|New Realtor Meeting)$/i.test(a.act_type||''));
 const booked=meetingActs.filter(scheduledActivity),held=meetingActs.filter(heldMeeting);
 const matched=new Set(linkBookedToHeld(booked,held).map(x=>x.booked));
 const recent=(n,t)=>meetingActs.filter(a=>nameKey(a.agent_name)===nameKey(n)&&meetingFamily(a)===meetingFamily({act_type:t})).sort((a,b)=>String(b.act_date||'').localeCompare(String(a.act_date||''))||String(b.created_at||'').localeCompare(String(a.created_at||'')));
 const outstanding=booked.filter(a=>!matched.has(a)&&!recent(a.agent_name,a.act_type).some(x=>x!==a&&(scheduledActivity(x)||/cancel|no.show|reschedul/i.test(x.outcome||''))&&String(x.created_at||x.act_date)>String(a.created_at||a.act_date))).filter(a=>{
  const k=nameKey(a.agent_name),p=byName.get(k);
  return !blocked.has(k)&&(!p||!p.do_not_contact&&String(p.relationship_status||'').toLowerCase()!=='inactive'&&p.display_name!=='__HIDDEN__')&&(meetingFamily(a)==='new realtor meeting'||owners.has(k));
 }).sort((a,b)=>String(a.follow_up_date||'').localeCompare(String(b.follow_up_date||'')));
 const pending=new Set(outstanding.map(a=>nameKey(a.agent_name)));
 const age=x=>x?Math.floor((Date.parse(d)-Date.parse(String(x).slice(0,10)))/86400000):null;
 function candidate(n,type,why,priority){
  const k=nameKey(n),p=byName.get(k);
  if(!p||blocked.has(k)||!owners.has(k)||pending.has(k)||p.do_not_contact||String(p.relationship_status||'').toLowerCase()==='inactive'||p.display_name==='__HIDDEN__')return null;
  const history=recent(n,type),last=history[0],lastHeld=history.find(heldMeeting);
  if(history.some(a=>String(a.act_date||'').slice(0,10)===d))return null;
  if(last?.follow_up_date&&String(last.follow_up_date).slice(0,10)>d)return null;
  if(lastHeld&&age(lastHeld.act_date)<(type==='Business Planning'?30:21))return null;
  const due=last?.follow_up_date&&String(last.follow_up_date).slice(0,10)<=d;
  return {name:partnerLabel(p.display_name||n),sourceName:n,type,reason:(due?'Promised meeting outreach follow-up is due. ': '')+why,priority:priority+(due?100000:0)+(lastHeld?Math.min(90,age(lastHeld.act_date)):100),lastHeld:lastHeld?.act_date||''};
 }
 const used=new Set(),lists={};
 const take=(type,items)=>{
  const ranked=items.filter(Boolean).sort((a,b)=>b.priority-a.priority||a.name.localeCompare(b.name));
  lists[type]=ranked.filter(x=>!used.has(nameKey(x.sourceName))).slice(0,3);for(const x of lists[type])used.add(nameKey(x.sourceName));
 };
 const pool=result.rows.filter(r=>r.lastAttempt!==d);
 // Reserve a short list for each activity; avoid recommending the same person in every lane.
 take('Break Bread',pool.map(r=>candidate(r.sourceName,'Break Bread',(r.risk?'Relationship needs attention. ':r.selected?'Weekly growth priority. ':'Assigned relationship. ')+(r.gap===null?'Recent live contact not verified.':r.gap+' days since meaningful contact.'),r.priority)));
 take('Business Planning',pool.filter(r=>!used.has(nameKey(r.sourceName))).map(r=>{const p=byName.get(nameKey(r.sourceName));return candidate(r.sourceName,'Business Planning',p?.next_growth_opportunity?'Documented growth opportunity: '+p.next_growth_opportunity:r.selected?'Selected C-to-B growth agent; agree on a production plan.':'No current growth plan recorded; identify a buyer opportunity and next step.',r.priority+(r.selected?1000:0)+(!p?.next_growth_opportunity?500:0))}));
 take('Strategic Partner Meeting',(st.profiles||[]).filter(p=>String(p.relationship_type||'').toLowerCase()==='strategic_partner').map(p=>candidate(p.agent_name,'Strategic Partner Meeting',(p.strategic_partner_category||'Assigned strategic partner')+' — explore a mutual introduction or collaborative opportunity.',age(p.last_meaningful_contact_date)??100)));
 return {lists,outstanding};
}
window.rmMeetingRecommendations=meetingRecommendations;
window.rmOpenMeetingPlan=async function(){
 const dialog=document.createElement('dialog');
 dialog.style.cssText='width:min(640px,92vw);max-height:85vh;border:0;border-radius:16px;padding:20px;color:#212039';
 function add(tag,text,action){
  const node=document.createElement(tag);
  node.textContent=text;
  if(action){node.type='button';node.className='btn-sm';node.onclick=()=>{dialog.close();action()};}
  dialog.append(node);
  return node;
 }
 add('button','Close',()=>{}).style.float='right';
 add('h2','Meeting opportunities');
 dialog.setAttribute('aria-label','Meeting opportunities');
 dialog.onclose=()=>dialog.remove();
 document.body.append(dialog);
 dialog.showModal();
 const status=add('p','Loading invitations and bookings…');
 try{
  const growth=window.rmGrowthCommand;
  const [rows]=await Promise.all([
   window.sbFetch('amanda_activities?select=id,agent_name,act_type,act_date,outcome,notes,follow_up_date,created_at&act_date=gte.2026-11-09&act_date=lte.'+iso()+'&limit=10000'),
   growth.refreshRotation()
  ]);
  if(!dialog.open)return;
  const data=meetingRecommendations(rows.filter(a=>typeof window.isAmandaDailyActivity==='function'?window.isAmandaDailyActivity(a):!window.activityCreditsPerson||window.activityCreditsPerson(a,'Amanda')));
  if(!data)throw Error('Unavailable');
  status.remove();
  add('h3','Booked meetings');
  if(!data.outstanding.length)add('p','No open bookings.');
  for(const a of data.outstanding){
   add('p',partnerLabel(a.agent_name)+' · '+a.act_type+' · '+(a.follow_up_date||'Date pending'));
   add('button','Log outcome',()=>window.prefillActivityLog(a.agent_name,meetingFamily(a)==='break bread'?'Break Breads':a.act_type));
  }
  for(const [type,list] of Object.entries(data.lists)){
   add('h3',type);
   if(!list.length)add('p','No suggested contacts right now.');
   for(const p of list){
    add('p',p.name+' · '+p.reason);
    add('button','Log invitation or outcome',()=>window.prefillActivityLog(p.sourceName,type));
   }
  }
 }catch(e){
  status.textContent='Meeting history or assignments unavailable.';
  add('button','Retry',window.rmOpenMeetingPlan);
 }
 add('h3','New Realtor meetings');
 add('button','Open ranked prospects',window.rmOpenProspectList);
};
window.rmOpenProspectList=()=>window.RM27Prospecting.open('list');
window.rmRefreshExecutionCoaching=()=>window.RM2027.load(true);
})();
