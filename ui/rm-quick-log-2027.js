/* Tap and talk: one sheet for logging from a phone. Amanda says or types what happened, the form fills itself in,
 * she fixes anything with a tap and saves. Relationship calls, transaction calls and Tuesday updates each save through
 * the same function their own screens use (RM2027.quick.save, RM27Sections.quickSaveCall, RM27Tuesday.saveUpdate).
 * Also adds a mic to every note box. Speech is turned into text by the phone's own browser, not by this page. */
(function(root){
'use strict';
const doc=root.document,P=root.RM27Parse,framed=root.self!==root.top;
const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York'}).format(new Date());
const nice=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric'});
const uid=()=>'rm27q-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10);
const DRAFT='rm_quick_draft_v1',store={get(){try{return JSON.parse(root.localStorage.getItem(DRAFT))||null}catch(e){return null}},set(v){try{v?root.localStorage.setItem(DRAFT,JSON.stringify(v)):root.localStorage.removeItem(DRAFT)}catch(e){}}};
const phone=()=>!!(root.matchMedia&&root.matchMedia('(max-width:760px)').matches);
const MIC='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';

/* ---------- speech ---------- */
let rec=null; // {r, stop}
function listen(box,btn,done){
  if(rec){const same=rec.box===box;rec.stop();if(same)return;}
  const SR=root.SpeechRecognition||root.webkitSpeechRecognition,say=m=>done&&done(m);
  if(!SR){box.focus();say('Tap the microphone on your phone’s keyboard to talk.');return;}
  const r=new SR(),base=box.value.trim(),mine={box};let heard='',timer=0;
  r.lang='en-US';r.continuous=true;r.interimResults=true;
  const finish=msg=>{if(rec!==mine)return;rec=null;clearTimeout(timer);btn.classList.remove('on');btn.setAttribute('aria-pressed','false');say(msg||(heard?'':'I didn’t catch that. Tap the mic and try again.'));};
  mine.stop=()=>{try{r.stop();}catch(e){}finish();};
  const quiet=()=>{clearTimeout(timer);timer=setTimeout(()=>mine.stop(),heard?4000:12000);};
  r.onresult=e=>{heard=P.joinSpeech(Array.from(e.results).map(x=>x[0].transcript));if(!box.isConnected)return mine.stop();box.value=(base?base+' ':'')+heard;box.dispatchEvent(new Event('input',{bubbles:true}));quiet();};
  r.onerror=e=>{if(/not-allowed|service-not-allowed/.test(e.error))finish('The mic is off for this page. Allow it in your browser settings, or use the mic on your keyboard.');else if(e.error==='network')finish('Voice needs a connection. You can type instead.');else if(e.error!=='no-speech'&&e.error!=='aborted')finish('The mic stopped. Tap it to try again.');};
  r.onend=()=>finish();
  try{r.start();}catch(e){say('The mic is busy. Try again in a moment.');return;}
  rec=mine;btn.classList.add('on');btn.setAttribute('aria-pressed','true');say('Listening… tap the mic when you’re done.');quiet();
}
// A mic for whichever note box she is in.
doc.addEventListener('focusin',e=>{
  const t=e.target;if(framed||!t.matches||!t.matches('textarea')||t.closest('#rm27QL')||t.id==='activityNotes'||t.nextElementSibling&&t.nextElementSibling.matches('.qlMic'))return;
  const b=doc.createElement('button');b.type='button';b.className='qlMic';b.setAttribute('aria-label','Talk instead of typing');b.innerHTML=MIC+'<span>Talk</span>';
  b.addEventListener('pointerdown',ev=>ev.preventDefault()); // keep the box focused so a refresh can't replace it
  b.addEventListener('click',ev=>{ev.preventDefault();ev.stopPropagation();listen(t,b,m=>{b.lastElementChild.textContent=m&&/^Listening/.test(m)?'Listening… tap to stop':'Talk';if(m&&!/^Listening/.test(m)&&typeof root.toast==='function')root.toast(m,'info',4500);});});
  t.insertAdjacentElement('afterend',b);
});

/* ---------- the sheet ---------- */
const HOW=[['talked','Talked'],['voicemail','Voicemail'],['text','Text or email'],['none','No answer'],['met','Met in person']];
const TALK=[['Relationship going well','Going well'],['Growth opportunity identified','New opportunity'],['Interested in meeting','Wants to meet'],['Business has slowed','Business is slow'],['Working with another lender','Using another lender'],['Concern or frustration expressed','Has a concern'],['Personal circumstances','Personal stuff'],['Already working with another NFM loan officer','Already with NFM'],['Other feedback','Something else']];
const MET=[['Break bread completed','Lunch or coffee'],['Business planning completed','Business planning'],['Team meeting completed','Team meeting'],['New Realtor meeting completed','New Realtor'],['Strategic partner meeting completed','Strategic partner']];
const TX={talked:'Connected',voicemail:'Left voicemail',text:'Texted',none:'No answer'},TU={talked:'Reached / talked',voicemail:'Left voicemail + text sent',none:'No answer + text sent',skip:'No update needed'};
const outcomeOf=f=>f.how==='talked'?f.detail||'Other feedback':f.how==='met'?f.detail||'Break bread completed':{voicemail:'Voicemail left',text:'Email or text sent',none:'No answer'}[f.how];
let F=null,files=[],agents=[],el=null;
const set={}; // fields she chose herself are never overwritten by the words
function reset(o){Object.keys(set).forEach(k=>delete set[k]);F={key:uid(),text:'',agent:'',file:'',how:'',detail:'',newBuild:'',follow:'',date:today(),reason:'',reasonOther:'',plan:'',also:[],q:'',cands:[],msg:'',busy:false,saved:null,...o};}
const fileOf=id=>files.find(x=>x.id===id);
async function loadFiles(){
  const out=[];
  try{(root.RM27Tuesday&&root.RM27Tuesday.open()||[]).filter(x=>!x.missingName).forEach(x=>out.push({id:'tue|'+x.key,type:'tue',key:x.key,agent:x.display,phone:x.phone,label:'Tuesday update',sub:[x.property,x.client].filter(Boolean).join(' · '),newBuild:''}));}catch(e){}
  try{(await root.RM27Sections.quickCalls()).forEach(x=>out.push({id:'tx|'+x.id,type:'tx',key:x.id,agent:x.agent,phone:x.phone,label:x.kind==='ctc'?'Clear-to-close call':'New contract call',sub:[x.property,x.client].filter(Boolean).join(' · '),newBuild:x.newBuild}));}catch(e){}
  files=out;
}
const same=(a,b)=>P.norm(a)===P.norm(b);
const filesFor=name=>{const a=agents.find(x=>x.name===name);return files.filter(x=>same(x.agent,name)||a&&same(x.agent,a.display));};
function everyone(){ // agents she can log, plus listing agents who are only on a file
  const seen=new Set(agents.flatMap(a=>[P.norm(a.name),P.norm(a.display)]));
  return agents.concat(files.filter(f=>!seen.has(P.norm(f.agent))&&seen.add(P.norm(f.agent))).map(f=>({name:f.agent,display:f.agent,fileOnly:true,due:true})));
}
function pickAgent(name,byHand){
  F.agent=name;F.file='';F.plan='';F.also=[];F.reason='';F.reasonOther='';F.q='';if(byHand)set.agent=1;
  const l=filesFor(name),only=everyone().find(a=>a.name===name);
  if(only&&only.fileOnly&&l.length===1)F.file=l[0].id;
}
function read(){ // fill in from the words, leaving alone anything she tapped
  const r=P.parse(F.text,{agents:everyone(),today:today()});F.cands=r.agents;
  if(!set.agent&&!set.file){const n=r.agent?r.agent.name:'';if(n!==F.agent){if(n)pickAgent(n);else{F.agent='';F.file='';}}}
  if(!set.file&&F.agent){const l=filesFor(F.agent),t=F.text.toLowerCase(),hit=/\b(closing|under contract|contract call|clear to close|ctc|listing update|appraisal|underwriting|file update)\b/.test(t)?l:l.filter(x=>x.sub&&P.norm(x.sub).split(' ').some(w=>w.length>4&&P.norm(t).split(' ').includes(w)));if(hit.length===1)F.file=hit[0].id;}
  if(!set.how)F.how=r.how||'';
  if(!set.detail)F.detail=r.detail||'';
  if(!set.newBuild)F.newBuild=r.newBuild||(fileOf(F.file)||{}).newBuild||'';
  if(!set.follow)F.follow=r.follow||'';
  F.date=r.date;
}
const chips=(name,list,val,extra)=>'<div class="qlChips" role="group" aria-label="'+esc(name)+'">'+list.map(o=>'<button type="button" data-qls="'+name+'" data-v="'+esc(o[0])+'" aria-pressed="'+(o[0]===val)+'">'+esc(o[1])+(o[2]?'<small>'+esc(o[2])+'</small>':'')+'</button>').join('')+(extra||'')+'</div>';
function formHtml(){
  const f=F,file=fileOf(f.file),info=f.agent&&!file?root.RM2027.quick.info(f.agent):null,who=file?file.agent:info?info.display:f.agent,l=f.agent?filesFor(f.agent):[],talked=f.how==='talked'||f.how==='met';let h='';
  // Who
  if(f.agent||file){h+='<div class="qlRow"><b class="qlLab">Who</b><div class="qlWho"><b>'+esc(who)+'</b><button type="button" class="lnk" data-qlc="who">Change</button></div></div>';}
  else{const q=f.q.trim(),n=P.norm(q),list=q?everyone().filter(a=>P.norm(a.display).includes(n)||P.norm(a.name).includes(n)).sort((a,b)=>(b.due?1:0)-(a.due?1:0)||a.display.localeCompare(b.display)).slice(0,6):f.cands.length?f.cands:everyone().filter(a=>a.due).slice(0,4);
    h+='<div class="qlRow"><b class="qlLab">'+(f.cands.length>1&&!q?'Which one?':'Who')+'</b>'+chips('agent',list.map(a=>[a.name,a.display,a.fileOnly?'listing agent':a.owner&&a.owner!=='Amanda'?a.owner+'’s agent':a.lp?'LP '+a.lp:'']),'')+'<input type="search" data-qlq placeholder="Type a name" value="'+esc(f.q)+'" aria-label="Find an agent" autocomplete="off"></div>';}
  // What for: only when there is a choice
  const only=(everyone().find(a=>a.name===f.agent)||{}).fileOnly;
  if(l.length&&!(only&&l.length===1))h+='<div class="qlRow"><b class="qlLab">What was it about?</b>'+chips('file',(only?[]:[['','Our relationship']]).concat(l.map(x=>[x.id,x.label,x.sub])),f.file)+'</div>';
  else if(file)h+='<div class="qlRow"><b class="qlLab">For</b><div class="qlWho"><span>'+esc(file.label)+(file.sub?' · '+esc(file.sub):'')+'</span></div></div>';
  const hows=file?file.type==='tx'?HOW.filter(x=>TX[x[0]]):Object.keys(TU).map(k=>[k,TU[k]]):HOW;
  h+='<div class="qlRow"><b class="qlLab">What happened?</b>'+chips('how',hows,f.how)+'</div>';
  if(!file&&f.how==='talked')h+='<div class="qlRow"><b class="qlLab">How did it go?</b>'+chips('detail',TALK,f.detail)+'</div>';
  if(!file&&f.how==='met')h+='<div class="qlRow"><b class="qlLab">What kind of meeting?</b>'+chips('detail',MET,f.detail||'Break bread completed')+'</div>';
  if(info&&talked&&info.quiet)h+='<div class="qlRow"><b class="qlLab">Why did they go quiet?</b><select data-qlf="reason" aria-label="Why did they go quiet?"><option value="">Pick a reason</option>'+info.reasons.map(r=>'<option value="'+esc(r[0])+'"'+(r[0]===f.reason?' selected':'')+'>'+esc(r[1])+'</option>').join('')+'</select>'+(f.reason==='Something else'?'<input data-qlf="reasonOther" maxlength="300" placeholder="What is the reason?" aria-label="What is the reason?" value="'+esc(f.reasonOther)+'">':'')+'</div>';
  if(info&&talked&&info.plan)h+='<div class="qlRow"><b class="qlLab">What’s our plan to win them back?</b><textarea data-qlf="plan" rows="2" placeholder="Optional. Writing it here finishes the recovery plan.">'+esc(f.plan)+'</textarea></div>';
  if(info&&talked&&info.also.length)h+='<div class="qlRow"><b class="qlLab">Did you also take care of?</b>'+info.also.map(a=>'<label class="qlTick"><input type="checkbox" data-qla="'+esc(a.id)+'"'+(f.also.includes(a.id)?' checked':'')+'> '+esc(a.label)+'</label>').join('')+'</div>';
  h+='<div class="qlRow"><b class="qlLab">New build?</b>'+chips('newBuild',[['YES','Yes, new build'],['NO','No']].concat(file?[]:[['','Didn’t come up']]),f.newBuild)+(file&&file.type==='tue'&&f.newBuild==='YES'?'<small class="qlHint">This tags the file, so it won’t need weekly listing calls.</small>':'')+'</div>';
  const sug=!file&&f.how?root.RM2027.quick.next(f.agent||'',outcomeOf(f)):null,d=f.follow||(sug?sug.due:'');
  if(f.how)h+='<div class="qlRow"><b class="qlLab">'+(file?'Follow up (optional)':'Next touch')+'</b><div class="qlNext"><input type="date" data-qlf="follow" min="'+today()+'" value="'+esc(d)+'" aria-label="Next date">'+(d?'<span>'+esc(nice(d))+'</span>':'')+'</div></div>';
  if(f.date!==today())h+='<p class="qlHint">Logging this for '+esc(nice(f.date))+'.</p>';
  return h;
}
function problem(){
  const f=F,file=fileOf(f.file);if(!f.agent&&!file)return 'Pick who this was with.';if(!f.how)return 'Pick what happened.';
  if(file&&!(file.type==='tx'?TX:TU)[f.how])return 'Pick what happened.';if(file&&f.how==='skip'&&f.text.trim().split(/\s+/).filter(Boolean).length<2)return 'Say why no update is needed, like “already closed.”';if(file&&!f.newBuild)return 'Is this a new build? Tap Yes or No.';
  if(!file){const i=root.RM2027.quick.info(f.agent);if(!i)return 'Pick who this was with.';if((f.how==='talked'||f.how==='met')&&i.quiet&&root.RM27Reasons){const m=root.RM27Reasons.missing(f.reason,f.reasonOther);if(m)return m;}}
  return '';
}
function paintForm(){const b=el&&el.querySelector('[data-qlform]');if(!b)return;const a=doc.activeElement,k=a&&b.contains(a)&&(a.dataset.qlf||a.dataset.qlq!==undefined&&'q');b.innerHTML=formHtml();
  if(k){const n=b.querySelector(k==='q'?'[data-qlq]':'[data-qlf="'+k+'"]');if(n){n.focus();try{n.setSelectionRange(n.value.length,n.value.length);}catch(e){}}}}
const say=(m,bad)=>{const s=el&&el.querySelector('[data-qlmsg]');if(s){s.textContent=m||'';s.className=bad?'bad':'';}};
function sheet(){
  if(F.saved)return '<div class="qlDone"><div class="qlBig" aria-hidden="true">💜</div><h2>Logged!</h2><p>'+esc(F.saved)+'</p><p class="qlJoy">'+esc(root.RM27Joy?root.RM27Joy.cheer():'Nice work.')+'</p><div class="qlFoot"><button type="button" class="qlSave" data-qlc="again">Log another</button><button type="button" class="qlGhost" data-qlc="close">Done</button></div></div>';
  return '<div class="qlHead"><h2 id="qlTitle">Quick log</h2><button type="button" class="qlX" data-qlc="close" aria-label="Close">✕</button></div>'+
    '<div class="qlTalk"><button type="button" class="qlMicBig" data-qlc="mic" aria-label="Tap and talk" aria-pressed="false">'+MIC+'</button><textarea data-qltext rows="3" maxlength="900" aria-label="What happened?" placeholder="Tap the mic and tell me. “Talked to Zach, new build buyer, call him Monday.”">'+esc(F.text)+'</textarea></div>'+
    '<p data-qlmic class="qlHint">Say who, what happened and when to follow up. You can fix anything before saving.</p><div data-qlform>'+formHtml()+'</div>'+
    '<div class="qlFoot"><span data-qlmsg role="status"></span><button type="button" class="qlSave" data-qlc="save">Save</button></div>'+(F.agent&&!F.file?'':'')+'<button type="button" class="lnk qlFull" data-qlc="full">Need more options? Open the full form</button>';
}
function draw(){el.querySelector('.qlSheet').innerHTML=sheet();}
let opener=null;
async function open(o){
  o=o||{};if(!root.RM2027||!root.RM2027.state.loaded){if(typeof root.toast==='function')root.toast('Still loading. Try again in a second.','info');return;}
  close(true);opener=doc.activeElement;agents=root.RM2027.quick.agents();
  const d=!o.agent&&!o.file?store.get():null;reset();
  el=doc.createElement('div');el.id='rm27QL';el.innerHTML='<div class="qlSheet" role="dialog" aria-modal="true" aria-label="Quick log"><p class="qlHint">One second…</p></div>';doc.body.appendChild(el);doc.body.classList.add('qlOpen');
  const mine=el;await loadFiles();if(el!==mine)return;
  if(o.file){const f=fileOf(o.file);if(f){const a=everyone().find(x=>same(x.name,f.agent)||same(x.display,f.agent));F.agent=a?a.name:f.agent;F.file=f.id;F.newBuild=f.newBuild||'';set.agent=set.file=1;}}
  else if(o.agent){const s=agents.find(a=>a.name===o.agent)||agents.find(a=>same(a.name,o.agent)||same(a.display,o.agent));pickAgent(s?s.name:o.agent,true);
    if(o.tx||!s){const l=filesFor(F.agent).filter(x=>x.type==='tx');if(l.length){F.file=l[0].id;F.newBuild=l[0].newBuild||'';set.file=1;}}}
  else if(d&&d.text&&d.day===today()){F.text=d.text;F.key=d.key||F.key;read();}
  draw();if(o.talk&&(root.SpeechRecognition||root.webkitSpeechRecognition))mic();else if(!phone())el.querySelector('[data-qltext]').focus();
}
function close(quiet){if(rec)rec.stop();if(el){el.remove();el=null;doc.body.classList.remove('qlOpen');if(!quiet&&opener&&opener.isConnected)opener.focus();}}
function mic(){const box=el.querySelector('[data-qltext]'),btn=el.querySelector('[data-qlc="mic"]'),m=el.querySelector('[data-qlmic]');listen(box,btn,t=>{m.textContent=t||'Check it below, then save.';});}
async function save(){
  if(F.busy)return;const p=problem();if(p){say(p,true);return;}
  if(rec)rec.stop();const f=F,file=fileOf(f.file),btn=el.querySelector('[data-qlc="save"]'),mine=el;f.busy=true;btn.disabled=true;say('Saving…');
  const words=f.text.trim(),hl=(HOW.find(x=>x[0]===f.how)||[])[1];let done;
  try{
    if(file&&file.type==='tue'){const t=words.toLowerCase();
      await root.RM27Tuesday.saveUpdate(file.key,{outcome:TU[f.how],kind:/apprais/.test(t)?'Appraisal status':/underwrit|condition/.test(t)?'Underwriting / conditions':/clear to close|ctc|closing/.test(t)?'CTC / closing status':/process/.test(t)?'Processing status':'File remains on track',followup:f.follow,notes:words.split(/\s+/).filter(Boolean).length>=3?words:[words,TU[f.how]+' with listing agent'].filter(Boolean).join('. '),newBuild:f.newBuild});
      if(root.RM27Tuesday.refresh)root.RM27Tuesday.refresh(true);done='Tuesday update for '+file.agent+'.';}
    else if(file){await root.RM27Sections.quickSaveCall(file.key,{outcome:TX[f.how],feedback:words||hl,follow:f.follow,newBuild:f.newBuild});done=file.label+' with '+file.agent+'.';}
    else{const i=root.RM2027.quick.info(f.agent),out=outcomeOf(f);await root.RM2027.quick.save(f.agent,{key:f.key,outcome:out,note:words,follow:f.follow,date:f.date,reason:f.reason,reasonOther:f.reasonOther,strategy:f.plan,also:f.also,newBuild:f.newBuild});
      done=/NFM/.test(out)?i.display+' is off your list: already with NFM.':hl+' · '+i.display+'. Next touch '+nice(f.follow||root.RM2027.quick.next(f.agent,out).due)+'.';}
    if(f.newBuild==='YES')done+=' Tagged as a new build.';
    store.set(null);if(el===mine){F.saved=done;F.busy=false;draw();el.querySelector('[data-qlc="again"]').focus();}
    root.dispatchEvent(new CustomEvent('rm-logged',{detail:{agent:f.agent||file.agent,quick:true}}));
    if(!file)root.RM2027.quick.refresh().catch(()=>{});
  }catch(e){f.busy=false;if(el===mine){btn.disabled=false;say('Not saved: '+String(e&&e.message||e).replace(/([^.!?”])$/,'$1.')+' Your words are still here.',true);}}
}
doc.addEventListener('click',e=>{
  const q=e.target.closest&&e.target.closest('[data-ql]');if(q){e.preventDefault();e.stopPropagation();return open({agent:q.dataset.ql||'',tx:q.dataset.qltx,talk:q.dataset.qltalk});}
  if(!el||!el.contains(e.target))return;if(e.target===el){if(!F.text.trim()||F.saved)close();return;}
  const c=e.target.closest('[data-qlc]'),s=e.target.closest('[data-qls]');
  if(c){const a=c.dataset.qlc;
    if(a==='close')close();else if(a==='mic')mic();else if(a==='save')save();else if(a==='again')open({talk:false});
    else if(a==='who'){F.agent='';F.file='';set.agent=1;delete set.file;F.cands=[];paintForm();const i=el.querySelector('[data-qlq]');if(i)i.focus();}
    else if(a==='full'){const n=F.agent&&!fileOf(F.file)&&agents.some(x=>x.name===F.agent)?F.agent:'';close(true);if(n)root.RM2027.openOutreach(n);else if(root.switchTab)root.switchTab('log');}
    return;}
  if(s){const k=s.dataset.qls,v=s.dataset.v;set[k]=1;if(k==='agent')pickAgent(v,true);else if(k==='file'){F.file=v;const f=fileOf(v);if(!set.newBuild)F.newBuild=P.newBuild(F.text)||(f&&f.newBuild)||'';if(f&&!(f.type==='tx'?TX:TU)[F.how])F.how='';}else{F[k]=v;if(k==='how'){delete set.detail;F.detail=P.detail(F.text,v)||'';}}say('');paintForm();}
});
doc.addEventListener('input',e=>{if(!el||!el.contains(e.target))return;const t=e.target;
  if(t.matches('[data-qltext]')){F.text=t.value;read();store.set(F.text.trim()?{text:F.text,day:today(),key:F.key}:null);say('');paintForm();}
  else if(t.matches('[data-qlq]')){F.q=t.value;paintForm();}
  else if(t.dataset.qlf){F[t.dataset.qlf]=t.value;set[t.dataset.qlf]=1;say('');}}); // clear the message while typing, so Save doesn't move under a tap
doc.addEventListener('change',e=>{if(!el||!el.contains(e.target))return;const t=e.target;
  if(t.dataset.qla){F.also=t.checked?F.also.concat(t.dataset.qla):F.also.filter(x=>x!==t.dataset.qla);}
  else if(t.dataset.qlf){F[t.dataset.qlf]=t.value;set[t.dataset.qlf]=1;if(t.dataset.qlf==='follow')paintForm();if(t.dataset.qlf==='reason'){paintForm();const n=el.querySelector('[data-qlf="reasonOther"]');if(n)n.focus();}say('');}});
doc.addEventListener('keydown',e=>{if(!el)return;if(e.key==='Escape')return close();if(e.key!=='Tab')return;const n=[...el.querySelectorAll('button:not([disabled]),input,select,textarea')].filter(x=>x.offsetParent);if(!n.length)return;const a=doc.activeElement;if(e.shiftKey&&a===n[0]){e.preventDefault();n[n.length-1].focus();}else if(!e.shiftKey&&a===n[n.length-1]){e.preventDefault();n[0].focus();}});
function mount(){if(framed||doc.getElementById('rm27QLBtn'))return;const b=doc.createElement('button');b.type='button';b.id='rm27QLBtn';b.dataset.ql='';b.innerHTML=MIC+'<span>Quick log</span>';doc.body.appendChild(b);}
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',mount);else mount();
root.RM27Quick={open,close,phone,_state:()=>F};
})(window);
