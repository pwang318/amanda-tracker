/* Private Director Hub. No credentials, PIN, or Director data are embedded in this public asset. */
(function(){
'use strict';
const E=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const tabs=[['home','Home'],['account','My Partners'],['buyer','Buyer Opportunities'],['team','Team'],['feedback','Feedback'],['growth','Business Growth']];
const dispositions=['Actively looking','Needs updated pre-approval','Needs payment scenarios','Financing concern','Waiting until a later date','Temporarily paused','Unable to reach','Realtor response pending','Buyer response pending','Under contract','Purchased with another lender','No longer purchasing','Funded','Other'];
const terminal=new Set(['Under contract','Purchased with another lender','No longer purchasing','Funded']);
let root,body,bar,status,sessionToken=null,items=[],shared=null,view='home',accountScope='My partners',accountSearch='',scoreDetailKey=null,busy=false,epoch=0,lockTimer=null,scoreRefreshing=false;
const deviceKey='rm-director-authorized-device-v1';
const storedDevice=()=>{try{return localStorage.getItem(deviceKey)||''}catch(_){return ''}};
const style=E('style');style.textContent=`
#directorHub[hidden]{display:none!important}
#directorHub{position:fixed;inset:0;z-index:2147483000;background:#f6f5f8;color:#242335;overflow:auto;padding:24px;box-sizing:border-box;font:14px/1.5 system-ui,sans-serif}
#directorHub *{box-sizing:border-box}
#directorHub .dhWrap{max-width:1120px;margin:auto}
#directorHub .dhHeader{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}
#directorHub .dhHeader h1{font-size:clamp(24px,4vw,32px);letter-spacing:-.7px;margin:0}
#directorHub .dhEyebrow{font-size:11.5px;font-weight:750;letter-spacing:1.5px;text-transform:uppercase;color:#6a5ca1;margin-bottom:4px}
#directorHub .dhBar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0}
#directorHub .dhNav{background:#ece9f1;border-radius:12px;padding:5px;margin:14px 0;gap:4px}#directorHub .dhNav button{background:transparent;border-color:transparent;flex:1 1 auto;padding:9px 12px;min-height:38px}#directorHub .dhNav button[aria-current=page]{background:white;color:#4b367d;box-shadow:0 1px 4px #26203816;border-color:#e4dfed}
#directorHub button{font:inherit;cursor:pointer;border:1px solid #ded9e9;border-radius:9px;background:#fff;color:#40316b;padding:10px 14px;min-height:40px;font-weight:600;transition:background .15s,border-color .15s}
#directorHub button:hover{background:#f0edf8;border-color:#b8abda}
#directorHub button:focus-visible,#directorHub a:focus-visible{outline:3px solid #9c8adf;outline-offset:2px}
#directorHub button[aria-current=page],#directorHub button.dhPrimary{background:#55419c;color:#fff;border-color:#55419c}
#directorHub button.dhPrimary:hover,#directorHub button[aria-current=page]:hover{background:#43327e}
#directorHub .dhPanel{background:#fff;border:1px solid #e3e1ed;border-radius:14px;padding:18px;margin:12px 0;min-width:0;box-shadow:0 2px 6px #30274606}
#directorHub .dhPanel .dhPanel{margin:12px 0;padding:16px;box-shadow:none}#directorHub .dhFormStatus:empty{display:none}#directorHub .dhFormStatus{font-size:12px;font-weight:650;color:#6b4628;margin:9px 0 0}#directorHub .dhInlineEditor{flex:0 0 100%;width:100%;min-width:0;background:#faf9fd!important;border:1px solid #cfc4e6!important;border-left:4px solid #6750a4!important;margin:4px 0 8px!important;padding:15px!important;box-shadow:none!important}#directorHub .dhRow>div:first-child{min-width:0}#directorHub button[aria-expanded=true]{background:#eee8f8;color:#4b367d;border-color:#b8a7dd}#directorHub #dhScoreDetail{margin-top:12px;background:#faf9fc;border:1px solid #e1dceb;border-radius:10px;padding:14px}#directorHub #dhScoreDetail .dhRow{padding:9px 0}#directorHub .dhSubsection{border-top:1px solid #eeeaf2;padding-top:12px;margin-top:14px;min-width:0}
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
#directorHub .dhPill{display:inline-block;border-radius:99px;background:#efedf8;color:#504080;font-size:11.5px;font-weight:700;padding:3px 8px;margin:0 6px 5px 0}
#directorHub .dhPill.dhLate{background:#fcece7;color:#9d3e29}
#directorHub .dhProfileMetric{padding:10px;background:#f7f5fa;border:1px solid #e9e4ef;border-radius:9px;overflow-wrap:anywhere}#directorHub .dhProfileMetric strong{font-size:16px}#directorHub .dhTimeline{border-left:2px solid #e5dbf0;padding:9px 12px;margin:8px 0;background:#faf9fc;border-radius:0 8px 8px 0}#directorHub .dhNoteForm{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 12px}#directorHub .dhNoteForm>label:has(textarea),#directorHub .dhNoteForm>details,#directorHub .dhNoteForm>.dhNotice,#directorHub .dhNoteForm>.dhFormStatus{grid-column:1/-1}@media(max-width:550px){#directorHub .dhNoteForm{grid-template-columns:minmax(0,1fr)}}#directorHub .dhNoteForm textarea{min-height:65px}#directorHub .dhProfile{background:#fff!important}#directorHub .dhPill.dhToday{background:#fff3d6;color:#77521b}
#directorHub .dhPrep{grid-column:1/-1}#directorHub .dhPrep[hidden]{display:none}#directorHub .dhPrep h3{margin:0 0 4px}#directorHub .dhPrepQuestion{padding:10px 12px;background:white;border-radius:8px;border:1px solid #e3ddec;margin:8px 0}#directorHub .dhPrepQuestion strong{display:block}#directorHub .dhTask{flex-wrap:wrap;padding:12px 0;border-bottom:1px solid #eeedf4;display:flex;align-items:flex-start;justify-content:space-between;gap:10px}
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
#directorHub button.dhScoreTotal{border:0;padding:0;background:transparent;min-height:auto;text-align:left;color:#33265e;font-size:30px;font-weight:750}#directorHub button.dhScoreTotal:hover{text-decoration:underline}#directorHub .dhScoreValue{font-size:30px;line-height:1.2;font-weight:750;color:#33265e}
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
function setStatus(text){status.textContent=text||'';const local=body?.querySelector('.dhFormStatus');if(local)local.textContent=text||''}
// Lets Director-only actions elsewhere on this site reuse the unlocked session (memory only; cleared on lock).
try{window.rmDirectorSession=()=>sessionToken||null;}catch(_){}
function clearPrivate(){epoch++;scoreDetailKey=null;accountSearch='';sessionToken=null;clearTimeout(lockTimer);items=[];shared=null;bar.replaceChildren();body.replaceChildren();setStatus('');try{window.dispatchEvent(new Event('rm-director-locked'))}catch(_){}}
function resetLockTimer(){clearTimeout(lockTimer);lockTimer=setTimeout(()=>{clearPrivate();if(!root.hidden){login();setStatus('Session locked after inactivity.')}},30*60*1000)}
async function request(op,data={}){
 if(typeof SB_URL==='undefined'||typeof SB_KEY==='undefined')throw Error('Secure service unavailable.');
 const res=await fetch(SB_URL+'/functions/v1/director-device-access',{method:'POST',headers:{'Content-Type':'application/json',apikey:SB_KEY},cache:'no-store',body:JSON.stringify({op,...data})});
 let result;try{result=await res.json()}catch(_){throw Error('Secure service unavailable.')}
 if(!res.ok||!result.ok){const err=Error(result.error||'Request could not be verified.');err.locked=Boolean(result.locked);throw err}
 if(sessionToken&&op!=='lock')resetLockTimer();
 return result;
}
async function reload(){const v=++epoch;try{if(!sessionToken)throw Error('Session locked.');const r=await request('list',{session:sessionToken});if(v!==epoch)return;items=r.items||[];shared=r.shared||null;setStatus(shared?'Records verified · private workspace':'Private records loaded. Shared source unavailable.');if(!root.hidden){const scroll=root.scrollTop;render();root.scrollTop=scroll}}catch(e){if(v!==epoch)return;clearPrivate();if(!root.hidden)login();setStatus(e.message||'Could not verify access.')}}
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
function closeEditor(node,restoreFocus=false){if(!node)return;const trigger=node._dhTrigger;if(trigger){trigger.setAttribute('aria-expanded','false');if(restoreFocus&&trigger.isConnected)trigger.focus({preventScroll:true})}node.remove()}
function attachEditor(node,host,trigger){const previous=body.querySelector('#dhWorkEditor,#dhAccountEditor');if(previous&&trigger&&previous._dhTrigger===trigger){closeEditor(previous,true);return}body.querySelectorAll('#dhWorkEditor,#dhAccountEditor').forEach(x=>closeEditor(x));node._dhTrigger=trigger||null;const feedback=E('p');feedback.className='dhFormStatus';feedback.setAttribute('role','status');node.append(feedback);if(trigger){trigger.setAttribute('aria-expanded','true');trigger.setAttribute('aria-controls',node.id)}if(host){node.classList.add('dhInlineEditor');host.append(node)}else body.prepend(node);node.querySelector('input,select,textarea')?.focus({preventScroll:true});node.scrollIntoView({block:'nearest',inline:'nearest'})}
function editor(kind,record=null,prefill={},host=null,trigger=null){const s=panel(record?'Edit work item':'Add '+({account:'relationship action',buyer:'verified buyer follow-up',team:'team commitment',feedback:'feedback',growth:'business opportunity'}[kind]||kind));s.id='dhWorkEditor';const f=E('form'),d=record?.details||{};const title=field(f,kind==='buyer'?'Buyer name (verified source)':'Title',record?.title||prefill.title);title.required=true;title.maxLength=240;const agent=field(f,'Realtor / partner',record?.agent_name||prefill.agent_name),lp=field(f,'Assigned LP / responsible person',record?.lp_name||prefill.lp_name),due=field(f,'Next action date',record?.due_date||prefill.due_date,'date'),state=field(f,'Work status',record?.status||'Action Required','text',['Action Required','Awaiting Response','Scheduled','Complete','Lost','Paused']);
let source=null,disposition=null,attempt=null,contact=null,updated=null,feedback=null,lostReason=null;
if(kind==='buyer'){source=field(f,'Verified lead reference (unique; not a loan number)',record?.lead_key);source.required=true;disposition=field(f,'Buyer disposition',d.disposition||'Realtor response pending','text',dispositions);attempt=field(f,'Last buyer contact attempt / method',d.attempt||'');contact=field(f,'Buyer conversation / outcome',d.contact||'');updated=field(f,'Realtor update date and outcome',d.agentUpdate||'');feedback=field(f,'Original Realtor feedback',d.feedback||'','textarea');lostReason=field(f,'Lost business reason (if reported)',d.lostReason||'','textarea')}
const notes=field(f,'Notes / specific next action',record?.notes||prefill.notes,'textarea');notes.required=true;const save=E('button','Save');save.type='submit';save.className='dhPrimary';f.append(save,btn('Cancel',()=>closeEditor(s,true)));f.onsubmit=async ev=>{ev.preventDefault();if(busy)return;if(!title.value.trim()||!notes.value.trim()){setStatus('Enter a title and actual next action.');return}if(!['Complete','Lost'].includes(state.value)&&!due.value){setStatus('Choose the next action date.');return}if(kind==='buyer'&&(!agent.value.trim()||!lp.value.trim()||!source.value.trim())){setStatus('Verify the Realtor, LP and lead reference.');return}if(kind==='buyer'&&state.value==='Complete'&&!terminal.has(disposition.value)&&(!contact.value.trim()||!updated.value.trim())){setStatus('Completion requires buyer conversation and Realtor update, or a verified terminal disposition.');return}if(kind==='buyer'&&['Temporarily paused','Waiting until a later date','Unable to reach'].includes(disposition.value)&&!due.value){setStatus('Record a re-engagement date.');return}busy=true;save.disabled=true;try{await saveItem({kind,title:title.value.trim(),agent_name:agent.value.trim()||null,lp_name:lp.value.trim()||null,due_date:due.value||null,status:state.value,notes:notes.value.trim(),lead_key:source?.value.trim()||null,details:kind==='buyer'?{...d,disposition:disposition.value,attempt:attempt.value.trim(),contact:contact.value.trim(),agentUpdate:updated.value.trim(),feedback:feedback.value.trim(),lostReason:lostReason.value.trim()}:d},record?.id);await reload()}catch(e){setStatus(e.message||'Save failed.')}finally{busy=false;save.disabled=false}};s.append(f);attachEditor(s,host,trigger)}
function row(record,host){const r=E('div');r.className='dhRow';const c=E('div');c.append(E('strong',record.title),E('small',[record.agent_name,record.lp_name,record.status,record.due_date?'Due '+record.due_date:'',record.details?.disposition].filter(Boolean).join(' · ')),E('p',isInteraction(record)?record.details.action||record.details.feedback||record.notes:record.notes));const open=btn('Open / edit',()=>isInteraction(record)?logInteraction(null,r,record):editor(record.kind,record,{},r,open));open.setAttribute('aria-expanded','false');r.append(c,open);host.append(r)}

const accountScopes=['My partners','My A-level relationships','A-level reconnect review','My B-level growth','Proactive relationship review','Missing assignment','Missing contact details','All current managed partners'];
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
function assignmentEditor(a,host,trigger){const f=E('form');f.id='dhAccountEditor';f.className='dhPanel';f.append(E('strong',accountName(a.agent_name)));const rm=field(f,'Relationship manager',a.rm||'Unassigned','text',['Unassigned','Nyny','Amanda']),lp=field(f,'Loan partner',a.lp||'Unassigned','text',['Unassigned','Gavin','Jordan','Karen','Osgood','Said']);const submit=E('button','Save assignment');submit.className='dhPrimary';submit.type='submit';f.append(submit,btn('Cancel',()=>closeEditor(f,true)));f.onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;submit.disabled=true;try{await request('assign',{session:sessionToken,agent_name:a.agent_name,revision:a.assignment_revision||'',rm:rm.value,lp:lp.value});await reload();if(sessionToken&&shared)setStatus('Shared assignment saved and refreshed.')}catch(err){if(err.locked){clearPrivate();login()}setStatus(err.message||'Assignment not saved.')}finally{busy=false;submit.disabled=false}};attachEditor(f,host,trigger)}
function profileEditor(a,host,trigger){
 const f=E('form');f.id='dhAccountEditor';f.className='dhPanel';f.append(E('strong','Edit contact · '+accountName(a.agent_name)),E('small','Changes update the shared profile. Production metrics and historical notes stay unchanged.'));
 const fields=contactFields.map(([key,label])=>[key,field(f,label,a[key]||'')]);
 const save=E('button','Save contact changes');save.className='dhPrimary';save.type='submit';f.append(save,btn('Cancel',()=>closeEditor(f,true)));
 f.onsubmit=async event=>{event.preventDefault();if(busy||!sessionToken)return;const values={};for(const [key,input] of fields){const value=input.value.trim();if(value!==String(a[key]||'').trim())values[key]=value||null}if(!Object.keys(values).length){setStatus('No contact changes to save.');return}busy=true;save.disabled=true;try{await request('profile',{session:sessionToken,agent_name:a.agent_name,revision:a.profile_revision||'',values});await reload();if(sessionToken&&shared)setStatus('Shared contact details saved and refreshed.')}catch(err){if(err.locked){clearPrivate();login()}setStatus(err.message||'Contact changes not saved.')}finally{busy=false;save.disabled=false}};attachEditor(f,host,trigger);
}
function sharedAccounts(host){const p=E('section');p.className='dhSubsection';if(!shared||!Array.isArray(shared.accounts)){p.append(note('Shared partner data unavailable. Refresh Director Hub before assigning partners.'));host.append(p);return}const all=shared.accounts,current=all.filter(a=>a.current_source),gaps=current.filter(missingOwner),contactGaps=current.filter(a=>missingContact(a).length),mine=all.filter(a=>a.rm==='Nyny'),counts=shared.portfolio||{};p.append(E('p',(counts.raw_graded??'—')+' Power BI graded records · '+(counts.excluded_graded??'—')+' inactive, archived or removed records excluded from managed worklists.'));const form=E('div');form.className='dhFilterBar';const filter=field(form,'Show',accountScope,'text',accountScopes),search=field(form,'Find agent',accountSearch);p.append(form);const results=E('div');p.append(results);let shown=[];const paint=()=>{const base=filter.value==='My partners'?mine:filter.value==='My A-level relationships'?mine.filter(a=>a.current_source&&a.level==='A'):filter.value==='A-level reconnect review'?reconnectCandidates(all):filter.value==='My B-level growth'?currentGrowth(all):filter.value==='Proactive relationship review'?proactiveAccounts(all):filter.value==='Missing assignment'?gaps:filter.value==='Missing contact details'?contactGaps:current;shown=base.filter(a=>accountName(a.agent_name).toLowerCase().includes(search.value.trim().toLowerCase())||String(a.agent_name).toLowerCase().includes(search.value.trim().toLowerCase())).sort((a,b)=>['My B-level growth','A-level reconnect review','Proactive relationship review'].includes(filter.value)?0:accountName(a.agent_name).localeCompare(accountName(b.agent_name)));results.replaceChildren(E('p',shown.length+' partners'));if(filter.value==='A-level reconnect review')results.append(E('small','Current A-level Director partners with a recorded last referral at least 90 days ago. Review context before concluding the relationship is at risk.'));if(filter.value==='My B-level growth')results.append(E('small','Current B-level partners assigned to you, ordered by past-year leads and closings. Review opportunities individually; no tier or assignment is changed.'));if(!shown.length)results.append(E('p','No partners match this view.'));for(const a of shown){const r=E('div');r.className='dhRow';const c=E('div');c.append(E('strong',accountName(a.agent_name)),E('small',[a.level||'Ungraded','RM: '+(a.rm||'Unassigned'),'LP: '+(a.lp||'Unassigned'),a.current_source?'Current Power BI':'Existing relationship'].join(' · ')),E('small',(a.total_leads_past_year??'Unknown')+' leads · '+(a.closes_past_year??'Unknown')+' closings in past year'));const missing=missingContact(a);if(missing.length)c.append(E('small','Missing: '+missing.join(', ')));if(filter.value==='Proactive relationship review'){const next=relationshipPriority(a);c.append(E('small',next.reason+' · '+next.action))}if(a.latest_lead_date)c.append(E('small','Last recorded referral: '+String(a.latest_lead_date).slice(0,10)));appendPartnerIntelligence(c,a);c.append(outreachLinks(a));if(missingOwner(a)&&priorLp(a))c.append(E('small','Past LP activity — review, not an assignment: '+priorLp(a)));const actions=E('div');actions.className='dhBar';const profile=btn('View profile',()=>relationshipProfile(a,r));const assign=btn('Edit assignment',()=>assignmentEditor(a,r,assign)),contact=btn('Edit contact',()=>profileEditor(a,r,contact)),plan=btn('Plan follow-up',()=>planAccount(a,r,plan));for(const b of [assign,contact,plan])b.setAttribute('aria-expanded','false');actions.append(profile,assign,contact,plan);r.append(c,actions);results.append(r)}};filter.onchange=()=>{accountScope=filter.value;paint()};search.oninput=()=>{accountSearch=search.value;paint()};p.append(btn('Export displayed partners',()=>exportRows('director-partners.csv',['Agent','Level','RM','LP','Leads','Closings','Missing contact details','Past LP activity'],shown.map(a=>[accountName(a.agent_name),a.level,a.rm,a.lp,a.total_leads_past_year,a.closes_past_year,missingContact(a).join('; '),priorLp(a)]))));paint();host.append(p)}
function sharedTeam(host){const p=E('section');p.className='dhSubsection';if(!shared){p.append(note('Shared team records unavailable. Refresh Director Hub.'));host.append(p);return}p.append(btn('Amanda · Daily results',amandaDailyReview));const overdue=shared.amanda_overdue||[],handoffs=shared.handoffs||[],review=shared.amanda_ownership_review||[];const amandaHeading=E('h3','Amanda: '+overdue.length+' saved overdue commitments');amandaHeading.id='dhTeamOverdue';p.append(amandaHeading);for(const x of overdue){const r=E('div');r.className='dhRow';r.append(E('strong',accountName(x.agent_name)),E('small',[x.work_date,x.activity_type,x.carry_forward_next_action||x.reason].filter(Boolean).join(' · ')));p.append(r)}if(overdue.length)p.append(btn('Export overdue commitments',()=>exportRows('amanda-overdue.csv',['Agent','Due','Activity','Next action'],overdue.map(x=>[accountName(x.agent_name),x.work_date,x.activity_type,x.carry_forward_next_action||x.reason]))));const reviewHeading=E('h3','Ownership review: '+review.length+' saved commitments');reviewHeading.id='dhTeamReview';p.append(reviewHeading);for(const x of review){const r=E('div');r.className='dhRow';r.append(E('strong',accountName(x.agent_name)),E('small',[x.work_date,x.activity_type,'Current RM: '+(x.current_rm||'Unassigned'),x.carry_forward_next_action||x.reason].filter(Boolean).join(' · ')));p.append(r)}if(review.length)p.append(btn('Export ownership exceptions',()=>exportRows('ownership-exceptions.csv',['Agent','Due','Current RM','LP','Next action'],review.map(x=>[accountName(x.agent_name),x.work_date,x.current_rm,x.current_lp,x.carry_forward_next_action||x.reason]))));const handoffHeading=E('h3','LP handoffs: '+handoffs.length+' open');handoffHeading.id='dhTeamHandoffs';p.append(handoffHeading);for(const x of handoffs){const r=E('div');r.className='dhRow';r.append(E('strong',accountName(x.agent_name)+' · '+(x.lp||'Unassigned')),E('small',[x.due_date,x.note,x.receipt_confirmed_at?'Receipt confirmed':'Receipt pending',x.contact_confirmed_at?'Contact confirmed':x.contact_attempted_at?'Attempt logged':'Contact pending',x.lp_note].filter(Boolean).join(' · ')));p.append(r)}if(handoffs.length)p.append(btn('Export open handoffs',()=>exportRows('lp-handoffs.csv',['Agent','LP','Due','Receipt','Attempt','Contact','Note'],handoffs.map(x=>[accountName(x.agent_name),x.lp,x.due_date,x.receipt_confirmed_at,x.contact_attempted_at,x.contact_confirmed_at,x.lp_note||x.note]))));host.append(p)}

const isClosed=x=>['Complete','Lost'].includes(x.status);
const openItems=()=>items.filter(x=>!isClosed(x));
const byDue=(a,b)=>(a.due_date||'9999-12-31').localeCompare(b.due_date||'9999-12-31')||String(a.title).localeCompare(String(b.title));
function buyerHistory(host){const campaigns=items.filter(x=>x.kind==='campaign').sort((a,b)=>String(b.details?.sentDate||b.created_at||'').localeCompare(String(a.details?.sentDate||a.created_at||'')));const history=E('details');history.className='dhSectionDetails';history.append(E('summary','Confirmed outreach history · '+campaigns.length));if(!campaigns.length)history.append(E('small','No actual sends recorded in Director Hub.'));for(const x of campaigns){const r=E('div');r.className='dhRow';r.append(E('strong',x.title),E('small',x.details?.sentDate||x.created_at));history.append(r)}host.append(history)}
function list(kind){const s=panel(tabs.find(t=>t[0]===kind)?.[1]||kind);s.append(btn(({account:'Add relationship action',buyer:'Add verified buyer',team:'Add team commitment',feedback:'Log feedback',growth:'Add growth opportunity'})[kind]||'Add work item',()=>kind==='feedback'?logInteraction(null):editor(kind),true));if(kind==='account')sharedAccounts(s);if(kind==='team'){sharedTeam(s);}if(kind==='buyer'){s.append(note('The current shared Velocify status feed does not explicitly identify pre-approvals. Only enter a buyer after verifying their pre-approved status from the authoritative source. No automatic email or LP assignment is sent.'));s.append(btn('Prepare biweekly Realtor drafts',()=>drafts(s)))}const data=items.filter(x=>x.kind===kind),work=E(kind==='account'||kind==='team'?'details':'section');work.className='dhSubsection';if(kind==='account'||kind==='team'){work.open=data.some(x=>!isClosed(x));work.append(E('summary','Saved Director commitments · '+data.filter(x=>!isClosed(x)).length+' open'))}else work.append(E('h3','Saved work items'));const controls=E('div');controls.className='dhFilterBar';const filter=field(controls,'Status','Open','text',['Open','Due / overdue','All','Complete / lost']);const results=E('div');work.append(controls,results);const paint=()=>{const selected=data.filter(x=>filter.value==='All'||(filter.value==='Complete / lost'?isClosed(x):!isClosed(x)&&(filter.value!=='Due / overdue'||x.due_date&&x.due_date<=today()))).sort(byDue);results.replaceChildren();if(!selected.length)results.append(E('p','No saved work items match this view.'));selected.forEach(x=>row(x,results))};filter.onchange=paint;paint();s.append(work);if(kind==='buyer')buyerHistory(s);if(kind==='feedback'){const recognition=E('details');recognition.className='dhSubsection';const good=items.filter(x=>isInteraction(x)&&x.details.sentiment==='Positive').sort((a,b)=>interactionDate(b).localeCompare(interactionDate(a)));recognition.append(E('summary','Positive feedback & recognition · '+good.length));good.slice(0,30).forEach(x=>row(x,recognition));s.append(recognition)}body.append(s)}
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
function backToRM(){scoreDetailKey=null;accountSearch='';root.hidden=true;items=[];shared=null;bar.replaceChildren();body.replaceChildren();setStatus('');epoch++}
function openScoreSource(key){backToRM();if(typeof window.switchTab==='function')window.switchTab('scorecard');if(key&&typeof window.rmV429OpenScoreDetail==='function')window.rmV429OpenScoreDetail(key)}
function scoreDrilldown(key){scoreDetailKey=scoreDetailKey===key?null:key;paintScore();body.querySelector('#dhScoreDetail')?.scrollIntoView({block:'nearest',inline:'nearest'})}
function appendScoreDetail(p){
 if(!scoreDetailKey)return;
 const k=scoreDetailKey,d=window.rmV429ScoreData,detail=E('section');detail.id='dhScoreDetail';detail.setAttribute('role','region');detail.setAttribute('aria-label','Scorecard supporting records');
 const heading=E('div');heading.className='dhSectionHead';heading.append(E('h3',({leads:'Referred lead records',active:'Active Power BI agents',tier:'Tier growth relationships'})[k]||'Scorecard supporting records'),btn('Close details',()=>{scoreDetailKey=null;paintScore()}));detail.append(heading);
 if(!scoreSnapshot(d)){quiet(detail,'Source reconciliation is pending. Supporting records cannot yet be confirmed.');detail.append(btn('Refresh scorecard',()=>refreshScore()),btn('Open original scorecard',()=>openScoreSource()));p.append(detail);return}
 let rows=k==='leads'?d.monthLeads:k==='active'?d.activePartners:d.active;
 if(!Array.isArray(rows)){quiet(detail,'The current source did not return supporting records. Open the original scorecard or refresh.');detail.append(btn('Open original scorecard',()=>openScoreSource(k)));p.append(detail);return}
 if(k==='tier')rows=rows.filter(x=>['A','B'].includes(String(x.powerbi_level||x.tier||'').toUpperCase())||String(x.tier||'').toLowerCase()==='channel');
 detail.append(E('small',rows.length+' supporting records returned by the existing scorecard source. '+(k==='leads'?'Referral verification pending.':'Power BI roster records.')));
 const sorted=rows.slice().sort((a,b)=>k==='leads'?String(b.date_added||'').localeCompare(String(a.date_added||'')):accountName(a.agent_name).localeCompare(accountName(b.agent_name)));
 const list=E('div');const add=(x,host)=>{const row=E('div');row.className='dhRow';const info=E('div');info.append(E('strong',accountName(k==='leads'?x.referral_partner_name:x.agent_name)||'Unassigned'),E('small',k==='leads'?String(x.date_added||'').slice(0,10):[x.powerbi_level||x.tier||'Ungraded',Number.isFinite(x.closes_past_year)?x.closes_past_year+' prior-year closings':'',x.rm?'RM: '+x.rm:'',x.lp?'LP: '+x.lp:''].filter(Boolean).join(' · ')));row.append(info);host.append(row)};
 sorted.slice(0,15).forEach(x=>add(x,list));detail.append(list);if(sorted.length>15){const rest=E('details');rest.append(E('summary','Show '+(sorted.length-15)+' more records'));sorted.slice(15).forEach(x=>add(x,rest));detail.append(rest)}if(!sorted.length)quiet(detail,'No supporting records returned for this metric.');p.append(detail)
}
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
  const val=btn('Pending',()=>scoreDrilldown('tier'));val.className='dhScoreValue dhScoreTotal';total.append(E('small','Weighted score · 80% goal'),val,E('small',scoreRefreshing?'Refreshing source…':'Source reconciliation required'));
  metrics.append(scoreMetric('Monthly referrals','100 minimum','Count not verified',()=>scoreDrilldown('leads')),scoreMetric('Referral projection','Pending','Full ratio target awaits roster',()=>scoreDrilldown('leads')),scoreMetric('Active roster','200 target','Count not verified',()=>scoreDrilldown('active')));
  if(audit&&Number.isFinite(audit.reported)&&Number.isFinite(audit.matched))total.append(E('small','Power BI '+audit.reported+' · linked '+audit.matched));
 }else{
  const val=btn(score.weighted.toFixed(1)+' / 100',()=>scoreDrilldown('tier'));val.className='dhScoreValue dhScoreTotal';total.append(E('small','Weighted score · 80% goal'),val,scoreTrack(score.weighted,100,score.gap===0),E('small',score.gap>0?score.gap.toFixed(1)+' estimated points to goal':'Estimated target reached'));
  metrics.append(scoreMetric('Referred leads MTD',score.monthly+' / '+LEAD_MIN,score.leadGap+' to monthly minimum',()=>scoreDrilldown('leads')),scoreMetric('Month-end projection',score.projected+' / '+score.ratioGoal,score.ratioGap+' to full '+score.ratioTarget.toFixed(2)+' ratio target',()=>scoreDrilldown('leads')),scoreMetric('Active Power BI agents',score.active+' / '+ACTIVE_GOAL,score.activeGap+' to active roster target',()=>scoreDrilldown('active')));
 }
 summary.append(total,metrics);p.append(summary);
 if(score)p.append(E('small','Portfolio estimate · referral verification pending · Source: '+(score.sourceStamp||'latest synced portfolio')+(scoreRefreshing?' · Refreshing…':'')));
 else p.append(E('small','No unverified score or production counts are substituted.'));
 const detail=E('details');detail.open=wasOpen;detail.append(E('summary','Scorecard breakdown & responsibilities'));
 if(score){
  const grid=E('div');grid.className='dhOverview';for(const part of score.parts){const c=scoreMetric(part.label,part.points.toFixed(1)+' / '+part.max,'View supporting records ↗',()=>scoreDrilldown(part.key));c.append(scoreTrack(part.points,part.max));grid.append(c)}detail.append(grid,E('small',['Channel','A','B'].map(k=>k+' '+score.counts[k]+' / '+score.target[k]+' · '+Math.max(0,score.target[k]-score.counts[k])+' to go').join('  |  ')));
  const ranked=score.parts.slice().sort((a,b)=>(b.max-b.points)-(a.max-a.points));detail.append(E('p',ranked[0].points<ranked[0].max?'Highest weighted opportunity: '+ranked[0].label+' · '+(ranked[0].max-ranked[0].points).toFixed(1)+' points available.':'All weighted components at their current maximum.'));
 }else detail.append(E('small','50% tier growth · 30% referral ratio · 20% active agents.'));
 detail.append(E('p','Director: protect Channel/A, grow B partners and generate referrals. Amanda: C-to-B, prospecting, referrals and active relationships. Activity supports outcomes but does not directly earn scorecard points.'));
 const plan=window.CoreOperatingPlan?.PLAN;
 if(plan){
  detail.append(E('h3','2027 CORE operating plan'),E('p','Team: '+plan.funded+' fundings ('+plan.stretch+' stretch) · '+plan.starts.toLocaleString('en-US')+' all-source 1003 starts · '+plan.relationshipLeads.toLocaleString('en-US')+' unique relationship leads.'),E('small','Q1: '+plan.q1.funded+' fundings · '+plan.q1.starts+' starts · '+plan.q1.relationshipLeads+' relationship leads. A '+plan.q1.A+' (includes '+plan.q1.Channel+' Channel) · B '+plan.q1.B+'. Year end: '+plan.yearEnd.active+' operational 90-day active Realtors, A '+plan.yearEnd.A+' (includes '+plan.yearEnd.Channel+' Channel), B '+plan.yearEnd.B+'.'));
  const link=E('a','Open 2027 operating plan and huddle ↗');link.href='https://pwang318.github.io/DirectorRM/#growth';link.target='_blank';link.rel='noopener noreferrer';const row=E('p');row.append(link);detail.append(row);
 }
 p.append(detail);appendScoreDetail(p)
}
window.addEventListener('rm-scorecard-updated',paintScore);
function go(target,scope){if(scope){accountScope=scope;accountSearch=''}if(target!==view)scoreDetailKey=null;view=target;render();root.scrollTop=0}
function goTeam(id){go('team');body.querySelector('#'+id)?.scrollIntoView({block:'start'})}
function newWork(kind){go(kind);if(kind==='feedback')logInteraction(null);else editor(kind)}
function planAccount(a,host=null,trigger=null){const growth=a.rm==='Nyny'&&a.level==='B'&&a.current_source;const kind=growth?'growth':'account';const existing=openItems().filter(x=>x.kind===kind&&!isInteraction(x)&&sameAccount(a,x)).sort(byDue)[0];if(!host)go(kind);if(existing){editor(kind,existing,{},host,trigger);return}editor(kind,null,{title:(growth?'B-to-A growth plan · ':'Relationship follow-up · ')+accountName(a.agent_name),agent_name:a.agent_name,lp_name:a.lp&&a.lp!=='Unassigned'?a.lp:'',due_date:today()},host,trigger)}
function outreachLinks(a){const links=E('div');links.className='dhLinkRow';const phone=String(a.phone||'').replace(/[^+0-9]/g,''),email=String(a.email||'').trim();for(const [label,href] of [['Call',phone.length>=7?'tel:'+phone:''],['Text',phone.length>=7?'sms:'+phone:''],['Email',/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)?'mailto:'+encodeURIComponent(email):'']]){if(href){const link=E('a',label);link.href=href;links.append(link)}}return links}
function metric(label,value,description,action,urgent=false){const b=btn('',action);b.className='dhMetric'+(urgent&&Number(value)>0?' dhUrgent':'');const n=E('span',String(value));n.className='dhCount';const l=E('span',label);l.className='dhMetricLabel';b.append(n,l,E('small',description));return b}
function sectionHead(host,title,description){const h=E('div');h.className='dhSectionHead';h.append(E('h2',title));if(description)h.append(E('small',description));host.append(h)}
function quiet(host,message){const box=E('div',message);box.className='dhQuiet';host.append(box)}
function taskCard(record,host){const r=E('div');r.className='dhTask';const info=E('div');const late=record.due_date&&record.due_date<today(),due=record.due_date===today();const mark=E('span',late?'Overdue':due?'Due today':record.due_date?'Upcoming':'No date');mark.className='dhPill'+(late?' dhLate':due?' dhToday':'');info.append(mark,E('strong',record.title),E('small',[tabs.find(x=>x[0]===record.kind)?.[1],record.agent_name?accountName(record.agent_name):null,record.lp_name,record.due_date,record.status].filter(Boolean).join(' · ')),E('p',isInteraction(record)?record.details.action||record.details.feedback||record.notes:record.notes));const open=btn('Open',()=>isInteraction(record)?logInteraction(null,r,record):editor(record.kind,record,{},r,open));open.setAttribute('aria-expanded','false');r.append(info,open);host.append(r)}
function compactRow(label,value,description,action,urgent=false){
 const b=btn('',action);b.className='dhCompactRow';const l=E('span');l.append(E('strong',label));if(description)l.append(E('small',description));const n=E('span',String(value)+'  ›');n.className='dhNumber'+(urgent&&Number(value)>0?' dhUrgent':'');b.append(l,n);return b
}
function quickAdd(){const menu=E('details');menu.className='dhMenu';menu.append(E('summary','+ New action'));const list=E('div');list.className='dhMenuItems';list.append(btn('Log interaction',()=>logInteraction(null)));for(const [kind,label] of [['account','Relationship follow-up'],['buyer','Buyer follow-up'],['team','Team commitment'],['growth','Growth opportunity']])list.append(btn(label,()=>newWork(kind)));menu.append(list);return menu}
function sameAccount(a,x){const left=normalizedName(a.agent_name),right=normalizedName(x.agent_name);if(left===right)return true;if(!right||!aliases(a).includes(right))return false;const roster=shared?.accounts||[];return roster.filter(y=>aliases(y).includes(right)).length===1}
function relationshipReview(host,title,data,scope,kind,describe){
 const block=E('div');block.className='dhRelationshipReview';block.append(compactRow(title,data.length,kind==='account'?'90+ days since recorded referral':'Ranked by past-year leads, then closings',()=>go('account',scope),kind==='account'));
 const candidates=data.filter(a=>!openItems().some(x=>x.kind===kind&&sameAccount(a,x))).sort((a,b)=>lastInteraction(a).localeCompare(lastInteraction(b))).slice(0,2);
 for(const a of candidates){const r=E('div');r.className='dhTask';const info=E('div');info.append(E('strong',accountName(a.agent_name)),E('small',describe(a)));const plan=btn(kind==='account'?'Plan reconnect':'Plan follow-up',()=>planAccount(a,r,plan));plan.setAttribute('aria-expanded','false');r.append(info,plan);block.append(r)}
 if(data.length&&!candidates.length)block.append(E('small','Open plans already exist for these relationships.'));
 host.append(block)
}
// Relationship workspace uses existing authorized Director records, not a separate database.
const meetingTypes=['Relationship check-in','Business planning','Break bread','Team meeting','New Realtor','Strategic partner','Phone call','Text','Email','Email response','Informal conversation','Portfolio review (no new contact)'];
const sentiments=['Not assessed','Positive','Neutral','Concern','At risk'];
const feedbackCategories=['General','Communication','LO / LP service','Rates or products','Competitor lender','Pre-approved buyer outreach','Co-marketing','Referral opportunity','Product education','Business planning','Client event','Personal preference'];
const teamOwners=['Nyny','Amanda','Mack','Daniel','Gavin','Jordan','Osgood','Karen','Said'];
const isInteraction=x=>x?.details?.recordType==='interaction';
const interactionDate=x=>String(x?.details?.interactionDate||'').slice(0,10);
const normalizedName=s=>String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const aliases=a=>{const name=String(a.agent_name||'');const comma=name.split(','),words=normalizedName(name).split(' ');return [...new Set([normalizedName(name),normalizedName(comma.length===2?comma[1]+' '+comma[0]:accountName(name)),normalizedName(a.display_name),words.length===2?words.slice().reverse().join(' '):''])].filter(x=>x.length>2)};
const nameMatches=(text,accounts)=>{const words=' '+normalizedName(text)+' ';return accounts.filter(a=>aliases(a).some(n=>words.includes(' '+n+' ')))};
const dateValid=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&!Number.isNaN(Date.parse(d))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
function parseNote(text,accounts,now=today()){
 const matches=nameMatches(text,accounts),dates=[...String(text).matchAll(/\b(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\b/g)];let date='';
 if(dates.length===1){const raw=dates[0][0];if(raw.includes('/')){const [m,d,y]=raw.split('/');date=(y?(y.length===2?'20'+y:y):now.slice(0,4))+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0')}else date=raw;if(!dateValid(date)||date>now)date=''}
 const lower=text.toLowerCase(),negative=/\b(unhappy|frustrated|concern(?:ed|s)?|complain(?:ed|t)?|upset|slow communication|poor service|not happy|not satisfied)\b/.test(lower)&&!/\bno (?:immediate )?(?:needs|concerns)\b/.test(lower),positive=/\b(appreciat\w*|happy|satisfied|great feedback|love[ds]?)\b/.test(lower)&&!negative;
 const signals=[['Pre-approved buyer outreach',/pre[- ]?approv|buyer emails/i],['Co-marketing',/co[- ]?marketing|realtor\.com/i],['Competitor lender',/another lender|different lender|competitor|referr(?:ed|ing) elsewhere/i],['Product education',/training|education|portfolio loan/i],['Referral opportunity',/referral opportunity|upcoming buyers|buyer introduction/i],['Communication',/communication|response time|follow.?up/i],['Client event',/client event|past.client event/i],['Business planning',/business plan/i],['Rates or products',/\brates?\b|loan products?/i],['LO / LP service',/\b(?:LP|LO)\b|service issue/i]];
 const categories=signals.filter(([,rx])=>rx.test(text)).map(([s])=>s);const sentences=String(text).split(/(?<=[.!?])\s+/);const business=sentences.filter(t=>signals.some(([label,rx])=>['Co-marketing','Competitor lender','Product education','Referral opportunity','Business planning','Client event'].includes(label)&&rx.test(t))).join(' ');const commitments=sentences.filter(t=>/\b(?:I|we) (?:will|promised to|agreed to)\b/i.test(t)&&!/\b(?:will not|no need)\b/i.test(t)).join(' ');
 const draftSummary=sentences.filter((t,i)=>i!==0||!/^\s*(?:Talked to|Met with|Called|Texted|Spoke with)\b[^.!?]*(?:\d{1,2}\/\d{1,2}|\d{4}-\d{2}-\d{2})[.!?]$/i.test(t.trim())).join(' ').trim()||text;
 const type=/business planning/i.test(text)?'Business planning':/\b(lunch|break bread|coffee|dinner)\b/i.test(text)?'Break bread':/\b(team meeting)\b/i.test(text)?'Team meeting':/\b(email response|replied|responded to (?:the |my |our )?email)\b/i.test(text)?'Email response':/\b(emailed|email sent|sent (?:an? |the )?email)\b/i.test(text)?'Email':/\b(texted|text message)\b/i.test(text)?'Text':/\b(called|phone call)\b/i.test(text)?'Phone call':'Relationship check-in';
 return {agent:matches.length===1?matches[0].agent_name:'',matchCount:matches.length,date,dateInferred:dates.length===1&&/^[0-9]{1,2}\/[0-9]{1,2}$/.test(dates[0][0]),type,sentiment:negative?'Concern':positive?'Positive':'Not assessed',category:categories[0]||'General',topics:business||categories.join(' · '),original:text,feedback:text,summary:draftSummary,action:commitments,recommendation:negative?'Review feedback and agree a specific corrective action.':categories.includes('Referral opportunity')?'Discuss the potential introduction; verify whether a referral exists.':categories.includes('Co-marketing')?'Ask about current co-marketing arrangements at a future appropriate check-in.':positive?'Maintain the relationship and reinforce what is working.':'Review context at the next meaningful check-in.'};
}
const interactionKey=(agent,date,original)=>[normalizedName(agent),date,String(original).trim().replace(/\s+/g,' ').toLowerCase()].join('|');
const allAccountItems=a=>items.filter(x=>sameAccount(a,x));
const recentInteractions=a=>allAccountItems(a).filter(isInteraction).sort((x,y)=>interactionDate(y).localeCompare(interactionDate(x))||String(y.created_at||'').localeCompare(String(x.created_at||'')));
const isPortfolioReview=x=>x?.details?.meetingType==='Portfolio review (no new contact)';
function lastInteraction(a){const record=recentInteractions(a).find(x=>!isPortfolioReview(x));return record?interactionDate(record):''}
// Recommendations are not commitments. Stagger by stable identity to avoid a single mass outreach day.
function suggestedReviewDate(a,base,sentiment='Not assessed'){
 if(!a||!dateValid(base))return '';
 const rawTier=String(a.level||'').toUpperCase(),tier=rawTier==='CHANNEL'?'CHANNEL':a.current_source&&Number(a.closes_past_year)>=10?'CHANNEL':/builder/i.test(String(a.relationship_type||''))?'BUILDER':rawTier,days=['CONCERN','AT RISK'].includes(String(sentiment).toUpperCase())?0:({CHANNEL:14,A:21,B:28,BUILDER:21,C:42}[tier]??42);
 const identity=normalizedName(a.agent_name);const stagger=days===0?0:[...identity].reduce((sum,c)=>(sum+c.charCodeAt(0))%5,0);
 const d=new Date(base+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+days+stagger);
 while([0,6].includes(d.getUTCDay())||['12-25','01-01'].includes(d.toISOString().slice(5,10)))d.setUTCDate(d.getUTCDate()+1);
 return d.toISOString().slice(0,10);
}
function nextRelationshipReview(a){
 const latest=recentInteractions(a)[0],sharedContact=String(a.last_meaningful_contact_date||'').slice(0,10),reviewBase=latest?interactionDate(latest):'';
 const base=[reviewBase,sharedContact].filter(dateValid).sort().at(-1);
 const category=latest?.details?.category||'',strategy=String(latest?.details?.recommendation||'').trim();
 const fallback=a.level==='B'?'Discuss current buyer pipeline, business goals and one specific growth opportunity.':'Check relationship satisfaction, current buyers and ways the team can support the partnership.';
 const action=(base===reviewBase&&strategy)||fallback;
 if(!base)return {date:today(),reason:'No dated contact or portfolio review recorded',action};
 if(latest&&base===reviewBase&&dateValid(latest.details?.nextReviewDate))return {date:latest.details.nextReviewDate,reason:category?'Reviewed plan · '+category:'Reviewed suggested date',action};
 return {date:suggestedReviewDate(a,base,latest?.details?.sentiment),reason:'Automatic relationship cadence'+(category?' · '+category:''),action};
}
function relationshipPriority(a,date=today()){
 const history=recentInteractions(a);
 const concern=allAccountItems(a).some(x=>x.kind==='feedback'&&!isClosed(x))||(!isClosed(history[0]||{})&&['Concern','At risk'].includes(history[0]?.details?.sentiment));
 if(concern)return {reason:'Recorded concern needs review',action:'Review the feedback and agree a corrective step.',priority:0};
 if(a.competitor_risk_flag||a.referral_leakage_notes)return {reason:'Recorded competitor or referral concern',action:'Review documented context and ask about partnership needs.',priority:1};
 if(a.current_source&&['A','Channel'].includes(a.level)&&a.crm_comparison_current===true&&Number(a.crm_prior_90)>=3&&Number(a.crm_recent_90)<Number(a.crm_prior_90)*.5)return {reason:'Declining related CRM referral activity',action:'Review the last two 90-day CRM periods; validate the reason before drawing conclusions.',priority:1};
 if(a.current_source&&['A','Channel'].includes(a.level)&&daysSinceLead(a,date)>=90)return {reason:'90+ days since recorded referral',action:'Check business activity, needs and opportunities; do not assume lost business.',priority:1};
 const review=nextRelationshipReview(a);
 if(review.date<=date)return {reason:'Suggested relationship review · '+review.date,action:review.action,priority:a.level==='B'?3:2};
 return {reason:'Recently engaged',action:'Maintain the relationship; no urgent action inferred.',priority:4}
}
function proactiveAccounts(all,date=today()){return all.filter(a=>a.rm==='Nyny'&&relationshipPriority(a,date).priority<4).sort((a,b)=>relationshipPriority(a,date).priority-relationshipPriority(b,date).priority||lastInteraction(a).localeCompare(lastInteraction(b))||accountName(a.agent_name).localeCompare(accountName(b.agent_name)))}
// Director-owned outreach only. Existing dated work takes precedence; a scheduled
// partner meeting or open relationship commitment should not become duplicate work.
function readyRelationshipOutreach(all,date=today()){
 return proactiveAccounts(all,date).filter(a=>!allAccountItems(a).some(x=>!isClosed(x)&&['account','feedback','growth'].includes(x.kind))&&!(dateValid(a.next_meeting_date)&&a.next_meeting_date>=date));
}
function reviewQuestion(a,priority,review){
 const history=recentInteractions(a),latest=history[0],sharedDate=String(a.last_meaningful_contact_date||'').slice(0,10);
 const strategy=String(latest?.details?.recommendation||'');
 const exact=strategy.match(/(?:^|\n)\s*Conversation focus:\s*([^\n]+)/i)?.[1];
 if(priority.priority===0)return 'How has our team handled your concern so far? What still needs to be addressed?';
 if(priority.priority===1)return 'How has business been lately? What is working well with our team, and where could we support you better?';
 if(exact&&(!dateValid(sharedDate)||sharedDate<=interactionDate(latest)))return exact;
 if(a.level==='B')return 'What are your goals and current buyer opportunities? Where can our team help you grow?';
 return 'How are things going, and is there anything we can do to support your business or your buyers?';
}
function directorPrepModel(a){
 const priority=relationshipPriority(a),review=nextRelationshipReview(a),latest=recentInteractions(a)[0];
 const commitments=allAccountItems(a).filter(x=>!isClosed(x)&&x.kind!=='campaign').sort(byDue);
 return {priority,review,latest,commitments,question:reviewQuestion(a,priority,review)};
}
const shortPrep=(value,max=300)=>{const text=String(value||'').trim().replace(/\s+/g,' ');return text.length>max?text.slice(0,max-1).trimEnd()+'…':text};
const prepDate=value=>value?(window.SharedRelationshipHistory?.humanDate(value)||String(value).slice(0,10)):'Not recorded';
function appendDirectorPrep(host,agent,opts={}){
 const prep=E('section');prep.className='dhPrep dhQuiet';prep.hidden=true;host.append(prep);let generation=0;
 const display=()=>{
  const seq=++generation,a=(shared?.accounts||[]).find(x=>x.agent_name===agent.value);prep.replaceChildren();prep.hidden=!a;if(!a)return;
  const {priority,review,latest,commitments,question}=directorPrepModel(a);
  prep.append(E('h3','Conversation prep'),E('small',[accountName(a.agent_name),a.level||'Ungraded','LP: '+(a.lp||'Unassigned')].join(' · ')));
  if(a.current_source)prep.append(E('small','Power BI · past 12 months: '+(a.total_leads_past_year??'Unknown')+' leads · '+(a.closes_past_year??'Unknown')+' closings'));
  prep.append(E('strong',priority.reason),E('p',shortPrep(priority.priority<2?priority.action:review.action,400)),E('small','Suggested review: '+prepDate(review.date)+' · recommendation, not a commitment'));
  if(latest)prep.append(E('small','Your latest '+(isPortfolioReview(latest)?'portfolio review':'interaction')+' · '+prepDate(interactionDate(latest))),E('p',shortPrep(latest.details.feedback||latest.notes)));
  const q=E('div');q.className='dhPrepQuestion';q.append(E('small','Conversation starter'),E('strong',question));prep.append(q);
  if(commitments.length){const details=E('details');details.open=true;details.append(E('summary','Existing actions & buyer follow-ups · '+commitments.length));commitments.forEach(x=>details.append(E('p',shortPrep(x.details?.action||x.title)+' · '+(x.lp_name||'Owner not recorded')+' · '+prepDate(x.due_date))));prep.append(details)}
  if(a.birthday||a.personal_notes||a.co_marketing||a.next_meeting_date){const details=E('details');details.append(E('summary','Relationship context'),E('p',[a.birthday?'Birthday: '+a.birthday:null,a.personal_notes,a.co_marketing?'Recorded co-marketing arrangement':null,a.next_meeting_date?'Scheduled meeting: '+prepDate(a.next_meeting_date):null].filter(Boolean).join(' · ')));prep.append(details)}
  if(window.SharedRelationshipHistory?.load){
   const team=E('div');team.append(E('small','Checking latest shared RM / LP activity…'));prep.append(team);
   window.SharedRelationshipHistory.load(a.agent_name).then(result=>{
    if(seq!==generation||!prep.isConnected||!sessionToken||root.hidden)return;
    const latestTeam=(result?.events||[]).filter(x=>['RM','LP'].includes(x.role)&&String(x.summary||'').trim()).sort((x,y)=>String(y.date||'').localeCompare(String(x.date||'')))[0];
    team.replaceChildren();
    if(!latestTeam){team.append(E('small','No shared RM / LP note returned.'));return}
    team.append(E('small','Latest shared '+latestTeam.role+' activity · '+prepDate(latestTeam.date)),E('p',shortPrep(latestTeam.summary)));
    if(latestTeam.date>interactionDate(latest||{})){
     team.append(E('small','Newer team activity: confirm the latest outcome before using the earlier strategy.'));
     const openAction=Boolean(String(latestTeam.action||'').trim())&&!/complete|resolved|closed/i.test(latestTeam.status||'');
     if(priority.priority>=2){q.replaceChildren(E('small','Conversation starter · updated for newer team activity'),E('strong',openAction?'Has the team addressed the recent action, and is anything still needed from us?':'How did things go with our team since your recent conversation? What would be helpful next?'))}
    }
   }).catch(()=>{if(seq===generation&&prep.isConnected)team.replaceChildren(E('small','Shared team notes unavailable. Your existing Director notes are shown above.'))});
  }
  prep.append(outreachLinks(a),E('small','Log only the real conversation and agreed actions. No action is needed if the agent is satisfied.'));
 };
 return display;
}
function interactionForm(host,initial={},record=null){
 const f=E('form');f.className='dhNoteForm';const roster=shared?.accounts||[],names=roster.map(a=>a.agent_name);const current=record?.details||{};
 const agent=field(f,'Agent / partner',record?.agent_name||initial.agent||'','text',['',...names]);agent.required=true;const date=field(f,'Interaction date',current.interactionDate||initial.date||'','date');date.required=true;date.max=today();
 const refreshPrep=initial.prep&&!record?appendDirectorPrep(f,agent):null;
 const type=field(f,'Interaction type',current.meetingType||initial.type||'Relationship check-in','text',meetingTypes);
 const sentiment=field(f,'Feedback sentiment',current.sentiment||initial.sentiment||'Not assessed','text',sentiments);
 const category=field(f,'Feedback category',current.category||initial.category||'General','text',feedbackCategories);
 const original=field(f,'Original notes (private)',current.originalNotes||initial.original||'','textarea');original.required=true;original.maxLength=10000;if(record)original.readOnly=true;
 const visibility=field(f,'Visibility',current.visibility||(record?'private':'team'),'text',['Team Shared','Director Private']);visibility.value=(current.visibility||(record?'private':'team'))==='team'?'Team Shared':'Director Private';
 const teamFields=E('details');teamFields.className='dhSectionDetails';teamFields.open=visibility.value==='Team Shared';teamFields.append(E('summary','Review exact text shared with the team'));f.append(teamFields);
 teamFields.append(note('Only the reviewed fields below are published. Original notes remain private. Team Shared uses the existing tracker access model; never include sensitive borrower information or confidential observations.'));
 const teamSummary=field(teamFields,'Team-shared summary',current.teamSummary||(!record?initial.summary||initial.feedback||'':''),'textarea');
 const teamIntel=field(teamFields,'Team-shared business intelligence',current.teamIntelligence||(!record?initial.topics||'':''),'textarea');
 const teamStrategy=field(teamFields,'Team-shared suggested strategy',current.teamRecommendation||(!record?initial.recommendation||'':''),'textarea');
 const teamAction=field(teamFields,'Team-shared actual commitment (optional)',current.teamAction||(!record?initial.action||'':''),'textarea');
 const teamResolution=field(teamFields,'Team-shared resolution (optional)',current.teamResolution||'','textarea');
 const teamUpdated=field(teamFields,'Team-shared agent update date (optional)',current.teamAgentUpdated||'','date');teamUpdated.max=today();
 const toggleVisibility=()=>{teamFields.hidden=visibility.value!=='Team Shared';teamFields.open=visibility.value==='Team Shared'};visibility.onchange=toggleVisibility;toggleVisibility();
 const ownership=E('small');f.append(ownership);const paintOwner=()=>{const a=roster.find(x=>x.agent_name===agent.value);ownership.textContent=a?[a.level||'Ungraded','RM: '+(a.rm||'Unassigned'),'LP: '+(a.lp||'Unassigned')].join(' · '):'Choose a matching saved relationship.'};agent.onchange=paintOwner;paintOwner();
 const extra=E('details');extra.className='dhSectionDetails';extra.open=Boolean(record||initial.original);extra.append(E('summary','Feedback, business intelligence & strategy'));f.append(extra);const feedback=field(extra,'Key feedback / takeaways',current.feedback||initial.feedback||'','textarea');
 const intel=field(extra,'Business intelligence / opportunities',current.intelligence||initial.topics||'','textarea');
 const recommendation=field(extra,'Suggested strategy (review, not a commitment)',current.recommendation||initial.recommendation||'','textarea');
 const reviewDate=field(f,'Suggested next relationship review (not a promised follow-up)',current.nextReviewDate||initial.nextReviewDate||'','date');
 const reviewHint=E('small','Auto-suggested from the relationship tier and interaction date. Edit if needed; Team Shared includes the reviewed suggested date, never creates an outstanding commitment.');f.append(reviewHint);
 let manualReview=Boolean(reviewDate.value);const autoReview=()=>{if(!manualReview)reviewDate.value=suggestedReviewDate(roster.find(x=>x.agent_name===agent.value),date.value,sentiment.value)};reviewDate.onchange=()=>{manualReview=Boolean(reviewDate.value);if(!manualReview)autoReview()};agent.onchange=()=>{paintOwner();autoReview();refreshPrep?.()};refreshPrep?.();date.onchange=autoReview;sentiment.onchange=autoReview;autoReview();
 const action=field(f,'Actual next action (leave blank if none)',current.action||initial.action||'','textarea');
 const actionDetails=E('details');actionDetails.className='dhSectionDetails';actionDetails.open=Boolean(current.action||initial.action||record?.kind==='feedback');actionDetails.append(E('summary','Follow-up owner, deadline & resolution (if needed)'));f.append(actionDetails);action.oninput=()=>{if(action.value.trim())actionDetails.open=true};const owner=field(actionDetails,'Responsible person',record?.lp_name||initial.owner||'Nyny','text',teamOwners);
 const due=field(actionDetails,'Follow-up date',record?.due_date||'','date');const urgency=field(actionDetails,'Urgency',current.urgency||'Routine','text',['Routine','Priority','Urgent']);
 const state=field(actionDetails,'Follow-up status',record?.status||'Action Required','text',['Action Required','Awaiting Response','Scheduled','Complete','Paused']);
 const resolution=field(actionDetails,'Resolution / actual outcome',current.resolution||'','textarea');
 const updated=field(actionDetails,'Date agent updated (if applicable)',current.agentUpdated||'','date');updated.max=today();const share=field(actionDetails,'LP handoff (optional; shares only selected operational category)',current.shareCategory||'','text',['','Service concern — coordinate securely','Referral opportunity identified','Buyer introduction received','Agent requests LP follow-up']);const flag=shared?.director_handoffs?.find(x=>x.id===record?.id);if(flag){share.disabled=true;agent.disabled=true;actionDetails.append(E('small','LP handoff: '+(flag.resolved?'Resolved':flag.lp_note||'Awaiting LP outcome')+' · '+flag.lp))}
 const draftStatus=E('p');draftStatus.className='dhFormStatus';draftStatus.setAttribute('role','status');
 if(initial.matchCount!==undefined&&initial.matchCount!==1)f.prepend(note('Select the correct agent; no unique match was found.'));
 if(initial.dateInferred)f.prepend(note('Year inferred from the current calendar year; verify the interaction date.'));
 const get=()=>{
  const a=roster.find(x=>x.agent_name===agent.value),raw=original.value.trim(),d=date.value,act=action.value.trim(),sent=sentiment.value,issue=Boolean(act)&&['Concern','At risk'].includes(sent);
  if(raw.length>10000)throw Error('Use up to 10,000 characters per interaction. Split very long transcripts before reviewing.');
  if(!a||!raw||!dateValid(d)||d>today())throw Error('Choose a verified agent and actual interaction date, and preserve the original notes.');
  if(reviewDate.value&&(!dateValid(reviewDate.value)||reviewDate.value<d))throw Error('Review date must be on or after the interaction or portfolio review.');
  if(!act&&['Concern','At risk'].includes(sent))throw Error('For an unresolved concern, record a corrective next action and owner, or revise the sentiment if no issue was identified.');
  if(act&&state.value!=='Complete'&&!due.value)throw Error('Set a follow-up date for the actual commitment.');
  if(updated.value&&(!dateValid(updated.value)||updated.value<d||updated.value>today()))throw Error('Agent update must be on or after the interaction and no later than today.');
  if(act&&state.value==='Complete'&&flag&&!flag.resolved)throw Error('The LP handoff is still open. Verify its outcome before closing this task.');
  if(act&&state.value==='Complete'&&(!resolution.value.trim()||(issue&&!updated.value)))throw Error('Record the actual resolution and, for service concerns, when the agent was updated.');
  if(share.value&&!flag&&(state.value==='Complete'||!act||!due.value||owner.value!==a.lp||!['Gavin','Jordan','Osgood','Karen','Said'].includes(owner.value)))throw Error('LP handoff needs an actual action, deadline and the assigned LP as responsible person.');
  const isTeam=visibility.value==='Team Shared';
  if(isTeam&&!teamSummary.value.trim())throw Error('Review and enter the team-shared summary or choose Director Private.');
  if(isTeam&&teamAction.value.trim()&&!act)throw Error('A shared commitment must correspond to an actual action.');
  if(isTeam&&teamUpdated.value&&(!dateValid(teamUpdated.value)||teamUpdated.value<d||teamUpdated.value>today()))throw Error('Review the team-shared agent update date.');
  if(isTeam&&teamAction.value.trim()&&state.value!=='Complete'&&['Gavin','Jordan','Osgood','Karen','Said'].includes(owner.value)&&!share.value&&!flag){
   if(owner.value!==a.lp)throw Error('Choose the assigned LP or a different responsible person.');
   share.value=issue?'Service concern — coordinate securely':'Agent requests LP follow-up';
  }
  const key=interactionKey(a.agent_name,d,raw);
  return {kind:issue?'feedback':'account',title:(type.value+' · '+accountName(a.agent_name)).slice(0,240),agent_name:a.agent_name,lp_name:act?owner.value:null,status:act?state.value:'Complete',due_date:act?due.value||null:null,notes:raw,details:{...current,recordType:'interaction',interactionDate:d,meetingType:type.value,sentiment:sent,category:category.value,feedback:feedback.value.trim(),intelligence:intel.value.trim(),recommendation:recommendation.value.trim(),nextReviewDate:reviewDate.value||null,originalNotes:raw,action:act,urgency:urgency.value,resolution:resolution.value.trim(),agentUpdated:updated.value||null,interactionKey:key,visibility:isTeam?'team':'private',teamSummary:isTeam?teamSummary.value.trim():'',teamIntelligence:isTeam?teamIntel.value.trim():'',teamRecommendation:isTeam?[teamStrategy.value.trim().replace(/(?:\n)?Suggested relationship review: \d{4}-\d{2}-\d{2}\.?(?:\s*)$/,''),reviewDate.value?'Suggested relationship review: '+reviewDate.value+'.':''].filter(Boolean).join('\n'):'',teamAction:isTeam?teamAction.value.trim():'',teamResolution:isTeam?teamResolution.value.trim():'',teamAgentUpdated:isTeam?teamUpdated.value||null:null,shareCategory:share.value||null}};
 };
 const save=E('button',record?'Save interaction changes':'Save reviewed interaction');save.type='submit';save.className='dhPrimary';f.append(save,btn('Cancel',()=>render()),draftStatus);host.append(f);
 return {form:f,get,status:draftStatus,save,record};
}
async function saveInteractions(forms){
 if(busy||!sessionToken)return;forms=forms.filter(m=>!m.saved);if(!forms.length)return;const validated=[];const seen=new Set(items.filter(isInteraction).map(x=>x.details.interactionKey||interactionKey(x.agent_name,interactionDate(x),x.notes)));
 for(const m of forms){try{const v=m.get();const key=v.details.interactionKey;if(!m.record&&seen.has(key))throw Error('This interaction already exists or appears twice in the batch.');if(m.record&&items.some(x=>x.id!==m.record.id&&isInteraction(x)&&x.details.interactionKey===key))throw Error('This interaction already exists.');seen.add(key);validated.push([m,v]);m.status.textContent=''}catch(e){setStatus('Review highlighted entries before saving.');m.status.textContent=e.message;return}}
 busy=true;forms.forEach(m=>m.save.disabled=true);let count=0;
 try{for(const [m,v] of validated){const id=await saveItem(v,m.record?.id);items=items.filter(x=>x.id!==id).concat({...v,id});count++;m.saved=true;m.form.remove()}await reload();const missingHandoffs=validated.filter(([,v])=>v.details.shareCategory).filter(([,v])=>!items.some(x=>x.details?.interactionKey===v.details.interactionKey&&shared?.director_handoffs?.some(h=>h.id===x.id)));setStatus(count+' interaction'+(count===1?'':'s')+' saved and refreshed.'+(missingHandoffs.length?' LP handoff not verified; refresh and confirm before assuming delivery.':''))}
 catch(e){setStatus(count+' saved; remaining entries were not confirmed. Original notes remain in the review. Refresh to check uncertain saves before retrying. '+e.message);for(const [m,v] of validated.slice(count)){m.status.textContent='Not confirmed; review after refreshing.'}}
 finally{busy=false;forms.forEach(m=>m.save.disabled=false)}
}
function logInteraction(a,host=null,record=null){
 const p=panel(record?'Review saved interaction':'Log interaction');p.id='dhWorkEditor';const m=interactionForm(p,{agent:a?.agent_name||'',date:record?'':today(),prep:!record},record);m.form.onsubmit=e=>{e.preventDefault();void saveInteractions([m])};attachEditor(p,host);
}
function splitNoteEntries(raw,roster){
 const entries=[];let buffer=[];const flush=()=>{if(buffer.length){entries.push(buffer.join('\n').trim());buffer=[]}};
 for(const line of String(raw).split(/\r?\n/)){const clean=line.trim();if(!clean){flush();continue}const starts=/^\s*(?:Talked to|Met with|Called|Texted|Spoke with)\b/i.test(clean)||(/\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2})\b/.test(clean)&&nameMatches(clean,roster).length>0);if(starts&&buffer.length)flush();buffer.push(clean)}flush();return entries
}
function quickNotes(){
 const p=panel('Quick Notes');p.id='dhWorkEditor';p.append(E('p','Paste notes in your own words. Use one agent and date per line or blank-line-separated entry. Review every suggestion before saving. Team Shared is the default; verify the exact shared summary. Original notes remain private.'));
 const input=field(p,'Raw notes','','textarea');input.placeholder='Talked to [agent name] on 12/7. …';const review=E('div');const parse=btn('Review notes',()=>{if(!input.value.trim())return;const lines=splitNoteEntries(input.value,shared?.accounts||[]);review.replaceChildren();if(lines.length>25){review.append(note('Review up to 25 entries per batch.'));return}const forms=[];for(const [i,line] of lines.entries()){const detail=E('details');detail.open=true;detail.className='dhSectionDetails';detail.append(E('summary','Interaction '+(i+1)));const m=interactionForm(detail,parseNote(line,shared?.accounts||[]));m.save.hidden=true;m.form.querySelector('button[type=button]').hidden=true;m.form.onsubmit=e=>e.preventDefault();forms.push(m);review.append(detail)}review.append(btn('Save all reviewed interactions',()=>void saveInteractions(forms),true))},true);p.append(parse,btn('Close',()=>p.remove()),review);attachEditor(p)
}
function relationshipProfile(a,host){
 const displayDate=value=>value?(window.SharedRelationshipHistory?.humanDate(value)||value):'Not recorded';
 const displayNote=(value,date)=>window.SharedRelationshipHistory?.formatNoteDates(value,date)||value;
 const p=panel(accountName(a.agent_name));p.className+=' dhProfile';p.id='dhAccountEditor';const records=allAccountItems(a),history=recentInteractions(a),priority=relationshipPriority(a);
 p.append(E('small',[a.level||'Ungraded','RM: '+(a.rm||'Unassigned'),'LP: '+(a.lp||'Unassigned'),a.brokerage,a.relationship_type].filter(Boolean).join(' · ')));
 const grid=E('div');grid.className='dhOverview';for(const [label,value] of [['Prior-year referrals',a.total_leads_past_year??'Unknown'],['Prior-year closings',a.closes_past_year??'Unknown'],['Last Director interaction',displayDate(lastInteraction(a))]]){const x=E('div');x.className='dhProfileMetric';x.append(E('small',label),E('strong',value));grid.append(x)}if(a.crm_comparison_current===true)p.append(E('small','CRM keyed referral records · last 90 days: '+a.crm_recent_90+' · prior 90 days: '+a.crm_prior_90+' (not Power BI production).'));p.append(grid,E('small','Shared last meaningful contact: '+displayDate(a.last_meaningful_contact_date)),E('small','Next scheduled meeting: '+displayDate(a.next_meeting_date)),E('small','Last referral: '+displayDate(a.latest_lead_date)+' · Last closing: '+displayDate(a.latest_close_date)),outreachLinks(a));
 const summary=E('div');summary.className='dhQuiet';const review=nextRelationshipReview(a);summary.append(E('strong',priority.reason),E('p',priority.action),E('small','Suggested next review: '+displayDate(review.date)+' · '+review.reason+' · not an actual commitment.'),E('p','Why reach out / intended outcome: '+review.action));p.append(summary,btn('Log interaction',()=>logInteraction(a,host),true));
 const referrals=E('details');referrals.className='dhSectionDetails';const month=window.rmV429ScoreData?.monthLeads;const matched=Array.isArray(month)?month.filter(x=>sameAccount(a,{agent_name:x.referral_partner_name})):null;referrals.append(E('summary','Current-month referral records · '+(matched?matched.length:'Unavailable')));if(matched?.length){for(const x of matched.slice().sort((a,b)=>String(b.date_added||'').localeCompare(String(a.date_added||''))))referrals.append(E('small',displayDate(x.date_added)+(x.lp_user?' · '+x.lp_user:'')))}else referrals.append(E('small',matched?'No matching records returned by the verified scorecard source.':'Open or refresh the Power BI scorecard source.'));p.append(referrals);
 const profileFields=[['Contact',a.email,a.phone,a.address,a.birthday],['Business goals',a.partner_goals,a.next_growth_opportunity,a.growth_opportunity_deadline?'Target date: '+displayDate(a.growth_opportunity_deadline):null],['Relationship context',a.partner_pain_points,a.referral_leakage_notes,a.recovery_plan],['Co-marketing',a.co_marketing===true?'Recorded as active':null],['Personal preferences',a.personal_notes]];
 for(const [label,...values] of profileFields){const details=E('details');details.className='dhSectionDetails';details.append(E('summary',label),E('p',values.filter(Boolean).join(' · ')||'Not recorded in shared profile.'));p.append(details)}
 const pending=records.filter(x=>!isClosed(x)).sort(byDue);const tasks=E('details');tasks.open=Boolean(pending.length);tasks.className='dhSectionDetails';tasks.append(E('summary','Open commitments · '+pending.length));pending.forEach(x=>taskCard(x,tasks));p.append(tasks);
 const timeline=E('details');timeline.open=true;timeline.className='dhSectionDetails';timeline.append(E('summary','Interaction history · '+history.length));if(!history.length)timeline.append(E('small','No Director interactions recorded.'));for(const x of history){const card=E('div');card.className='dhTimeline';card.append(E('strong',displayDate(interactionDate(x))+' · '+x.details.meetingType),E('small',[x.details.visibility==='team'?'Team Shared':'Director Private',x.details.sentiment,x.details.category].filter(Boolean).join(' · ')),E('p',displayNote(x.details.feedback||x.notes,interactionDate(x))));if(x.details.intelligence)card.append(E('p','Business intelligence: '+displayNote(x.details.intelligence,interactionDate(x))));if(x.details.recommendation)card.append(E('p','Strategy: '+displayNote(x.details.recommendation,interactionDate(x))));if(x.details.nextReviewDate)card.append(E('small','Suggested next review: '+displayDate(x.details.nextReviewDate)));if(x.details.action)card.append(E('small','Action: '+x.details.action+' · '+x.status));card.append(btn('Review / edit',()=>logInteraction(a,host,x)));timeline.append(card)}p.append(timeline);
 if(window.SharedRelationshipHistory)window.SharedRelationshipHistory.mount(p,a.agent_name);
 const past=E('details');past.className='dhSectionDetails';const previous=records.filter(x=>!isInteraction(x));past.append(E('summary','Other saved work & growth plans · '+previous.length));previous.sort(byDue).forEach(x=>row(x,past));p.append(past,btn('Close profile',()=>p.remove()));attachEditor(p,host);
}
// Read-only view of existing Amanda records. Activity dates are not proof of hours worked.
function amandaDailySummary(rows,blocks){
 const records=Array.from(new Map((rows||[]).filter(x=>x&&x.id!=null).map(x=>[x.id,x])).values());
 const type=a=>String(a.act_type||'').trim(),outcome=a=>String(a.outcome||'').trim();
 const noAnswer=a=>/no answer|no response|voicemail|left vm|not reached|attempted/i.test(outcome(a));
 const outcomes=(kind)=>window.rmDailyOutcomeRows(records,kind);
 const groups=[
 ['Live relationship conversations',outcomes('live')],
 ['New Realtor meetings held',outcomes('new')],
 ['Break breads held',outcomes('bread')],
 ['Cold-call attempts',records.filter(a=>type(a)==='Cold Calls')],
 ['No answer / voicemail',records.filter(noAnswer)],
 ['Meetings held',outcomes('held')],
 ['Meetings booked',records.filter(a=>/meeting (scheduled|booked)/i.test(outcome(a)))],
 ['Transaction update activity',records.filter(a=>/^(CTC Call|Under Contract Call|Tuesday.*Update|Listing Agent Update|New Contract Call)$/i.test(type(a)))]
 ];
 const close=(blocks||[]).filter(b=>b.block_type==='Daily Closeout'&&String(b.title||'').startsWith('Execution closeout')).sort((a,b)=>String(b.updated_at||'').localeCompare(String(a.updated_at||'')))[0];
 let report=null;try{if(close)report=JSON.parse(close.notes||'{}')}catch(_){}
 const off=(blocks||[]).some(b=>/^(out of office|pto|vacation|time off)$/i.test(String(b.block_type||'').trim()));
 const minutes=report?.prospecting_minutes;return {records,groups,report,off,minutes:minutes!=null&&minutes!==''&&Number.isFinite(Number(minutes))?Number(minutes):null};
}
function amandaDailyReview(){
 const p=panel('Amanda · Daily results');p.id='dhWorkEditor';
 p.append(E('small','Read-only review of saved RM activity and closeout. No duplicate reporting or manual time entry.'),btn('Weekly business outcomes ↗',amandaWeeklyReview));
 const date=field(p,'Activity date',today(),'date');date.max=today();const results=E('div');const refresh=btn('Refresh results',()=>load());p.append(refresh,results,btn('Close',()=>p.remove()));
 let generation=0;
 async function load(){
  const seq=++generation,d=date.value;if(!dateValid(d)||d>today())return;results.replaceChildren(E('small','Checking saved activity and closeout…'));refresh.disabled=true;
  try{
   if(typeof sbFetch!=='function'||typeof rm411Amanda!=='function'||typeof window.rmDailyOutcomeRows!=='function')throw Error('RM activity source unavailable');
   const query='amanda_activities?act_date=eq.'+encodeURIComponent(d)+'&select=*&order=created_at.desc';
   const [raw,blocks]=await Promise.all([typeof rmV425FetchAll==='function'?rmV425FetchAll(query,500,5000):sbFetch(query+'&limit=5000'),sbFetch('rm_day_blocks?select=id,block_type,title,notes,updated_at&owner=eq.Amanda&work_date=eq.'+encodeURIComponent(d)+'&limit=100')]);
   if(seq!==generation||!p.isConnected||!sessionToken||root.hidden)return;
   if(!Array.isArray(raw)||!Array.isArray(blocks))throw Error('Activity or closeout source returned an invalid response');
   const m=amandaDailySummary(rm411Amanda(raw),blocks);results.replaceChildren();
   results.append(E('small','Activity date: '+prepDate(d)+' · '+m.records.length+' saved Amanda activities · '+(m.off?'Approved day off':m.report?'Closeout saved':'No closeout saved')));
   const tiles=E('div');tiles.className='dhOverview';const drill=E('div');
   const show=(label,records)=>{drill.replaceChildren(E('h3',label+' · '+records.length));if(!records.length)drill.append(E('small','No matching saved activity.'));for(const a of records){const row=E('div');row.className='dhRow';const info=E('div');info.append(E('strong',accountName(a.agent_name||'General')),E('small',[a.act_type,a.outcome,a.follow_up_date?'Follow-up '+prepDate(a.follow_up_date):null].filter(Boolean).join(' · ')));if(a.notes){const details=E('details');details.append(E('summary','Note'),E('p',typeof v301CleanVisibleActivityNote==='function'?v301CleanVisibleActivityNote(a.notes):a.notes));info.append(details)}row.append(info);drill.append(row)}};
   const workday=!m.off&&![0,6].includes(new Date(d+'T12:00:00Z').getUTCDay());
   const goals={'Live relationship conversations':[8,'8–10'],'New Realtor meetings held':[1,'1'],'Break breads held':[1,'1'],'Cold-call attempts':[25,'25']};
   for(const [label,records] of m.groups){const goal=workday?goals[label]:null;const progress=goal?(records.length<goal[0]?(goal[0]-records.length)+' remaining':label==='Live relationship conversations'&&records.length>=10?'Stretch goal met':'Minimum met'):'View saved records';tiles.append(metric(label,records.length+(goal?' / '+goal[1]:''),progress+' · View records',()=>show(label,records)))}
   if(!workday)results.append(E('small','No daily goals apply on weekends or approved days off.'));
   else {const gaps=m.groups.filter(([label,rows])=>goals[label]&&rows.length<goals[label][0]).map(([label,rows])=>label+': '+(goals[label][0]-rows.length)+' remaining');results.append(E('p',gaps.length?'Daily outcome gaps · '+gaps.join(' · '):'All daily minimums met.'))}

   results.append(tiles,btn('Show all logged activity',()=>show('All logged activity',m.records)),drill);
   const coaching=E('div');coaching.className='dhQuiet';coaching.append(E('strong','Time & follow-through'),E('p',m.minutes==null?'Prospecting time not recorded. Do not infer hours worked from call counts or log timestamps.':'Prospecting time reported: '+m.minutes+' minutes (self-reported; expected 60 minutes on workdays).'));
   if(m.report){coaching.append(E('p','Closeout reason: '+(m.report.reason||'None recorded')),E('p','Next workday plan: '+(m.report.note||'None recorded')))}else if(!m.off)coaching.append(E('small','No saved closeout explanation for this date.'));
   coaching.append(E('small','Live goal counts distinct Realtors reached by phone for relationship conversations; voicemail, texts, emails, booked meetings and transaction calls do not count toward that goal. Meetings must actually be held. Counts are activity outcomes, not proof that a separate commitment was closed.'));
   results.append(coaching);
   if(d===today()){const open=shared?.amanda_overdue;results.append(E('h3','Current outstanding follow-through'));if(Array.isArray(open)){results.append(E('p',open.length+' saved overdue commitments in the Director team queue.'),btn('Review overdue commitments',()=>goTeam('dhTeamOverdue')))}else results.append(note('Current overdue queue unavailable. Refresh Director Hub.'))}
   else results.append(E('small','Historical activity is shown for the selected date. Current open commitments are not a historical end-of-day snapshot.'));
  }catch(e){if(seq===generation&&p.isConnected)results.replaceChildren(note('Daily results could not be verified. Refresh to retry.'))}
  finally{if(seq===generation)refresh.disabled=false}
 }
 date.onchange=load;attachEditor(p);void load();
}
// Read-only weekly review: activities are not production credit.
const weeklyKey=s=>String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'');
function weeklyBusinessModel(accounts,activities,leads,migrations,blocks,week,end){
 const inWeek=d=>String(d||'').slice(0,10)>=week&&String(d||'').slice(0,10)<=end;
 const owners=Array.isArray(accounts)?new Set(accounts.filter(a=>a.rm==='Amanda').map(a=>weeklyKey(a.agent_name))):null;
 const owned=name=>owners?.has(weeklyKey(name));
 const records=Array.isArray(activities)?activities.filter(a=>inWeek(a.act_date)):null;
 const source=Array.isArray(leads)&&owners?[...new Map(leads.filter(l=>l.lead_key&&owned(l.referral_partner_name)).map(l=>[String(l.lead_key).trim().toUpperCase(),l])).values()].sort((a,b)=>String(a.date_added).localeCompare(String(b.date_added))):null;
 const refs=source?.filter(l=>inWeek(l.date_added))??null;
 const returns=source?[]:null,conversions=source&&Array.isArray(activities)?[]:null,seenReturns=new Set(),seenConversions=new Set(),last=new Map(),meetings=new Map();
 if(Array.isArray(activities))for(const a of window.rmDailyOutcomeRows(activities,'new')){const k=weeklyKey(a.agent_name);if(!meetings.has(k))meetings.set(k,[]);meetings.get(k).push(a)}
 for(const l of source||[]){
  const k=weeklyKey(l.referral_partner_name),d=String(l.date_added).slice(0,10),prior=last.get(k);
  const gap=prior?Math.round((Date.parse(d)-Date.parse(prior))/86400000):null;
  if(inWeek(d)&&gap>=90&&!seenReturns.has(k)){returns.push({...l,prior,gap});seenReturns.add(k)}
  const mt=(meetings.get(k)||[]).filter(a=>String(a.act_date).slice(0,10)<d&&Date.parse(d)-Date.parse(a.act_date)<=90*86400000).sort((a,b)=>String(b.act_date).localeCompare(String(a.act_date)))[0];
  if(conversions&&inWeek(d)&&mt&&!seenConversions.has(k)){conversions.push({...l,meeting:mt.act_date});seenConversions.add(k)}
  last.set(k,d);
 }
 const moves=Array.isArray(migrations)&&owners?[...new Map(migrations.filter(m=>inWeek(m.migration_date)&&owned(m.agent_name)&&String(m.from_tier).toUpperCase()==='C'&&String(m.to_tier).toUpperCase()==='B').map(m=>[weeklyKey(m.agent_name),m])).values()]:null;
 const near=Array.isArray(accounts)?accounts.filter(a=>a.rm==='Amanda'&&a.current_source&&a.level==='C'&&Number(a.closes_past_year)===1):null;
 const days=Array.isArray(blocks)?Array.from({length:7},(_,i)=>{const d=new Date(week+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+i);return d.toISOString().slice(0,10)}).filter(d=>d<=end&&![0,6].includes(new Date(d+'T12:00:00Z').getUTCDay())&&!blocks.some(b=>b.work_date===d&&/^(out of office|pto|vacation|time off)$/i.test(b.block_type||''))):null;
 return {refs,returns,conversions,moves,near,records,days,live:records?window.rmDailyOutcomeRows(records,'live'):null,newHeld:records?window.rmDailyOutcomeRows(records,'new'):null,breads:records?window.rmDailyOutcomeRows(records,'bread'):null,unique:records?[...new Map(window.rmDailyOutcomeRows(records,'live').map(a=>[weeklyKey(a.agent_name),a])).values()]:null};
}
function amandaWeeklyReview(){
 const p=panel('Amanda · Weekly business outcomes');p.id='dhWorkEditor';
 const now=today(),start=new Date(now+'T12:00:00Z');start.setUTCDate(start.getUTCDate()-((start.getUTCDay()+6)%7));
 const date=field(p,'Week of',start.toISOString().slice(0,10),'date');date.max=now;
 const output=E('div');let seq=0;
 p.append(E('small','Coach to results, not just calls. A flexible daily mix supports the official 80% scorecard; these are separate coaching measures.'),btn('Refresh week',()=>load()),output,btn('Back to daily results',amandaDailyReview),btn('Close',()=>p.remove()));
 async function fetchPages(path){let all=[];for(let offset=0;offset<20000;offset+=1000){const r=await sbFetch(path+'&limit=1000&offset='+offset);if(!Array.isArray(r))throw Error('Source unavailable');all.push(...r);if(r.length<1000)return all}throw Error('Source exceeds safe page limit')}
 async function load(){const token=++seq;if(!dateValid(date.value)||date.value>today())return;
  const d=new Date(date.value+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));const week=d.toISOString().slice(0,10);date.value=week;
  const shift=(s,n)=>{const x=new Date(s+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
  const end=[shift(week,6),today()].sort()[0];output.replaceChildren(E('small','Checking saved activities, lead records and Power BI tier changes…'));
  const sources=await Promise.allSettled([
   fetchPages('amanda_activities?select=*&act_date=gte.'+shift(week,-90)+'&act_date=lte.'+end+'&order=id.asc'),
   fetchPages('velocify_leads?select=lead_key,referral_partner_name,date_added&date_added=gte.'+shift(week,-365)+'&date_added=lte.'+end+'&order=id.asc'),
   fetchPages('tier_migrations?select=agent_name,from_tier,to_tier,migration_date&migration_date=gte.'+week+'&migration_date=lte.'+end+'&order=id.asc'),
   fetchPages('rm_day_blocks?select=work_date,block_type&owner=eq.Amanda&work_date=gte.'+week+'&work_date=lte.'+end+'&order=id.asc')
  ]);if(token!==seq||!p.isConnected||!sessionToken||root.hidden)return;
  const val=i=>sources[i].status==='fulfilled'?sources[i].value:null;
  const activities=val(0)&&typeof rm411Amanda==='function'?rm411Amanda(val(0)):null;
  const m=weeklyBusinessModel(shared?.accounts,activities,val(1),val(2),val(3),week,end);
  output.replaceChildren(E('small',prepDate(week)+' – '+prepDate(end)+' · leads and tier changes matched to current Amanda assignments. Historical ownership may differ.'));
  const grid=E('div');grid.className='dhOverview';const drill=E('div');
  const add=(name,records,note,fmt,target)=>{grid.append(metric(name,records===null?'Unavailable':records.length+(target==null?'':' / '+target),note,()=>{drill.replaceChildren(E('h3',name));if(records===null){drill.append(E('small','Source unavailable. Refresh to retry.'));return}if(!records.length)drill.append(E('small','No matching saved records.'));for(const r of records)drill.append(E('p',fmt(r))) }))};
  const lead=r=>accountName(r.referral_partner_name)+' · '+prepDate(String(r.date_added).slice(0,10)),act=r=>accountName(r.agent_name)+' · '+prepDate(r.act_date)+' · '+r.act_type;
  const count=m.days?.length;
  add('C-to-B growth · verified',m.moves,'Power BI tier migration',r=>accountName(r.agent_name)+' · '+prepDate(r.migration_date));
  add('C partners one closing from B',m.near,'Current Power BI snapshot',r=>accountName(r.agent_name)+' · LP '+(r.lp||'Unassigned'));
  add('Referrals received',m.refs,'Distinct Velocify leads',lead);
  add('Returning referral partners',m.returns,'Documented ≥90-day gap before new referral',r=>lead(r)+' · prior '+prepDate(r.prior)+' · '+r.gap+' days');
  add('New meetings followed by referral',m.conversions,'Referral after held meeting within 90 days; not proof of causation',r=>lead(r)+' · meeting '+prepDate(r.meeting));
  add('Live relationship conversations',m.live,'Minimum 8 per scheduled day',act,count==null?null:count*8);
  add('Distinct Realtors reached',m.unique,'Unique live conversations across week',act);
  add('New Realtor meetings held',m.newHeld,'One per scheduled day',act,count);
  add('Break Breads held',m.breads,'One per scheduled day',act,count);
  output.append(grid,drill,E('small','Returning partners require a verified prior referral in the one-year lookback; no earlier record is not proof of inactivity. Referral after meeting is a sequence, not attribution.'));
  const score=scoreSnapshot(window.rmV429ScoreData);if(score)output.append(E('p','Current team scorecard: '+score.weighted.toFixed(1)+' / 100 · '+score.gap.toFixed(1)+' points to 80 · '+score.monthly+' monthly referrals · '+score.leadGap+' to 100 minimum.' ));
  const open=shared?.amanda_overdue;output.append(E('p',Array.isArray(open)?open.length+' currently overdue promises · review separately from weekly results.':'Overdue queue unavailable.'),btn('Review overdue commitments',()=>goTeam('dhTeamOverdue')));
 }
 date.onchange=load;attachEditor(p);void load();
}
function weeklyRecap(){
 const p=panel('Weekly Director Recap');p.id='dhWorkEditor';const date=today(),start=new Date(date+'T00:00:00Z');start.setUTCDate(start.getUTCDate()-((start.getUTCDay()+6)%7));const begin=field(p,'Week beginning',start.toISOString().slice(0,10),'date');const output=E('div');
 function paint(){if(!dateValid(begin.value))return;const until=new Date(begin.value+'T00:00:00Z');until.setUTCDate(until.getUTCDate()+6);const end=until.toISOString().slice(0,10),logged=items.filter(x=>isInteraction(x)&&interactionDate(x)>=begin.value&&interactionDate(x)<=end),pending=openItems(),concerns=pending.filter(x=>x.kind==='feedback'),buyers=pending.filter(x=>x.kind==='buyer'),growth=pending.filter(x=>x.kind==='growth'),resolved=items.filter(x=>x.kind==='feedback'&&x.status==='Complete'&&x.details?.agentUpdated>=begin.value&&x.details?.agentUpdated<=end);
 const lines=[['Recorded interactions',logged.filter(x=>!isPortfolioReview(x)).length],['Portfolio assessments (not new contacts)',logged.filter(isPortfolioReview).length],['Meetings held',logged.filter(x=>['Business planning','Break bread','Team meeting','New Realtor','Strategic partner'].includes(x.details.meetingType)).length],['Positive feedback',logged.filter(x=>x.details.sentiment==='Positive').length],['Concerns recorded',logged.filter(x=>['Concern','At risk'].includes(x.details.sentiment)).length],['Service issues resolved / agent updated',resolved.length],['Outstanding feedback actions',concerns.length],['Open buyer follow-ups',buyers.length],['Open growth plans',growth.length],['Recorded referral opportunities',logged.filter(x=>x.details.category==='Referral opportunity'||/referral opportunity/i.test(x.details.intelligence||'')).length],['Recorded co-marketing / events',logged.filter(x=>['Co-marketing','Client event'].includes(x.details.category)).length],['Relationships recommended for review',shared?proactiveAccounts(shared.accounts||[]).length:'Unavailable'],['Open team commitments',pending.filter(x=>x.kind==='team').length],['Amanda overdue',shared?shared.amanda_overdue?.length??0:'Unavailable'],['LP handoffs',shared?shared.handoffs?.length??0:'Unavailable']];
 output.replaceChildren(E('small',begin.value+' through '+end+' · saved records only'));lines.forEach(([k,v])=>output.append(E('p',k+': '+v)));const details=[...logged.map(x=>[interactionDate(x),x.agent_name,x.details.meetingType,x.details.sentiment,x.details.category]),...pending.map(x=>[x.due_date||'',x.agent_name||'',x.title,x.status,x.details?.action||''])];const text=['Weekly Director Recap · '+begin.value+' to '+end,...lines.map(x=>x.join(': ')),'','Next priorities:',...pending.slice().sort(byDue).slice(0,10).map(x=>x.title+' · '+(x.due_date||'No date'))].join('\n');const preview=E('textarea');preview.value=text;preview.readOnly=true;output.append(E('h3','Executive summary'),preview,btn('Export summary and details',()=>exportRows('director-weekly-recap.csv',['Date / metric','Agent / count','Type','Status / sentiment','Action / category'],[...lines.map(x=>[...x,'','','']),...details]))); }
 begin.onchange=paint;paint();p.append(output,btn('Amanda · Weekly business outcomes',amandaWeeklyReview),btn('Close',()=>p.remove()));attachEditor(p)
}

function directorActivity(host,mine){
 const p=panel();sectionHead(p,'My relationship activity','Saved Director records · newest first');
 const records=items.filter(x=>mine.some(a=>sameAccount(a,x))&&(isInteraction(x)||x.kind==='campaign'||x.kind==='buyer'||x.kind==='growth'||x.kind==='feedback'||x.kind==='account')).sort((a,b)=>activityDay(b).localeCompare(activityDay(a))||String(b.updated_at||b.created_at||'').localeCompare(String(a.updated_at||a.created_at||'')));
 const contacts=records.filter(x=>isInteraction(x)&&!isPortfolioReview(x)),pending=records.filter(x=>!isClosed(x));
 const metrics=E('div');metrics.className='dhOverview';
 const results=E('div');let mode='All activity';
 const paint=()=>{const selected=mode==='Outreach'?contacts:mode==='Responses'?contacts.filter(x=>x.details?.meetingType==='Email response'):mode==='Open follow-ups'?pending:mode==='Buyer opportunities'?records.filter(x=>x.kind==='buyer'||x.details?.category==='Referral opportunity'):records;results.replaceChildren(E('h3',mode+' · '+selected.length));if(!selected.length)quiet(results,'No matching saved records. Unlogged emails and replies are not included.');const add=(x,h)=>{const a=mine.find(y=>sameAccount(y,x)),r=E('div'),c=E('div');r.className='dhTask';c.append(E('strong',accountName(a.agent_name)),E('small',[activityDay(x)||'Date not recorded',x.details?.meetingType||x.title,x.status,a.lp].filter(Boolean).join(' · ')),E('p',x.details?.feedback||x.notes||x.title));if(x.details?.intelligence)c.append(E('small','Opportunity: '+x.details.intelligence));if(x.details?.action||x.due_date)c.append(E('small','Next action: '+(x.details?.action||x.title)+(x.due_date?' · Due '+x.due_date:'')));r.append(c,btn('View profile',()=>relationshipProfile(a,r)));h.append(r)};selected.slice(0,5).forEach(x=>add(x,results));if(selected.length>5){const d=E('details');d.className='dhSectionDetails';d.append(E('summary','Show '+(selected.length-5)+' more records'));selected.slice(5).forEach(x=>add(x,d));results.append(d)}};
 for(const [label,count] of [['All activity',records.length],['Outreach',contacts.length],['Responses',contacts.filter(x=>x.details?.meetingType==='Email response').length],['Buyer opportunities',records.filter(x=>x.kind==='buyer'||x.details?.category==='Referral opportunity').length],['Open follow-ups',pending.length]])metrics.append(metric(label,count,'Saved records',()=>{mode=label;paint()}));
 p.append(metrics,results,btn('Log outreach / response',()=>logInteraction(null),true));paint();host.append(p);
}
function appendPartnerIntelligence(host,a){
 const box=E('div');box.className='dhQuiet';
 const add=(label,value)=>{const line=E('p');line.append(E('strong',label+': '),document.createTextNode(String(value)));box.append(line)};
 const records=allAccountItems(a),history=records.filter(x=>isInteraction(x)&&!isPortfolioReview(x)||x.kind==='campaign').sort((x,y)=>activityDay(y).localeCompare(activityDay(x))||String(y.created_at||'').localeCompare(String(x.created_at||''))),latest=history[0],pending=records.filter(x=>!isClosed(x)).sort(byDue),priority=relationshipPriority(a);
 add('Production','Last referral: '+(a.latest_lead_date?String(a.latest_lead_date).slice(0,10):'Not recorded')+' · Last closing: '+(a.latest_close_date?String(a.latest_close_date).slice(0,10):'Not recorded'));
 add('Relationship context',[a.partner_goals,a.partner_pain_points,a.referral_leakage_notes,a.recovery_plan,a.next_growth_opportunity].filter(Boolean).join(' · ')||priority.reason);
 if(latest){add('Latest outreach',[activityDay(latest),latest.details?.meetingType||latest.title,latest.details?.feedback||latest.notes].filter(Boolean).join(' · '));if(latest.details?.intelligence)add('Business opportunity',latest.details.intelligence);if(latest.details?.resolution)add('Recorded outcome',latest.details.resolution)}else add('Latest outreach',a.last_meaningful_contact_date?'Shared last meaningful contact: '+a.last_meaningful_contact_date+' · No saved Director interaction details':'No saved Director outreach details');
 const response=history.find(x=>x.details?.meetingType==='Email response');if(response&&response!==latest)add('Latest email response',[activityDay(response),response.details?.feedback||response.notes].filter(Boolean).join(' · '));
 if(a.next_meeting_date)add('Scheduled meeting',a.next_meeting_date);
 if(pending.length)add('Outstanding commitments',pending.map(x=>(x.details?.action||x.title)+' · '+(x.lp_name||'Owner not recorded')+' · '+(x.due_date||'No deadline')+' · '+x.status).join(' | '));
 add('Recommended next step',a.lp&&a.lp!=='Unassigned'?priority.action:'Confirm primary LP ownership. '+priority.action);
 host.append(box);
}
function activityDay(x){return String(x.details?.interactionDate||x.details?.sentDate||x.updated_at||x.created_at||'').slice(0,10)}
function renderHome(){
 const pending=openItems().sort(byDue),date=today(),overdue=pending.filter(x=>x.due_date&&x.due_date<date),dueToday=pending.filter(x=>x.due_date===date),upcoming=pending.filter(x=>!x.due_date||x.due_date>date);
 const all=shared?.accounts||[],hasAccounts=Array.isArray(shared?.accounts),current=all.filter(x=>x.current_source),mine=all.filter(x=>x.rm==='Nyny'),growth=currentGrowth(all),reconnect=reconnectCandidates(all,date),aLevel=mine.filter(x=>x.current_source&&x.level==='A'),gaps=current.filter(missingOwner),contacts=current.filter(x=>missingContact(x).length),noOutreach=current.filter(x=>!hasOutreach(x)),team=shared?.amanda_overdue||[],handoffs=shared?.handoffs||[],review=shared?.amanda_ownership_review||[];
 const head=E('div');head.className='dhTodayHead';const intro=E('div');intro.append(E('h2','Today'),E('small',new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',weekday:'long',month:'long',day:'numeric'}).format(new Date())));const actions=E('div');actions.className='dhBar';actions.append(btn('Quick Notes',quickNotes,true),btn('Amanda · Daily results',amandaDailyReview),btn('Weekly recap',weeklyRecap),btn('Refresh',async()=>{await reload();if(sessionToken)await refreshScore()}),quickAdd());head.append(intro,actions);body.append(head);
 if(hasAccounts)directorActivity(body,mine);
 const scorePanel=panel();scorePanel.id='dhScorecard';
 const split=E('div');split.className='dhSplit';const priorities=panel();priorities.id='dhPriorities';sectionHead(priorities,'Priority actions');
 const badges=E('div');badges.className='dhPrioritySummary';for(const [name,count,klass] of [['Overdue',overdue.length,'dhLate'],['Due today',dueToday.length,'dhToday']]){const label=E('span',count+' '+name.toLowerCase());label.className='dhPill'+(count?' '+klass:'');label.dataset.priority=name;badges.append(label)}priorities.append(badges);
 const due=[...overdue,...dueToday];if(!due.length)quiet(priorities,'Complete · no saved commitments due today.');else{due.slice(0,5).forEach(x=>taskCard(x,priorities));if(due.length>5){const rest=E('details');rest.className='dhSectionDetails';rest.append(E('summary','Show '+(due.length-5)+' more due actions'));due.slice(5).forEach(x=>taskCard(x,rest));priorities.append(rest)}}
 const scheduled=mine.filter(a=>a.next_meeting_date&&a.next_meeting_date>=date).sort((a,b)=>String(a.next_meeting_date).localeCompare(String(b.next_meeting_date)));if(scheduled.length){const meetings=E('details');meetings.className='dhSectionDetails';meetings.open=scheduled.some(a=>a.next_meeting_date===date);meetings.append(E('summary','Scheduled partner meetings · '+scheduled.length));for(const a of scheduled){const row=E('div');row.className='dhTask';const c=E('div');c.append(E('strong',accountName(a.agent_name)),E('small',a.next_meeting_date));row.append(c,btn('View profile',()=>relationshipProfile(a,row)));meetings.append(row)}priorities.append(meetings)}
 const reviewSchedule=mine.map(a=>({a,...nextRelationshipReview(a)})).sort((x,y)=>x.date.localeCompare(y.date)||accountName(x.a.agent_name).localeCompare(accountName(y.a.agent_name)));
 if(reviewSchedule.length){
  const ready=readyRelationshipOutreach(all,date),readyNames=new Set(ready.map(a=>a.agent_name));const section=E('section');section.className='dhSectionDetails';section.id='dhNextOutreach';
  section.append(E('h3','Next relationship outreach'),E('small','After due commitments and scheduled meetings. Recommendations only — no new tasks or scorecard credit.'));
  const add=(a,host)=>{const {priority,review,question}=directorPrepModel(a),r=E('div'),c=E('div');r.className='dhTask';c.append(E('strong',accountName(a.agent_name)),E('small',[a.level||'Ungraded',a.lp||'Unassigned',priority.reason].join(' · ')),E('p',shortPrep(question,260)),E('small','Suggested review: '+prepDate(review.date)));const log=btn('Prepare & log',()=>logInteraction(a,r),true);r.append(c,log,btn('View profile',()=>relationshipProfile(a,r)));host.append(r)};
  if(ready.length){ready.slice(0,3).forEach(a=>add(a,section));if(ready.length>3){const extra=E('details');extra.className='dhSectionDetails';extra.append(E('summary','Show '+(ready.length-3)+' more recommended contacts'));ready.slice(3).forEach(a=>add(a,extra));section.append(extra)}}
  else quiet(section,'No additional recommended outreach is ready. Existing commitments and meetings take priority.');
  const future=reviewSchedule.filter(x=>!readyNames.has(x.a.agent_name));if(future.length){const reviews=E('details');reviews.className='dhSectionDetails';reviews.append(E('summary','All other relationship review dates · '+future.length),E('small','Includes upcoming reviews and relationships with existing plans or scheduled meetings.'));for(const x of future){const r=E('div');r.className='dhTask';const c=E('div');c.append(E('strong',accountName(x.a.agent_name)),E('small',prepDate(x.date)+' · '+(x.a.level||'Ungraded')+' · '+x.reason));r.append(c,btn('View profile',()=>relationshipProfile(x.a,r)));reviews.append(r)}section.append(reviews)}
  priorities.append(section);
 }
 if(upcoming.length){const rest=E('details');rest.className='dhSectionDetails';rest.append(E('summary','Upcoming & unscheduled · '+upcoming.length));upcoming.forEach(x=>taskCard(x,rest));priorities.append(rest)}
 const follow=panel();sectionHead(follow,'Team exceptions');if(!shared)quiet(follow,'Shared team records unavailable.');else{follow.append(compactRow('Amanda overdue',team.length,'Saved commitments',()=>goTeam('dhTeamOverdue'),true),compactRow('LP handoffs',handoffs.length,'Open follow-through',()=>goTeam('dhTeamHandoffs'),true),compactRow('Ownership review',review.length,'Shared commitments',()=>goTeam('dhTeamReview'),true));if(!team.length&&!handoffs.length&&!review.length)follow.append(E('small','No exceptions in the returned queues. This is not a complete team score.'))}
 split.append(priorities);split.className='dhPriorityArea';body.append(split);
 const strategy=panel();sectionHead(strategy,'Strategic priorities','Open the worklist that supports each priority');const strategic=E('div');strategic.className='dhOverview';
 const protect=hasAccounts?proactiveAccounts(all,date):[];const counts=[['Protect',hasAccounts?protect.length:'Unavailable','Relationships recommended for review',()=>go('account','Proactive relationship review')],['Grow',hasAccounts?growth.length:'Unavailable','Director-owned B-to-A candidates',()=>go('account','My B-level growth')],['Capture',pending.filter(x=>x.kind==='buyer').length,'Open verified buyer follow-ups',()=>go('buyer')],['Resolve',pending.filter(x=>x.kind==='feedback').length,'Outstanding feedback actions',()=>go('feedback')],['Lead',shared?team.length+handoffs.length+review.length+pending.filter(x=>x.kind==='team').length:'Unavailable','Team commitments & shared exceptions',()=>go('team')]];
 counts.forEach(([label,count,desc,action])=>strategic.append(metric(label,count===0?'Complete':count,desc,action)));strategy.append(strategic);body.append(scorePanel,strategy);paintScore();
 const portfolio=panel();sectionHead(portfolio,'Relationship portfolio','Current Power BI grades & shared assignments');
 if(!hasAccounts)quiet(portfolio,'Shared partner data unavailable.');else{
  const grid=E('div');grid.className='dhOverview';grid.append(metric('My relationships',mine.length,'Assigned to you',()=>go('account','My partners')),metric('A-level relationships',aLevel.length,'Director-owned current A',()=>go('account','My A-level relationships')),metric('Missing assignments',gaps.length,'RM or LP needed',()=>go('account','Missing assignment'),true));portfolio.append(grid);
  portfolio.append(compactRow('Missing contact details',contacts.length,noOutreach.length+' with neither phone nor email',()=>go('account','Missing contact details'),true));
  const reviews=E('div');reviews.className='dhSplit';const a=E('div'),b=E('div');relationshipReview(a,'A-level reconnect review',reconnect,'A-level reconnect review','account',x=>daysSinceLead(x,date)+' days since last recorded referral · '+(x.lp||'Unassigned'));relationshipReview(b,'B-to-A growth',growth,'My B-level growth','growth',x=>(x.total_leads_past_year??'—')+' leads · '+(x.closes_past_year??'—')+' closings · '+(x.lp||'Unassigned'));reviews.append(a,b);portfolio.append(reviews,E('small','Review opportunities, not guaranteed tier changes or proof of lost business.'));
 }const secondary=E('details');secondary.className='dhPanel';secondary.append(E('summary','Portfolio details & team exceptions'),portfolio,follow);body.append(secondary)
}
function render(){if(!sessionToken)return;bar.replaceChildren();body.replaceChildren();for(const [key,label] of tabs){const b=btn(label,()=>go(key,key==='account'?'My partners':undefined));if(view===key)b.setAttribute('aria-current','page');bar.append(b)}if(view!=='home'){list(view);return}renderHome()}

function mount(){if(root)return;root=E('section');root.id='directorHub';root.hidden=true;root.setAttribute('aria-label','Private Director Hub');const wrap=E('div');wrap.className='dhWrap';const head=E('div');head.className='dhHeader';const branding=E('div'),tag=E('div','Client experience · Leadership');tag.className='dhEyebrow';branding.append(tag,E('h1','Director Hub'));const actions=E('div');actions.className='dhBar';actions.append(btn('Goals & leadership report',()=>{if(!sessionToken)return login();backToRM();Promise.resolve(window.RM2027&&window.RM2027.go('scorecard')).then(()=>{document.querySelectorAll('#rm27LeadershipReport,.rm27-goals-in-score').forEach(d=>d.open=true);document.getElementById('rm27LeadershipReport')?.scrollIntoView({block:'start'})})}),btn('Back to RM Tracker',backToRM),btn('Lock Director Hub',lock));head.append(branding,actions);bar=E('nav');bar.className='dhBar dhNav';bar.setAttribute('aria-label','Director workspace navigation');body=E('div');status=E('p');status.className='dhStatus';status.setAttribute('role','status');wrap.append(head,status,bar,body);root.append(wrap);document.body.append(root);const nav=document.querySelector('.tabs');if(!nav){root.remove();root=null;return}const n=btn('Director Hub',()=>{root.hidden=false;if(sessionToken){body.replaceChildren(E('p','Verifying session…'));reload().then(()=>{if(sessionToken)refreshScore()})}else login()});n.id='directorHubNav';n.className='tab';n.style.cssText='width:calc(100% - 12px);box-sizing:border-box;text-align:left;gap:13px;padding:12px 14px;align-items:center;border:0;background:transparent;color:inherit;font:inherit;cursor:pointer';const lockIcon=E('span','🔒');lockIcon.setAttribute('aria-hidden','true');n.prepend(lockIcon);n.dataset.rmMain='director-hub';n.setAttribute('aria-label','Open protected Director Hub');nav.append(n)}
window.rmRefreshOpenDirectorHub=async function(){
 if(!root||root.hidden||!sessionToken||view!=='home'||root.querySelector('form')||document.activeElement?.matches('input,textarea,select,[contenteditable=true]'))return;
 const v=++epoch,token=sessionToken;
 try{
  const res=await fetch(SB_URL+'/functions/v1/director-device-access',{method:'POST',headers:{'Content-Type':'application/json',apikey:SB_KEY},cache:'no-store',body:JSON.stringify({op:'list',session:token})});
  const r=await res.json();
  if(v!==epoch||token!==sessionToken)return;
  if(!res.ok||!r.ok){if(r.locked){clearPrivate();login();}throw Error(r.error||'Director refresh unavailable.');}
  items=r.items||[];shared=r.shared||null;
  setStatus(shared?'Shared records checked '+new Date().toLocaleTimeString():'Shared source unavailable.');
  render();
 }catch(e){if(v===epoch)setStatus('Director refresh failed. Records may be stale.');throw e;}
};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();