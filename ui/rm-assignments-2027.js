/* One assignment per agent: the only place that decides who belongs on Amanda's relationship list, whether a
 * logged activity really satisfied something, and how several reasons to contact the same agent become one assignment.
 * Pure rules, no database or page access, so Today's Work, the tiles, the daily recap and the Director Tracker all count the same way.
 *   objective  = one underlying thing that is owed (reconnect, recovery plan, growth plan, promised follow-up, another try …)
 *   assignment = everything open for one agent, worked in one conversation. Transaction calls are never merged.
 * Contact objectives are satisfied by a real conversation. A voicemail, text or no answer only moves the next try to its planned date.
 * Everything else (commitments, meetings, growth, recovery plans) stays open until it is actually addressed. */
(function(root,factory){const m=factory();if(typeof module==='object'&&module.exports)module.exports=m;else root.RM27Assignments=m;})(typeof window==='undefined'?globalThis:window,function(){
'use strict';
const day=v=>String(v||'').slice(0,10);
// amanda_activities.created_at is UTC without a zone; every other table carries one.
const ms=v=>{if(typeof v==='number')return v;v=String(v||'');if(!v)return 0;const n=Date.parse(/(z|[+-]\d\d(:?\d\d)?)$/i.test(v)||v.length<=10?v:v.replace(' ','T')+'Z');return isNaN(n)?0:n;};
const localDay=v=>{const n=ms(v);return n?new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York'}).format(new Date(n)):'';};
const add=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*864e5).toISOString().slice(0,10);
const nextWorkday=d=>{do d=add(d,1);while([0,6].includes(new Date(d+'T12:00:00Z').getUTCDay()));return d;};

/* ---- evidence ---- */
const NOT_PERSONAL=/^(holiday outreach|birthday outreach|market update|listing agent update|buyer agent update|clear to close|new contract( call)?|under contract call|ctc call|transaction (call|update)|loan client contact|missing contact info|cold calls?|new agent prospect|new agent outreach|weekly realtor topic|relationship ownership confirmation|lp .*|.*(snapshot|sync|classification|override|file update))$/i;
const ATTEMPT=/unable|not reached|no answer|no response|voicemail|left vm|text sent|sent text|email sent|attempted/i;
const TALKED=/connected|talked|spoke|reached|positive|meaningful|\bheld\b|requires follow-up|needs manager attention|answered/i;
const MEETING=/^(break breads?|team meeting|partner meeting|strategic partner meeting|channel meeting|team \/ office presentation|retention meeting|co-hosted event|business planning|new realtor meeting)$/i;
// 'conversation' | 'attempt' | 'status' (they told us something that changed the relationship) | 'none'
function classify(a,log){
  const t=String(a&&a.act_type||'').trim(),o=String(a&&a.outcome||'').trim();
  if(log)return log.meaningful?'conversation':log.outcome_group==='Relationship status changed'?'status':'attempt';
  if(!t||NOT_PERSONAL.test(t)||!o)return 'none';
  if(ATTEMPT.test(o)&&!/^talked|^connected|^spoke/i.test(o))return 'attempt';
  return TALKED.test(o)?'conversation':'none';
}
function evidence(acts,outreach,key,today){
  const logs=new Map((outreach||[]).map(o=>[String(o.activity_id),o])),by=new Map();
  (acts||[]).forEach(a=>{const d=day(a.act_date);if(!d||d>today)return;const kind=classify(a,logs.get(String(a.id)));if(kind==='none')return;
    const k=key(a.agent_name),e={id:a.id,kind,date:d,at:ms(a.created_at),next:day(a.follow_up_date),type:String(a.act_type||''),outcome:String(a.outcome||'')};
    if(!by.has(k))by.set(k,[]);by.get(k).push(e);});
  by.forEach(l=>l.sort((x,y)=>x.date.localeCompare(y.date)||x.at-y.at));
  return by;
}
// Logged after the objective existed. The activity that created an objective has the same timestamp, so it never satisfies it.
const after=(e,o)=>o.at?(e.at?e.at>o.at&&e.date>=localDay(o.at):e.date>localDay(o.at)):o.since?e.date>=o.since:false;
const talked=e=>e.kind==='conversation'||e.kind==='status';

/* ---- eligibility: the shared assignment record decides, never the task row ---- */
const BLOCKED=/^(archived or merged|removed from roster|do not contact|inactive relationship|no relationship owner|on hold)/i;
function eligible(s,owner,o){
  if(o&&(o.lane==='transaction'||o.event))return {ok:true}; // a team event belongs to no single agent
  if(!s)return {ok:false,why:'No active relationship record'};
  if(s.do_not_contact)return {ok:false,why:'Do not contact'};
  if(s.exclusion&&BLOCKED.test(s.exclusion))return {ok:false,why:s.exclusion};
  // An introduction the Director asked Amanda to make is hers even though the account has moved.
  if(owner&&s.owner!==owner&&!(o&&o.handoff))return {ok:false,why:(s.owner||'Another owner')+' owns this relationship'};
  return {ok:true};
}

/* ---- is one objective still open, and when is it due? ---- */
function resolve(o,ev,today){
  const list=ev||[],later=list.filter(e=>after(e,o)),out={...o,due:day(o.due)||today,open:true};
  if(o.need==='engine'){ // campaign weeks are decided by the Today engine; an unanswered try today brings it back the next workday
    const l=list[list.length-1];if(o.g==='campaign'&&!o.nextAttempt&&l&&l.kind==='attempt'&&l.date===today&&out.due<=today){out.plannedFrom=out.due;out.due=nextWorkday(today);out.tried=today;}
    return out;
  }
  if(o.need==='meeting'){
    const m=later.find(e=>e.kind==='conversation'&&MEETING.test(e.type)&&!/scheduled/i.test(e.outcome)&&(!o.meetingType||o.meetingType.test(e.type)));
    return m?{...out,open:false,doneOn:m.date,doneBy:m.type}:out;
  }
  if(o.need==='explicit')return out;
  const talk=later.find(talked);
  if(talk&&(o.need==='contact'||(o.need==='recovery'&&o.planSaved)))return {...out,open:false,doneOn:talk.date,doneBy:talk.type};
  if(talk)return out; // they talked, the recovery plan is still owed
  const tries=(o.made?list.filter(e=>after(e,{at:o.made})):later).filter(e=>e.kind==='attempt'),last=tries[tries.length-1];
  if(last){
    out.tried=last.date;out.tries=tries.length;
    const next=last.next>last.date?last.next:last.date===today?nextWorkday(today):'';
    if(next>out.due){out.plannedFrom=out.due;out.due=next;}
  }else if(o.auto&&o.at){
    // The system asked for a conversation shortly after one that already had an agreed next date: that date stands.
    const made=localDay(o.made||o.at),prior=list.filter(e=>talked(e)&&e.date<=made&&e.date>=add(made,-14)).pop();
    if(prior&&prior.next>out.due){out.plannedFrom=out.due;out.due=prior.next;out.agreed=true;}
  }
  return out;
}

/* ---- consolidation ---- */
const RANK=['emergency','overdue','followup','campaign','hello','critical','reconnect','cooling','touch','nurture','meeting','planning','personal','development','operational','prospecting','other','retry','weekly','promotion'];
// Paperwork that rides along never becomes the reason for the contact.
const rank=o=>{if(o.attach&&o.g==='operational')return 40;const n=RANK.indexOf(o.react?'reconnect':o.g);return n<0?RANK.length:n;};
/* items: [{g,agent,key,objective,due,need,at,attach,far,next…}]; ctx: {today,owner,signal(key),evidence,first(name)}
 * attach: listed only when the agent already has an assignment. far: beyond the planning window. */
function consolidate(items,ctx){
  const by=new Map(),set={assignments:[],excluded:[],satisfied:[]};
  items.forEach(i=>{
    const ok=eligible(ctx.signal(i.key),ctx.owner,i);
    if(!ok.ok){set.excluded.push({...i,why:ok.why});return;}
    const r=resolve(i,ctx.evidence.get(i.key),ctx.today);
    const slot=i.slot||(i.owner||'')+'|'+i.key;
    if(!by.has(slot))by.set(slot,[]);by.get(slot).push(r);
  });
  by.forEach(list=>{
    const k=list[0].key;
    // Several planned tries are one next try: the newest. Two records of the same promise are one.
    const retries=list.filter(o=>o.open&&o.g==='retry').sort((a,b)=>(b.at||0)-(a.at||0));
    const same=new Set(),real=list.some(o=>o.open&&!o.attach&&o.g!=='promotion'&&o.g!=='weekly');
    list=list.filter(o=>!(o.open&&o.g==='promotion'&&real)).sort((a,b)=>rank(a)-rank(b)||a.due.localeCompare(b.due)).filter(o=>{if(!o.open)return true;if(o.g==='retry')return o===retries[0];const id=o.same||(o.g+'|'+o.objective);if(same.has(id))return false;same.add(id);return true;});
    const open=list.filter(o=>o.open),done=list.filter(o=>!o.open);
    const own=open.filter(o=>!o.attach),near=own.filter(o=>!o.far);
    done.forEach(o=>set.satisfied.push(o));
    if(!near.length)return;
    const due=own.map(o=>o.due).sort()[0],line=due>ctx.today?due:ctx.today;
    // A weekly sales call or a growth idea stays what it is: something riding along never turns it into recovery work.
    const light=o=>o.g==='weekly'||o.g==='promotion',lead=own.some(o=>o.due<=line&&!light(o)),order=o=>(!lead&&o.attach?50:0)+rank(o);
    const now=open.filter(o=>o.due<=line).sort((a,b)=>order(a)-order(b)||a.due.localeCompare(b.due));
    const next=open.filter(o=>o.due>line).sort((a,b)=>a.due.localeCompare(b.due));
    const primary=now[0],last=(ctx.evidence.get(k)||[]).slice(-1)[0]||null;
    set.assignments.push({...primary,due,owner:primary.owner,primary,objectives:now,upcoming:next,done,related:now.slice(1),more:now.length-1,last});
  });
  set.assignments.sort((a,b)=>rank(a)-rank(b)||a.due.localeCompare(b.due)||String(a.agent).localeCompare(String(b.agent)));
  return set;
}
// Totals every screen uses. objectives counts what is owed; assignments counts agents to contact.
function totals(assignments){
  const groups={};let objectives=0,combined=0;
  assignments.forEach(a=>{groups[a.g]=(groups[a.g]||0)+1;const n=(a.objectives||[a]).length;objectives+=n;if(n>1)combined++;});
  return {assignments:assignments.length,objectives,combined,groups};
}
const isContact=o=>o.need==='contact'||o.need==='recovery'||o.need==='engine';
return {classify,evidence,eligible,resolve,consolidate,totals,rank,isContact,nextWorkday,localDay,ms,NOT_PERSONAL,ATTEMPT,TALKED,MEETING};
});
