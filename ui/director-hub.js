/* Private Director Hub. No credentials, PIN, or Director data are embedded in this public asset. */
(function(){
'use strict';
const E=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const tabs=[['home','Home'],['account','My Accounts'],['buyer','Buyer Opportunities'],['team','Team'],['feedback','Feedback'],['growth','Business Growth']];
const dispositions=['Actively looking','Needs updated pre-approval','Needs payment scenarios','Financing concern','Waiting until a later date','Temporarily paused','Unable to reach','Realtor response pending','Buyer response pending','Under contract','Purchased with another lender','No longer purchasing','Funded','Other'];
const terminal=new Set(['Under contract','Purchased with another lender','No longer purchasing','Funded']);
let root,body,bar,status,sessionToken=null,items=[],shared=null,view='home',accountScope='My accounts',busy=false,epoch=0,lockTimer=null,scoreRefreshing=false;
const deviceKey='rm-director-authorized-device-v1';
const storedDevice=()=>{try{return localStorage.getItem(deviceKey)||''}catch(_){return ''}};
const style=E('style');style.textContent=`
#directorHub[hidden]{display:none!important}
#directorHub{position:fixed;inset:0;z-index:2147483000;background:#f6f5f8;color:#242335;overflow:auto;padding:24px;box-sizing:border-box;font:14px/1.5 system-ui,sans-serif}
#directorHub *{box-sizing:border-box}
#directorHub .dhWrap{max-width:1120px;margin:auto}
#directorHub .dhHeader{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}
#directorHub .dhHeader h1{font-size:clamp(24px,4vw,32px);letter-spacing:-.7px;margin:0}
#directorHub .dhEyebrow{font-size:11px;font-weight:750;letter-spacing:1.5px;text-transform:uppercase;color:#6a5ca1;margin-bottom:4px}
#directorHub .dhBar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0}
#directorHub .dhNav{background:#ece9f1;border-radius:12px;padding:5px;margin:14px 0;gap:4px}#directorHub .dhNav button{background:transparent;border-color:transparent;flex:1 1 auto;padding:9px 12px;min-height:38px}#directorHub .dhNav button[aria-current=page]{background:white;color:#4b367d;box-shadow:0 1px 4px #26203816;border-color:#e4dfed}
#directorHub button{font:inherit;cursor:pointer;border:1px solid #ded9e9;border-radius:9px;background:#fff;color:#40316b;padding:10px 14px;min-height:40px;font-weight:600;transition:background .15s,border-color .15s}
#directorHub button:hover{background:#f0edf8;border-color:#b8abda}
#directorHub button:focus-visible,#directorHub a:focus-visible{outline:3px solid #9c8adf;outline-offset:2px}
#directorHub button[aria-current=page],#directorHub button.dhPrimary{background:#55419c;color:#fff;border-color:#55419c}
#directorHub button.dhPrimary:hover,#directorHub button[aria-current=page]:hover{background:#43327e}
#directorHub .dhPanel{background:#fff;border:1px solid #e3e1ed;border-radius:14px;padding:18px;margin:12px 0;min-width:0;box-shadow:0 2px 6px #30274606}
#directorHub .dhPanel .dhPanel{margin:12px 0;padding:16px;box-shadow:none}#directorHub .dhSubsection{border-top:1px solid #eeeaf2;padding-top:12px;margin-top:14px;min-width:0}
#directorHub .dhRow{display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap;border-bottom:1px solid #efedf4;padding:13px 0;overflow-wrap:anywhere}
#directorHub .dhRow>div:first-child{flex:1;min-width:0}
#directorHub .dhRow p{margin:5px 0 0}
#directorHub .dhOverview{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
#directorHub .dhSplit{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:14px;align-items:start}
#directorHub .dhSplit>.dhPanel{margin:0}
#directorHub .dhTodayHead{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin:18px 0 12px}
#directorHub .dhTodayHead h2{font-size:25px;letter-spacing:-.6px;margin:0}
#directorHub .dhTodayHead small{margin-top:3px}
#directorHub .dhTodayHead .dhBar{margin:0}
#directorHub .dhMenu{position:relative}
#directorHub .dhMenu summary{cursor:pointer;background:#55419c;color:#fff;border:1px solid #55419c;font-weight:650;border-radius:9px;padding:10px 14px;list-style:none}
#directorHub .dhMenu[open] .dhMenuItems{position:absolute;top:100%;right:0;z-index:3;background:#fff;border:1px solid #ded9e9;border-radius:10px;box-shadow:0 6px 22px #30274620;padding:5px;min-width:200px}
#directorHub .dhMenuItems button{display:block;width:100%;text-align:left;border:0;padding:9px 12px}
#directorHub .dhCount{font-variant-numeric:tabular-nums}
#directorHub .dhMetric{display:flex;flex-direction:column;align-items:flex-start;text-align:left;gap:3px;padding:12px;min-height:0}
#directorHub .dhMetric .dhCount{font-size:29px;font-weight:750;line-height:1.15;color:#33265e}
#directorHub .dhMetric .dhMetricLabel{font-size:13px;color:#302b46}
#directorHub .dhMetric small{font-weight:400;font-size:12px}
#directorHub .dhMetric.dhUrgent .dhCount{color:#a13f29}
#directorHub .dhCompactRows{display:grid;gap:0}
#directorHub .dhCompactRow{display:flex;align-items:center;justify-content:space-between;gap:12px;text-align:left;width:100%;padding:10px 0!important;border:0!important;border-bottom:1px solid #efedf4!important;border-radius:0!important;min-width:0;background:transparent!important}
#directorHub .dhCompactRow:hover{color:#55419c!important;background:#f9f7fc!important}
#directorHub .dhCompactRow:last-child{border-bottom:0!important}
#directorHub .dhCompactRow span:first-child{flex:1;min-width:0;color:#29273b}
#directorHub .dhCompactRow small{font-weight:400;margin-top:2px}
#directorHub .dhNumber{font-size:19px;font-weight:750;color:#4d3c80;white-space:nowrap}
#directorHub .dhNumber.dhUrgent{color:#a13f29}
#directorHub .dhPrioritySummary{display:flex;gap:7px;flex-wrap:wrap;margin:8px 0 10px}
#directorHub .dhPrioritySummary .dhPill{margin:0;padding:4px 9px}
#directorHub .dhSectionDetails{border-top:1px solid #eeedf4;padding-top:10px;margin-top:10px}
#directorHub details>summary{cursor:pointer;font-weight:650;color:#4f3c83;padding:5px 0}
#directorHub .dhRelationshipReview{border-top:1px solid #eeedf4;padding:10px 0}
#directorHub .dhRelationshipReview .dhTask{padding:8px 0}
#directorHub .dhRelationshipReview .dhTask button{padding:8px 10px;min-height:36px}
#directorHub .dhHeader .dhBar button{font-size:12px;min-height:36px;padding:7px 10px}
#directorHub .dhStatus:empty{display:none}
#directorHub .dhSectionHead{display:flex;align-items:baseline;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:10px}
#directorHub .dhSectionHead h2{margin:0}
#directorHub .dhQuiet{background:#f7f7fb;border:1px solid #eeedf4;border-radius:10px;padding:12px;color:#54546a;margin:8px 0}
#directorHub .dhPill{display:inline-block;border-radius:99px;background:#efedf8;color:#504080;font-size:11px;font-weight:700;padding:3px 8px;margin:0 6px 5px 0}
#directorHub .dhPill.dhLate{background:#fcece7;color:#9d3e29}
#directorHub .dhPill.dhToday{background:#fff3d6;color:#77521b}
#directorHub .dhTask{padding:12px 0;border-bottom:1px solid #eeedf4;display:flex;align-items:flex-start;justify-content:space-between;gap:10px}
#directorHub .dhTask:last-child{border:0}
#directorHub .dhTask>div:first-child{min-width:0;flex:1;overflow-wrap:anywhere}
#directorHub .dhTask strong{display:block}
#directorHub .dhTask p{margin:4px 0}
#directorHub .dhLinkRow{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
#directorHub .dhLinkRow a{color:#51408f;font-weight:650;text-decoration:underline;text-underline-offset:3px;padding:6px 2px}
#directorHub .dhStatus{font-size:12px;color:#625c71;margin:8px 0;min-height:1.5em}
#directorHub label{display:grid;gap:5px;margin:8px 0;font-weight:600}
#directorHub input,#directorHub textarea,#directorHub select{width:100%;font:inherit;padding:10px;border:1px solid #d8d2e2;border-radius:8px;background:#fff;color:#172339}
#directorHub textarea{min-height:90px}
#directorHub h1,#directorHub h2,#directorHub h3{margin:0 0 10px;line-height:1.25}
#directorHub h2{font-size:18px;letter-spacing:-.25px}#directorHub h3{font-size:15px;margin-top:12px}
#directorHub p{line-height:1.5;margin:8px 0}
#directorHub small{display:block;color:#656277;line-height:1.5}
#directorHub .dhNotice{background:#fff6e5;border:1px solid #ecd7af;padding:10px;border-radius:8px}
#directorHub .dhCount{font-size:24px;font-weight:700;display:block}
#directorHub .dhPrimary:disabled{opacity:.6}
#directorHub .dhRow:last-child{border:0}
#directorHub .dhScoreSummary{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,3fr);gap:14px;align-items:center}#directorHub .dhScoreLine{display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap}
#directorHub .dhScoreValue{font-size:30px;line-height:1.2;font-weight:750;color:#33265e}
#directorHub .dhScoreTrack{height:9px;background:#edeaf5;border-radius:10px;overflow:hidden;margin:7px 0}
#directorHub .dhScoreTrack>span{display:block;height:100%;background:#6951ad;border-radius:10px}
#directorHub .dhScoreTrack.dhGoalMet>span{background:#338064}
#directorHub .dhScoreMetric{border:1px solid #ded9e9;border-radius:10px;padding:14px;min-width:0}
#directorHub .dhScoreMetric strong{font-size:22px;display:block;margin:3px 0}
#directorHub button.dhScoreMetric{background:#faf9fc;text-align:left;width:100%;display:flex;flex-direction:column;align-items:flex-start;gap:1px;padding:12px;height:100%;border-color:#eeeaf3}#directorHub .dhScoreMetric strong{color:#3e2e70}#directorHub .dhScoreMetric button{margin-top:8px;width:100%;text-align:left}
#directorHub #dhScorecard details{border-top:1px solid #edeaf2;padding:8px 0 0;margin-top:10px}
#directorHub #dhScorecard details summary{cursor:pointer;color:#51408f;font-weight:650}
#directorHub #dhScorecard details[open] .dhOverview{margin:12px 0}
#directorHub .dhFilterBar{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
@media(max-width:780px){#directorHub{padding:16px}#directorHub .dhSplit{grid-template-columns:1fr}#directorHub .dhScoreSummary{grid-template-columns:1fr}#directorHub .dhOverview{grid-template-columns:repeat(2,minmax(0,1fr))}#directorHub .dhPanel{padding:15px}}
@media(max-width:450px){#directorHub{padding:12px}#directorHub .dhTodayHead h2{font-size:21px}#directorHub .dhMetric{padding:12px}#directorHub .dhScoreSummary{grid-template-columns:1fr}#directorHub .dhMetric .dhCount{font-size:25px}#directorHub .dhFilterBar{grid-template-columns:1fr}#directorHub .dhNav{gap:6px}#directorHub .dhNav button{padding:8px 10px;font-size:13px}#directorHub .dhTask{flex-wrap:wrap}#directorHub .dhTask>div:first-child{flex-basis:100%}}
`;document.head.append(style);
function btn(text,click,primary=false){const b=E('button',text);b.type='button';if(primary)b.className='dhPrimary';b.onclick=click;return b}
function panel(title){const s=E('section');s.className='dhPanel';if(title)s.append(E('h2',title));return s}
function note(text){const p=E('p',text);p.className='dhNotice';return p}
function setStatus(text){status.textContent=text||''}
function clearPrivate(){epoch++;sessionToken=null;clearTimeout(lockTimer);items=[];shared=null;bar.replaceChildren();body.replaceChildren();setStatus('')}
function resetLockTimer(){clearTimeout(lockTimer);lockTimer=setTimeout(()=>{clearPrivate();if(!root.hidden){login();setStatus('Session locked after inactivity.')}},30*60*1000)}
async function request(op,data={}){
 if(typeof SB_URL==='undefined'||typeof SB_KEY==='undefined')throw Error('Secure service unavailable.');
 const res=await fetch(SB_URL+'/functions/v1/director-device-access',{method:'POST',headers:{'Content-Type':'application/json',apikey:SB_KEY},cache:'no-store',body:JSON.stringify({op,...data})});
 let result;try{result=await res.json()}catch(_){throw Error('Secure service unavailable.')}
 if(!res.ok||!result.ok){const err=Error(result.error||'Request could not be verified.');err.locked=Boolean(result.locked);throw err}
 if(sessionToken&&op!=='lock')resetLockTimer();
 return result;
}
async function reload(){const v=++epoch;try{if(!sessionToken)throw Error('Session locked.');const r=await request('list',{session:sessionToken});if(v!==epoch)return;items=r.items||[];shared=r.shared||null;setStatus(shared?'Records verified · private workspace':'Private records loaded. Shared source unavailable.');if(!root.hidden)render()}catch(e){if(v!==epoch)return;clearPrivate();if(!root.hidden)login();setStatus(e.message||'Could not verify access.')}}
function login(forcePair=false){bar.replaceChildren();body.replaceChildren();const pairing=forcePair||!storedDevice();const s=panel('Director sign-in');s.append(E('p',pairing?'Authorize this trusted device once using your private pairing code and PIN. No email is required.':'Enter your four-digit PIN to unlock this authorized device.'));
 const form=E('form');let code=null;
 if(pairing){code=E('input');code.type='password';code.autocomplete='off';code.required=true;code.minLength=64;code.maxLength=64;code.spellcheck=false;code.id='dhPairCode';const l=E('label','One-time device pairing code');l.append(code);form.append(l)}
 const pin=E('input');pin.id='dhPin';pin.type='password';pin.inputMode='numeric';pin.pattern='[0-9]{4}';pin.maxLength=4;pin.required=true;pin.autocomplete='off';const q=E('label','Four-digit PIN');q.append(pin);
 const save=E('button',pairing?'Authorize device and unlock':'Unlock');save.type='submit';save.className='dhPrimary';form.append(q,save);
 form.onsubmit=async ev=>{ev.preventDefault();if(busy)return;busy=true;save.disabled=true;setStatus('Verifying access…');try{
  const r=await request(pairing?'pair':'unlock',pairing?{code:code.value.trim().toLowerCase(),pin:pin.value}:{device:storedDevice(),pin:pin.value});
  if(pairing){try{localStorage.setItem(deviceKey,r.device)}catch(_){sessionToken=r.session;await lock();throw Error('This browser cannot store device authorization. A new pairing code will be needed.')}}
  sessionToken=r.session;resetLockTimer();await reload();if(sessionToken)refreshScore();
 }catch(e){setStatus(e.message||'Unlock failed.')}finally{pin.value='';if(code)code.value='';busy=false;save.disabled=false}};
 s.append(form);if(!pairing)s.append(btn('Use a new pairing code',()=>login(true)));s.append(E('small','Private records require server authorization. Keep the pairing code private and use only a trusted device.'));body.append(s)
}
async function lock(){const token=sessionToken;clearPrivate();if(!root.hidden)login();if(token){try{await request('lock',{session:token})}catch(_){setStatus('Locked on this device. Server revocation could not be confirmed.')}}}
async function saveItem(values,id){if(!sessionToken)throw Error('Session locked.');try{const r=await request('save',{session:sessionToken,values,id});if(!r.id)throw Error('Save was not verified.');return r.id}catch(e){if(e.locked){clearPrivate();login()}throw e}}
function field(form,label,value='',type='text',options=null){const l=E('label',label),n=options?E('select'):E(type==='textarea'?'textarea':'input');if(options){for(const v of options){const o=E('option',v);o.value=v;n.append(o)}}else if(type!=='textarea')n.type=type;n.value=value||'';l.append(n);form.append(l);return n}
function editor(kind,record=null,prefill={}){body.querySelector('#dhWorkEditor')?.remove();const s=panel(record?'Edit work item':'Add '+({account:'relationship action',buyer:'verified buyer follow-up',team:'team commitment',feedback:'feedback',growth:'business opportunity'}[kind]||kind));s.id='dhWorkEditor';body.prepend(s);const f=E('form'),d=record?.details||{};const title=field(f,kind==='buyer'?'Buyer name (verified source)':'Title',record?.title||prefill.title);title.required=true;title.maxLength=240;const agent=field(f,'Realtor / partner',record?.agent_name||prefill.agent_name),lp=field(f,'Assigned LP / responsible person',record?.lp_name||prefill.lp_name),due=field(f,'Next action date',record?.due_date||prefill.due_date,'date'),state=field(f,'Work status',record?.status||'Action Required','text',['Action Required','Awaiting Response','Scheduled','Complete','Lost','Paused']);
let source=null,disposition=null,attempt=null,contact=null,updated=null,feedback=null;
if(kind==='buyer'){source=field(f,'Verified lead reference (unique; not a loan number)',record?.lead_key);source.required=true;disposition=field(f,'Buyer disposition',d.disposition||'Realtor response pending','text',dispositions);attempt=field(f,'Last buyer contact attempt / method',d.attempt||'');contact=field(f,'Buyer conversation / outcome',d.contact||'');updated=field(f,'Realtor update date and outcome',d.agentUpdate||'');feedback=field(f,'Original Realtor feedback',d.feedback||'','textarea')}
const notes=field(f,'Notes / specific next action',record?.notes||prefill.notes,'textarea');notes.required=true;const save=E('button','Save');save.type='submit';save.className='dhPrimary';f.append(save,btn('Cancel',()=>s.remove()));f.onsubmit=async ev=>{ev.preventDefault();if(busy)return;if(!title.value.trim()||!notes.value.trim()){setStatus('Enter a title and actual next action.');return}if(!['Complete','Lost'].includes(state.value)&&!due.value){setStatus('Choose the next action date.');return}if(kind==='buyer'&&(!agent.value.trim()||!lp.value.trim()||!source.value.trim())){setStatus('Verify the Realtor, LP and lead reference.');return}if(kind==='buyer'&&state.value==='Complete'&&!terminal.has(disposition.value)&&(!contact.value.trim()||!updated.value.trim())){setStatus('Completion requires buyer conversation and Realtor update, or a verified terminal disposition.');return}if(kind==='buyer'&&['Temporarily paused','Waiting until a later date','Unable to reach'].includes(disposition.value)&&!due.value){setStatus('Record a re-engagement date.');return}busy=true;save.disabled=true;try{await saveItem({kind,title:title.value.trim(),agent_name:agent.value.trim()||null,lp_name:lp.value.trim()||null,due_date:due.value||null,status:state.value,notes:notes.value.trim(),lead_key:source?.value.trim()||null,details:kind==='buyer'?{...d,disposition:disposition.value,attempt:attempt.value.trim(),contact:contact.value.trim(),agentUpdate:updated.value.trim(),feedback:feedback.value.trim()}:d},record?.id);await reload()}catch(e){setStatus(e.message||'Save failed.')}finally{busy=false;save.disabled=false}};s.append(f);s.scrollIntoView({block:'start'})}
function row(record,host){const r=E('div');r.className='dhRow';const c=E('div');c.append(E('strong',record.title),E('small',[record.agent_name,record.lp_name,record.status,record.due_date?'Due '+record.due_date:'',record.details?.disposition].filter(Boolean).join(' · ')),E('p',record.notes));r.append(c,btn('Open / edit',()=>editor(record.kind,record)));host.append(r)}

const accountScopes=['My accounts','My A-level relationships','A-level reconnect review','My B-level growth','Missing assignment','Missing contact details','All current managed accounts'];
const missingOwner=a=>!a.rm||a.rm==='Unassigned'||!a.lp||a.lp==='Unassigned';
const contactFields=[['email','Email'],['phone','Phone'],['address','Mailing address'],['birthday','Birthday']];
const missingContact=a=>contactFields.filter(([key])=>!String(a[key]||'').trim()).map(([,label])=>label);
const hasOutreach=a=>Boolean(String(a.phone||'').trim()||String(a.email||'').trim());
const daysSinceLead=(a,date=today())=>{const raw=String(a.latest_lead_date||'').slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(raw))return null;const n=Math.floor((Date.parse(date)-Date.parse(raw))/86400000);return Number.isFinite(n)&&n>=0?n:null};
const reconnectCandidates=(all,date=today())=>all.filter(a=>a.rm==='Nyny'&&a.current_source&&a.level==='A'&&daysSinceLead(a,date)!==null&&daysSinceLead(a,date)>=90).sort((a,b)=>daysSinceLead(b,date)-daysSinceLead(a,date)||accountName(a.agent_name).localeCompare(accountName(b.agent_name)));
const currentGrowth=all=>all.filter(a=>a.rm==='Nyny'&&a.current_source&&a.level==='B').sort((a,b)=>(Number(b.total_leads_past_year)||0)-(Number(a.total_leads_past_year)||0)||(Number(b.closes_past_year)||0)-(Number(a.closes_past_year)||0)||accountName(a.agent_name).localeCompare(accountName(b.agent_name)));
const priorLp=a=>(a.lp_history||[]).map(h=>h.lp+' ('+h.leads+' keyed lead'+(Number(h.leads)===1?'':'s')+(h.last_lead?', last '+h.last_lead:'')+')').join(' · ');
function accountName(raw){if(/^howard hannah?$/i.test(String(raw||'').trim()))return 'Howard Hannah';if(typeof window.rmFormatPartnerName==='function')return window.rmFormatPartnerName(raw);const n=String(raw||'').trim();if(!n||n.includes(',')||/homes|realty|real estate|howard hannah| & | - /i.test(n))return n;const m=n.match(/^(.*?)(?:\s+)((?:de la |de los |de |van |von )?[^\s]+)$/i);if(!m)return n;const format=x=>x===x.toUpperCase()?x.toLowerCase().replace(/(^|[\s-])([a-z])/g,(_,a,b)=>a+b.toUpperCase()):x;return format(m[2])+', '+format(m[1]);}
function exportRows(filename,headers,rows){const cell=x=>{let v=String(x??'');if(/^[=+@\-\t\r]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'};const csv=[headers,...rows].map(row=>row.map(cell).join(',')).join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=E('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function assignmentEditor(a,host){host.querySelector('#dhAccountEditor')?.remove();const f=E('form');f.id='dhAccountEditor';f.className='dhPanel';f.append(E('strong',accountName(a.agent_name)));const rm=field(f,'Relationship manager',a.rm||'Unassigned','text',['Unassigned','Nyny','Amanda']),lp=field(f,'Loan partner',a.lp||'Unassigned','text',['Unassigned','Gavin','Jordan','Karen','Osgood','Said']);const submit=E('button','Save assignment');submit.className='dhPrimary';submit.type='submit';f.append(submit,btn('Cancel',()=>f.remove()));f.onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;submit.disabled=true;try{await request('assign',{session:sessionToken,agent_name:a.agent_name,revision:a.assignment_revision||'',rm:rm.value,lp:lp.value});await reload();if(sessionToken&&shared)setStatus('Shared assignment saved and refreshed.')}catch(err){if(err.locked){clearPrivate();login()}setStatus(err.message||'Assignment not saved.')}finally{busy=false;submit.disabled=false}};host.prepend(f);f.scrollIntoView({block:'start'})}
function profileEditor(a,host){
 host.querySelector('#dhAccountEditor')?.remove();const f=E('form');f.id='dhAccountEditor';f.className='dhPanel';f.append(E('strong','Edit contact · '+accountName(a.agent_name)),E('small','Changes update the shared profile. Production metrics and historical notes stay unchanged.'));
 const fields=contactFields.map(([key,label])=>[key,field(f,label,a[key]||'')]);
 const save=E('button','Save contact changes');save.className='dhPrimary';save.type='submit';f.append(save,btn('Cancel',()=>f.remove()));
 f.onsubmit=async event=>{event.preventDefault();if(busy||!sessionToken)return;const values={};for(const [key,input] of fields){const value=input.value.trim();if(value!==String(a[key]||'').trim())values[key]=value||null}if(!Object.keys(values).length){setStatus('No contact changes to save.');return}busy=true;save.disabled=true;try{await request('profile',{session:sessionToken,agent_name:a.agent_name,revision:a.profile_revision||'',values});await reload();if(sessionToken&&shared)setStatus('Shared contact details saved and refreshed.')}catch(err){if(err.locked){clearPrivate();login()}setStatus(err.message||'Contact changes not saved.')}finally{busy=false;save.disabled=false}};host.prepend(f);f.scrollIntoView({block:'start'});
}
function sharedAccounts(host){const p=E('section');p.className='dhSubsection';if(!shared||!Array.isArray(shared.accounts)){p.append(note('Shared account data unavailable. Refresh Director Hub before assigning accounts.'));host.append(p);return}const all=shared.accounts,current=all.filter(a=>a.current_source),gaps=current.filter(missingOwner),contactGaps=current.filter(a=>missingContact(a).length),mine=all.filter(a=>a.rm==='Nyny'),counts=shared.portfolio||{};p.append(E('p',(counts.raw_graded??'—')+' Power BI graded records · '+(counts.excluded_graded??'—')+' inactive, archived or removed records excluded from managed worklists.'));const form=E('div');form.className='dhFilterBar';const filter=field(form,'Show',accountScope,'text',accountScopes),search=field(form,'Find agent','');p.append(form);const results=E('div');p.append(results);let shown=[];const paint=()=>{const base=filter.value==='My accounts'?mine:filter.value==='My A-level relationships'?mine.filter(a=>a.current_source&&a.level==='A'):filter.value==='A-level reconnect review'?reconnectCandidates(all):filter.value==='My B-level growth'?currentGrowth(all):filter.value==='Missing assignment'?gaps:filter.value==='Missing contact details'?contactGaps:current;shown=base.filter(a=>accountName(a.agent_name).toLowerCase().includes(search.value.trim().toLowerCase())||String(a.agent_name).toLowerCase().includes(search.value.trim().toLowerCase())).sort((a,b)=>['My B-level growth','A-level reconnect review'].includes(filter.value)?0:accountName(a.agent_name).localeCompare(accountName(b.agent_name)));results.replaceChildren(E('p',shown.length+' accounts'));if(filter.value==='A-level reconnect review')results.append(E('small','Current A-level Director accounts with a recorded last referral at least 90 days ago. Review context before concluding the relationship is at risk.'));if(filter.value==='My B-level growth')results.append(E('small','Current B-level accounts assigned to you, ordered by past-year leads and closings. Review opportunities individually; no tier or assignment is changed.'));if(!shown.length)results.append(E('p','No accounts match this view.'));for(const a of shown){const r=E('div');r.className='dhRow';const c=E('div');c.append(E('strong',accountName(a.agent_name)),E('small',[a.level||'Ungraded','RM: '+(a.rm||'Unassigned'),'LP: '+(a.lp||'Unassigned'),a.current_source?'Current Power BI':'Existing relationship'].join(' · ')),E('small',(a.total_leads_past_year??0)+' leads · '+(a.closes_past_year??0)+' closings in past year'));const missing=missingContact(a);if(missing.length)c.append(E('small','Missing: '+missing.join(', ')));if(a.latest_lead_date)c.append(E('small','Last recorded referral: '+String(a.latest_lead_date).slice(0,10)));c.append(outreachLinks(a));if(missingOwner(a)&&priorLp(a))c.append(E('small','Past LP activity — review, not an assignment: '+priorLp(a)));const actions=E('div');actions.className='dhBar';actions.append(btn('Edit assignment',()=>assignmentEditor(a,p)),btn('Edit contact',()=>profileEditor(a,p)),btn('Plan follow-up',()=>planAccount(a)));r.append(c,actions);results.append(r)}};filter.onchange=()=>{accountScope=filter.value;paint()};search.oninput=paint;p.append(btn('Export displayed accounts',()=>exportRows('director-accounts.csv',['Agent','Level','RM','LP','Leads','Closings','Missing contact details','Past LP activity'],shown.map(a=>[accountName(a.agent_name),a.level,a.rm,a.lp,a.total_leads_past_year,a.closes_past_year,missingContact(a).join('; '),priorLp(a)]))));paint();host.append(p)}
function sharedTeam(host){const p=E('section');p.className='dhSubsection';if(!shared){p.append(note('Shared team records unavailable. Refresh Director Hub.'));host.append(p);return}const overdue=shared.amanda_overdue||[],handoffs=shared.handoffs||[],review=shared.amanda_ownership_review||[];const amandaHeading=E('h3','Amanda: '+overdue.length+' saved overdue commitments');amandaHeading.id='dhTeamOverdue';p.append(amandaHeading);for(const x of overdue){const r=E('div');r.className='dhRow';r.append(E('strong',accountName(x.agent_name)),E('small',[x.work_date,x.activity_type,x.carry_forward_next_action||x.reason].filter(Boolean).join(' · ')));p.append(r)}if(overdue.length)p.append(btn('Export overdue commitments',()=>exportRows('amanda-overdue.csv',['Agent','Due','Activity','Next action'],overdue.map(x=>[accountName(x.agent_name),x.work_date,x.activity_type,x.carry_forward_next_action||x.reason]))));const reviewHeading=E('h3','Ownership review: '+review.length+' saved commitments');reviewHeading.id='dhTeamReview';p.append(reviewHeading);for(const x of review){const r=E('div');r.className='dhRow';r.append(E('strong',accountName(x.agent_name)),E('small',[x.work_date,x.activity_type,'Current RM: '+(x.current_rm||'Unassigned'),x.carry_forward_next_action||x.reason].filter(Boolean).join(' · ')));p.append(r)}if(review.length)p.append(btn('Export ownership exceptions',()=>exportRows('ownership-exceptions.csv',['Agent','Due','Current RM','LP','Next action'],review.map(x=>[accountName(x.agent_name),x.work_date,x.current_rm,x.current_lp,x.carry_forward_next_action||x.reason]))));const handoffHeading=E('h3','LP handoffs: '+handoffs.length+' open');handoffHeading.id='dhTeamHandoffs';p.append(handoffHeading);for(const x of handoffs){const r=E('div');r.className='dhRow';r.append(E('strong',accountName(x.agent_name)+' · '+(x.lp||'Unassigned')),E('small',[x.due_date,x.note,x.receipt_confirmed_at?'Receipt confirmed':'Receipt pending',x.contact_confirmed_at?'Contact confirmed':x.contact_attempted_at?'Attempt logged':'Contact pending',x.lp_note].filter(Boolean).join(' · ')));p.append(r)}if(handoffs.length)p.append(btn('Export open handoffs',()=>exportRows('lp-handoffs.csv',['Agent','LP','Due','Receipt','Attempt','Contact','Note'],handoffs.map(x=>[accountName(x.agent_name),x.lp,x.due_date,x.receipt_confirmed_at,x.contact_attempted_at,x.contact_confirmed_at,x.lp_note||x.note]))));host.append(p)}

const isClosed=x=>['Complete','Lost'].includes(x.status);
const openItems=()=>items.filter(x=>!isClosed(x));
const byDue=(a,b)=>(a.due_date||'9999-12-31').localeCompare(b.due_date||'9999-12-31')||String(a.title).localeCompare(String(b.title));
function buyerHistory(host){const campaigns=items.filter(x=>x.kind==='campaign').sort((a,b)=>String(b.details?.sentDate||b.created_at||'').localeCompare(String(a.details?.sentDate||a.created_at||'')));const history=E('details');history.className='dhSectionDetails';history.append(E('summary','Confirmed outreach history · '+campaigns.length));if(!campaigns.length)history.append(E('small','No actual sends recorded in Director Hub.'));for(const x of campaigns){const r=E('div');r.className='dhRow';r.append(E('strong',x.title),E('small',x.details?.sentDate||x.created_at));history.append(r)}host.append(history)}
function list(kind){const s=panel(tabs.find(t=>t[0]===kind)?.[1]||kind);s.append(btn(({account:'Add relationship action',buyer:'Add verified buyer',team:'Add team commitment',feedback:'Log feedback',growth:'Add growth opportunity'})[kind]||'Add work item',()=>editor(kind),true));if(kind==='account')sharedAccounts(s);if(kind==='team'){sharedTeam(s);}if(kind==='buyer'){s.append(note('The current shared Velocify status feed does not explicitly identify pre-approvals. Only enter a buyer after verifying their pre-approved status from the authoritative source. No automatic email or LP assignment is sent.'));s.append(btn('Prepare biweekly Realtor drafts',()=>drafts(s)))}const data=items.filter(x=>x.kind===kind),work=E(kind==='account'||kind==='team'?'details':'section');work.className='dhSubsection';if(kind==='account'||kind==='team'){work.open=data.some(x=>!isClosed(x));work.append(E('summary','Saved Director commitments · '+data.filter(x=>!isClosed(x)).length+' open'))}else work.append(E('h3','Saved work items'));const controls=E('div');controls.className='dhFilterBar';const filter=field(controls,'Status','Open','text',['Open','Due / overdue','All','Complete / lost']);const results=E('div');work.append(controls,results);const paint=()=>{const selected=data.filter(x=>filter.value==='All'||(filter.value==='Complete / lost'?isClosed(x):!isClosed(x)&&(filter.value!=='Due / overdue'||x.due_date&&x.due_date<=today()))).sort(byDue);results.replaceChildren();if(!selected.length)results.append(E('p','No saved work items match this view.'));selected.forEach(x=>row(x,results))};filter.onchange=paint;paint();s.append(work);if(kind==='buyer')buyerHistory(s);body.append(s)}
function drafts(host){host.querySelector('#dhDrafts')?.remove();const s=E('section');s.id='dhDrafts';s.className='dhPanel';s.append(E('h3','Biweekly draft review'));const now=today(),groups=new Map();for(const r of items.filter(x=>x.kind==='buyer'&&!['Complete','Lost'].includes(x.status)&&!terminal.has(x.details?.disposition)&&x.agent_name&&x.lead_key)){if(['Paused','Scheduled'].includes(r.status)&&(!r.due_date||r.due_date>now))continue;const sent=items.filter(x=>x.kind==='campaign'&&x.details?.buyerRefs?.includes(r.lead_key)).map(x=>x.details.sentDate).filter(Boolean).sort().at(-1);if(sent&&Math.floor((Date.parse(now)-Date.parse(sent))/86400000)<14)continue;const k=r.agent_name.trim().toLowerCase(),v=groups.get(k)||[];v.push(r);groups.set(k,v)}if(!groups.size)s.append(E('p','No verified private buyer records are eligible for a new draft.'));for(const group of groups.values()){const a=E('article');a.className='dhPanel';const name=group[0].agent_name;const first=name.includes(',')?name.split(',')[1].trim().split(' ')[0]:name.trim().split(' ')[0];a.append(E('strong',name+' · '+group.length+' eligible buyers'));const message=E('textarea');message.value='Hi, '+first+'!\n\nHope your week is going well!\n\nWe’re checking in on the buyers we’ve pre-approved together:\n\n'+group.map(r=>'• '+r.title).join('\n')+'\n\nWe’d love a quick update on where things stand. Are they still actively looking, taking a break, or running into any challenges?\n\nIf anyone needs an updated pre-approval, new payment scenarios, or help revisiting their financing options, we’d be happy to reconnect.\n\nThank you, as always, for your partnership!';a.append(message,btn('Copy draft',async()=>{try{await navigator.clipboard.writeText(message.value);setStatus('Draft copied. Not marked sent.')}catch(e){setStatus('Clipboard unavailable; select and copy the draft manually.')}}),btn('Record actual send',async()=>{if(busy||!confirm('Confirm this exact Realtor email was actually sent.'))return;busy=true;try{await saveItem({kind:'campaign',title:'Outreach to '+name,agent_name:name,status:'Complete',notes:message.value,details:{sentDate:now,buyerRefs:group.map(r=>r.lead_key)}});await reload()}catch(e){setStatus('Send history could not be verified: '+(e.message||'refresh before retrying.'))}finally{busy=false}}));s.append(a)}host.prepend(s)}
// Read the existing reconciled scorecard model; never produce a second calculation or blank-as-zero score.
const SCORE_GOAL=80,LEAD_MIN=100,ACTIVE_GOAL=200;
function scoreSnapshot(d){
 if(!d||!d.counts||!d.target)return null;
 const required=[d.weighted,d.tierPoints,d.ratioPoints,d.activePoints,d.monthlyLeadCount,d.projectedLeadCount,d.activePartnerCount,d.total,d.ratioTarget,d.counts.Channel,d.counts.A,d.counts.B,d.target.Channel,d.target.A,d.target.B];
 if(!required.every(x=>typeof x==='number'&&Number.isFinite(x)&&x>=0)||d.weighted>100||d.tierPoints>50||d.ratioPoints>30||d.activePoints>20||d.total<=0||d.ratioTarget<=0)return null;
 const ratioGoal=Math.ceil(d.total*d.ratioTarget);
 return {weighted:d.weighted,gap:Math.max(0,SCORE_GOAL-d.weighted),monthly:d.monthlyLeadCount,leadGap:Math.max(0,LEAD_MIN-d.monthlyLeadCount),projected:d.projectedLeadCount,ratioGoal,ratioTarget:d.ratioTarget,ratioGap:Math.max(0,ratioGoal-d.projectedLeadCount),active:d.activePartnerCount,activeGap:Math.max(0,ACTIVE_GOAL-d.activePartnerCount),counts:d.counts,target:d.target,sourceStamp:d.sourceStamp,parts:[{label:'Tier growth',points:d.tierPoints,max:50,key:'tier'},{label:'Active agent-to-lead ratio',points:d.ratioPoints,max:30,key:'leads'},{label:'Active agent count',points:d.activePoints,max:20,key:'active'}]};
}
function backToRM(){root.hidden=true;items=[];shared=null;bar.replaceChildren();body.replaceChildren();setStatus('');epoch++}
function openScoreSource(key){backToRM();if(typeof window.switchTab==='function')window.switchTab('scorecard');if(key&&typeof window.rmV429OpenScoreDetail==='function')window.rmV429OpenScoreDetail(key)}
function scoreTrack(value,max,success=false){const track=E('div');track.className='dhScoreTrack'+(success?' dhGoalMet':'');track.setAttribute('aria-hidden','true');const fill=E('span');fill.style.width=Math.min(100,Math.max(0,value/max*100))+'%';track.append(fill);return track}
function scoreMetric(label,value,copy,action){const card=btn('',action);card.className='dhScoreMetric';card.append(E('small',label),E('strong',value),E('small',copy));return card}
async function refreshScore(){
 if(!sessionToken||root.hidden||scoreRefreshing)return;
 scoreRefreshing=true;paintScore();
 try{if(typeof window.rmV428RenderOfficialScorecard==='function')await window.rmV428RenderOfficialScorecard(true)}catch(_){/* Native source owns integrity validation. */}
 finally{scoreRefreshing=false;paintScore()}
}
function paintScore(){
 if(!sessionToken||!root||root.hidden||view!=='home')return;
 const p=body.querySelector('#dhScorecard');if(!p)return;
 const wasOpen=!!p.querySelector('details[open]');p.replaceChildren();
 const head=E('div');head.className='dhSectionHead';head.append(E('h2','Scorecard'),btn('View full scorecard ↗',()=>openScoreSource()));p.append(head);
 const score=scoreSnapshot(window.rmV429ScoreData),audit=window.rmScoreReconciliation;
 const summary=E('div');summary.className='dhScoreSummary';const total=E('div'),metrics=E('div');metrics.className='dhOverview';
 if(!score){
  const val=E('div','Pending');val.className='dhScoreValue';total.append(E('small','Weighted score · 80% goal'),val,E('small',scoreRefreshing?'Refreshing source…':'Source reconciliation required'));
  metrics.append(scoreMetric('Monthly referrals','100 minimum','Count not verified',()=>openScoreSource('leads')),scoreMetric('Referral projection','Pending','Full ratio target awaits roster',()=>openScoreSource('leads')),scoreMetric('Active roster','200 target','Count not verified',()=>openScoreSource('active')));
  if(audit&&Number.isFinite(audit.reported)&&Number.isFinite(audit.matched))total.append(E('small','Power BI '+audit.reported+' · linked '+audit.matched));
 }else{
  const val=E('div',score.weighted.toFixed(1)+' / 100');val.className='dhScoreValue';total.append(E('small','Weighted score · 80% goal'),val,scoreTrack(score.weighted,100,score.gap===0),E('small',score.gap>0?score.gap.toFixed(1)+' estimated points to goal':'Estimated target reached'));
  metrics.append(scoreMetric('Referred leads MTD',score.monthly+' / '+LEAD_MIN,score.leadGap+' to monthly minimum',()=>openScoreSource('leads')),scoreMetric('Month-end projection',score.projected+' / '+score.ratioGoal,score.ratioGap+' to full '+score.ratioTarget.toFixed(2)+' ratio target',()=>openScoreSource('leads')),scoreMetric('Active Power BI agents',score.active+' / '+ACTIVE_GOAL,score.activeGap+' to active roster target',()=>openScoreSource('active')));
 }
 summary.append(total,metrics);p.append(summary);
 if(score)p.append(E('small','Portfolio estimate · referral verification pending · Source: '+(score.sourceStamp||'latest synced portfolio')+(scoreRefreshing?' · Refreshing…':'')));
 else p.append(E('small','No unverified score or production counts are substituted.'));
 const detail=E('details');detail.open=wasOpen;detail.append(E('summary','Scorecard breakdown & responsibilities'));
 if(score){
  const grid=E('div');grid.className='dhOverview';for(const part of score.parts){const c=scoreMetric(part.label,part.points.toFixed(1)+' / '+part.max,'View supporting records ↗',()=>openScoreSource(part.key));c.append(scoreTrack(part.points,part.max));grid.append(c)}detail.append(grid,E('small',['Channel','A','B'].map(k=>k+' '+score.counts[k]+' / '+score.target[k]+' · '+Math.max(0,score.target[k]-score.counts[k])+' to go').join('  |  ')));
  const ranked=score.parts.slice().sort((a,b)=>(b.max-b.points)-(a.max-a.points));detail.append(E('p',ranked[0].points<ranked[0].max?'Highest weighted opportunity: '+ranked[0].label+' · '+(ranked[0].max-ranked[0].points).toFixed(1)+' points available.':'All weighted components at their current maximum.'));
 }else detail.append(E('small','50% tier growth · 30% referral ratio · 20% active agents.'));
 detail.append(E('p','Director: protect Channel/A, grow B accounts and generate referrals. Amanda: C-to-B, prospecting, referrals and active relationships. Activity supports outcomes but does not directly earn scorecard points.'));p.append(detail)
}
window.addEventListener('rm-scorecard-updated',paintScore);
function go(target,scope){if(scope)accountScope=scope;view=target;render();root.scrollTop=0}
function goTeam(id){go('team');body.querySelector('#'+id)?.scrollIntoView({block:'start'})}
function newWork(kind){go(kind);editor(kind)}
function planAccount(a){const growth=a.rm==='Nyny'&&a.level==='B'&&a.current_source;const kind=growth?'growth':'account';const existing=openItems().filter(x=>x.kind===kind&&sameAccount(a,x)).sort(byDue)[0];go(kind);if(existing){editor(kind,existing);return}editor(kind,null,{title:(growth?'B-to-A growth plan · ':'Relationship follow-up · ')+accountName(a.agent_name),agent_name:a.agent_name,lp_name:a.lp&&a.lp!=='Unassigned'?a.lp:'',due_date:today()})}
function outreachLinks(a){const links=E('div');links.className='dhLinkRow';const phone=String(a.phone||'').replace(/[^+0-9]/g,''),email=String(a.email||'').trim();for(const [label,href] of [['Call',phone.length>=7?'tel:'+phone:''],['Text',phone.length>=7?'sms:'+phone:''],['Email',/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)?'mailto:'+encodeURIComponent(email):'']]){if(href){const link=E('a',label);link.href=href;links.append(link)}}return links}
function metric(label,value,description,action,urgent=false){const b=btn('',action);b.className='dhMetric'+(urgent&&Number(value)>0?' dhUrgent':'');const n=E('span',String(value));n.className='dhCount';const l=E('span',label);l.className='dhMetricLabel';b.append(n,l,E('small',description));return b}
function sectionHead(host,title,description){const h=E('div');h.className='dhSectionHead';h.append(E('h2',title));if(description)h.append(E('small',description));host.append(h)}
function quiet(host,message){const box=E('div',message);box.className='dhQuiet';host.append(box)}
function taskCard(record,host){const r=E('div');r.className='dhTask';const info=E('div');const late=record.due_date&&record.due_date<today(),due=record.due_date===today();const mark=E('span',late?'Overdue':due?'Due today':record.due_date?'Upcoming':'No date');mark.className='dhPill'+(late?' dhLate':due?' dhToday':'');info.append(mark,E('strong',record.title),E('small',[tabs.find(x=>x[0]===record.kind)?.[1],record.agent_name?accountName(record.agent_name):null,record.lp_name,record.due_date,record.status].filter(Boolean).join(' · ')),E('p',record.notes));r.append(info,btn('Open',()=>{go(record.kind);editor(record.kind,record)}));host.append(r)}
function compactRow(label,value,description,action,urgent=false){
 const b=btn('',action);b.className='dhCompactRow';const l=E('span');l.append(E('strong',label));if(description)l.append(E('small',description));const n=E('span',String(value)+'  ›');n.className='dhNumber'+(urgent&&Number(value)>0?' dhUrgent':'');b.append(l,n);return b
}
function quickAdd(){const menu=E('details');menu.className='dhMenu';menu.append(E('summary','+ New action'));const list=E('div');list.className='dhMenuItems';for(const [kind,label] of [['account','Relationship follow-up'],['buyer','Buyer follow-up'],['team','Team commitment'],['feedback','Log feedback'],['growth','Growth opportunity']])list.append(btn(label,()=>newWork(kind)));menu.append(list);return menu}
function sameAccount(a,x){return String(a.agent_name||'').trim().toLowerCase()===String(x.agent_name||'').trim().toLowerCase()}
function relationshipReview(host,title,data,scope,kind,describe){
 const block=E('div');block.className='dhRelationshipReview';block.append(compactRow(title,data.length,kind==='account'?'90+ days since recorded referral':'Ranked by past-year leads, then closings',()=>go('account',scope),kind==='account'));
 const candidates=data.filter(a=>!openItems().some(x=>x.kind===kind&&sameAccount(a,x))).slice(0,2);
 for(const a of candidates){const r=E('div');r.className='dhTask';const info=E('div');info.append(E('strong',accountName(a.agent_name)),E('small',describe(a)));r.append(info,btn(kind==='account'?'Plan reconnect':'Plan follow-up',()=>planAccount(a)));block.append(r)}
 if(data.length&&!candidates.length)block.append(E('small','Open plans already exist for these relationships.'));
 host.append(block)
}
function renderHome(){
 const pending=openItems().sort(byDue),date=today(),overdue=pending.filter(x=>x.due_date&&x.due_date<date),dueToday=pending.filter(x=>x.due_date===date),upcoming=pending.filter(x=>!x.due_date||x.due_date>date);
 const all=shared?.accounts||[],hasAccounts=Array.isArray(shared?.accounts),current=all.filter(x=>x.current_source),mine=all.filter(x=>x.rm==='Nyny'),growth=currentGrowth(all),reconnect=reconnectCandidates(all,date),aLevel=mine.filter(x=>x.current_source&&x.level==='A'),gaps=current.filter(missingOwner),contacts=current.filter(x=>missingContact(x).length),noOutreach=current.filter(x=>!hasOutreach(x)),team=shared?.amanda_overdue||[],handoffs=shared?.handoffs||[],review=shared?.amanda_ownership_review||[];
 const head=E('div');head.className='dhTodayHead';const intro=E('div');intro.append(E('h2','Today'),E('small',new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',weekday:'long',month:'long',day:'numeric'}).format(new Date())));const actions=E('div');actions.className='dhBar';actions.append(btn('Refresh',async()=>{await reload();if(sessionToken)await refreshScore()}),quickAdd());head.append(intro,actions);body.append(head);
 const scorePanel=panel();scorePanel.id='dhScorecard';body.append(scorePanel);paintScore();
 const split=E('div');split.className='dhSplit';const priorities=panel();priorities.id='dhPriorities';sectionHead(priorities,'Priority actions');
 const badges=E('div');badges.className='dhPrioritySummary';for(const [name,count,klass] of [['Overdue',overdue.length,'dhLate'],['Due today',dueToday.length,'dhToday']]){const label=E('span',count+' '+name.toLowerCase());label.className='dhPill'+(count?' '+klass:'');label.dataset.priority=name;badges.append(label)}priorities.append(badges);
 const due=[...overdue,...dueToday];if(!due.length)quiet(priorities,'You have no saved commitments due today.');else{due.slice(0,5).forEach(x=>taskCard(x,priorities));if(due.length>5){const rest=E('details');rest.className='dhSectionDetails';rest.append(E('summary','Show '+(due.length-5)+' more due actions'));due.slice(5).forEach(x=>taskCard(x,rest));priorities.append(rest)}}
 if(upcoming.length){const rest=E('details');rest.className='dhSectionDetails';rest.append(E('summary','Upcoming & unscheduled · '+upcoming.length));upcoming.forEach(x=>taskCard(x,rest));priorities.append(rest)}
 const follow=panel();sectionHead(follow,'Team exceptions');if(!shared)quiet(follow,'Shared team records unavailable.');else{follow.append(compactRow('Amanda overdue',team.length,'Saved commitments',()=>goTeam('dhTeamOverdue'),true),compactRow('LP handoffs',handoffs.length,'Open follow-through',()=>goTeam('dhTeamHandoffs'),true),compactRow('Ownership review',review.length,'Shared commitments',()=>goTeam('dhTeamReview'),true));if(!team.length&&!handoffs.length&&!review.length)follow.append(E('small','No exceptions in the returned queues. This is not a complete team score.'))}
 split.append(priorities,follow);body.append(split);
 const portfolio=panel();sectionHead(portfolio,'Relationship portfolio','Current Power BI grades & shared assignments');
 if(!hasAccounts)quiet(portfolio,'Shared account source unavailable.');else{
  const grid=E('div');grid.className='dhOverview';grid.append(metric('My relationships',mine.length,'Assigned to you',()=>go('account','My accounts')),metric('A-level relationships',aLevel.length,'Director-owned current A',()=>go('account','My A-level relationships')),metric('Missing assignments',gaps.length,'RM or LP needed',()=>go('account','Missing assignment'),true));portfolio.append(grid);
  portfolio.append(compactRow('Missing contact details',contacts.length,noOutreach.length+' with neither phone nor email',()=>go('account','Missing contact details'),true));
  const reviews=E('div');reviews.className='dhSplit';const a=E('div'),b=E('div');relationshipReview(a,'A-level reconnect review',reconnect,'A-level reconnect review','account',x=>daysSinceLead(x,date)+' days since last recorded referral · '+(x.lp||'Unassigned'));relationshipReview(b,'B-to-A growth',growth,'My B-level growth','growth',x=>(x.total_leads_past_year??'—')+' leads · '+(x.closes_past_year??'—')+' closings · '+(x.lp||'Unassigned'));reviews.append(a,b);portfolio.append(reviews,E('small','Review opportunities, not guaranteed tier changes or proof of lost business.'));
 }body.append(portfolio)
}
function render(){if(!sessionToken)return;bar.replaceChildren();body.replaceChildren();for(const [key,label] of tabs){const b=btn(label,()=>go(key,key==='account'?'My accounts':undefined));if(view===key)b.setAttribute('aria-current','page');bar.append(b)}if(view!=='home'){list(view);return}renderHome()}

function mount(){if(root)return;root=E('section');root.id='directorHub';root.hidden=true;root.setAttribute('aria-label','Private Director Hub');const wrap=E('div');wrap.className='dhWrap';const head=E('div');head.className='dhHeader';const branding=E('div'),tag=E('div','Client experience · Leadership');tag.className='dhEyebrow';branding.append(tag,E('h1','Director Hub'));const actions=E('div');actions.className='dhBar';actions.append(btn('Back to RM Tracker',backToRM),btn('Lock Director Hub',lock));head.append(branding,actions);bar=E('nav');bar.className='dhBar dhNav';bar.setAttribute('aria-label','Director workspace navigation');body=E('div');status=E('p');status.className='dhStatus';status.setAttribute('role','status');wrap.append(head,status,bar,body);root.append(wrap);document.body.append(root);const nav=document.querySelector('.tabs');if(!nav){root.remove();root=null;return}const n=btn('Director Hub',()=>{root.hidden=false;if(sessionToken){body.replaceChildren(E('p','Verifying session…'));reload().then(()=>{if(sessionToken)refreshScore()})}else login()});n.id='directorHubNav';n.className='tab';n.style.cssText='width:calc(100% - 12px);box-sizing:border-box;text-align:left;gap:13px;padding:12px 14px;align-items:center;border:0;background:transparent;color:inherit;font:inherit;cursor:pointer';const lockIcon=E('span','🔒');lockIcon.setAttribute('aria-hidden','true');n.prepend(lockIcon);n.dataset.rmMain='director-hub';n.setAttribute('aria-label','Open protected Director Hub');nav.append(n)}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();