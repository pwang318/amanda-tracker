/*
 * Amanda · Reactivation portfolio on the Today page, plus the Director's Power BI reconciliation control.
 * Data comes from the shared reconciliation ledger (ui/powerbi-reactivation.js). Reactivation counts are
 * kept apart from production and development counts on purpose.
 */
(function(){
 'use strict';
 const R=window.CTReactivation;if(!R)return;
 const $=id=>document.getElementById(id);
 const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const today=()=>R.isoDay(new Date());
 const fmt=d=>{if(!d)return '—';const x=new Date(String(d).slice(0,10)+'T12:00:00');return isNaN(x)?String(d):x.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});};
 const api={
  get:path=>sbFetch(path,{headers:{}}),
  post:(path,body)=>sbFetch(path+(path.includes('?')?'':'?select=*'),{method:'POST',prefer:'return=representation',body:JSON.stringify(body)}),
  patch:(path,body)=>sbFetch(path,{method:'PATCH',prefer:'return=representation',body:JSON.stringify(body)})
 };
 const isDirector=()=>document.body.classList.contains('rm-director-route')||/director/i.test(location.hash);
 const meaningful=a=>{try{if(typeof window.isMeaningfulAmandaContact==='function')return window.isMeaningfulAmandaContact(a);if(typeof isMeaningfulOutcome==='function')return isMeaningfulOutcome(a.outcome,[],a.act_type);}catch(e){}return /connected|positive|talked|spoke|meaningful/i.test(String(a.outcome||''));};
 let state={loaded:false,rows:[],error:'',at:0},loading=null,filter='all';

 async function load(force){
  if(loading)return loading;
  if(!force&&state.loaded&&Date.now()-state.at<60000)return state;
  loading=(async()=>{
   const q=encodeURIComponent;
   const [ledger,tasks]=await Promise.all([
    api.get('rm_work_queue?select=id,agent_name,agent_key,status,reason,tier,priority_score,created_at&owner=eq.'+q(R.LEDGER_OWNER)+'&status=in.(reactivation,ready_for_lp,reactivated)&order=priority_score.desc&limit=2000'),
    api.get('rm_work_queue?select=id,agent_name,work_date,status,completed_at&owner=eq.Amanda&source=eq.'+q(R.SOURCE)+'&order=work_date.asc&limit=4000')
   ]);
   if(!Array.isArray(ledger)||!Array.isArray(tasks))throw Error('Reactivation records could not be read');
   const names=[...new Set(ledger.map(r=>r.agent_name))];
   let assignments=[],profiles=[],acts=[],leads=[];
   if(names.length){
    const since=ledger.map(r=>String(R.parseLedger(r).reassigned_at||r.created_at||'').slice(0,10)).filter(Boolean).sort()[0]||today();
    const lookback=R.isoDay(new Date(Date.now()-400*86400000));
    [assignments,profiles,acts,leads]=await Promise.all([
     api.get('agent_assignments?select=agent_name,lp,rm,level,closed_past_year&lp=neq.__REMOVED__&limit=5000'),
     api.get('agent_profiles?select=agent_name,email,phone,address,birthday,personal_notes,powerbi_level,closes_past_year,total_leads_past_year,latest_lead_date,latest_close_date,last_meaningful_contact_date,brokerage&limit=5000'),
     api.get('amanda_activities?select=id,agent_name,act_type,act_date,outcome,notes,follow_up_date&act_date=gte.'+lookback+'&order=act_date.desc&limit=10000'),
     api.get('velocify_leads?select=referral_partner_name,status,date_added,buyer_name&date_added=gte.'+since+'&order=date_added.desc&limit=1000').catch(()=>[])
    ]);
   }
   const by=(list,field)=>{const m=new Map();(list||[]).forEach(x=>{const k=R.canonicalKey(x[field]);if(!k)return;if(!m.has(k))m.set(k,[]);m.get(k).push(x);});return m;};
   const aBy=by(assignments,'agent_name'),pBy=by(profiles,'agent_name'),actBy=by(acts,'agent_name'),leadBy=by(leads,'referral_partner_name'),taskBy=by(tasks,'agent_name');
   const seen=new Set(),rows=[];
   ledger.forEach(l=>{
    const k=R.canonicalKey(l.agent_name);if(seen.has(k))return;seen.add(k);
    const entry=R.parseLedger(l),asg=(aBy.get(k)||[])[0]||{},p=(pBy.get(k)||[])[0]||{};
    if(l.status!=='reactivated'&&asg.rm&&asg.rm!=='Amanda')return; // ownership changed elsewhere; Amanda no longer owns it
    const history=(actBy.get(k)||[]).map(a=>Object.assign({},a,{_meaningful:meaningful(a)}));
    const st=R.stageFor(entry,l,history,leadBy.get(k)||[]);
    const t=(taskBy.get(k)||[]),open=t.filter(x=>x.status==='open').sort((a,b)=>String(a.work_date).localeCompare(String(b.work_date)));
    const latestAct=[p.latest_close_date&&('Last closing '+fmt(p.latest_close_date)),p.latest_lead_date&&('last lead '+fmt(p.latest_lead_date))].filter(Boolean).join(' · ')||(entry.latest_close?'Last closing '+fmt(entry.latest_close):entry.latest_lead?'Last lead '+fmt(entry.latest_lead):'No production on file');
    let next='';
    if(l.status==='reactivated')next='Reactivated · now with '+(asg.lp||entry.reintroduced_lp||'LP');
    else if(l.status==='ready_for_lp')next='Introduce to an LP with a joint call or meeting, then record the reintroduction.';
    else if(open.length&&open[0].work_date<today())next='Overdue outreach (planned '+fmt(open[0].work_date)+'): reach them and log the conversation.';
    else if(open.length)next=(open[0].work_date===today()?'Outreach due today':'Outreach planned '+fmt(open[0].work_date))+': have a real conversation.';
    else if(st.meaningful===0)next='Follow up until you have a real conversation; voicemails and unanswered texts do not count.';
    else if(st.meaningful===1)next='Second meaningful touch: learn their current buyer pipeline.';
    else next='Relationship rebuilding: when they are ready, mark ready for LP introduction.';
    rows.push({name:l.agent_name,ledger:l,entry,assignment:asg,profile:p,stage:st,open,tasks:t,history,leads:leadBy.get(k)||[],latestAct,next,
     level:entry.historical_level||p.powerbi_level||asg.level||'',score:Number(l.priority_score||0),
     isNew:Date.now()-Date.parse(entry.reassigned_at||l.created_at||0)<7*86400000});
   });
   rows.sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name));
   state={loaded:true,rows,error:'',at:Date.now()};return state;
  })().catch(e=>{state=Object.assign({},state,{error:e.message||String(e)});return state;}).finally(()=>{loading=null;});
  return loading;
 }

 const METRICS=[
  ['all','Reactivation accounts',r=>r.ledger.status!=='reactivated'],
  ['new','Newly reassigned',r=>r.isNew&&r.ledger.status!=='reactivated'],
  ['due','Outreach due today',r=>r.open.some(t=>t.work_date===today())],
  ['overdue','Overdue follow-ups',r=>r.open.some(t=>t.work_date<today())],
  ['meaningful','Meaningful conversations',r=>r.stage.meaningful>0&&r.ledger.status!=='reactivated'],
  ['rebuilding','Being rebuilt',r=>r.stage.stage==='Rebuilding'],
  ['ready','Ready for LP introduction',r=>r.ledger.status==='ready_for_lp'],
  ['reactivated','Successfully reactivated',r=>r.ledger.status==='reactivated'],
  ['referrals','Verified new referrals',r=>r.stage.referrals>0]
 ];
 function count(key){const m=METRICS.find(x=>x[0]===key);if(key==='referrals')return state.rows.reduce((s,r)=>s+r.stage.referrals,0);return state.rows.filter(m[2]).length;}

 function css(){
  if($('rmReactCss'))return;const s=document.createElement('style');s.id='rmReactCss';
  s.textContent='#rmReactivationToday{margin:12px 0 16px;border:1px solid #e1d7f4;border-left:4px solid #2f7d6d;border-radius:14px;background:#fff;padding:14px 16px;box-shadow:0 5px 16px rgba(70,55,110,.04)}'+
  '#rmReactivationToday .rx-head{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap}#rmReactivationToday .rx-title{font:850 15px Arial;color:#24144f}#rmReactivationToday .rx-sub{font-size:11.5px;color:#6d6280;margin-top:2px;max-width:560px}'+
  '#rmReactivationToday .rx-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin-top:12px}#rmReactivationToday .rx-tile{all:unset;box-sizing:border-box;cursor:pointer;border:1px solid #e8e1f2;border-radius:11px;padding:10px 12px;background:#fbfafe;display:flex;flex-direction:column;gap:3px;min-height:62px}'+
  '#rmReactivationToday .rx-tile:hover,#rmReactivationToday .rx-tile:focus-visible{border-color:#2f7d6d;background:#f1faf7;outline:2px solid #2f7d6d;outline-offset:1px}#rmReactivationToday .rx-tile strong{font:850 22px Arial;color:#1f5f52}#rmReactivationToday .rx-tile span{font-size:11px;font-weight:700;color:#584a6e}#rmReactivationToday .rx-tile.warn strong{color:#b0452c}'+
  '#rmReactivationToday .rx-btn{border:1px solid #cfc3e6;background:#fff;color:#4b2f7f;border-radius:9px;padding:7px 11px;font:800 11.5px Arial;cursor:pointer;min-height:34px}#rmReactivationToday .rx-btn.primary{background:#2f7d6d;border-color:#2f7d6d;color:#fff}'+
  '#rmReactDrawer{position:fixed;inset:0;z-index:9000;background:rgba(30,20,50,.38);display:flex;justify-content:flex-end}#rmReactDrawer .rx-panel{width:min(720px,100%);height:100%;overflow:auto;background:#fff;padding:18px 18px 40px;box-shadow:-10px 0 30px rgba(0,0,0,.15)}'+
  '#rmReactDrawer .rx-top{display:flex;justify-content:space-between;align-items:center;gap:10px;position:sticky;top:-18px;background:#fff;padding:8px 0 10px;z-index:1}#rmReactDrawer h2{font:850 17px Arial;color:#24144f;margin:0}#rmReactDrawer .rx-chips{display:flex;gap:6px;flex-wrap:wrap;margin:4px 0 12px}'+
  '#rmReactDrawer .rx-chip{border:1px solid #ddd3ee;background:#fff;border-radius:999px;padding:5px 10px;font:700 11px Arial;color:#4b3a66;cursor:pointer}#rmReactDrawer .rx-chip.on{background:#2f7d6d;color:#fff;border-color:#2f7d6d}'+
  '#rmReactDrawer .rx-card{border:1px solid #e8e1f2;border-radius:12px;padding:12px 13px;margin-bottom:10px}#rmReactDrawer .rx-card h3{margin:0;font:850 14px Arial;color:#2b1a52;display:flex;gap:8px;align-items:center;flex-wrap:wrap}'+
  '#rmReactDrawer .rx-badge{font:800 10px Arial;border-radius:999px;padding:3px 8px;background:#efe8fa;color:#57388c}#rmReactDrawer .rx-badge.stage{background:#e6f4f0;color:#1f5f52}'+
  '#rmReactDrawer dl{display:grid;grid-template-columns:150px 1fr;gap:4px 10px;margin:9px 0;font-size:12px}#rmReactDrawer dt{color:#7a6d8d;font-weight:700}#rmReactDrawer dd{margin:0;color:#2e2440;overflow-wrap:anywhere}'+
  '#rmReactDrawer .rx-notes{border:1px solid #e3eee9;background:#fbfdfc;border-radius:10px;padding:9px 11px;margin:6px 0;font-size:12px;color:#2e2440}#rmReactDrawer .rx-notes p{margin:5px 0;line-height:1.45}#rmReactDrawer .rx-notes-h{font:850 12px Arial;color:#1f5f52;text-transform:uppercase;letter-spacing:.05em}'+
  '#rmReactDrawer .rx-next{background:#f1faf7;border-radius:8px;padding:8px 10px;font-size:12px;color:#1f4d43;margin:6px 0}#rmReactDrawer .rx-hist{font-size:11.5px;color:#4a3f5b;margin:6px 0 0;padding-left:16px}#rmReactDrawer .rx-actions{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}'+
  '#rmReactDrawer .rx-actions button,#rmReactDrawer .rx-top button{border:1px solid #cfc3e6;background:#fff;color:#4b2f7f;border-radius:9px;padding:7px 11px;font:800 11.5px Arial;cursor:pointer;min-height:36px}#rmReactDrawer .rx-actions button.primary{background:#2f7d6d;color:#fff;border-color:#2f7d6d}'+
  '#rmReactDrawer .rx-msg{font-size:11.5px;margin-top:6px}#rmReactRun{margin:12px 0;border:1px solid #e1d7f4;border-radius:14px;background:#fff;padding:14px 16px}#rmReactRun table{border-collapse:collapse;font-size:12px;margin:8px 0}#rmReactRun td,#rmReactRun th{border-bottom:1px solid #eee;padding:4px 10px;text-align:left}#rmReactRun td:not(:first-child),#rmReactRun th:not(:first-child){text-align:right}#rmReactRun details{font-size:12px;margin-top:6px}'+
  '@media(max-width:640px){#rmReactivationToday{padding:12px}#rmReactivationToday .rx-grid{grid-template-columns:repeat(2,minmax(0,1fr))}#rmReactDrawer dl{grid-template-columns:1fr}#rmReactDrawer dt{margin-top:4px}#rmReactDrawer .rx-panel{padding:12px 12px 40px}}';
  document.head.append(s);
 }

 function section(){
  css();let box=$('rmReactivationToday');
  const plan=$('rmExecutionPlan');if(!plan)return null;
  if(!box){box=document.createElement('section');box.id='rmReactivationToday';box.setAttribute('aria-label','Reactivation portfolio');}
  const anchor=plan.querySelector('#rmDailyDesk')||plan.querySelector('#execPriorities');
  if(box.parentElement!==plan){if(anchor&&anchor.parentElement===plan)plan.insertBefore(box,anchor);else if(anchor)anchor.before(box);else plan.prepend(box);}
  return box;
 }
 function paint(){
  const box=section();if(!box)return;
  const head='<div class="rx-head"><div><div class="rx-title">Reactivation</div><div class="rx-sub">Relationships that dropped off the latest Power BI report. You own them until they are ready for a meaningful LP reintroduction. Counted separately from production.</div></div><button type="button" class="rx-btn primary" data-rx="all">Open list →</button></div>';
  if(state.error&&!state.loaded){box.innerHTML=head+'<div class="rx-sub" style="margin-top:8px">Reactivation list unavailable: '+esc(state.error)+' <button type="button" class="rx-btn" data-rx-retry>Retry</button></div>';return;}
  if(!state.loaded){box.innerHTML=head+'<div class="rx-sub" style="margin-top:8px">Loading reactivation accounts…</div>';return;}
  if(!state.rows.length){box.innerHTML=head+'<div class="rx-sub" style="margin-top:8px">No reactivation accounts yet. Agents move here automatically when they drop off a complete Power BI upload.</div>';return;}
  box.innerHTML=head+'<div class="rx-grid">'+METRICS.map(m=>{const n=count(m[0]);return '<button type="button" class="rx-tile'+((m[0]==='overdue'&&n)?' warn':'')+'" data-rx="'+m[0]+'"><strong>'+n+'</strong><span>'+esc(m[1])+'</span></button>';}).join('')+'</div>';
 }

 /* Outreach notes written from this agent's own history, so Amanda knows why she is calling,
    what to bring up, how to open and what a successful call looks like. */
 function outreachNotes(r){
  const e=r.entry||{},p=r.profile||{};
  const first=String(r.name||'').trim().split(/\s+/)[0].toLowerCase().replace(/^./,c=>c.toUpperCase());
  const lp=e.previous_lp||'the team',lv=e.historical_level||p.powerbi_level||'',closes=Number(e.closed_past_year||p.closes_past_year||0),leads=Number(e.total_leads||p.total_leads_past_year||0);
  const lastClose=p.latest_close_date||e.latest_close||'',lastLead=p.latest_lead_date||e.latest_lead||'';
  const ago=d=>{if(!d)return null;const m=Math.round((Date.now()-Date.parse(String(d).slice(0,10)))/(30.44*86400000));return m<1?'this month':m===1?'1 month ago':m+' months ago';};
  const mon=d=>d?new Date(String(d).slice(0,10)+'T12:00:00').toLocaleDateString('en-US',{month:'long',year:'numeric'}):'';
  const why=[];
  if(lastClose)why.push('last closed with us in '+mon(lastClose)+' ('+ago(lastClose)+')');
  if(lastLead)why.push('last sent a lead in '+mon(lastLead)+' ('+ago(lastLead)+')');
  const whyText=(why.length?first+' '+why.join(' and ')+', ':first+' has ')+'and no longer shows recent activity on Power BI.'+(closes?' '+closes+' closing'+(closes>1?'s':'')+' and '+leads+' lead'+(leads===1?'':'s')+' with us over the last report year.':leads?' '+leads+' lead'+(leads>1?'s':'')+' but no closings over the last report year.':'');
  const pts=[];
  if(closes>=2||lv==='A'||lv==='B')pts.push('Thank them for the business they sent '+lp+' — they are a proven producer, so lead with appreciation, not a pitch.');
  else if(closes===1)pts.push('Reference the '+(lastClose?mon(lastClose)+' ':'')+'closing they did with '+lp+' and ask how that client is settling in.');
  if(leads>closes)pts.push('Ask what happened with the buyers they sent'+(lastLead?' around '+mon(lastLead):'')+' who did not close with us — did they buy, and who financed? (spot referral leakage)');
  pts.push('Ask what their next 90 days look like: active buyers, listings, anyone shopping for a pre-approval right now.');
  if(closes>=2||lv==='A'||lv==='B')pts.push('Ask directly whether another lender has been getting their buyers, and what would earn the next one back.');
  pts.push('Offer one concrete thing: fast pre-approval turnaround, a market update for their buyers, or co-marketing.');
  const note=String(p.personal_notes||'').trim();
  const opener='"Hi '+first+', it\'s Amanda with the Daniel Sa Team at NFM Lending. '+(closes?'You\'ve worked with '+lp+' on some great deals and':'I')+' wanted to check in personally — how\'s business going for you right now?"';
  const li=a=>'<li>'+esc(a)+'</li>';
  return '<div class="rx-notes"><div class="rx-notes-h">Outreach notes</div>'+
   '<p><b>Why you are calling:</b> '+esc(whyText)+'</p>'+
   '<p><b>Talking points</b></p><ul class="rx-hist">'+pts.map(li).join('')+'</ul>'+
   (note?'<p><b>Remember:</b> '+esc(note.length>220?note.slice(0,220)+'…':note)+'</p>':'')+
   '<p><b>Opener:</b> <i>'+esc(opener)+'</i></p>'+
   '<p><b>A successful call:</b> a real two-way conversation where you learn their current pipeline and agree a next step. A voicemail or an unanswered text does not count.</p></div>';
 }
 function card(r){
  const e=r.entry,p=r.profile,canReady=r.ledger.status==='reactivation'&&r.stage.meaningful>0,canIntro=r.ledger.status==='ready_for_lp';
  const hist=r.history.slice(0,5).map(a=>'<li>'+fmt(a.act_date)+' · '+esc(a.act_type||'Activity')+(a.outcome?' · '+esc(a.outcome):'')+(a._meaningful?' ✓':'')+'</li>').join('');
  return '<article class="rx-card" data-name="'+esc(r.name)+'"><h3>'+esc(r.name)+' <span class="rx-badge">'+esc(r.level||'—')+'</span><span class="rx-badge stage">'+esc(r.stage.stage)+'</span>'+(r.stage.referrals?'<span class="rx-badge">'+r.stage.referrals+' new referral'+(r.stage.referrals>1?'s':'')+'</span>':'')+'</h3>'+
  '<dl><dt>Previous LP</dt><dd>'+esc(e.previous_lp||'—')+'</dd>'+
  '<dt>Reassigned</dt><dd>'+fmt(e.reassigned_at)+' · '+esc(e.reason||R.REASON)+'</dd>'+
  '<dt>Historical production</dt><dd>Level '+esc(e.historical_level||'—')+' · '+Number(e.closed_past_year||0)+' closings, '+Number(e.total_leads||0)+' leads in the last report year</dd>'+
  '<dt>Contact</dt><dd>'+[p.phone?'<a href="tel:'+esc(p.phone)+'">'+esc(p.phone)+'</a>':'',p.email?'<a href="mailto:'+esc(p.email)+'">'+esc(p.email)+'</a>':'',p.brokerage?esc(p.brokerage):''].filter(Boolean).join(' · ')+(p.phone||p.email?'':'<em>No phone or email on file</em>')+'</dd>'+
  '<dt>Latest known business</dt><dd>'+esc(r.latestAct)+'</dd>'+
  '<dt>Conversations since move</dt><dd>'+r.stage.meaningful+' meaningful'+(r.stage.lastMeaningful?' · last '+fmt(r.stage.lastMeaningful):'')+'</dd>'+
  '</dl>'+outreachNotes(r)+
  '<div class="rx-next"><b>Next:</b> '+esc(r.next)+'</div>'+
  (hist?'<details><summary style="font-size:11.5px;cursor:pointer">Relationship history</summary><ul class="rx-hist">'+hist+'</ul></details>':'<div class="rx-sub" style="font-size:11px;color:#7a6d8d">No logged activity with Amanda in the last year.</div>')+
  '<div class="rx-actions">'+(r.ledger.status!=='reactivated'?'<button type="button" class="primary" data-act="log">Log outreach</button>':'')+'<button type="button" data-act="profile">Open contact</button>'+
  (canReady?'<button type="button" data-act="ready">Mark ready for LP introduction</button>':'')+
  (r.ledger.status==='reactivation'&&!canReady?'<button type="button" disabled title="Needs at least one meaningful conversation">Ready for LP (needs a real conversation)</button>':'')+
  (canIntro?'<label style="font-size:11.5px">LP <select data-lp>'+R.LPS.map(l=>'<option'+(l===e.previous_lp?' selected':'')+'>'+l+'</option>').join('')+'</select></label><button type="button" class="primary" data-act="intro">Record LP reintroduction</button>':'')+
  '</div><div class="rx-msg" role="status"></div></article>';
 }
 function drawer(key){
  filter=key||filter||'all';let d=$('rmReactDrawer');
  if(!d){d=document.createElement('div');d.id='rmReactDrawer';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.addEventListener('click',onDrawer);document.body.append(d);document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&$('rmReactDrawer'))$('rmReactDrawer').remove();});}
  const m=METRICS.find(x=>x[0]===filter)||METRICS[0],list=state.rows.filter(m[2]);
  d.innerHTML='<div class="rx-panel"><div class="rx-top"><h2>Reactivation · '+esc(m[1])+' ('+list.length+')</h2><button type="button" data-close>Close</button></div>'+
  '<div class="rx-chips">'+METRICS.map(x=>'<button type="button" class="rx-chip'+(x[0]===filter?' on':'')+'" data-rx="'+x[0]+'">'+esc(x[1])+' · '+count(x[0])+'</button>').join('')+'</div>'+
  (list.length?list.map(card).join(''):'<p class="rx-sub">Nothing in this list right now.</p>')+'</div>';
 }
 async function onDrawer(ev){
  const t=ev.target;if(t.id==='rmReactDrawer'||t.closest('[data-close]')){$('rmReactDrawer').remove();return;}
  const chip=t.closest('[data-rx]');if(chip){drawer(chip.dataset.rx);return;}
  const b=t.closest('[data-act]');if(!b)return;const cardEl=b.closest('.rx-card'),name=cardEl.dataset.name,r=state.rows.find(x=>x.name===name),msg=cardEl.querySelector('.rx-msg');if(!r)return;
  if(b.dataset.act==='log'){$('rmReactDrawer').remove();if(typeof prefillActivityLog==='function')prefillActivityLog(name,R.TASK_TYPE);return;}
  if(b.dataset.act==='profile'){$('rmReactDrawer').remove();if(typeof openContactModal==='function')openContactModal(name);return;}
  b.disabled=true;msg.textContent='Saving…';
  try{
   const entry=Object.assign({},r.entry);
   if(b.dataset.act==='ready'){
    if(!r.stage.meaningful)throw Error('A meaningful conversation is required first.');
    entry.ready_for_lp_at=new Date().toISOString();
    const res=await api.patch('rm_work_queue?id=eq.'+encodeURIComponent(r.ledger.id)+'&status=eq.reactivation',{status:'ready_for_lp',reason:JSON.stringify(entry)});
    if(!Array.isArray(res)||res.length!==1)throw Error('Status change could not be verified; refresh and try again.');
   }
   if(b.dataset.act==='intro'){
    const lp=cardEl.querySelector('[data-lp]').value;if(R.LPS.indexOf(lp)<0)throw Error('Choose an LP.');
    const moved=await api.patch('agent_assignments?agent_name=eq.'+encodeURIComponent(r.assignment.agent_name||name)+'&lp=eq.Unassigned',{lp:lp,updated_at:new Date().toISOString()});
    if(!Array.isArray(moved)||moved.length!==1)throw Error('LP assignment changed elsewhere; refresh before recording the reintroduction.');
    entry.reactivated_at=new Date().toISOString();entry.reintroduced_lp=lp;
    await api.patch('rm_work_queue?id=eq.'+encodeURIComponent(r.ledger.id)+'&status=eq.ready_for_lp',{status:'reactivated',reason:JSON.stringify(entry)});
    await api.patch('partner_directory?name=ilike.'+encodeURIComponent(name)+'&lp=eq.Unassigned',{lp:lp}).catch(()=>{});
    await api.patch('rm_work_queue?owner=eq.Amanda&source=eq.'+encodeURIComponent(R.SOURCE)+'&agent_name=eq.'+encodeURIComponent(name)+'&status=eq.open',{status:'superseded'}).catch(()=>{});
   }
   await load(true);paint();drawer(filter);
  }catch(e){b.disabled=false;msg.style.color='#b0452c';msg.textContent=e.message||String(e);}
 }

 /* Director: review and run the reconciliation. */
 function runPanel(){
  // No PIN or sign-in: the control lives directly under the Reactivation section on Today.
  const section=$('rmReactivationToday');if(!section||$('rmReactRun'))return;css();
  const host={prepend:el=>section.after(el)};
  const box=document.createElement('section');box.id='rmReactRun';
  box.innerHTML='<div class="rx-title" style="font:850 15px Arial;color:#24144f">Power BI → Reactivation reconciliation</div><div style="font-size:12px;color:#6d6280;margin:3px 0 8px">Compares every LP-assigned agent with the latest complete Power BI upload. Missing agents move to Amanda for Reactivation; protected relationships stay put. Later uploads run automatically.</div><button type="button" class="rx-btn" id="rmReactPreview" style="border:1px solid #cfc3e6;background:#fff;border-radius:9px;padding:7px 11px;font:800 11.5px Arial;cursor:pointer">Preview</button> <button type="button" id="rmReactExecute" disabled style="border:1px solid #2f7d6d;background:#2f7d6d;color:#fff;border-radius:9px;padding:7px 11px;font:800 11.5px Arial;cursor:pointer">Run reconciliation</button><div id="rmReactRunOut" style="margin-top:8px"></div>';
  host.prepend(box);
  $('rmReactPreview').onclick=()=>run(true);$('rmReactExecute').onclick=()=>run(false);
 }
 function table(o){
  const p=o.plan,after=o.verifiedAfter||p.after;
  const rows=R.LPS.map(l=>'<tr><td>'+l+'</td><td>'+p.before[l]+'</td><td>'+after[l]+'</td></tr>').join('');
  const list=(arr,f)=>arr.length?'<ul>'+arr.map(f).join('')+'</ul>':'<p>None</p>';
  return (o.check.errors.length?'<p style="color:#b0452c"><b>Not run:</b> '+o.check.errors.map(esc).join('<br>')+'</p>':'')+(p.blocked?'<p style="color:#b0452c">'+esc(p.blocked)+'</p>':'')+
  '<div style="font-size:12px">Report: '+o.report.size+' named agents'+(o.report.asOf?' · activity through '+fmt(o.report.asOf):'')+'</div>'+
  '<table><tr><th>Portfolio</th><th>Before</th><th>After</th></tr>'+rows+'<tr><td><b>Total LP</b></td><td><b>'+p.lpTotal+'</b></td><td><b>'+(o.verifiedTotal!=null?o.verifiedTotal:p.lpTotalAfter)+'</b></td></tr><tr><td>Amanda · Reactivation (this run)</td><td></td><td>'+(o.result?o.result.moved:p.moves).filter(m=>m.route!=='director').length+'</td></tr><tr><td>Nyny · strategic (this run)</td><td></td><td>'+(o.result?o.result.moved:p.moves).filter(m=>m.route==='director').length+'</td></tr></table>'+
  '<details open><summary>'+(o.result?'Transferred':'Will transfer')+' ('+(o.result?o.result.moved.length:p.moves.length)+')</summary>'+list(o.result?o.result.moved:p.moves,m=>'<li>'+esc(m.name)+' · '+esc(m.previous_lp||m.lp)+' → Unassigned · RM '+esc(m.previous_rm||m.rm||'—')+' → '+esc(m.new_rm||m.newRm)+(m.route==='director'?' (strategic)':' · outreach '+fmt(m.task_date))+(m.archived?' · archived':'')+'</li>')+'</details>'+
  '<details open><summary>Restored to an LP ('+(p.restores||[]).length+')</summary>'+list(p.restores||[],r=>'<li>'+esc(r.name)+' → '+esc(r.lp)+'</li>')+'</details>'+
  '<details open><summary>Duplicate records merged ('+(p.duplicates||[]).reduce((n,d)=>n+d.retire.length,0)+')</summary>'+list((p.duplicates||[]).flatMap(d=>d.retire.map(r=>({r,keep:d.keep}))),x=>'<li>'+esc(x.r.agent_name)+' ('+esc(x.r.lp)+') → merged into '+esc(x.keep.agent_name)+' ('+esc(x.keep.lp)+')</li>')+'</details>'+
  '<details><summary>Protected ('+p.protected.length+')</summary>'+list(p.protected,m=>'<li>'+esc(m.name)+' ('+esc(m.lp)+'): '+esc(m.reasons.join('; '))+'</li>')+'</details>'+
  '<details><summary>Name matches to confirm ('+p.uncertain.length+')</summary>'+list(p.uncertain,m=>'<li>'+esc(m.name)+' ('+esc(m.lp)+'): '+esc(m.note)+'</li>')+'</details>'+
  (o.result&&(o.result.errors.length||o.result.skipped.length)?'<details open><summary>Issues ('+(o.result.errors.length+o.result.skipped.length)+')</summary>'+list(o.result.errors.concat(o.result.skipped),m=>'<li>'+esc(m.name)+': '+esc(m.error||m.why)+'</li>')+'</details>':'');
 }
 const strategicCheck=(name,p)=>{try{return typeof wp18StrategicLabel==='function'&&wp18StrategicLabel(name,p||{})?'Strategic partner ('+wp18StrategicLabel(name,p||{})+')':'';}catch(e){return '';}};
 let lastPreview=null;
 async function run(dry){
  const out=$('rmReactRunOut'),exe=$('rmReactExecute');out.textContent=dry?'Comparing assignments with the latest Power BI upload…':'Running reconciliation…';exe.disabled=true;
  try{
   const o=await R.reconcile(api,{dryRun:dry,strategicCheck});
   out.innerHTML=table(o);
   if(dry){lastPreview=o;exe.disabled=!(o.check.ok&&!o.plan.blocked&&o.plan.moves.length);const toA=o.plan.moves.filter(m=>m.route!=='director').length;exe.textContent='Run reconciliation ('+toA+' to Amanda, '+(o.plan.moves.length-toA)+' to Nyny)';}
   else{exe.textContent='Done';await load(true);paint();}
  }catch(e){out.innerHTML='<p style="color:#b0452c">'+esc(e.message||String(e))+'</p>';}
 }

 let autoTried=false;
 async function auto(){
  if(autoTried)return;autoTried=true;
  try{const o=await R.autoRunIfNew(api,{strategicCheck});if(o&&o.result){console.info('Power BI reactivation reconciliation ran automatically',o.result);await load(true);paint();}}
  catch(e){console.warn('Automatic Power BI reconciliation skipped:',e.message);}
 }
 async function refresh(force){await load(force);paint();runPanel();}
 function tick(){
  if(document.hidden)return;
  runPanel();{const sec=$('rmReactivationToday'),pan=$('rmReactRun');if(sec&&pan&&sec.nextElementSibling!==pan)sec.after(pan);}
  if(document.body.dataset.rmTab==='week'||$('view-week')?.classList.contains('active')){if(!$('rmReactivationToday')||!$('rmReactivationToday').isConnected||!$('rmReactivationToday').innerHTML)paint();if(Date.now()-state.at>120000)refresh(false);}
 }
 document.addEventListener('click',ev=>{const t=ev.target.closest&&ev.target.closest('#rmReactivationToday [data-rx],#rmReactivationToday [data-rx-retry]');if(!t)return;if(t.dataset.rxRetry!==undefined){refresh(true);return;}drawer(t.dataset.rx);});
 window.rmReactivation={refresh,load,state:()=>state,open:drawer,run};
 const start=()=>{refresh(true);setInterval(tick,2000);setTimeout(auto,20000);};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
