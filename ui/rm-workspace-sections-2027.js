/* RM 2027 sections: Transactions (with upload history) · Activity History.
 * Built on the tracker's existing records — no new tables:
 *  - Transactions read the same amanda_activities rows the Excel importer writes
 *    (New Contract / Clear to Close triggers, one per agent side, tagged [TXN_ID]/[TXN_ROLE])
 *    and the same outreach rows the Today board reads (Under Contract Call / CTC Call).
 *  - Uploads reuse the existing importer (window.rmTxnPick / rmTxnDoImport): its duplicate
 *    checks, merge rules and feedback-preserving re-imports are unchanged.
 *  - Each outreach save is an amanda_activities row under the agent's name, so it is also
 *    the agent's relationship history and the day's activity — entered once.
 * Exposes window.RM27Sections = {transactions, activity} — each returns HTML (async). */
(function(){
'use strict';
if(typeof document==='undefined')return;
const URL_=typeof SB_URL!=='undefined'?SB_URL:'',KEY=typeof SB_KEY!=='undefined'?SB_KEY:'';
const EMP='Amanda';
const ZW=/[\u200B-\u200F\u2060-\u2064\uFEFF]/g;
const esc=s=>String(s==null?'':s).replace(ZW,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean=s=>String(s==null?'':s).replace(ZW,'').trim();
const norm=s=>clean(s).toLowerCase().replace(/\u00a0/g,' ').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
const todayISO=()=>{const d=new Date(new Date().toLocaleString('en-US',{timeZone:'America/New_York'}));return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
const addDays=(iso,n)=>{const d=new Date(iso+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
const fmtD=iso=>{if(!iso)return '—';const d=new Date(String(iso).slice(0,10)+'T12:00:00Z');return isNaN(d)?esc(iso):d.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});};
const fmtT=iso=>{if(!iso)return '';const s=String(iso);const d=new Date(/Z|[+-]\d\d:?\d\d$/.test(s)?s:s.replace(' ','T')+'Z');return isNaN(d)?'':d.toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/New_York'});};
const proper=s=>{s=clean(s);return s&&s===s.toUpperCase()?s.toLowerCase().replace(/\b([a-z])/g,c=>c.toUpperCase()):s;};
const toast_=(m,t)=>{try{if(typeof toast==='function')return toast(m,t);}catch(e){}};

async function api(path,opt={}){
  if(!URL_||!KEY)throw new Error('Tracker connection settings are missing');
  const r=await fetch(URL_+'/rest/v1/'+path,{method:opt.method||'GET',headers:{apikey:KEY,Authorization:'Bearer '+KEY,'Content-Type':'application/json',Accept:'application/json',...(opt.headers||{})},body:opt.body!==undefined?JSON.stringify(opt.body):undefined});
  const txt=await r.text();let j=null;try{j=txt?JSON.parse(txt):null;}catch(e){}
  if(!r.ok)throw new Error((j&&(j.message||j.hint||j.details))||('Request failed ('+r.status+')'));
  return j;
}
async function all(path){const out=[];for(let from=0;from<30000;from+=1000){const rows=await api(path,{headers:{Range:from+'-'+(from+999),'Range-Unit':'items'}});out.push(...rows);if(rows.length<1000)break;}return out;}
const R=()=>window.RM2027&&window.RM2027.state;
function sig(name){const s=R();return s&&s.byName?s.byName.get(norm(name))||null:null;}
function rerenderSelf(k){try{if(window.RM2027&&typeof window.RM2027.go==='function'&&document.body.getAttribute('data-rm-tab')==='rm27'+k)window.RM2027.go(k);}catch(e){}}

/* ================= Transactions ================= */
const OUTCOMES=['Pending','Connected','Left voicemail','Texted','No answer','Other'];
const TRIG={nc:'New Contract',ctc:'Clear to Close'},CALL={nc:'Under Contract Call',ctc:'CTC Call'};
const T={groups:null,err:null,loadedAt:null,filter:'open',type:'all',q:'',open:new Set(),chain:{},timers:{},status:{},removed:[],adding:false};
const MANUAL_DAYS=21; // a hand-added file stays in open outreach this long if no upload has picked it up
const PLACEHOLDER=['none','nonenone','null','nullnull','unknown','unknownunknown','na','nana','tbd','noagent','unassigned','undefined','fsbo'];
const isPlaceholder=v=>{const k=norm(v).replace(/ /g,'');return !k||/^(fsbo|forsalebyowner)+$/.test(k)||PLACEHOLDER.includes(k);};
const tag=(n,name)=>{const m=String(n||'').match(new RegExp('\\[TXN_'+name+':([^\\]]*)\\]','i'));return m?clean(m[1]):'';};
const plain=(n,label)=>{const m=String(n||'').replace(ZW,'').match(new RegExp('(?:^|\\|)\\s*'+label+'\\s*:\\s*([^|\\n]*)','i'));return m?clean(m[1]):'';};
const roleOf=n=>{const r=tag(n,'ROLE').toLowerCase();return r.startsWith('buy')?'Buyer':r.startsWith('list')||r.startsWith('sell')?'Listing':'';};
function phoneFmt(p){p=clean(p);const d=p.replace(/\D/g,'').replace(/^1(?=\d{10}$)/,'');return d.length===10?d.slice(0,3)+'-'+d.slice(3,6)+'-'+d.slice(6):p;}
function outcomeLabel(o){o=clean(o);if(!o)return 'Pending';const l=o.toLowerCase();
  if(OUTCOMES.map(x=>x.toLowerCase()).includes(l))return OUTCOMES.find(x=>x.toLowerCase()===l);
  if(/voicemail|^lm/.test(l))return 'Left voicemail';if(/no answer/.test(l))return 'No answer';if(/text/.test(l))return 'Texted';
  if(/connect|positive|talk|reach|meeting/.test(l))return 'Connected';return 'Other';}
const LIVE=o=>outcomeLabel(o)==='Connected';

async function loadTxn(){
  const since=addDays(todayISO(),-200);
  const [rows,snaps]=await Promise.all([
    all('amanda_activities?act_type=in.(New%20Contract,Clear%20to%20Close,Under%20Contract%20Call,CTC%20Call)&act_date=gte.'+since+'&select=id,agent_name,act_type,act_date,outcome,notes,follow_up_date,created_at,edited_at&order=created_at.asc,id.asc'),
    all('amanda_activities?act_type=eq.Transaction%20Snapshot&act_date=gte.'+addDays(todayISO(),-120)+'&select=notes&order=id.asc')]);
  // Same rule as the Today board: required outreach is what is on the latest uploaded report of each kind.
  const latestIds={nc:new Set(),ctc:new Set()};
  [['ctc','RM-CTC-','RM Excel Import · CTC'],['nc','RM-CONTRACT-','RM Excel Import · New Contract']].forEach(([ms,pre,src])=>{
    const list=snaps.map(r=>({id:tag(r.notes,'ID'),b:tag(r.notes,'BATCH'),src:tag(r.notes,'SOURCE')})).filter(x=>x.id&&x.b.startsWith(pre)&&/^RM-(CTC|CONTRACT)-\d{14}$/.test(x.b)&&x.src===src);
    const latestB=list.reduce((m,x)=>x.b>m?x.b:m,'');list.forEach(x=>{if(x.b===latestB)latestIds[ms].add(x.id);});T.latestBatch=T.latestBatch||{};T.latestBatch[ms]=latestB;});
  // Older uploads could stamp a file's Clear to Close ID onto its New Contract records. Read each one under its own stage.
  const own={nc:new Map(),ctc:new Map()},loanId=/^(?:loan|file)-(.+)-(ctc|new-contract)-(\d+|undated)$/;
  const note=(ms,id)=>{const m=loanId.exec(id);if(m&&(m[2]==='ctc')===(ms==='ctc')&&(own[ms].get(m[1])||'')<id)own[ms].set(m[1],id);};
  snaps.forEach(r=>{const id=tag(r.notes,'ID');note(/-ctc-/.test(id)?'ctc':'nc',id);});
  const ownId=(ms,id)=>{const m=loanId.exec(id);return m&&(m[2]==='ctc')!==(ms==='ctc')&&own[ms].get(m[1])||id;};
  const G=new Map();
  const grp=(ms,id)=>{const k=ms+'|'+id;if(!G.has(k))G.set(k,{key:k,ms,id,client:'',property:'',close:'',lp:'',date:'',removed:false,manual:false,triggers:[],sides:{Buyer:{role:'Buyer',name:'',phone:'',trigger:null,calls:[]},Listing:{role:'Listing',name:'',phone:'',trigger:null,calls:[]}}});return G.get(k);};
  const fill=(g,n)=>{g.client=g.client||tag(n,'CLIENT')||plain(n,'Client')||plain(n,'Buyer');g.property=g.property||tag(n,'PROPERTY')||plain(n,'Property');
    const fc=plain(n,'File note').match(/(\d{4}-\d{2}-\d{2})/);g.close=tag(n,'CLOSE_DATE')||g.close||(fc?fc[1]:'');g.lp=g.lp||tag(n,'LP');
    const b=g.sides.Buyer,l=g.sides.Listing;b.name=b.name||tag(n,'BUYER_AGENT');b.phone=b.phone||tag(n,'BUYER_PHONE');l.name=l.name||tag(n,'LISTING_AGENT');l.phone=l.phone||tag(n,'LISTING_PHONE');};
  rows.forEach(r=>{const n=r.notes||'',raw=tag(n,'ID');if(!raw)return;
    const ms=(r.act_type==='Clear to Close'||r.act_type==='CTC Call')?'ctc':'nc',g=grp(ms,ownId(ms,raw));
    if(r.act_type===TRIG[ms]){
      g.triggers.push(r);
      fill(g,n);g.date=g.date&&g.date<r.act_date?g.date:r.act_date;
      if(/\[TXN_STATUS:(REMOVED|WITHDRAWN|CANCELLED)\]/i.test(n)){g.removed=true;return;}
      if(/^RM Manual/i.test(tag(n,'SOURCE')))g.manual=true;const role=roleOf(n);
      if(role){const s=g.sides[role];s.trigger=r;s.name=s.name||clean(r.agent_name);}
    }else{
      fill(g,n);let role=roleOf(n);
      if(!role){const a=norm(r.agent_name);role=a&&a===norm(g.sides.Listing.name)?'Listing':'Buyer';}
      const s=g.sides[role];s.name=s.name||clean(r.agent_name);s.phone=s.phone||plain(n,'Phone');
      s.calls.push(r);if(!g.date||r.act_date<g.date)g.date=r.act_date;
    }
  });
  // Match each imported side to its current Realtor. A prior agent's call cannot clear it.
  for(const {notes} of snaps){
    const id=tag(notes,'ID'), batch=tag(notes,'BATCH');
    const ms=batch.startsWith('RM-CTC-')?'ctc':'nc';
    if(!latestIds[ms].has(id)||batch!==T.latestBatch[ms])continue;
    const g=grp(ms,id);
    if(g.snapshot)continue;
    g.snapshot=true;
    fill(g,notes);
    for(const role of ['Buyer','Listing']){
      const side=g.sides[role],agent=tag(notes,role+'_AGENT');
      if(!agent)continue;
      if(isPlaceholder(agent)){
        if(side.trigger&&/^RM Added/i.test(tag(side.trigger.notes,'SOURCE')))continue; // added by hand for this file
        side.name='';side.phone='';side.calls=[];continue;
      }
      if(norm(side.name)!==norm(agent))side.phone='';
      side.name=agent;
      side.phone=tag(notes,role+'_PHONE')||side.phone;
      side.calls=side.calls.filter(r=>norm(r.agent_name)===norm(agent));
    }
  }
  const out=[...G.values()].filter(g=>!g.removed&&(g.sides.Buyer.name||g.sides.Listing.name)&&(g.snapshot||g.sides.Buyer.trigger||g.sides.Listing.trigger||g.sides.Buyer.calls.length||g.sides.Listing.calls.length));
  T.removed=[...G.values()].filter(g=>g.removed&&g.date>=addDays(todayISO(),-60));
  out.forEach(g=>{g.inLatest=latestIds[g.ms].has(g.id)||(g.manual&&g.date>=addDays(todayISO(),-MANUAL_DAYS));['Buyer','Listing'].forEach(k=>{const s=g.sides[k];s.calls.sort((a,b)=>String(a.created_at).localeCompare(String(b.created_at)));});});
  T.groups=out;T.loadedAt=new Date().toISOString();T.err=null;return out;
}
function latest(s){return s.calls.length?s.calls[s.calls.length-1]:null;}
function sideState(s){const c=latest(s);if(!s.name)return {needed:false,recorded:true,outcome:'',feedback:'',follow:''};
  const rec=s.calls.some(x=>outcomeLabel(x.outcome)!=='Pending'&&!/\[TXN_STATUS:PROGRESS\]/i.test(x.notes||''));
  return {needed:true,recorded:rec,outcome:c?outcomeLabel(c.outcome):'Pending',feedback:c?plain(c.notes,'Feedback'):'',follow:c&&c.follow_up_date?String(c.follow_up_date).slice(0,10):'',at:c?(c.edited_at||c.created_at):null,attempts:s.calls.length,live:s.calls.some(x=>LIVE(x.outcome))};}
function txnState(g){const b=sideState(g.sides.Buyer),l=sideState(g.sides.Listing);const need=[b,l].filter(x=>x.needed);const done=need.filter(x=>x.recorded).length;
  const follow=[b,l].some(x=>x.needed&&x.follow&&x.follow>=addDays(todayISO(),-30));const complete=done===need.length;
  return {b,l,need:need.length,done,complete,follow,open:(!complete&&g.inLatest)||follow,stale:!complete&&!g.inLatest};}

function waText(g,form){
  const f=form||{};const st=txnState(g);
  const side=(k,label)=>{const s=g.sides[k];if(!s.name)return '';const v=f[k]||{};const o=v.outcome!==undefined?v.outcome:(k==='Buyer'?st.b:st.l).outcome;const fb=v.feedback!==undefined?v.feedback:(k==='Buyer'?st.b:st.l).feedback;
    return label+': '+proper(s.name)+(s.phone?' | '+phoneFmt(s.phone):'')+'\nContact: '+(o||'Pending')+'\nFeedback:'+(clean(fb)?' '+clean(fb):'');};
  const parts=[g.ms==='ctc'?'CLEAR TO CLOSE!':'NEW CONTRACT!','Client: '+clean(g.client),'Property: '+clean(g.property)].join('\n');
  const sides=[side('Buyer','Buyer Agent'),side('Listing','Listing Agent')].filter(Boolean);
  return [parts,...sides].join('\n\n')+(g.close?'\n\nNote: Est close '+g.close:'');
}
async function copyText(text){
  try{if(navigator.clipboard&&window.isSecureContext){await navigator.clipboard.writeText(text);return true;}}catch(e){}
  const ta=document.createElement('textarea');ta.value=text;ta.setAttribute('readonly','');ta.style.cssText='position:fixed;top:-1000px;opacity:0';document.body.appendChild(ta);ta.select();ta.setSelectionRange(0,text.length);
  let ok=false;try{ok=document.execCommand('copy');}catch(e){}ta.remove();return ok;
}

function filtered(){
  const q=norm(T.q);
  return (T.groups||[]).filter(g=>{const st=txnState(g);
    if(T.type!=='all'&&g.ms!==T.type)return false;
    if(T.filter==='open'&&!st.open)return false;
    if(T.filter==='follow'&&!st.follow)return false;
    if(T.filter==='done'&&!(st.complete&&!st.follow))return false;
    // Off the latest report and never finished: not listed. Saved records stay. An open follow-up, or a file opened on purpose, still shows.
    if(st.stale&&!st.follow&&!T.open.has(g.key))return false;
    if(q&&!norm([g.client,g.property,g.sides.Buyer.name,g.sides.Listing.name,g.lp].join(' ')).includes(q))return false;
    return true;}).sort((a,b)=>{const sa=txnState(a),sb=txnState(b);if(sa.open!==sb.open)return sa.open?-1:1;return String(b.date).localeCompare(String(a.date));});
}
function sideHtml(g,k){
  const s=g.sides[k],st=sideState(s);if(!s.name)return '<div class="tx-side empty"><b>'+(k==='Buyer'?'Buyer agent':'Listing agent')+'</b><p class="muted">Not on the report (FSBO or unrepresented).</p><details class="tx-hist"><summary>Add '+(k==='Buyer'?'buyer':'listing')+' agent</summary><form class="tx-fields" data-txaddside="'+esc(g.key+'|'+k)+'"><label>Name<input name="name" required autocomplete="off"></label><label>Phone<input name="phone" type="tel" autocomplete="off"></label><button class="btn sm" type="submit">Add to this file</button></form></details></div>';
  const sg=sig(s.name),id=g.key+'|'+k;
  const lp=sg&&sg.lp?sg.lp:(k==='Buyer'&&g.lp?g.lp:'');
  const meta=[lp?'LP: '+esc(lp):(k==='Buyer'?'No LP assigned':''),sg&&sg.tier?'Tier '+esc(sg.tier):(k==='Buyer'?'No tier':''),sg&&sg.owner&&sg.owner!=='Unassigned'?'RM: '+esc(sg.owner):''].filter(Boolean).join(' · ');
  const priorList=[];s.calls.forEach(c=>(String(c.notes||'').match(/\[TXN_PRIOR:([^\]]*)\]/g)||[]).forEach(t=>priorList.push(t.slice(11,-1))));
  const corr=priorList.length?'<details class="tx-hist"><summary>'+priorList.length+' earlier version'+(priorList.length>1?'s':'')+'</summary><ul>'+priorList.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul></details>':'';
  const hist=s.calls.length>1?'<details class="tx-hist"><summary>'+s.calls.length+' contact attempts</summary><ul>'+s.calls.map(c=>'<li>'+esc(fmtT(c.created_at))+' · '+esc(outcomeLabel(c.outcome))+(plain(c.notes,'Feedback')?' — '+esc(plain(c.notes,'Feedback')):'')+'</li>').join('')+'</ul></details>':'';
  return '<div class="tx-side" data-txside="'+esc(id)+'">'+
    '<div class="tx-who"><b>'+(k==='Buyer'?'Buyer agent':'Listing agent')+'</b> <button type="button" class="lnk" data-txprofile="'+esc(s.name)+'">'+esc(proper(s.name))+'</button>'+
    (s.phone?' · <a href="tel:'+esc(String(s.phone).replace(/[^\d+]/g,''))+'" data-stop>'+esc(phoneFmt(s.phone))+'</a>':'')+'</div>'+
    (meta?'<div class="muted sm">'+meta+'</div>':'')+
    '<div class="tx-fields"><label>Contact<select data-txf="outcome" data-txid="'+esc(id)+'">'+OUTCOMES.map(o=>'<option'+(o===st.outcome?' selected':'')+'>'+o+'</option>').join('')+'</select></label>'+
    '<label class="fb">Feedback<textarea rows="2" data-txf="feedback" data-txid="'+esc(id)+'" placeholder="What did they say? Any next step?">'+esc(st.feedback)+'</textarea></label>'+
    '<label>Follow-up<input type="date" data-txf="follow" data-txid="'+esc(id)+'" value="'+esc(st.follow)+'"></label></div>'+
    '<div class="tx-status muted sm" data-txstatus="'+esc(id)+'">'+(T.status[id]||(st.at?'Saved '+esc(fmtT(st.at)):'Not recorded yet'))+'</div>'+hist+corr+'</div>';
}
function pillHtml(st){return st.complete?(st.follow?'<span class="chip yellow">Follow-up open</span>':'<span class="chip green">Complete</span>'):'<span class="chip'+(st.stale?'':' yellow')+'">'+st.done+' of '+st.need+' agents reached'+'</span>';}
function cardHtml(g){
  const st=txnState(g),open=T.open.has(g.key);
  const pill=pillHtml(st);
  const head='<button type="button" class="tx-head" data-txtoggle="'+esc(g.key)+'" aria-expanded="'+open+'"><span class="tx-type tx-'+g.ms+'">'+(g.ms==='ctc'?'CTC':'New Contract')+'</span>'+
    '<span class="tx-main"><b>'+esc(proper(g.client)||'Client not on report')+'</b><span class="muted">'+esc(g.property||'Property not on report')+(newBuildOf(g)==='YES'?' <span class="chip nb">New build</span>':'')+'</span></span>'+
    '<span class="tx-meta"><span class="muted sm">'+(g.close?'Est close '+esc(fmtD(g.close)):'No est. close')+'</span>'+pill+'</span></button>';
  if(!open)return '<article class="tx-card" data-txcard="'+esc(g.key)+'">'+head+'</article>';
  return '<article class="tx-card open" data-txcard="'+esc(g.key)+'">'+head+'<div class="tx-body"><div class="tx-sides">'+sideHtml(g,'Buyer')+sideHtml(g,'Listing')+'</div>'+
    '<div class="tx-wa"><div class="row"><b>WhatsApp update</b><button type="button" class="btn sm" data-txcopy="'+esc(g.key)+'">Copy for WhatsApp</button></div><pre data-txwa="'+esc(g.key)+'">'+esc(waText(g,formVals(g)))+'</pre></div><p class="tx-foot"><label class="nbPick">New build? <select data-txnb="'+esc(g.key)+'">'+[['','Not answered yet'],['YES','Yes'],['NO','No']].map(o=>'<option value="'+o[0]+'"'+(newBuildOf(g)===o[0]?' selected':'')+'>'+o[1]+'</option>').join('')+'</select></label> <button type="button" class="lnk" data-txremove="'+esc(g.key)+'">Remove withdrawn or duplicate file</button></p></div></article>';
}
function listHtml(){
  if(T.err)return '<p class="err">Transactions could not load — '+esc(T.err)+'. <button class="lnk" data-txreload>Try again</button></p>';
  if(T.filter==='removed')return T.removed.length?T.removed.map(g=>'<article class="tx-card"><div class="tx-head"><span class="tx-type tx-'+g.ms+'">'+(g.ms==='ctc'?'CTC':'New Contract')+'</span><span class="tx-main"><b>'+esc(proper(g.client)||'Client not on report')+'</b><span class="muted">'+esc(g.property||'')+'</span></span><button type="button" class="btn ghost sm" data-txrestore="'+esc(g.key)+'">Put back</button></div></article>').join(''):'<p class="muted">No files removed in the last 60 days.</p>';
  const rows=filtered();
  if(!rows.length)return '<p class="muted">'+(T.filter==='open'?'No open transaction outreach. Upload a New Contract or CTC report above when new files come in.':'No transactions match.')+'</p>';
  const shown=rows.slice(0,T.limit||40);
  return shown.map(cardHtml).join('')+(rows.length>shown.length?'<button class="btn ghost sm" data-txmore>Show '+Math.min(40,rows.length-shown.length)+' more of '+(rows.length-shown.length)+'</button>':'');
}
function countsHtml(){
  const gs=T.groups||[];const c={open:0,follow:0,nc:0,ctc:0};gs.forEach(g=>{const s=txnState(g);if(s.open){c.open++;c[g.ms]++;}if(s.follow)c.follow++;});
  return '<div class="tx-counts"><button type="button" class="tile" data-txfilter="open|all"><b>'+c.open+'</b><span>Open outreach</span></button><button type="button" class="tile" data-txfilter="open|nc"><b>'+c.nc+'</b><span>Open New Contracts</span></button><button type="button" class="tile" data-txfilter="open|ctc"><b>'+c.ctc+'</b><span>Open CTCs</span></button><button type="button" class="tile" data-txfilter="follow|all"><b>'+c.follow+'</b><span>Follow-ups open</span></button></div>';
}
function renderList(){const h=document.getElementById('rm27TxList');if(h)h.innerHTML=listHtml();const c=document.getElementById('rm27TxCounts');if(c)c.innerHTML=countsHtml();}

let importNode=null;
function mountImporter(){
  const slot=document.getElementById('rm27TxUpload');if(!slot)return;
  const host=document.getElementById('view-rm27transactions');
  if(!host||!host.classList.contains('active'))return;
  if(!importNode){
    // The legacy importer creates its view next to the retired Today board.
    // Supply a real connected mount point instead of relying on that deleted anchor.
    let v=document.getElementById('view-txnimports');
    if(!v){v=document.createElement('div');v.id='view-txnimports';v.className='view';host.insertAdjacentElement('afterend',v);}
    try{
      if(!v.dataset.built&&typeof window.rmTxnImportShow==='function')window.rmTxnImportShow();
      importNode=v.querySelector('.rmti-wrap');
    }catch(e){T.importError=e.message;}
    finally{
      v.classList.remove('active');
      host.classList.add('active');
      document.body.setAttribute('data-rm-tab','rm27transactions');
    }
  }
  if(importNode){slot.replaceChildren(importNode);slot.classList.add('ok');}
  else slot.innerHTML='<p class="err">Transaction importer unavailable. <button type="button" data-txreload>Retry</button></p>';
}
async function vTransactions(){
  const stale=!T.loadedAt||Date.now()-new Date(T.loadedAt).getTime()>120000;
  if(!T.groups||(stale&&!Object.keys(T.timers).length&&!Object.values(T.status).some(x=>x==='Saving…'))){try{await loadTxn();}catch(e){T.err=e.message;}}
  setTimeout(mountImporter,0);
  if(T.autoOpen){T.autoOpen=false;const m=filtered();if(m.length)T.open.add(m[0].key);}
  return '<section class="hero slim"><div><h2>Transactions</h2><p class="sub">Record agent outreach and copy your WhatsApp update.</p></div></section>'+
    '<div id="rm27TxCounts">'+countsHtml()+'</div>'+
    '<div class="card tx-upload"><h3 class="sec">Upload a report</h3><div id="rm27TxUpload"></div><details class="tx-hist" id="rm27TxManual"><summary>Add a file that is not on the report</summary>'+manualForm()+'</details><details class="tx-hist" data-txuploads><summary>Recent uploads</summary><div class="rm27-detail-body"><p class="muted">Loading…</p></div></details></div>'+
    '<div class="card"><div class="filters tx-filters"><input type="search" data-txq placeholder="Search client, property or agent" value="'+esc(T.q)+'" aria-label="Search transactions">'+
    '<select data-txsel="filter" aria-label="Status">'+[['open','Open outreach'],['follow','Follow-ups open'],['done','Completed'],['all','All (last 200 days)'],['removed','Removed files']].map(([v,l])=>'<option value="'+v+'"'+(T.filter===v?' selected':'')+'>'+l+'</option>').join('')+'</select>'+
    '<select data-txsel="type" aria-label="Type">'+[['all','New Contracts and CTCs'],['nc','New Contracts'],['ctc','Clear to Close']].map(([v,l])=>'<option value="'+v+'"'+(T.type===v?' selected':'')+'>'+l+'</option>').join('')+'</select></div>'+
    '<div id="rm27TxList">'+listHtml()+'</div></div>'+
    '<p class="fresh">Transactions loaded '+esc(fmtT(T.loadedAt))+' <button class="btn ghost sm" data-txreload>Refresh</button></p>';
}
function manualForm(){
  const i=(n,l,x)=>'<label>'+l+'<input name="'+n+'" autocomplete="off"'+(x||'')+'></label>';
  return '<form data-txmanual><div class="tx-fields"><label>Type<select name="ms"><option value="nc">New Contract</option><option value="ctc">Clear to Close</option></select></label>'+i('client','Client')+i('property','Property')+i('close','Est. close',' type="date"')+i('buyer','Buyer agent')+i('buyerPhone','Buyer agent phone',' type="tel"')+i('listing','Listing agent')+i('listingPhone','Listing agent phone',' type="tel"')+'</div><p class="row"><button class="btn sm" type="submit">Add file</button><span class="err sm" data-txmsg role="status"></span></p></form>';
}
const tagSafe=v=>clean(v).replace(/[\[\]\r\n]/g,' ').trim();
function withMeta(n){try{if(typeof appendRmMeta==='function')return appendRmMeta(n,EMP,'Current Relationship');}catch(e){}return n;}
const fileTags=g=>[['ID',g.id],['CLIENT',g.client],['PROPERTY',g.property],['BUYER_AGENT',g.sides.Buyer.name],['BUYER_PHONE',g.sides.Buyer.phone],['LISTING_AGENT',g.sides.Listing.name],['LISTING_PHONE',g.sides.Listing.phone],['LP',g.lp],['CLOSE_DATE',g.close]].map(([k,v])=>v?'[TXN_'+k+':'+tagSafe(v)+']':'').join('');
async function insertRows(rows){const r=await api('amanda_activities',{method:'POST',headers:{Prefer:'return=representation'},body:rows});if(!Array.isArray(r)||r.length!==rows.length||r.some(x=>!x.id))throw new Error('Save was not confirmed');return r;}
function afterFileChange(key){T.groups=null;try{if(typeof rmInvalidateReads==='function')rmInvalidateReads();}catch(e){}return loadTxn().then(()=>{if(key)T.open.add(key);const s=document.querySelector('[data-txsel="filter"]');if(s)s.value=T.filter;const y=document.querySelector('[data-txsel="type"]');if(y)y.value=T.type;renderList();window.dispatchEvent(new CustomEvent('rm-transaction-saved',{detail:{}}));});}
async function addManual(v){
  const client=tagSafe(v.client),property=tagSafe(v.property),ms=v.ms==='ctc'?'ctc':'nc',side={Buyer:[tagSafe(v.buyer),tagSafe(v.buyerPhone)],Listing:[tagSafe(v.listing),tagSafe(v.listingPhone)]};
  if(!client||!property)throw new Error('Enter the client and the property so the file can be matched to a later upload.');
  if(isPlaceholder(side.Buyer[0])&&isPlaceholder(side.Listing[0]))throw new Error('Enter at least one agent.');
  await loadTxn();
  const same=g=>g.ms===ms&&norm(g.client)===norm(client)&&norm(g.property)===norm(property),dup=(T.groups||[]).find(same)||T.removed.find(same);
  if(dup){T.filter=dup.removed?'removed':'all';T.type='all';T.q='';if(!dup.removed)T.open.add(dup.key);renderList();throw new Error('This file is already in the tracker. It is shown below.');}
  const id=(ms==='ctc'?'clear-to-close-':'new-contract-')+norm(client+' '+property).replace(/ /g,'-').slice(0,110)+'-'+todayISO().replace(/-/g,'');
  const g={id,client,property,lp:'',close:v.close||'',sides:{Buyer:{name:isPlaceholder(side.Buyer[0])?'':side.Buyer[0],phone:side.Buyer[1]},Listing:{name:isPlaceholder(side.Listing[0])?'':side.Listing[0],phone:side.Listing[1]}}};
  const rows=['Buyer','Listing'].filter(k=>g.sides[k].name).map(k=>({agent_name:proper(g.sides[k].name),act_type:TRIG[ms],act_date:todayISO(),outcome:'Pending',follow_up_date:null,notes:withMeta('[TXN_TRIGGER][TXN_STATUS:PENDING][TXN_ROLE:'+k+']'+fileTags(g)+'[TXN_SOURCE:RM Manual '+(ms==='ctc'?'CTC':'New Contract')+' Task]')}));
  await insertRows(rows);
  T.filter='open';T.type='all';T.q='';await afterFileChange(ms+'|'+id);
}
async function addSide(id,name,phone){
  const f=findSide(id);if(!f)throw new Error('Refresh and try again.');const {g,k}=f;name=tagSafe(name);phone=tagSafe(phone);
  if(isPlaceholder(name))throw new Error('Enter the agent’s name.');
  await loadTxn();const now=findSide(id);if(now&&now.s.name)throw new Error('An agent was already added to this file.');
  const file={...g,sides:{...g.sides,[k]:{name,phone}}};
  await insertRows([{agent_name:proper(name),act_type:TRIG[g.ms],act_date:g.date||todayISO(),outcome:'Pending',follow_up_date:null,notes:withMeta('[TXN_TRIGGER][TXN_STATUS:PENDING][TXN_ROLE:'+k+']'+fileTags(file)+'[TXN_SOURCE:RM Added Missing '+k+' Agent]')}]);
  await afterFileChange(g.key);
}
async function setRemoved(g,removed){
  const status='[TXN_STATUS:'+(removed?'REMOVED':'PENDING')+']';
  if(!g.triggers.length){if(!removed)return;const n=g.sides.Buyer.name||g.sides.Listing.name;await insertRows([{agent_name:proper(n),act_type:TRIG[g.ms],act_date:g.date||todayISO(),outcome:'Pending',follow_up_date:null,notes:'[TXN_TRIGGER]'+status+'[TXN_ROLE:'+(g.sides.Buyer.name?'Buyer':'Listing')+']'+fileTags(g)}]);}
  for(const r of g.triggers){const n=String(r.notes||''),notes=/\[TXN_STATUS:[^\]]*\]/i.test(n)?n.replace(/\[TXN_STATUS:[^\]]*\]/i,status):status+n;
    const s=await api('amanda_activities?id=eq.'+encodeURIComponent(r.id),{method:'PATCH',headers:{Prefer:'return=representation'},body:{notes}});if(!Array.isArray(s)||!s[0])throw new Error('Change was not confirmed');}
  if(!removed)T.filter='all';await afterFileChange(removed?null:g.key);
}
function findSide(id){const i=id.lastIndexOf('|');const gk=id.slice(0,i),k=id.slice(i+1);const g=(T.groups||[]).find(x=>x.key===gk);return g?{g,k,s:g.sides[k]}:null;}
function formVals(g){const o={};['Buyer','Listing'].forEach(k=>{const id=g.key+'|'+k;const el=f=>document.querySelector('[data-txid="'+CSS.escape(id)+'"][data-txf="'+f+'"]');const oe=el('outcome');if(oe)o[k]={outcome:oe.value,feedback:(el('feedback')||{}).value||'',follow:(el('follow')||{}).value||''};});return o;}
function updateWa(g){const pre=document.querySelector('[data-txwa="'+CSS.escape(g.key)+'"]');if(pre)pre.textContent=waText(g,formVals(g));}
function setStatus(id,txt,cls){T.status[id]=txt;const el=document.querySelector('[data-txstatus="'+CSS.escape(id)+'"]');if(el){el.textContent=txt;el.className='tx-status sm '+(cls||'muted');}}
function buildNotes(g,k,v,status){
  const s=g.sides[k],type=CALL[g.ms],o=v.outcome,fb=clean(v.feedback);
  const textSent=o==='Texted'||/\btext(ed)?\b|\bsent (a )?text/i.test(fb);
  let n='[TXN_STATUS:'+status+'][TXN_ROLE:'+k+'][TXN_ID:'+g.id+']'+(textSent?'[TXN_TEXT_SENT:Y]':'')+' '+(type==='CTC Call'?'CTC':'NEW CONTRACT')+' · '+k+' agent';
  if(g.client)n+=' | Client: '+clean(g.client);if(g.property)n+=' | Property: '+clean(g.property);if(s.phone)n+=' | Phone: '+clean(s.phone);
  n+=' | Contact: '+o;if(fb)n+=' | Feedback: '+fb.replace(/\|/g,'/');if(g.close)n+=' | File note: Est close '+g.close;
  try{if(typeof appendRmMeta==='function')n=appendRmMeta(n,EMP,'Current Relationship');}catch(e){}
  const nb=v.newBuild||newBuildOf(g);if(nb)n=n.replace(/^((?:\[[A-Z_]+:[^\]]*\])+)/,m=>m+'[NEW_BUILD:'+nb+']');
  return n;
}
// New build or not belongs to the file: any record on it can carry the answer, and the latest answer wins.
const nbTag=n=>(/\[NEW_BUILD:(YES|NO)\]/.exec(n||'')||[])[1]||'';
function newBuildOf(g){
  const rows=(g.triggers||[]).concat(g.sides.Buyer.calls||[],(g.sides.Listing||{}).calls||[]).filter(r=>nbTag(r.notes)).sort((a,b)=>String(a.edited_at||a.created_at||'').localeCompare(String(b.edited_at||b.created_at||'')));
  return rows.length?nbTag(rows[rows.length-1].notes):'';
}
async function setNewBuild(g,value){
  if(!/^(YES|NO)$/.test(value))return;
  const calls=g.sides.Buyer.calls.concat(g.sides.Listing.calls);if(!g.triggers.length&&!calls.length)throw new Error('Log a call on this file first.');
  const rows=(g.triggers.length?g.triggers.concat(calls.filter(r=>nbTag(r.notes))):calls).filter(r=>nbTag(r.notes)!==value);
  for(const r of rows){const n=String(r.notes||''),notes=nbTag(n)?n.replace(/\[NEW_BUILD:(YES|NO)\]/,'[NEW_BUILD:'+value+']'):/^\[TXN_TRIGGER\]/.test(n)?n.replace(/^\[TXN_TRIGGER\]/,'[TXN_TRIGGER][NEW_BUILD:'+value+']'):'[NEW_BUILD:'+value+']'+n;
    const s=await api('amanda_activities?id=eq.'+encodeURIComponent(r.id),{method:'PATCH',headers:{Prefer:'return=representation'},body:{notes}});if(!Array.isArray(s)||!s[0])throw new Error('Change was not confirmed');Object.assign(r,s[0]);}
}
async function saveSide(id,draft){
  const f=findSide(id);if(!f)return;const {g,k,s}=f;const v=draft||formVals(g)[k];if(!v)return;
  const prev=latest(s);
  if(v.outcome==='Pending'){
    if(!prev){if(clean(v.feedback)||v.follow)setStatus(id,'Choose how you contacted them to save','warnc');else setStatus(id,'Not recorded yet');return;}
    setStatus(id,'A recorded contact can be corrected, not cleared — pick the right outcome','warnc');return;
  }
  const attempt=o=>['Left voicemail','No answer','Texted'].includes(o);
  const newAttempt=!prev||(outcomeLabel(prev.outcome)!==v.outcome&&attempt(outcomeLabel(prev.outcome)));
  const body={outcome:v.outcome,notes:buildNotes(g,k,v,'COMPLETE'),follow_up_date:v.follow||null};
  if(prev&&!newAttempt&&outcomeLabel(prev.outcome)===v.outcome&&plain(prev.notes,'Feedback')===clean(v.feedback).replace(/\|/g,'/')&&String(prev.follow_up_date||'').slice(0,10)===(v.follow||''))return;
  const thin=window.RM27Notes&&window.RM27Notes.check({act_type:CALL[g.ms],...body});if(thin){setStatus(id,'Not saved — '+thin,'errc');return;}
  setStatus(id,'Saving…');
  try{
    if(newAttempt){
      const r=await api('amanda_activities',{method:'POST',headers:{Prefer:'return=representation'},body:{agent_name:proper(s.name),act_type:CALL[g.ms],act_date:todayISO(),...body}});
      const row=Array.isArray(r)?r[0]:r;if(!row||!row.id)throw new Error('Save was not confirmed');s.calls.push(row);
    }else{
      // Corrections keep the earlier wording: each replaced outcome/feedback is kept as a [TXN_PRIOR:…] tag (hidden from notes views).
      const priors=(String(prev.notes||'').match(/\[TXN_PRIOR:[^\]]*\]/g)||[]);const oldFb=plain(prev.notes,'Feedback'),oldO=outcomeLabel(prev.outcome);
      if(oldFb!==clean(v.feedback).replace(/\|/g,'/')||oldO!==v.outcome)priors.push('[TXN_PRIOR:'+(fmtT(prev.edited_at||prev.created_at)+' '+oldO+(oldFb?' — '+oldFb:'')).replace(/[\[\]]/g,'').slice(0,400)+']');
      body.notes=body.notes.replace(/^((?:\[[A-Z_]+:[^\]]*\])+)/,m=>m+priors.slice(-10).join(''));
      const r=await api('amanda_activities?id=eq.'+encodeURIComponent(prev.id),{method:'PATCH',headers:{Prefer:'return=representation'},body:{...body,edited_at:new Date().toISOString()}});
      const row=Array.isArray(r)?r[0]:r;if(!row)throw new Error('Save was not confirmed');Object.assign(prev,row);
    }
    if(v.newBuild)await setNewBuild(g,v.newBuild);
    setStatus(id,'Saved '+fmtT(new Date().toISOString()),'okc');
    try{if(typeof _wp18Cache!=='undefined'){_wp18Cache=null;_wp18CacheAt=0;}}catch(e){}
    try{if(typeof rmInvalidateReads==='function')rmInvalidateReads();}catch(e){}
    try{window.dispatchEvent(new CustomEvent('rm-transaction-saved',{detail:{id:g.id,role:k}}));}catch(e){}
    const c=document.getElementById('rm27TxCounts');if(c)c.innerHTML=countsHtml();
    const card=document.querySelector('[data-txcard="'+CSS.escape(g.key)+'"] .tx-head .tx-meta');
    if(card)card.lastChild.outerHTML=pillHtml(txnState(g));
  }catch(e){setStatus(id,'Not saved — '+e.message+'. Your entry is still here; it will retry on your next change.','errc');}
}
function queueSave(id,delay){
  clearTimeout(T.timers[id]);
  const f=findSide(id),draft=f&&formVals(f.g)[f.k];if(!draft)return;
  T.timers[id]=setTimeout(()=>{delete T.timers[id];T.chain[id]=(T.chain[id]||Promise.resolve()).then(()=>saveSide(id,draft)).catch(()=>{});},delay);
}

/* ================= Activity History ================= */
const SYSTEM_TYPE=/snapshot|classification|ownership confirmation|transaction contact override|^lp |data sync|power bi sync/i;
const MEETING_TYPES=new Set(['New Realtor Meeting','Break Breads','Break Bread','Business Planning','Team Meeting','Partner Meeting','Strategic Partner Meeting','Channel Meeting','Retention Meeting','Team / Office Presentation','Co-hosted Event']);
const A={from:null,to:null,q:'',rows:null,err:null,key:'',extra:null};
function contactKind(r){
  if(MEETING_TYPES.has(clean(r.act_type)))return 'other';
  const o=clean(r.outcome).toLowerCase();
  if(!o||/^pending$|completed non-call|updated|batch/.test(o))return 'other';
  if(/\[RX_OUTCOME:(meaningful|no_buyers|service|buyer|positive|ready|referral)\]/.test(r.notes||'')&&!/voicemail/.test(o))return 'live';
  if(/voicemail|^lm\b|^vm\b/.test(o))return 'voicemail';
  if(/no answer|text sent|^texted?$/.test(o))return 'attempt';
  if(/not (?:connected|reached)|unable to (?:connect|reach)|did not (?:connect|reach)|unreachable/.test(o))return 'attempt';
  if(/connect|talk|positive|meaningful|reach|meeting held|meeting scheduled|negative|neutral/.test(o))return 'live';
  return 'other';}
function workKind(r){const t=clean(r.act_type),o=clean(r.outcome).toLowerCase();
  if(MEETING_TYPES.has(t))return /cancel|no.?show|pending/.test(o)?'other':/schedul/.test(o)?'mtgSched':'mtgDone';
  if(/meeting scheduled/.test(o))return 'mtgSched';
  if(['Under Contract Call','CTC Call','Listing Agent Update','Buyer Agent Update','Transaction Update'].includes(t))return 'txn';
  if(['Cold Calls','New Agent Follow-up','4-Week Campaign','Realtor Buddy Referral Ask'].includes(t))return 'newRealtor';
  if(/reconnect|reactivat|needs attention|recovery/i.test(t))return 'react';
  if(t==='Follow-up')return 'follow';
  return 'other';}
// Quick log and the guided form save who did it beside the activity (rm_outreach_log), not in the note text.
const LOGGED_BY=new Map();
function recordedRms(row){
  const by=LOGGED_BY.get(String(row.id));
  const notes=String(row.notes||'');
  if(typeof stripRmMeta==='function'&&stripRmMeta(notes)!==notes&&typeof getRmAttendees==='function')return getRmAttendees(row);
  const tag=notes.match(/\[RM_ATTENDEES:([^\]]+)\]/i)||notes.match(/\[RM_OWNER:([^\]]+)\]/i)||notes.match(/\[TUESDAY_EXECUTOR:([^\]]+)\]/i);
  return tag?tag[1].split(/[+,;]/).map(clean).filter(Boolean):by?[by]:[];
}
async function loadActivity(from,to){
  const [rows,prosp,commit]=await Promise.all([
    all('amanda_activities?act_date=gte.'+from+'&act_date=lte.'+to+'&select=id,agent_name,act_type,act_date,outcome,notes,follow_up_date,created_at&order=act_date.desc,created_at.desc,id.desc'),
    api('rm_prospecting_time?select=day,minutes,rm&day=gte.'+from+'&day=lte.'+to).catch(()=>null),
    api('rm_next_actions?select=id,owner,status,due_date&owner=eq.'+EMP+'&status=in.(open,in_progress)').catch(()=>null)
  ]);
  const logged=rows.filter(r=>!SYSTEM_TYPE.test(r.act_type||'')&&!/\[TXN_TRIGGER\]/.test(r.notes||'')&&!['New Contract','Clear to Close'].includes(r.act_type));
  // The Reconnect form exists only on Amanda's tracker, so what it saves is hers unless another name is on it.
  logged.forEach(r=>{if(/\[RX_OUTCOME:/.test(r.notes||'')&&!recordedRms(r).length)LOGGED_BY.set(String(r.id),EMP);});
  const ask=logged.filter(row=>!recordedRms(row).length).map(row=>row.id);
  for(let i=0;i<ask.length;i+=150)(await api('rm_outreach_log?select=activity_id,employee&activity_id=in.('+ask.slice(i,i+150).join(',')+')').catch(()=>[])).forEach(x=>{if(x.employee)LOGGED_BY.set(String(x.activity_id),clean(x.employee));});
  const mine=[],unassigned=[];
  logged.forEach(row=>{
    const people=recordedRms(row);
    if(!people.length)unassigned.push(row);
    else if(people.some(person=>person.toLowerCase()===EMP.toLowerCase()))mine.push(row);
  });
  return {mine,unassigned,prosp,commit};
}
// Which file an update was about: client, property and the status she picked are saved with it.
function fileLine(n){const t=k=>clean((new RegExp('\\['+k+':([^\\]]*)\\]').exec(String(n||''))||[])[1]);return [t('TXN_CLIENT'),t('TXN_PROPERTY'),t('UPDATE_KIND')].filter(Boolean).join(' · ');}
function historyRows(rows){
  return rows.map(r=>{
    const raw=typeof stripRmMeta==='function'?stripRmMeta(r.notes):r.notes;
    // Older records may put the note on the same line as the checklist.
    const intake=/^\s*(?:⏳\s*)?INTAKE PENDING\s*\{[^{}]*\}\s*/i.exec(clean(raw));
    const notes=cleanNote(intake?clean(raw).slice(intake[0].length):raw);
    const who=recordedRms(r).join(' + ');
    const nb=nbTag(r.notes);
    return '<article class="card"><b>'+esc(r.act_type)+'</b> · '+esc(fmtD(r.act_date))+(nb==='YES'?' <span class="chip nb">New build</span>':'')+
      (r.agent_name?' · <button class="lnk" data-txprofile="'+esc(r.agent_name)+'">'+esc(proper(r.agent_name))+'</button>':'')+
      (fileLine(r.notes)?'<p class="muted">'+esc(fileLine(r.notes))+'</p>':'')+(r.outcome?'<p>'+esc(r.outcome)+'</p>':'')+(notes?'<p>'+esc(window.RM27Notes?window.RM27Notes.plain(notes):notes)+'</p>':'')+
      (intake?'<small>Intake checklist pending</small><br>':'')+
      (r.follow_up_date?'<p>Follow-up due '+esc(fmtD(r.follow_up_date))+'</p>':'')+
      (who?'<small>'+esc(who)+'</small>':'')+'</article>';
  }).join('');
}
function summary(rows){const c={live:0,voicemail:0,attempt:0,other:0,txn:0,newRealtor:0,react:0,mtgDone:0,mtgSched:0,follow:0,cold:0};
  rows.forEach(r=>{c[contactKind(r)]++;const w=workKind(r);if(w!=='other')c[w]++;if(r.act_type==='Cold Calls')c.cold++;});return c;}
function cleanNote(n){return clean(String(n||'').replace(/\[2027 guided outreach\]\s*(?:Outcome:\s*)?/i,'').replace(/Reason documented:\s*Unknown\b/i,'').replace(/\[[A-Z0-9_]+(?::[^\]]*)?\]/g,'')).replace(/\s{2,}/g,' ');}
const TILE_PICK={calls:r=>['live','voicemail','attempt'].includes(contactKind(r)),cold:r=>r.act_type==='Cold Calls'};
function tileRows(k,rows){return rows.filter(TILE_PICK[k]||(['live','voicemail','attempt'].includes(k)?r=>contactKind(r)===k:r=>workKind(r)===k));}
async function vActivity(){
  const t=todayISO();A.from=A.from||t;A.to=A.to||t;
  let log;
  try{log=await loadActivity(A.from,A.to);}catch(e){return '<h2>Activity History</h2><p class="err">Activity could not load — '+esc(e.message)+'. <button class="lnk" data-actreload>Try again</button></p>';}
  const c=summary(log.mine);
  const pm=log.prosp?log.prosp.filter(x=>x.rm===EMP).reduce((a,x)=>a+Number(x.minutes||0),0):null;
  const commits=log.commit?log.commit.length:null;
  // Each number opens the entries behind it, right under the tiles.
  const inner=(n,l,sub)=>'<b>'+n+'</b><span>'+l+'</span>'+(sub?'<span class="muted sm">'+sub+'</span>':'');
  const tile=(n,l,sub,pick)=>pick?'<button type="button" class="tile" data-acttile="'+pick+'" aria-expanded="false">'+inner(n,l,sub)+'</button>':'<div class="tile static">'+inner(n,l,sub)+'</div>';
  A.mine=log.mine;
  let goalCold=0,goalMin=0,goalsKnown=true;
  // Use the same approved availability and holiday calendar as Today, including partial days.
  if(window.RM2027&&window.RM2027.state&&!window.RM2027.state.loaded)await window.RM2027.load();
  for(let d=A.from;d<=A.to;d=addDays(d,1)){const f=window.RM2027?.availability?.(d);if(f==null){goalsKnown=false;break;}if(d>='2026-12-30'){goalCold+=Math.ceil(25*f);goalMin+=Math.round(60*f);}}
  const target=n=>goalsKnown&&n?' / '+n:'',goalSub=!goalsKnown?'Goal unavailable':goalCold?'Adjusted working-day goal':'No goal for these dates';
  return '<section class="hero slim"><div><h2>Activity History</h2><p class="sub">Recorded work for the selected dates.</p></div></section>'+
   '<div class="card"><div class="filters act-filters"><button class="btn ghost sm" data-actday="-1" aria-label="Previous day">‹</button><label>From <input type="date" data-actf="from" value="'+A.from+'" max="'+t+'"></label><label>To <input type="date" data-actf="to" value="'+A.to+'" max="'+t+'"></label><button class="btn ghost sm" data-actday="1" aria-label="Next day"'+(A.to>=t?' disabled':'')+'>›</button><button class="btn ghost sm" data-actday="0">Today</button></div></div>'+
   '<section class="card"><h3>Amanda’s logged activity ('+log.mine.length+')</h3>'+(historyRows(log.mine)||'<p>No activity attributed to Amanda for these dates.</p>')+'</section>'+
   (log.unassigned.length?'<details class="card"><summary>We can’t tell who logged these ('+log.unassigned.length+')</summary>'+historyRows(log.unassigned)+'</details>':'')+
   '<div class="card activity-summary"><h3 class="sec">Contact results</h3><div class="grid4">'+tile(c.live,'Live conversations','','live')+tile(c.voicemail,'Voicemails','','voicemail')+tile(c.attempt,'No answer / text only','','attempt')+tile(c.live+c.voicemail+c.attempt,'Total call attempts','live + voicemail + no answer','calls')+'</div><div data-acttilelist></div>'+
   '</div><details class="card"'+(c.mtgDone||c.mtgSched?' open':'')+'><summary>Work completed and prospecting</summary><div class="grid4">'+tile(c.newRealtor,'New Realtor outreach','','newRealtor')+tile(c.react,'Reactivation outreach','','react')+tile(c.txn,'Transaction outreach','','txn')+tile(c.follow,'Follow-ups completed','','follow')+tile(c.mtgSched,'Meetings scheduled','','mtgSched')+tile(c.mtgDone,'Meetings completed','','mtgDone')+
     tile(c.cold+target(goalCold),'Cold-call attempts',goalSub,'cold')+tile(pm==null?'—':pm+target(goalMin),'Prospecting minutes',goalSub)+'</div><div data-acttilelist></div></details>'+
   (commits!=null?'<p class="muted sm">Outstanding commitments right now: <b>'+commits+'</b> <button class="lnk" data-go27="today">Open Today\'s Work</button></p>':'');
}

/* ================= Recent uploads (loads when opened on Transactions) ================= */
async function recentUploads(){
  const [pbi,batches]=await Promise.allSettled([
    api('powerbi_import_log?select=imported_at,source_app,rows_processed,errors&order=imported_at.desc&limit=5'),
    all('amanda_activities?act_type=eq.Transaction%20Snapshot&act_date=gte.'+addDays(todayISO(),-120)+'&select=notes,created_at&order=id.asc')
  ]);
  let pbiHtml;
  if(pbi.status==='fulfilled'){const r=pbi.value||[];pbiHtml=r.length?'<div class="tw"><table><thead><tr><th>Uploaded</th><th>Source</th><th>Records</th><th>Errors</th></tr></thead><tbody>'+r.map(x=>'<tr><td>'+esc(fmtT(x.imported_at))+'</td><td>'+esc(String(x.source_app||'').split(';')[0])+'</td><td>'+esc(x.rows_processed??'—')+'</td><td>'+(x.errors&&String(x.errors)!=='0'&&String(x.errors)!=='[]'?'<span class="err">'+esc(String(x.errors).slice(0,120))+'</span>':'None')+'</td></tr>').join('')+'</tbody></table></div>':'<p class="muted">No Power BI upload on record.</p>';}
  else pbiHtml='<p class="err">Unavailable — '+esc(pbi.reason&&pbi.reason.message)+'</p>';
  let txHtml;
  if(batches.status==='fulfilled'){const by=new Map();(batches.value||[]).forEach(r=>{const b=tag(r.notes,'BATCH');if(!b||/^MANUAL/i.test(b))return;const x=by.get(b)||{b,kind:/CTC/i.test(b)?'Clear to Close':'New Contract',n:0,at:r.created_at};x.n++;if(r.created_at>x.at)x.at=r.created_at;by.set(b,x);});
    const list=[...by.values()].sort((a,b)=>String(b.at).localeCompare(String(a.at))).slice(0,10);
    txHtml=list.length?'<div class="tw"><table><thead><tr><th>Uploaded</th><th>Report</th><th>Transactions in file</th></tr></thead><tbody>'+list.map(x=>'<tr><td>'+esc(fmtT(x.at))+'</td><td>'+esc(x.kind)+'</td><td>'+x.n+'</td></tr>').join('')+'</tbody></table></div><p class="muted sm">Duplicate rows skipped and new outreach created are shown on screen right after each upload.</p>':'<p class="muted">No transaction uploads in the last 120 days.</p>';}
  else txHtml='<p class="err">Unavailable — '+esc(batches.reason&&batches.reason.message)+'</p>';
  return '<h4>New Contract and CTC reports</h4>'+txHtml+'<h4>Power BI</h4>'+pbiHtml;
}

/* ================= events ================= */
document.addEventListener('click',async e=>{
  const t=e.target;if(!t.closest||!t.closest('.rm27'))return;
  const tg=t.closest('[data-txtoggle]');if(tg){const k=tg.dataset.txtoggle;T.open.has(k)?T.open.delete(k):T.open.add(k);const g=(T.groups||[]).find(x=>x.key===k);const card=tg.closest('[data-txcard]');if(g&&card)card.outerHTML=cardHtml(g);return;}
  const cp=t.closest('[data-txcopy]');if(cp){const g=(T.groups||[]).find(x=>x.key===cp.dataset.txcopy);if(!g)return;const ok=await copyText(waText(g,formVals(g)));const old=cp.textContent;cp.textContent=ok?'Copied ✓':'Copy failed — select the text';setTimeout(()=>{cp.textContent=old;},1800);if(ok)toast_('WhatsApp update copied','success');return;}
  const pf=t.closest('[data-txprofile]');if(pf){e.preventDefault();if(window.RM2027&&window.RM2027.openProfile)window.RM2027.openProfile(pf.dataset.txprofile);return;}
  const fl=t.closest('[data-txfilter]');if(fl){const [f,ty]=fl.dataset.txfilter.split('|');T.filter=f;T.type=ty;T.q='';document.querySelectorAll('[data-txq]').forEach(i=>i.value='');document.querySelectorAll('[data-txsel="filter"]').forEach(s=>s.value=f);document.querySelectorAll('[data-txsel="type"]').forEach(s=>s.value=ty);T.limit=40;renderList();return;}
  const rm=t.closest('[data-txremove]');if(rm){const g=(T.groups||[]).find(x=>x.key===rm.dataset.txremove);if(!g||!window.confirm('Remove '+(proper(g.client)||'this file')+' from transaction outreach? Calls already logged are kept, and you can put it back from “Removed files”.'))return;rm.disabled=true;try{await setRemoved(g,true);toast_('File removed from outreach','success');}catch(e){rm.disabled=false;toast_('Not removed: '+e.message,'error');}return;}
  const rs=t.closest('[data-txrestore]');if(rs){const g=T.removed.find(x=>x.key===rs.dataset.txrestore);if(!g)return;rs.disabled=true;try{await setRemoved(g,false);toast_('File is back in Transactions','success');}catch(e){rs.disabled=false;toast_('Not restored: '+e.message,'error');}return;}
  if(t.closest('[data-txmore]')){T.limit=(T.limit||40)+40;renderList();return;}
  if(t.closest('[data-txreload]')){T.groups=null;rerenderSelf('transactions');return;}
  if(t.closest('[data-actreload]')){A.rows=null;rerenderSelf('activity');return;}
  const at=t.closest('[data-acttile]');if(at){
    const card=at.closest('.card'),list=card.querySelector('[data-acttilelist]'),open=at.getAttribute('aria-expanded')==='true';
    card.querySelectorAll('[data-acttile]').forEach(x=>x.setAttribute('aria-expanded','false'));
    if(open){list.innerHTML='';return;}
    at.setAttribute('aria-expanded','true');const rows=tileRows(at.dataset.acttile,A.mine||[]);
    list.innerHTML='<h3 style="margin:14px 0 8px">'+esc(at.querySelector('span').textContent)+' ('+rows.length+')</h3>'+(historyRows(rows)||'<p class="muted">None for these dates.</p>');list.scrollIntoView({behavior:'smooth',block:'nearest'});return;}
  const ad=t.closest('[data-actday]');if(ad){const n=+ad.dataset.actday,today=todayISO();if(n===0){A.from=A.to=today;}else{const d=addDays(A.from,n);if(d>today)return;A.from=A.to=d;}A.rows=null;rerenderSelf('activity');return;}
  const g27=t.closest('[data-go27]');if(g27){window.RM2027.go(g27.dataset.go27);return;}
},true);
document.addEventListener('submit',async e=>{
  const f=e.target;if(!f.matches||!f.matches('[data-txmanual],[data-txaddside]'))return;
  e.preventDefault();e.stopPropagation();const b=f.querySelector('[type=submit]'),msg=f.querySelector('[data-txmsg]'),v=Object.fromEntries(new FormData(f));
  if(b.disabled)return;b.disabled=true;if(msg)msg.textContent='';
  try{if(f.dataset.txaddside)await addSide(f.dataset.txaddside,v.name,v.phone);else{await addManual(v);f.reset();f.closest('details').open=false;}toast_('Added','success');}
  catch(err){if(msg)msg.textContent=err.message;else toast_('Not added: '+err.message,'error');}finally{b.disabled=false;}
},true);
document.addEventListener('change',e=>{
  const t=e.target;if(!t.closest||!t.closest('.rm27'))return;
  if(t.matches('[data-txf]')){const f=findSide(t.dataset.txid);if(f)updateWa(f.g);queueSave(t.dataset.txid,t.dataset.txf==='feedback'?0:150);return;}
  if(t.matches('[data-txnb]')){const g=(T.groups||[]).find(x=>x.key===t.dataset.txnb),v=t.value;if(!g||!v){if(g)t.value=newBuildOf(g);return;}t.disabled=true;setNewBuild(g,v).then(()=>toast_(v==='YES'?'Tagged as a new build':'Marked as not a new build','success'),err=>toast_('Not saved: '+err.message,'error')).finally(()=>{const c=document.querySelector('[data-txcard="'+CSS.escape(g.key)+'"]');if(c&&!c.contains(document.activeElement&&document.activeElement.matches('input,textarea')?document.activeElement:null))c.outerHTML=cardHtml(g);else t.disabled=false;});return;}
  if(t.matches('[data-txsel]')){T[t.dataset.txsel]=t.value;T.limit=40;renderList();return;}
  if(t.matches('[data-actf]')){A[t.dataset.actf]=t.value;if(A.from>A.to){if(t.dataset.actf==='from')A.to=A.from;else A.from=A.to;}A.rows=null;rerenderSelf('activity');return;}
});
let qt;
document.addEventListener('input',e=>{
  const t=e.target;if(!t.closest||!t.closest('.rm27'))return;
  if(t.matches('[data-txf="feedback"]')){const f=findSide(t.dataset.txid);if(f)updateWa(f.g);setStatus(t.dataset.txid,'Typing…');queueSave(t.dataset.txid,1200);return;}
  if(t.matches('[data-txq]')){clearTimeout(qt);qt=setTimeout(()=>{T.q=t.value;T.limit=40;renderList();},200);return;}
});
// Unsaved typing is flushed before the page is hidden.
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')Object.keys(T.timers).forEach(id=>queueSave(id,0));});

document.addEventListener('toggle',e=>{const d=e.target;if(!d.matches||!d.matches('[data-txuploads]')||!d.open)return;
  const b=d.querySelector('div');recentUploads().then(h=>{b.innerHTML=h;}).catch(x=>{b.innerHTML='<p class="err">Unavailable — '+esc(x.message)+'</p>';});},true);
// The importer keeps its own duplicate checks; afterwards the cards reload from the saved records.
(function wrapImport(){let n=0;const t=setInterval(()=>{const f=window.rmTxnDoImport;if(typeof f==='function'&&!f.__rm27){const w=async function(){const r=await f.apply(this,arguments);try{await loadTxn();renderList();}catch(e){}return r;};w.__rm27=true;window.rmTxnDoImport=w;clearInterval(t);}else if(++n>80)clearInterval(t);},250);})();
// Old links to the separate import page now open the Transactions section.
(function redirectImportPage(){let n=0;const t=setInterval(()=>{const f=window.rmTxnImportShow;if(typeof f==='function'&&!f.__rm27&&window.RM2027){const w=function(){if(importNode&&window.RM2027)return window.RM2027.go('transactions');return f.apply(this,arguments);};w.__rm27=true;window.rmTxnImportShow=w;clearInterval(t);}else if(++n>80)clearInterval(t);},250);})();

// Open transaction calls for Today's Work: every agent side on the latest uploaded report without recorded outreach.
async function openTransactionCalls(){
  if(!T.groups||!T.loadedAt||Date.now()-new Date(T.loadedAt).getTime()>45000)await loadTxn();
  const out=[];(T.groups||[]).forEach(g=>{if(!g.inLatest)return;['Buyer','Listing'].forEach(k=>{const s=g.sides[k],st=sideState(s);if(st.needed&&!st.recorded)out.push({kind:g.ms==='ctc'?'ctc':'contract',agent:proper(s.name),role:k,client:g.client,property:g.property,closeDate:g.close,id:g.id});});});
  return out;
}
// Quick log: open transaction calls, saved through the same path as the Transactions page.
async function quickCalls(){
  if(!T.groups||!T.loadedAt||Date.now()-new Date(T.loadedAt).getTime()>45000)await loadTxn();
  const out=[];(T.groups||[]).forEach(g=>{if(!g.inLatest)return;['Buyer','Listing'].forEach(k=>{const s=g.sides[k],st=sideState(s);if(st.needed&&!st.recorded)out.push({id:g.key+'|'+k,kind:g.ms,role:k,agent:proper(s.name),phone:s.phone,client:g.client,property:g.property,newBuild:newBuildOf(g)});});});
  return out;
}
async function quickSaveCall(id,v){
  if(!findSide(id))await loadTxn();if(!findSide(id))throw new Error('This file is no longer on the latest report. Refresh and try again.');
  await saveSide(id,v);const said=T.status[id]||'';if(!/^Saved/.test(said))throw new Error(said.replace(/^Not saved — /,'').replace(/ Your entry is still here.*$/,'')||'Save was not confirmed');
}
window.RM27Sections={transactions:vTransactions,activity:vActivity,quickCalls,quickSaveCall,newBuildOf:n=>nbTag(n),
  openTransactionCalls,
  filterType:k=>{T.q='';T.type=k;T.filter='open';T.limit=40;},
  // The one place transaction calls are logged: older links and the Log form's CTC / Under Contract choices land here.
  log:(type,agent)=>{T.q=clean(agent||'');T.filter=agent?'all':'open';T.type=/ctc/i.test(type||'')?'ctc':/contract/i.test(type||'')?'nc':'all';T.limit=40;T.autoOpen=!!agent;return window.RM2027.go('transactions');},
  focus:q=>{T.q=clean(q);T.filter='all';T.type='all';T.limit=40;T.autoOpen=true;},
  _test:{mountImporter,saveSide,waText,txnState,outcomeLabel,phoneFmt,loadTxn,filtered,contactKind,workKind,state:T,act:A,buildNotes}};
})();
