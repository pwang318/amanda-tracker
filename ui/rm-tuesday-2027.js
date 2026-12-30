/* RM 2027 Tuesday Updates — Phase 3 of retiring the old layer.
 * Weekly listing-agent calls from the Tuesday call plan, shown inside Today's Work.
 * List rules are copied verbatim from the old Tuesday screen (rm-v312): latest RM plan batch for the week,
 * one call per real transaction (1st + 2nd mortgage merged), manual listing contacts applied, saved statuses
 * (FSBO, new build, no listing agent, contact issue, not moving forward), done when a Listing Agent Update
 * for the file exists this week. Saves write the same three records as before:
 *   Listing Agent Update · Tuesday Contact Classification · Transaction Contact Override (+ classification).
 * Exposes window.RM27Tuesday = {load, compute, saveUpdate, saveStatus, saveContact, html, rules}. */
(function(root){
'use strict';
const SNAP='Tuesday Call Plan Snapshot', LOG='Listing Agent Update', CLASS='Tuesday Contact Classification', CONTACT='Transaction Contact Override', DAY=86400000;
const RM_COVERAGE_KEY='rm_weekly_operator_v1';
function rmCoveragePerson(){
  const w=weekStart();try{const x=JSON.parse(localStorage.getItem(RM_COVERAGE_KEY)||'null');if(x&&x.week===w&&(x.person==='Amanda'||x.person==='Nyny'))return x.person}catch(e){}
  return w==='2026-09-07'?'Nyny':'Amanda';
}
const norm=v=>String(v==null?'':v).trim().toLowerCase().replace(/\s+/g,' '), clean=(v,n)=>String(v==null?'':v).replace(/[\]\r\n]/g,' ').replace(/\s+/g,' ').trim().slice(0,n||220);
const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
// Display formatting only: source names and exact transaction matching remain unchanged.
const rmV312DisplayName=value=>String(value||'').trim().replace(/\s+/g,' ').split(/(\s+|-)/).map(part=>{
 if(!part||/^\s+$|^-$/.test(part))return part;
 if(/^(LLC|LP|NFM|USA|OH)$/i.test(part))return part.toUpperCase();
 return part.toLowerCase().replace(/(^|['’])([a-z])/g,(_,prefix,ch)=>prefix+ch.toUpperCase()).replace(/^Mc([a-z])/,(all,ch)=>'Mc'+ch.toUpperCase());
}).join('');

const meta=(s,k)=>{const m=String(s||'').match(new RegExp('\\['+k+':([^\\]]*)\\]','i'));return m?String(m[1]||'').trim():''};
const tag=(k,v)=>{v=clean(v,220);return v?'['+k+':'+v+']':''};
const weekStart=v=>{const d=new Date((v||today())+'T12:00:00');if(isNaN(d))return'';d.setDate(d.getDate()+(d.getDay()===0?-6:1-d.getDay()));return d.toISOString().slice(0,10)},weekEnd=v=>{const d=new Date(weekStart(v)+'T12:00:00');d.setDate(d.getDate()+6);return d.toISOString().slice(0,10)};
const placeholder=v=>{const s=norm(v).replace(/[^a-z0-9]+/g,' ');return !s||['na','n a','none','none none','null','unknown','tbd','0','00','000','0000','no agent','no listing agent','unrepresented','listing contact missing'].includes(s)};
const usableAgent=v=>{const s=clean(v,160);return !placeholder(s)&&!/^fsbo\b/i.test(s)&&/[a-z]/i.test(s)};
const noCall=c=>['FSBO','NEW_BUILD','NO_LISTING_AGENT','NOT_MOVING_FORWARD'].includes(c),classLabel=c=>({CALL_REQUIRED:'Call required',FSBO:'FSBO',NEW_BUILD:'New build / builder',NO_LISTING_AGENT:'No listing agent',CONTACT_ISSUE:'Contact issue',NOT_MOVING_FORWARD:'Not moving forward'})[c]||c||'';
const legacyKey=v=>{let h=2166136261;for(const ch of String(v||'')){h^=ch.charCodeAt(0);h=Math.imul(h,16777619)}return'legacy-'+(h>>>0).toString(16)};
function rowClassKey(r){if(!r)return'';const tx=meta(r.notes,'TXN_KEY');if(tx)return tx;const pk=meta(r.notes,'TUE_PLAN_KEY');if(pk){const m=pk.match(/^(?:BUYER|LISTING)-(.+)$/i);return m?m[1]:pk}const seed=[meta(r.notes,'TXN_CLIENT'),meta(r.notes,'TXN_PROPERTY'),meta(r.notes,'TXN_CLOSE_DATE')].map(norm).filter(Boolean).join('|');return seed?legacyKey(seed):''}
function classRecordKey(a){return meta(a.notes,'TXN_KEY')||meta(a.notes,'CLASS_KEY')||''}
function rowMatchKey(r){if(!r)return'';const client=norm(meta(r.notes,'TXN_CLIENT')),property=norm(meta(r.notes,'TXN_PROPERTY'));const seed=client+'|'+property;return (client||property)?legacyKey(seed):''}
function classRecordMatchKey(a){return meta(a.notes,'MATCH_KEY')||''}
const lpShort=v=>{const s=norm(v);if(s.includes('de la riva')||s==='karen')return'Karen';if(s.includes('mcmahon')||s==='osgood')return'Osgood';if(s.includes('johnston')||s==='jordan')return'Jordan';if(s.includes('saleh')||s==='said')return'Said';if(s.includes('dill')||s==='gavin')return'Gavin';if(s.includes('isaak')||s.includes('caldwell'))return'Isaak';return clean(v,100)};
/* v322: one RM listing-agent call per real-estate transaction, even when 1st + 2nd mortgages create two loan rows. */
function rmV322TxnGroupKey(r){if(!r)return'';const client=norm(meta(r.notes,'TXN_CLIENT')),property=norm(meta(r.notes,'TXN_PROPERTY')),close=String(meta(r.notes,'TXN_CLOSE_DATE')||'').slice(0,10),lp=norm(lpShort(meta(r.notes,'LP_OWNER')));if(client&&(property||close))return legacyKey(['rm-txn',client,property,close,lp].join('|'));return rowClassKey(r)||legacyKey(['rm-fallback',client,property,close,lp].join('|'))}
function rmV322RowScore(r){if(!r)return 0;let n=0;if(usableAgent(meta(r.notes,'TUE_CONTACT_NAME')))n+=12;if(meta(r.notes,'TUE_PHONE'))n+=3;if(meta(r.notes,'TUE_EMAIL'))n+=3;if(meta(r.notes,'TXN_PROPERTY'))n+=2;if(meta(r.notes,'TXN_CLOSE_DATE'))n+=2;if(meta(r.notes,'TXN_MILESTONE'))n+=1;return n}
function rmV323PlanOrder(r){if(!r)return Number.MAX_SAFE_INTEGER;if(Number.isFinite(Number(r._v323Order)))return Number(r._v323Order);const tagged=Number(meta(r.notes,'TUE_ORDER'));if(Number.isFinite(tagged)&&tagged>0)return tagged;const created=Date.parse(r.created_at||'');return Number.isFinite(created)&&created>0?created:Number.MAX_SAFE_INTEGER}
function rmV322DedupeRows(rows){const m=new Map();(rows||[]).forEach(r=>{const k=rmV322TxnGroupKey(r),prev=m.get(k);if(!prev){r._v323Order=rmV323PlanOrder(r);m.set(k,r);return}const firstOrder=Math.min(rmV323PlanOrder(prev),rmV323PlanOrder(r));const best=rmV322RowScore(r)>rmV322RowScore(prev)?r:prev;best._v323Order=firstOrder;m.set(k,best)});return Array.from(m.values()).sort((a,b)=>rmV323PlanOrder(a)-rmV323PlanOrder(b))}
async function contactOverrides(){
  const out=[];
  for(let offset=0;offset<50000;offset+=1000){
    const page=await sbFetch('amanda_activities?act_type=eq.Transaction%20Contact%20Override&select=id,agent_name,act_type,act_date,notes,created_at&order=created_at.desc,id.desc&limit=1000&offset='+offset);
    if(!Array.isArray(page))throw new Error('Listing contact changes could not be read');
    out.push(...page);if(page.length<1000)return out;
  }
  throw new Error('Listing contact changes exceed the supported page count');
}
function replaceTag(notes,key,value){const re=new RegExp('\\['+key+':[^\\]]*\\]','i'),newTag=tag(key,value);return re.test(notes)?notes.replace(re,newTag):notes+newTag}
function contactFor(row,overrides){
  const tx=meta(row.notes,'TXN_KEY'),match=rowMatchKey(row),close=meta(row.notes,'TXN_CLOSE_DATE');
  return overrides.find(a=>meta(a.notes,'TUE_SIDE')==='LISTING'&&(
    (tx&&meta(a.notes,'TXN_KEY')===tx)||
    (match&&meta(a.notes,'MATCH_KEY')===match&&(!close||!meta(a.notes,'TXN_CLOSE_DATE')||meta(a.notes,'TXN_CLOSE_DATE')===close))
  ));
}
// The Tuesday workbook carries no property address, so it is read from the same client's New Contract / CTC file.
// Display only: the address never feeds the keys that match saved updates and statuses.
async function propertySources(){
  const since=new Date(Date.now()-150*DAY).toISOString().slice(0,10),out=[];
  for(let offset=0;offset<20000;offset+=1000){
    const page=await sbFetch('amanda_activities?act_type=in.(Transaction%20Snapshot,New%20Contract,Clear%20to%20Close)&act_date=gte.'+since+'&select=notes,created_at&order=created_at.desc,id.desc&limit=1000&offset='+offset);
    if(!Array.isArray(page))break;out.push(...page);if(page.length<1000)break;
  }
  return out.map(a=>({client:meta(a.notes,'TXN_CLIENT'),property:meta(a.notes,'TXN_PROPERTY'),close:meta(a.notes,'TXN_CLOSE_DATE'),agent:meta(a.notes,'TXN_LISTING_AGENT'),phone:meta(a.notes,'TXN_LISTING_PHONE')})).filter(x=>x.client&&!placeholder(x.property));
}
const words=v=>norm(v).replace(/[^a-z0-9, ]+/g,' ');
// "Last, First Middle" and "First Middle Last" both become last|first.
function personKey(v){const t=words(v),p=t.split(',');if(p.length>1)return p[0].trim()+'|'+(p[1].trim().split(' ')[0]||'');const w=t.trim().split(/\s+/);return w[w.length-1]+'|'+w[0];}
// Middle names must agree when both are given ("J" fits "Johnston").
const middle=v=>{const t=words(v),p=t.split(',');return (p.length>1?p[1].trim().split(/\s+/).slice(1):t.trim().split(/\s+/).slice(1,-1)).join(' ');};
const samePerson=(a,b)=>{const x=middle(a),y=middle(b);return personKey(a)===personKey(b)&&(!x||!y||x.startsWith(y)||y.startsWith(x));};
const digits=v=>String(v||'').replace(/\D/g,'').slice(-10);
const daysApart=(a,b)=>a&&b?Math.abs(Date.parse(String(a).slice(0,10))-Date.parse(String(b).slice(0,10)))/DAY:null;
function propertyFor(r,sources,overrides){
  const own=meta(r.notes,'TXN_PROPERTY');if(own)return own;
  const client=meta(r.notes,'TXN_CLIENT'),close=meta(r.notes,'TXN_CLOSE_DATE'),agent=meta(r.notes,'TUE_CONTACT_NAME'),phone=digits(meta(r.notes,'TUE_PHONE')),tx=meta(r.notes,'TXN_KEY');
  if(!client)return '';
  const near=(x,n)=>{const d=daysApart(close,x);return d===null||d<=n;};
  const typed=(overrides||[]).find(a=>meta(a.notes,'TUE_SIDE')==='PROPERTY'&&((tx&&meta(a.notes,'TXN_KEY')===tx)||(norm(meta(a.notes,'TXN_CLIENT'))===norm(client)&&near(meta(a.notes,'TXN_CLOSE_DATE'),45))));
  if(typed)return meta(typed.notes,'TXN_PROPERTY');
  // A returning client can have an older purchase on file, so the closing date must be close too.
  const same=(sources||[]).filter(x=>samePerson(x.client,client)&&near(x.close,60));
  const strong=same.filter(x=>(usableAgent(agent)&&norm(x.agent)===norm(agent))||(phone.length===10&&digits(x.phone)===phone));
  // Newest first already; an exact name and the nearest closing date win.
  const rank=x=>(norm(x.client)===norm(client)?0:1000)+(daysApart(close,x.close)??500);
  if(strong.length)return strong.slice().sort((a,b)=>rank(a)-rank(b))[0].property;
  const exact=same.filter(x=>norm(x.client)===norm(client)&&x.close&&close);
  return new Set(exact.map(x=>norm(x.property))).size===1?exact[0].property:'';
}
async function state(){
  const w=weekStart(),we=weekEnd(w);
  const [acts,classes,overrides,sources,builders]=await Promise.all([
    sbFetch('amanda_activities?act_date=gte.'+w+'&act_date=lte.'+we+'&select=id,agent_name,act_type,act_date,outcome,notes,follow_up_date,created_at&order=created_at.desc&limit=9000'),
    sbFetch('amanda_activities?act_type=eq.Tuesday%20Contact%20Classification&select=id,agent_name,act_type,act_date,outcome,notes,created_at&order=created_at.desc&limit=5000'),
    contactOverrides(),
    propertySources().catch(e=>{console.warn('Property addresses could not be read',e);return null;}),
    sbFetch('agent_profiles?select=agent_name,display_name,brokerage,relationship_type&or=(brokerage.ilike.*Rockford Homes*,relationship_type.eq.builder)&limit=5000')
  ]);
  if(!Array.isArray(acts)||!Array.isArray(classes)||!Array.isArray(builders))throw new Error('Tuesday call data could not be read');
  const snaps=acts.filter(a=>a.act_type===SNAP&&/\[TUE_SPLIT_V310\]/.test(String(a.notes||'')));
  const heads=snaps.filter(a=>meta(a.notes,'TUE_PLAN_LANE')==='RM_HEADER'&&weekStart(meta(a.notes,'TUE_PLAN_DATE')||a.act_date)===w)
    .sort((a,b)=>Date.parse(b.created_at||0)-Date.parse(a.created_at||0));
  const batch=heads[0]?meta(heads[0].notes,'TUE_PLAN_BATCH'):'';
  const rawRows=snaps.filter(a=>meta(a.notes,'TUE_PLAN_LANE')==='RM_LISTING'&&meta(a.notes,'TUE_PLAN_BATCH')===batch);
  const rows=rmV322DedupeRows(rawRows).map(r=>{
    const override=contactFor(r,overrides);if(!override)return r;
    let notes=String(r.notes||'');
    for(const field of ['TUE_CONTACT_NAME','TUE_PHONE','TUE_EMAIL'])notes=replaceTag(notes,field,meta(override.notes,field));
    return {...r,notes,_manualContactAt:override.created_at||''};
  });
  const properties={};rows.forEach(r=>{properties[rowClassKey(r)]=propertyFor(r,sources,overrides)});
  const cm={},classTimes={};classes.forEach(a=>{
    if(meta(a.notes,'TUE_SIDE')!=='LISTING')return;
    const v=meta(a.notes,'TUE_CLASS'),k=classRecordKey(a),mk=classRecordMatchKey(a);
    if(k&&!cm[k]){cm[k]=v;classTimes[k]=a.created_at||''}
    if(mk&&!cm[mk]){cm[mk]=v;classTimes[mk]=a.created_at||''}
  });
  return{w,batch,rows,builders:new Set(builders.flatMap(p=>[norm(p.agent_name),norm(p.display_name)]).filter(Boolean)),properties,addressesRead:!!sources,rawCount:rawRows.length,hiddenDupes:Math.max(0,rawRows.length-rows.length),logs:acts.filter(a=>a.act_type===LOG),classes:cm,classTimes};
}
function listingClass(r,S){
  const key=rowClassKey(r),mk=rowMatchKey(r),explicit=S.classes[key]||S.classes[mk]||'',name=meta(r.notes,'TUE_CONTACT_NAME');
  const savedAt=S.classTimes[key]||S.classTimes[mk]||'';
  if(r._manualContactAt&&(!savedAt||String(r._manualContactAt)>String(savedAt)))return usableAgent(name)&&(meta(r.notes,'TUE_PHONE')||meta(r.notes,'TUE_EMAIL'))?'CALL_REQUIRED':'CONTACT_ISSUE';
  return explicit||meta(r.notes,'AUTO_CLASS')||(!usableAgent(name)?'CONTACT_ISSUE':'CALL_REQUIRED');
}
function done(r,s){const tx=meta(r.notes,'TXN_KEY'),pk=meta(r.notes,'TUE_PLAN_KEY'),mk=rowMatchKey(r);return s.logs.some(a=>weekStart(a.act_date)===s.w&&((tx&&meta(a.notes,'TXN_KEY')===tx)||(pk&&meta(a.notes,'TUE_PLAN_KEY')===pk)||(mk&&rowMatchKey(a)===mk)))}

const esc2=v=>String(v==null?'':v).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const day=v=>{const d=new Date(String(v||'').slice(0,10)+'T12:00:00Z');return isNaN(d)?String(v||''):d.toLocaleDateString('en-US',{month:'short',day:'numeric',year:d.getUTCFullYear()===new Date().getFullYear()?undefined:'numeric',timeZone:'UTC'});};
const shortDay=v=>{const d=new Date(String(v||'').slice(0,10)+'T12:00:00Z');return isNaN(d)?String(v||''):d.toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});};
const today=()=>typeof root.localDateStr==='function'?root.localDateStr(new Date()):new Date().toISOString().slice(0,10);
const fetchJ=(p,o)=>root.sbFetch(p,o);
function sbFetch(p,o){return root.sbFetch(p,o);}

/* Same view model the old screen rendered */
function compute(S){
  const displayRows=S.rows.filter(r=>{const explicit=S.classes[rowClassKey(r)]||S.classes[rowMatchKey(r)]||'';return !(S.builders&&S.builders.has(norm(meta(r.notes,'TUE_CONTACT_NAME'))))&&explicit!=='NOT_MOVING_FORWARD'&&explicit!=='NEW_BUILD'&&meta(r.notes,'AUTO_CLASS')!=='NEW_BUILD'&&listingClass(r,S)!=='NEW_BUILD'}).sort((a,b)=>{
    const aCls=listingClass(a,S),bCls=listingClass(b,S);const ac=noCall(aCls)?1:0,bc=noCall(bCls)?1:0;return ac-bc||rmV323PlanOrder(a)-rmV323PlanOrder(b);});
  let due=0,issues=0;
  const open=displayRows.filter(r=>!noCall(listingClass(r,S))&&!done(r,S)).map(r=>{
    const key=rowClassKey(r),name=meta(r.notes,'TUE_CONTACT_NAME'),explicit=S.classes[key]||S.classes[rowMatchKey(r)]||'',cls=listingClass(r,S);
    const issue=cls==='CONTACT_ISSUE'||(cls==='CALL_REQUIRED'&&!usableAgent(name));if(issue)issues++;else due++;
    const ph=meta(r.notes,'TUE_PHONE'),em=meta(r.notes,'TUE_EMAIL');
    return {key,name:usableAgent(name)?name:'',display:rmV312DisplayName(name)||'Listing contact missing',client:rmV312DisplayName(meta(r.notes,'TXN_CLIENT')),property:(S.properties&&S.properties[key])||meta(r.notes,'TXN_PROPERTY'),addressesRead:S.addressesRead!==false,close:meta(r.notes,'TXN_CLOSE_DATE'),
      milestone:meta(r.notes,'TXN_MILESTONE'),lp:rmV312DisplayName(lpShort(meta(r.notes,'LP_OWNER'))),phone:ph,email:em,cls,saved:!!explicit,status:issue?'Needs review':'Due Tuesday',needsContact:!usableAgent(name)||(!ph&&!em),missingName:!usableAgent(name)};});
  const complete=displayRows.filter(r=>!noCall(listingClass(r,S))&&done(r,S)).length,cleared=displayRows.filter(r=>noCall(listingClass(r,S))).length;
  return {week:S.w,batch:S.batch,open,due,issues,complete,cleared,total:displayRows.length,hiddenDupes:S.hiddenDupes};
}
let ST=null,VM=null,loading=null;
async function load(force){if(loading)return loading;if(!force&&VM&&Date.now()-VM._at<45000)return VM;
  loading=(async()=>{ST=await state();VM=compute(ST);VM._at=Date.now();return VM;})().finally(()=>{loading=null;});return loading;}
const rowFor=key=>(ST&&ST.rows||[]).find(r=>rowClassKey(r)===key);

async function saveUpdate(key,f){
  const r=rowFor(key);if(!r)throw new Error('This file is no longer in the Tuesday list. Refresh and try again.');
  const notes=clean(f.notes,900),out=f.outcome,kind=f.kind,fu=f.followup||null,nb=/^(YES|NO)$/.test(f.newBuild||'')?f.newBuild:root.RM27Parse&&root.RM27Parse.newBuild(f.notes)||'';
  if(notes.split(/\s+/).filter(Boolean).length<3)throw new Error('Add a short note with what you communicated or learned.');
  if(out==='Follow-up needed'&&!fu)throw new Error('Choose a follow-up date when the outcome is Follow-up needed.');
  let n='[TUESDAY_LISTING]'+tag('TXN_KEY',meta(r.notes,'TXN_KEY'))+tag('TUE_PLAN_KEY',meta(r.notes,'TUE_PLAN_KEY'))+tag('TUE_PLAN_DATE',ST.w)+tag('TXN_CLIENT',meta(r.notes,'TXN_CLIENT'))+tag('TXN_PROPERTY',meta(r.notes,'TXN_PROPERTY'))+tag('UPDATE_KIND',kind)+tag('NEW_BUILD',nb)+' '+notes;
  const person=f.person||rmCoveragePerson();n+=tag('RM_OWNER',person)+tag('RM_ATTENDEES',person);
  try{if(typeof root.appendRmMeta==='function')n=root.appendRmMeta(n,person,'Tuesday Listing Update','',[person],[],'')}catch(e){}
  const contactName=meta(r.notes,'TUE_CONTACT_NAME')||meta(r.notes,'TXN_CLIENT');
  if(!contactName)throw new Error('The listing contact is missing. Add the listing agent before saving.');
  await sbFetch('amanda_activities',{method:'POST',prefer:'return=minimal',body:JSON.stringify({agent_name:contactName,act_type:LOG,act_date:today(),outcome:out,notes:n,follow_up_date:fu})});
  // A new build has no listing agent to update each week, so its call status changes with it.
  if(nb==='YES'){try{await saveStatus(key,'NEW_BUILD');}catch(e){throw new Error('Your update was saved, but the new-build tag was not. Tap New build on this file to tag it.');}}
  after();
}
async function saveStatus(key,value){
  if(!value)throw new Error('Choose a status.');
  const row=rowFor(key),saveKey=key||rowClassKey(row);
  if(!saveKey)throw new Error('This row came from an older Tuesday plan and has no usable file key. Please upload Active Contracts once in the Core Team Weekly Data Hub, then save the status again.');
  const agent=row?(meta(row.notes,'TUE_CONTACT_NAME')||meta(row.notes,'TXN_CLIENT')):'Tuesday listing classification';
  const rawTx=row&&meta(row.notes,'TXN_KEY'),pk=row&&meta(row.notes,'TUE_PLAN_KEY'),mk=rowMatchKey(row);
  await sbFetch('amanda_activities',{method:'POST',prefer:'return=minimal',body:JSON.stringify({agent_name:agent||'Tuesday listing classification',act_type:CLASS,act_date:today(),outcome:'Updated',notes:(rawTx?tag('TXN_KEY',rawTx):'')+tag('CLASS_KEY',saveKey)+(mk&&value!=='NOT_MOVING_FORWARD'?tag('MATCH_KEY',mk):'')+(pk?tag('TUE_PLAN_KEY',pk):'')+tag('TUE_SIDE','LISTING')+tag('TUE_CLASS',value)+' Persistent listing-side classification for this active loan.',follow_up_date:null})});
  ST.classes[saveKey]=value;if(mk)ST.classes[mk]=value;VM=compute(ST);VM._at=Date.now();
  try{if(typeof root.v350RefreshBoard==='function')root.v350RefreshBoard()}catch(e){}
}
async function saveContact(key,name,phone,email){
  const row=rowFor(key);
  if(!row)throw new Error('This file is no longer in the Tuesday list. Refresh and try again.');
  name=clean(name,160);phone=clean(phone,60);email=clean(email,160);
  if(!usableAgent(name))throw new Error('Enter the listing agent’s name.');
  if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new Error('Enter a valid email address or leave it blank.');
  const tx=meta(row.notes,'TXN_KEY'),match=rowMatchKey(row),close=meta(row.notes,'TXN_CLOSE_DATE'),todayDate=today();
  const notes=tag('TUE_SIDE','LISTING')+tag('TXN_KEY',tx)+tag('MATCH_KEY',match)+tag('TXN_CLIENT',meta(row.notes,'TXN_CLIENT'))+tag('TXN_PROPERTY',meta(row.notes,'TXN_PROPERTY'))+tag('TXN_CLOSE_DATE',close)+tag('TUE_CONTACT_NAME',name)+tag('TUE_PHONE',phone)+tag('TUE_EMAIL',email)+' Manually added listing contact for Tuesday calls.';
  const saved=await sbFetch('amanda_activities',{method:'POST',body:JSON.stringify({agent_name:name,act_type:CONTACT,act_date:todayDate,outcome:'Updated',notes,follow_up_date:null})});
  const id=Array.isArray(saved)&&saved[0]&&saved[0].id;
  if(!id)throw new Error('The listing agent was not saved.');
  const verified=await sbFetch('amanda_activities?id=eq.'+encodeURIComponent(id)+'&select=id,notes');
  if(!Array.isArray(verified)||!verified.some(a=>String(a.id)===String(id)&&meta(a.notes,'TUE_CONTACT_NAME')===name&&meta(a.notes,'TXN_KEY')===tx))throw new Error('The listing agent did not persist.');
  const cls=phone||email?'CALL_REQUIRED':'CONTACT_ISSUE';
  const classNotes=tag('TXN_KEY',tx)+tag('CLASS_KEY',key)+tag('MATCH_KEY',match)+tag('TUE_SIDE','LISTING')+tag('TUE_CLASS',cls)+' Classification after a manual listing contact update.';
  const classified=await sbFetch('amanda_activities',{method:'POST',body:JSON.stringify({agent_name:name,act_type:CLASS,act_date:todayDate,outcome:'Updated',notes:classNotes,follow_up_date:null})});
  const classId=Array.isArray(classified)&&classified[0]&&classified[0].id;
  if(!classId)throw new Error('Listing agent saved, but its call status could not be saved.');
  const checkClass=await sbFetch('amanda_activities?id=eq.'+encodeURIComponent(classId)+'&select=id,notes');
  if(!Array.isArray(checkClass)||!checkClass.some(a=>String(a.id)===String(classId)&&meta(a.notes,'TUE_CLASS')===cls))throw new Error('Listing agent saved, but its call status did not persist.');
  after();
}
async function saveProperty(key,address){
  const row=rowFor(key);if(!row)throw new Error('This file is no longer in the Tuesday list. Refresh and try again.');
  address=clean(address,200).replace(/\[/g,' ').trim();if(placeholder(address))throw new Error('Enter the property address.');
  const notes=tag('TUE_SIDE','PROPERTY')+tag('TXN_KEY',meta(row.notes,'TXN_KEY'))+tag('TXN_CLIENT',meta(row.notes,'TXN_CLIENT'))+tag('TXN_CLOSE_DATE',meta(row.notes,'TXN_CLOSE_DATE'))+tag('TXN_PROPERTY',address)+' Property address added for Tuesday calls.';
  const saved=await sbFetch('amanda_activities',{method:'POST',body:JSON.stringify({agent_name:meta(row.notes,'TUE_CONTACT_NAME')||meta(row.notes,'TXN_CLIENT'),act_type:CONTACT,act_date:today(),outcome:'Updated',notes,follow_up_date:null})});
  if(!Array.isArray(saved)||!saved[0]||!saved[0].id)throw new Error('The address was not saved.');
  after();
}
function after(){VM=null;try{if(typeof root.v350RefreshBoard==='function')root.v350RefreshBoard()}catch(e){}try{root.dispatchEvent(new Event('rm-tuesday-updated'));}catch(e){}}

/* ---------- Today's Work card ---------- */
const CLASSES=[['CALL_REQUIRED','Call required'],['FSBO','FSBO'],['NEW_BUILD','New build / builder'],['NO_LISTING_AGENT','No listing agent'],['CONTACT_ISSUE','Contact issue'],['NOT_MOVING_FORWARD','Not moving forward']];
const OUTCOMES=['Reached / talked','Left voicemail + text sent','No answer + text sent','Follow-up needed'];
const KINDS=['File remains on track','Processing status','Underwriting / conditions','Appraisal status','CTC / closing status'];
const SORTS=[['close-asc','Closing date (earliest first)'],['close-desc','Closing date (latest first)'],['agent-asc','Listing agent (A–Z)'],['agent-desc','Listing agent (Z–A)'],['borrower-asc','Borrower (A–Z)'],['lp-asc','LP (A–Z)']];
const SORT_KEY='rm_tuesday_sort_v1';
const validSort=v=>SORTS.some(o=>o[0]===v)?v:'close-asc';
function savedSort(){try{return validSort(localStorage.getItem(SORT_KEY))}catch(e){return 'close-asc'}}
const UI={open:null,err:{},busy:{},sort:savedSort()};
function textCompare(a,b,desc=false){
  a=String(a||'').trim();b=String(b||'').trim();
  if(!a||!b)return a?-1:b?1:0;
  return (desc?-1:1)*a.localeCompare(b,'en-US',{sensitivity:'base',numeric:true});
}
function dateCompare(a,b,desc=false){
  const date=v=>{const n=Date.parse(v||'');return Number.isFinite(n)?n:null};
  const x=date(a),y=date(b);
  if(x===null||y===null)return x===null?(y===null?0:1):-1;
  return (desc?-1:1)*(x-y);
}
function sortOpen(rows,sort){
  const mode=validSort(sort);
  return rows.slice().sort((a,b)=>{
    let cmp=0;
    if(mode==='agent-asc'||mode==='agent-desc')cmp=textCompare(a.name,b.name,mode==='agent-desc');
    else if(mode==='borrower-asc')cmp=textCompare(a.client,b.client);
    else if(mode==='lp-asc')cmp=textCompare(a.lp,b.lp);
    else cmp=dateCompare(a.close,b.close,mode==='close-desc');
    return cmp||dateCompare(a.close,b.close)||textCompare(a.name,b.name)||textCompare(a.client,b.client);
  });
}
function sortControls(){
  return '<label class="sm">Sort by <select data-tuesort aria-label="Sort Tuesday updates">'+SORTS.map(([value,label])=>'<option value="'+value+'"'+(UI.sort===value?' selected':'')+'>'+label+'</option>').join('')+'</select></label>';
}
// Reorder existing DOM nodes so changing the sort never discards an in-progress update.
function applySort(value){
  UI.sort=validSort(value);try{localStorage.setItem(SORT_KEY,UI.sort)}catch(e){}
  const body=document.getElementById('rm27TuesdayBody');
  if(!body||!VM||VM.error)return;
  const rows=new Map(Array.from(body.querySelectorAll('.tue-row[data-tuekey]')).map(el=>[el.dataset.tuekey,el]));
  for(const x of sortOpen(VM.open,UI.sort)){const el=rows.get(x.key);if(el)body.appendChild(el);}
}
function rowHtml(x){
  const k=esc2(x.key),opened=UI.open===x.key;
  const tel=x.phone?'<a href="tel:'+esc2(x.phone.replace(/[^\d+]/g,''))+'">'+esc2(x.phone)+'</a>':'';
  // A row is only when, who and the phone number. Email, file details and call status show once the row is opened.
  const review=x.status==='Needs review';
  let h='<div class="tue-row'+(review?' issue':'')+'" data-tuekey="'+k+'"><div class="tue-close">'+esc2(x.close?shortDay(x.close):'—')+'</div>'+
    '<div class="tue-who"><b>'+esc2(x.display)+'</b>'+(x.property?'<div class="tue-prop">'+esc2(x.property)+'</div>':x.addressesRead?'<div><button class="lnk tue-add" type="button" data-tueaction="property" data-key="'+k+'">+ Add property address</button></div>':'<div class="tue-sub">Address could not load</div>')+'<div class="tue-sub">'+esc2(x.client)+'</div></div>'+
    '<div class="tue-contact">'+tel+'</div>'+
    '<div class="tue-act">'+
    (x.needsContact?'<button class="btn ghost sm" type="button" data-tueaction="contact" data-key="'+k+'">'+(x.missingName?'+ Add listing agent':'+ Add contact info')+'</button>':'')+
    (x.missingName?'':'<button class="btn ghost sm" type="button" data-tueaction="update" data-key="'+k+'">Log update</button>')+'<button class="lnk tue-nb" type="button" data-tueaction="newbuild" data-key="'+k+'">'+(UI.nb===x.key?'Tap again to tag as new build':'New build?')+'</button></div>';
  const info=[x.milestone,x.lp?'LP: '+x.lp:''].filter(Boolean).map(esc2).concat(x.email?['<a href="mailto:'+esc2(x.email)+'">'+esc2(x.email)+'</a>']:[]).join(' · ');
  const extra='<div class="full tue-extra"><span>'+info+'</span><label>Call status<select data-tuestatus="'+k+'">'+CLASSES.map(c=>'<option value="'+c[0]+'"'+(c[0]===x.cls?' selected':'')+'>'+c[1]+'</option>').join('')+'</select></label></div>';
  if(opened==='update'||UI.mode&&opened){}
  if(UI.open===x.key&&UI.mode==='update')h+='<div class="tue-form">'+extra+'<label>Contact outcome<select data-tuef="outcome">'+OUTCOMES.map(o=>'<option>'+o+'</option>').join('')+'</select></label><label>Update<select data-tuef="kind">'+KINDS.map(o=>'<option>'+o+'</option>').join('')+'</select></label><label>Follow-up<input type="date" data-tuef="followup"></label><label>New build?<select data-tuef="newBuild"><option value="">Not answered</option><option value="YES">Yes, new build</option><option value="NO">No</option></select></label><label class="full">Notes<textarea rows="2" data-tuef="notes" placeholder="What you communicated or learned"></textarea></label><div class="full row"><button class="btn sm" type="button" data-tueaction="saveupdate" data-key="'+k+'">Save listing update</button><button class="btn ghost sm" type="button" data-tueaction="cancel">Cancel</button><span class="errc sm" data-tueerr>'+esc2(UI.err[x.key]||'')+'</span></div></div>';
  if(UI.open===x.key&&UI.mode==='property')h+='<div class="tue-form"><label class="full">Property address<input data-tuef="property" autocomplete="off"></label><div class="full row"><button class="btn sm" type="button" data-tueaction="saveproperty" data-key="'+k+'">Save address</button><button class="btn ghost sm" type="button" data-tueaction="cancel">Cancel</button><span class="errc sm" data-tueerr>'+esc2(UI.err[x.key]||'')+'</span></div></div>';
  if(UI.open===x.key&&UI.mode==='contact')h+='<div class="tue-form">'+extra+'<label class="full">Listing agent name<input data-tuef="name" value="'+esc2(x.name)+'" autocomplete="name"></label><label>Phone<input type="tel" data-tuef="phone" value="'+esc2(x.phone)+'"></label><label>Email<input type="email" data-tuef="email" value="'+esc2(x.email)+'"></label><div class="full row"><button class="btn sm" type="button" data-tueaction="savecontact" data-key="'+k+'">Save listing agent</button><button class="btn ghost sm" type="button" data-tueaction="cancel">Cancel</button><span class="errc sm" data-tueerr>'+esc2(UI.err[x.key]||'')+'</span></div></div>';
  return h+'</div>';
}
function cardBody(vm){
  if(!vm)return '<p class="muted">Loading Tuesday listing-agent calls…</p>';
  if(vm.error)return '<p class="err">Tuesday Updates could not load — '+esc2(vm.error)+'. <button class="lnk" type="button" data-tueaction="reload">Try again</button></p>';
  if(!vm.batch)return '<p class="muted">No Tuesday call plan has been uploaded for the week of '+esc2(day(vm.week))+'.</p>';
  const person=rmCoveragePerson();
  return '<div class="tue-head"><span class="muted sm">Week of '+esc2(day(vm.week))+' · '+vm.complete+' done · '+vm.cleared+' no call needed</span><span class="row">'+(vm.open.length?sortControls():'')+(typeof root.rmV318ExportCalls==='function'?'<button class="btn ghost sm" type="button" data-tueaction="export">Export RM calls</button>':'')+(person==='Nyny'||root.RM2027&&root.RM2027.state.scope==='team'?'<label class="sm">Working as <select data-tueperson><option'+(person==='Amanda'?' selected':'')+'>Amanda</option><option'+(person==='Nyny'?' selected':'')+'>Nyny</option></select></label>':'')+'</span></div>'+
    (vm.open.length?sortOpen(vm.open,UI.sort).map(rowHtml).join(''):'<p class="muted">Every listing-agent update for this week is done ✓</p>');
}
function html(){
  const vm=VM;const n=vm&&!vm.error?vm.open.length:0;
  const want=root.__rm27OpenTuesday;
  return '<details class="grp tsec tue-card" id="rm27Tuesday"'+(want||n&&!(root.matchMedia&&root.matchMedia('(max-width:760px)').matches)?' open':'')+'><summary><span class="ic">'+(root.RM2027&&root.RM2027.icon?root.RM2027.icon('weekly'):'')+'</span>Tuesday listing-agent updates<span class="n">'+(vm&&!vm.error?n:'…')+'</span></summary><div class="tue-body" id="rm27TuesdayBody">'+cardBody(vm)+'</div></details>';
}
// The old Today board reads this badge for its Tuesday tile.
function syncBadge(){const badge=document.getElementById('rmV1TuesdayBadge');if(badge&&VM&&!VM.error){badge.textContent=String(VM.due);badge.title=VM.due+' outstanding listing-agent update'+(VM.due===1?'':'s')+' this week';try{root.dispatchEvent(new Event('rm-outstanding-changed'))}catch(e){}}}
// Background refreshes never wipe an update or listing agent Amanda is typing.
function drafting(){const f=document.querySelector('#rm27Tuesday .tue-form');return !!f&&([...f.querySelectorAll('input,textarea')].some(x=>String(x.value||'').trim()&&x.defaultValue!==x.value)||f.contains(document.activeElement));}
function paint(force){syncBadge();try{root.dispatchEvent(new Event('rm-tuesday-count'))}catch(e){}const b=document.getElementById('rm27TuesdayBody');if(b&&(force||!drafting()))b.innerHTML=cardBody(VM);const c=document.querySelector('#rm27Tuesday summary .n');if(c)c.textContent=VM&&!VM.error?VM.open.length:'…';}
async function refresh(force){try{await load(force);}catch(e){VM={error:e.message,open:[]};}paint(false);}
document.addEventListener('click',async e=>{
  const b=e.target.closest&&e.target.closest('[data-tueaction]');if(!b||!b.closest('#rm27Tuesday'))return;e.preventDefault();
  const a=b.dataset.tueaction,key=b.dataset.key;
  if(a==='reload')return refresh(true);
  if(a==='export'){try{await root.rmV318ExportCalls();}catch(err){}return;}
  if(a==='newbuild'){if(UI.nb!==key){UI.nb=key;return paint(true);}UI.nb=null;b.disabled=true;try{await saveStatus(key,'NEW_BUILD');if(typeof root.toast==='function')root.toast('Tagged as a new build. No weekly call needed.','success');}catch(err){UI.err[key]=err.message;if(typeof root.toast==='function')root.toast('Not saved: '+err.message,'error');}return paint(true);}
  if(a==='cancel'){UI.open=null;UI.mode=null;return paint(true);}
  if(a==='update'&&root.RM27Quick&&root.RM27Quick.phone())return root.RM27Quick.open({file:'tue|'+key});
  if(a==='update'||a==='contact'||a==='property'){UI.open=key;UI.mode=a;UI.err[key]='';paint(true);const f=document.querySelector('#rm27Tuesday [data-tuekey="'+CSS.escape(key)+'"] [data-tuef]');if(f)f.focus();return;}
  const box=b.closest('[data-tuekey]'),val=n=>{const el=box.querySelector('[data-tuef="'+n+'"]');return el?el.value:'';};
  b.disabled=true;const old=b.textContent;b.textContent='Saving…';
  try{
    if(a==='saveupdate')await saveUpdate(key,{outcome:val('outcome'),kind:val('kind'),followup:val('followup'),notes:val('notes'),newBuild:val('newBuild')});
    if(a==='savecontact')await saveContact(key,val('name'),val('phone'),val('email'));
    if(a==='saveproperty')await saveProperty(key,val('property'));
    UI.open=null;UI.mode=null;try{root.toast&&root.toast(a==='saveupdate'?'Listing update saved.':a==='saveproperty'?'Address saved.':'Listing agent saved for this file.','success',3000);}catch(_){}
    await load(true).catch(()=>{});paint(true);
  }catch(err){UI.err[key]=err.message||'Could not save.';const s=box.querySelector('[data-tueerr]');if(s)s.textContent=UI.err[key];b.disabled=false;b.textContent=old;}
});
document.addEventListener('change',async e=>{
  const s=e.target;if(!s.closest||!s.closest('#rm27Tuesday'))return;
  if(s.matches('[data-tuesort]')){applySort(s.value);return;}
  if(s.matches('[data-tueperson]')){const p=rmApplyCoverage(s.value,true);try{root.toast&&root.toast('RM calls will be credited to '+p+' this week ✓','success',2800)}catch(_){}return;}
  if(s.matches('[data-tuestatus]')){const key=s.dataset.tuestatus;s.disabled=true;
    try{await saveStatus(key,s.value);try{root.toast&&root.toast('Status saved.','success',2200)}catch(_){}
      // Keep a half-written note if the call is still on the list.
      if(VM.open.some(x=>x.key===key)&&drafting()){s.disabled=false;return;}UI.open=null;UI.mode=null;paint(true);}
    catch(err){s.disabled=false;try{root.toast&&root.toast('Could not save this status: '+err.message,'error',5000)}catch(_){}}}
});
function rmApplyCoverage(person,save){person=person==='Nyny'?'Nyny':'Amanda';const w=weekStart();if(save){try{localStorage.setItem(RM_COVERAGE_KEY,JSON.stringify({week:w,person}));localStorage.setItem('rm_activity_owner',person)}catch(e){}}return person;}
root.rmV312RenderTuesday=()=>refresh(true);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>refresh(false),{once:true});else setTimeout(()=>refresh(false),0);
// Listing-agent updates count toward the day from Tuesday on, until each one is done.
function dueToday(){if(!VM||VM.error||!VM.open)return 0;const w=new Date(today()+'T12:00:00Z').getUTCDay();return w>=2&&w<=5&&weekStart(today())===VM.week?VM.due:0;}
root.RM27Tuesday={open:()=>VM&&!VM.error?VM.open.slice():[],OUTCOMES,KINDS,load,dueToday,ready:()=>!!VM&&!VM.error,refresh,compute,saveUpdate,saveStatus,saveContact,html,
  _test:{drafting,paint,sortOpen,get VM(){return VM;}},rules:{state:()=>state(),propertyFor,compute,rowClassKey,rowMatchKey,listingClass,done,weekStart}};
})(window);
