/*
 * Amanda · Reactivation on the Today page (inside "Protect and grow"), plus the Director Hub's
 * manual Power BI reconciliation control.
 * Data comes from the shared reconciliation ledger (ui/powerbi-reactivation.js). Reactivation counts
 * are kept apart from production, recovery, prospecting and strategic partner counts on purpose.
 * Amanda never sees reconciliation administration: agents arrive here automatically after each
 * complete Power BI upload.
 */
(function(){
 'use strict';
 const R=window.CTReactivation;if(!R)return;
 const $=id=>document.getElementById(id);
 const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const today=()=>R.isoDay(new Date());
 const fmt=d=>{if(!d)return '—';const x=new Date(String(d).slice(0,10)+'T12:00:00');return isNaN(x)?String(d):x.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});};
 const proper=s=>String(s||'').trim().replace(/\s+/g,' ').toLowerCase().replace(/(^|[\s\-'’.])([a-z])/g,(m,a,b)=>a+b.toUpperCase()).replace(/\bMc([a-z])/g,(m,a)=>'Mc'+a.toUpperCase());
 const api={
  get:path=>sbFetch(path,{headers:{}}),
  post:(path,body)=>sbFetch(path+(path.includes('?')?'':'?select=*'),{method:'POST',prefer:'return=representation',body:JSON.stringify(body)}),
  patch:(path,body)=>sbFetch(path,{method:'PATCH',prefer:'return=representation',body:JSON.stringify(body)})
 };
 const meaningful=a=>{try{if(typeof window.isMeaningfulAmandaContact==='function')return window.isMeaningfulAmandaContact(a);if(typeof isMeaningfulOutcome==='function')return isMeaningfulOutcome(a.outcome,[],a.act_type);}catch(e){}return /connected|positive|talked|spoke|meaningful|requires follow-up|needs manager attention/i.test(String(a.outcome||''));};
 let state={loaded:false,rows:[],error:'',at:0},loading=null,filter='all';

 async function load(force){
  if(loading)return loading;
  if(!force&&state.loaded&&Date.now()-state.at<60000)return state;
  loading=(async()=>{
   const q=encodeURIComponent;
   const [ledger,tasks]=await Promise.all([
    api.get('rm_work_queue?select=id,agent_name,agent_key,status,reason,tier,priority_score,created_at&owner=eq.'+q(R.LEDGER_OWNER)+'&status=in.(reactivation,ready_for_lp,reactivated)&order=priority_score.desc&limit=2000'),
    api.get('rm_work_queue?select=id,agent_name,work_date,status,reason,completed_at&owner=eq.Amanda&source=eq.'+q(R.SOURCE)+'&order=work_date.asc&limit=4000')
   ]);
   if(!Array.isArray(ledger)||!Array.isArray(tasks))throw Error('Reactivation records could not be read');
   let assignments=[],profiles=[],acts=[],leads=[];
   if(ledger.length){
    const lookback=R.isoDay(new Date(Date.now()-400*86400000));
    [assignments,profiles,acts,leads]=await Promise.all([
     api.get('agent_assignments?select=agent_name,lp,rm,level,closed_past_year&lp=neq.__REMOVED__&limit=5000'),
     api.get('agent_profiles?select=agent_name,lp_outreach_status,do_not_contact,relationship_status,email,phone,brokerage,personal_notes,powerbi_level,closes_past_year,total_leads_past_year,latest_lead_date,latest_close_date,last_meaningful_contact_date,next_growth_opportunity,high_potential_flag,satisfaction_rating&limit=5000'),
     api.get('amanda_activities?select=id,agent_name,act_type,act_date,outcome,notes,follow_up_date,created_at&act_date=gte.'+lookback+'&order=act_date.desc&limit=10000'),
     api.get('velocify_leads?select=referral_partner_name,status,date_added,buyer_name&date_added=gte.'+lookback+'&order=date_added.desc&limit=5000').catch(()=>[])
    ]);
   }
   const by=(list,field)=>{const m=new Map();(Array.isArray(list)?list:[]).forEach(x=>{const k=R.canonicalKey(x[field]);if(!k)return;if(!m.has(k))m.set(k,[]);m.get(k).push(x);});return m;};
   const aBy=by(assignments,'agent_name'),pBy=by(profiles,'agent_name'),actBy=by(acts,'agent_name'),leadBy=by(leads,'referral_partner_name'),taskBy=by(tasks,'agent_name');
   const seen=new Set(),rows=[],day=today();
   ledger.forEach(l=>{
    const k=R.canonicalKey(l.agent_name);if(seen.has(k))return;seen.add(k);
    const entry=R.parseLedger(l),asg=(aBy.get(k)||[])[0]||{},p=(pBy.get(k)||[])[0]||{};
    if(l.status!=='reactivated'&&(p.do_not_contact||p.relationship_status==='inactive'||p.lp_outreach_status==='nurture'))return;
    if(l.status!=='reactivated'&&asg.rm&&asg.rm!=='Amanda')return; // ownership changed elsewhere
    const since=String(entry.reassigned_at||l.created_at||'').slice(0,10);
    const history=(actBy.get(k)||[]).map(a=>Object.assign({},a,{_meaningful:meaningful(a)}));
    const allLeads=leadBy.get(k)||[];
    const st=R.stageFor(entry,l,history,allLeads);
    const t=taskBy.get(k)||[],open=t.filter(x=>x.status==='open'&&(!x.work_date||x.work_date>='2026-12-07')).sort((a,b)=>String(a.work_date).localeCompare(String(b.work_date)));
    const last=R.lastOutcome(history,since),lastRule=last&&R.outcomeFor(last.key);
    const followUp=history.filter(a=>a.act_date>=since&&a.follow_up_date).map(a=>a.follow_up_date).sort().pop()||'';
    const pendingReferral=!!(last&&last.key==='referral'&&!allLeads.some(x=>String(x.date_added||'').slice(0,10)>=last.act.act_date));
    const latestReferral=allLeads.map(x=>String(x.date_added||'').slice(0,10)).sort().pop()||p.latest_lead_date||entry.latest_lead||'';
    let next;
    if(l.status==='reactivated')next='Reactivated · now with '+(asg.lp||entry.reintroduced_lp||'an LP');
    else if(pendingReferral)next=R.outcomeFor('referral').next;
    else if(l.status==='ready_for_lp')next=R.outcomeFor('ready').next;
    else if(lastRule&&!(open.length&&open[0].work_date<day))next=lastRule.next;
    else if(open.length&&open[0].work_date<day)next='Overdue: reach them and log the conversation (planned '+fmt(open[0].work_date)+').';
    else if(st.meaningful===0)next='First outreach: have a real conversation. Voicemails and texts are attempts, not reactivation.';
    else next='Keep rebuilding; mark ready for LP introduction when they have active business.';
    const reason=(entry.reason||R.REASON)+(entry.previous_lp?' · was '+entry.previous_lp+'’s':'')+(entry.archived?' · archived relationship':'');
    rows.push({name:l.agent_name,display:proper(l.agent_name),ledger:l,entry,assignment:asg,profile:p,stage:st,open,tasks:t,history,leads:allLeads,next,reason,
     followUp:(open[0]&&open[0].work_date)||followUp,pendingReferral,latestReferral,latestClose:p.latest_close_date||entry.latest_close||'',last,
     priorMeaningful:history.filter(a=>a._meaningful&&a.act_date<since).length,
     level:entry.historical_level||p.powerbi_level||asg.level||'',score:Number(l.priority_score||0)});
   });
   rows.sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name));
   state={loaded:true,rows,error:'',at:Date.now()};return state;
  })().catch(e=>{state=Object.assign({},state,{error:e.message||String(e)});return state;}).finally(()=>{loading=null;});
  return loading;
 }

 const live=r=>r.ledger.status==='reactivation'||r.ledger.status==='ready_for_lp';
 const METRICS=[
  ['all','Reactivation accounts',r=>live(r)],
  ['due','Outreach due today',r=>live(r)&&r.open.some(t=>t.work_date===today())],
  ['overdue','Overdue follow-ups',r=>live(r)&&r.open.some(t=>t.work_date<today())],
  ['rebuilding','Relationships being rebuilt',r=>r.ledger.status==='reactivation'&&r.stage.meaningful>0],
  ['ready','Ready for LP introduction',r=>r.ledger.status==='ready_for_lp'],
  ['verified','Verified new business',r=>r.stage.referrals>0]
 ];
 const count=key=>{const m=METRICS.find(x=>x[0]===key);return m?state.rows.filter(m[2]).length:0;};

 // Today's five: fixed for the business day so the list does not reshuffle as Amanda works it.
 function todayFive(){
  const day=today(),key='rxToday5:'+day;let names=null;
  try{names=JSON.parse(localStorage.getItem(key)||'null');}catch(e){}
  const byName=new Map(state.rows.map(r=>[r.name,r]));
  if(Array.isArray(names)&&names.length&&names.every(n=>byName.has(n)))return names.map(n=>{const r=byName.get(n);return {row:r,why:R.priorityFor(r,day).why};});
  const pick=R.dailyPriorities(state.rows,day,5);
  try{if(pick.length)localStorage.setItem(key,JSON.stringify(pick.map(x=>x.row.name)));}catch(e){}
  return pick;
 }
 const loggedToday=r=>r.history.some(a=>a.act_date===today()&&/\[RX_OUTCOME:/.test(String(a.notes||'')));

 function css(){
  if($('rmReactCss'))return;const s=document.createElement('style');s.id='rmReactCss';
  s.textContent='#rmReactivationToday{grid-column:1/-1;border:1px solid #e8e8ed;border-radius:12px;background:#fff;padding:12px 14px;margin:2px 0 4px}'+
  '#rmReactivationToday .rx-head{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}#rmReactivationToday .rx-title{font-weight:800;font-size:13.5px;color:#2b2533}#rmReactivationToday .rx-sub{font-size:11.5px;color:#6e707a;margin-top:2px}'+
  '#rmReactivationToday .rx-grid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:6px;margin-top:10px}#rmReactivationToday .rx-tile{all:unset;box-sizing:border-box;cursor:pointer;border:1px solid #e8e8ed;border-radius:10px;padding:8px 10px;background:#fafafb;display:flex;flex-direction:column;gap:2px;min-width:0}'+
  '#rmReactivationToday .rx-tile:hover,#rmReactivationToday .rx-tile:focus-visible{border-color:#86749f;background:#f6f4f8;outline:2px solid #86749f;outline-offset:1px}#rmReactivationToday .rx-tile strong{font-size:19px;font-weight:800;color:#453956}#rmReactivationToday .rx-tile span{font-size:11px;font-weight:600;color:#5d5f6a;overflow-wrap:anywhere}#rmReactivationToday .rx-tile.warn strong{color:#b0452c}'+
  '#rmReactivationToday .rx-five{margin-top:10px;border-top:1px solid #efeff3;padding-top:8px}#rmReactivationToday .rx-five h4{margin:0 0 6px;font-size:12px;color:#3c3346;font-weight:800}#rmReactivationToday .rx-five ol{margin:0;padding:0;list-style:none;display:grid;gap:4px}'+
  '#rmReactivationToday .rx-five li button{all:unset;box-sizing:border-box;cursor:pointer;width:100%;display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,2fr) auto;gap:8px;align-items:center;padding:7px 9px;border:1px solid #efeff3;border-radius:9px;font-size:12px;color:#383944}'+
  '#rmReactivationToday .rx-five li button:hover,#rmReactivationToday .rx-five li button:focus-visible{background:#f6f4f8;border-color:#c9bfd5}#rmReactivationToday .rx-five b{font-weight:800;color:#252630}#rmReactivationToday .rx-five small{color:#6e707a;overflow-wrap:anywhere}#rmReactivationToday .rx-five em{font-style:normal;font-size:10.5px;font-weight:700;color:#66547e;white-space:nowrap}#rmReactivationToday .rx-five .done{opacity:.55}'+
  '#rmReactivationToday .rx-btn{border:1px solid #d9d3e2;background:#fff;color:#4b3f5c;border-radius:9px;padding:6px 10px;font-weight:700;font-size:11.5px;cursor:pointer;min-height:32px}'+
  '#rmReactDrawer{position:fixed;inset:0;z-index:9000;background:rgba(30,20,50,.38);display:flex;justify-content:flex-end}#rmReactDrawer .rx-panel{width:min(740px,100%);height:100%;overflow:auto;background:#fff;padding:18px 18px 40px;box-shadow:-10px 0 30px rgba(0,0,0,.15)}'+
  '#rmReactDrawer .rx-top{display:flex;justify-content:space-between;align-items:center;gap:10px;position:sticky;top:-18px;background:#fff;padding:8px 0 10px;z-index:1}#rmReactDrawer h2{font-size:17px;font-weight:800;color:#24144f;margin:0}#rmReactDrawer .rx-chips{display:flex;gap:6px;flex-wrap:wrap;margin:4px 0 12px}'+
  '#rmReactDrawer .rx-chip{border:1px solid #ddd3ee;background:#fff;border-radius:999px;padding:6px 10px;font-weight:700;font-size:11px;color:#4b3a66;cursor:pointer}#rmReactDrawer .rx-chip.on{background:#66547e;color:#fff;border-color:#66547e}'+
  '#rmReactDrawer .rx-card{border:1px solid #e8e1f2;border-radius:12px;padding:12px 13px;margin-bottom:10px}#rmReactDrawer .rx-card h3{margin:0;font-size:15px;font-weight:800;color:#2b1a52;display:flex;gap:8px;align-items:center;flex-wrap:wrap}'+
  '#rmReactDrawer .rx-badge{font-size:10px;font-weight:800;border-radius:999px;padding:3px 8px;background:#efe8fa;color:#57388c}#rmReactDrawer .rx-badge.stage{background:#e6f4f0;color:#1f5f52}'+
  '#rmReactDrawer dl{display:grid;grid-template-columns:160px 1fr;gap:4px 10px;margin:9px 0;font-size:12px}#rmReactDrawer dt{color:#7a6d8d;font-weight:700}#rmReactDrawer dd{margin:0;color:#2e2440;overflow-wrap:anywhere}'+
  '#rmReactDrawer .rx-notes{border:1px solid #e3eee9;background:#fbfdfc;border-radius:10px;padding:9px 11px;margin:6px 0;font-size:12px;color:#2e2440}#rmReactDrawer .rx-notes p{margin:5px 0;line-height:1.45}#rmReactDrawer .rx-notes-h{font-weight:800;font-size:12px;color:#1f5f52;text-transform:uppercase;letter-spacing:.05em}'+
  '#rmReactDrawer .rx-next{background:#f4f1f8;border-radius:8px;padding:8px 10px;font-size:12.5px;color:#3a2d52;margin:6px 0}#rmReactDrawer .rx-hist{font-size:11.5px;color:#4a3f5b;margin:6px 0 0;padding-left:16px}#rmReactDrawer .rx-actions{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}'+
  '#rmReactDrawer .rx-actions a,#rmReactDrawer .rx-actions button,#rmReactDrawer .rx-top button,#rmReactDrawer .rx-log button{border:1px solid #cfc3e6;background:#fff;color:#4b2f7f;border-radius:9px;padding:8px 11px;font-weight:800;font-size:11.5px;cursor:pointer;min-height:38px;text-decoration:none;display:inline-flex;align-items:center}#rmReactDrawer .primary{background:#66547e!important;color:#fff!important;border-color:#66547e!important}#rmReactDrawer [aria-disabled=true]{opacity:.45;pointer-events:none}'+
  '#rmReactDrawer .rx-log{border:1px solid #e3dcef;border-radius:10px;padding:10px;margin-top:8px;background:#fbfafd;display:grid;gap:8px}#rmReactDrawer .rx-log label{font-size:11.5px;font-weight:700;color:#4b3f5c;display:grid;gap:3px}#rmReactDrawer .rx-log select,#rmReactDrawer .rx-log textarea,#rmReactDrawer .rx-log input{font:inherit;font-size:13px;border:1px solid #d6cfe2;border-radius:8px;padding:7px 8px;min-height:36px;width:100%;box-sizing:border-box}'+
  '#rmReactDrawer .rx-msg{font-size:12px;margin-top:6px}#rmReactRun{margin:12px 0;border:1px solid #e1d7f4;border-radius:14px;background:#fff;padding:14px 16px}#rmReactRun table{border-collapse:collapse;font-size:12px;margin:8px 0}#rmReactRun td,#rmReactRun th{border-bottom:1px solid #eee;padding:4px 10px;text-align:left}#rmReactRun td:not(:first-child),#rmReactRun th:not(:first-child){text-align:right}#rmReactRun details{font-size:12px;margin-top:6px}'+
  '@media(max-width:900px){#rmReactivationToday .rx-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}'+
  '@media(max-width:560px){#rmReactivationToday{padding:10px}#rmReactivationToday .rx-grid{grid-template-columns:repeat(2,minmax(0,1fr))}#rmReactivationToday .rx-five li button{grid-template-columns:1fr;gap:2px}#rmReactDrawer dl{grid-template-columns:1fr}#rmReactDrawer dt{margin-top:4px}#rmReactDrawer .rx-panel{padding:12px 12px 40px}}';
  document.head.append(s);
 }

 // Placement: inside the Today grid, directly after the "Protect and grow" items and before
 // "Generate new business"; never above the mandatory "Must complete" work.
 function place(box){
  const grid=$('execCategoryGrid');
  if(!grid)return false;
  const heads=[...grid.querySelectorAll(':scope > .execGuideHeading')];
  const pg=heads.findIndex(h=>/protect and grow/i.test(h.textContent));
  if(pg<0)return false;
  const nextHead=heads[pg+1]||null;
  if(nextHead){if(box.nextElementSibling!==nextHead||box.parentElement!==grid)grid.insertBefore(box,nextHead);}
  else if(box.parentElement!==grid||grid.lastElementChild!==box)grid.append(box);
  return true;
 }
 function section(){
  css();let box=$('rmReactivationToday');
  if(!box){box=document.createElement('section');box.id='rmReactivationToday';box.setAttribute('aria-label','Reactivation');}
  return place(box)?box:null;
 }
 function paint(){
  const box=section();if(!box)return;
  const head='<div class="rx-head"><div><div class="rx-title">Reactivation</div><div class="rx-sub">Relationships that dropped off Power BI. You own them until a meaningful LP reintroduction. Counted separately from production.</div></div></div>';
  if(state.error&&!state.loaded){box.innerHTML=head+'<div class="rx-sub" style="margin-top:8px">Reactivation list unavailable: '+esc(state.error)+' <button type="button" class="rx-btn" data-rx-retry>Retry</button></div>';return;}
  if(!state.loaded){box.innerHTML=head+'<div class="rx-sub" style="margin-top:8px">Loading reactivation accounts…</div>';return;}
  if(!state.rows.length){box.innerHTML=head+'<div class="rx-sub" style="margin-top:8px">No reactivation accounts right now.</div>';return;}
  const five=todayFive();
  box.innerHTML=head+'<div class="rx-grid">'+METRICS.map(m=>{const n=count(m[0]);return '<button type="button" class="rx-tile'+((m[0]==='overdue'&&n)?' warn':'')+'" data-rx="'+m[0]+'"><strong>'+n+'</strong><span>'+esc(m[1])+'</span></button>';}).join('')+'</div>'+
   (five.length?'<div class="rx-five"><h4>Today’s 5 reactivation priorities</h4><ol>'+five.map((x,i)=>{const r=x.row;return '<li><button type="button" data-rx-one="'+esc(r.name)+'" class="'+(loggedToday(r)?'done':'')+'"><span><b>'+(i+1)+'. '+esc(r.display)+'</b> <small>· was '+esc(r.entry.previous_lp||'—')+'’s · '+esc(r.level||'—')+'</small></span><small>'+esc(r.next)+'</small><em>'+(loggedToday(r)?'✓ Logged':'Open →')+'</em></button></li>';}).join('')+'</ol></div>':'');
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
  const e=r.entry,p=r.profile,canReady=r.ledger.status==='reactivation'&&r.stage.meaningful>0,canIntro=r.ledger.status==='ready_for_lp',phone=String(p.phone||'').trim(),email=String(p.email||'').trim();
  const digits=phone.replace(/[^0-9+]/g,'');
  const hist=r.history.slice(0,6).map(a=>'<li>'+fmt(a.act_date)+' · '+esc(a.act_type||'Activity')+(a.outcome?' · '+esc(a.outcome):'')+(a._meaningful?' ✓':'')+(a.notes?' — '+esc(String(a.notes).replace(/\s*\[[A-Z_]+:[^\]]*\]/g,'').slice(0,140)):'')+'</li>').join('');
  const why=R.priorityFor(r,today()).why;
  return '<article class="rx-card" data-name="'+esc(r.name)+'"><h3>'+esc(r.display)+' <span class="rx-badge">'+esc(r.level||'—')+'</span><span class="rx-badge stage">'+esc(r.stage.stage)+'</span>'+(r.stage.referrals?'<span class="rx-badge">'+r.stage.referrals+' verified referral'+(r.stage.referrals>1?'s':'')+'</span>':'')+(r.pendingReferral?'<span class="rx-badge">referral to verify</span>':'')+'</h3>'+
  '<dl><dt>Phone · Email</dt><dd>'+(phone?'<a href="tel:'+esc(digits)+'">'+esc(phone)+'</a>':'<em>No phone on file</em>')+' · '+(email?'<a href="mailto:'+esc(email)+'">'+esc(email)+'</a>':'<em>No email on file</em>')+'</dd>'+
  '<dt>Previous LP</dt><dd>'+esc(e.previous_lp||'—')+'</dd>'+
  '<dt>Historical production</dt><dd>Level '+esc(e.historical_level||r.level||'—')+' · '+Number(e.closed_past_year||0)+' closings, '+Number(e.total_leads||0)+' leads in the last report year</dd>'+
  '<dt>Latest referral · closing</dt><dd>'+fmt(r.latestReferral)+' · '+fmt(r.latestClose)+'</dd>'+
  '<dt>Reason for reactivation</dt><dd>'+esc(r.reason)+' (moved '+fmt(e.reassigned_at)+')'+(why.length?' · Priority: '+esc(why.join(', ')):'')+'</dd>'+
  '<dt>Recommended strategy</dt><dd>'+esc(R.outreachStrategy(e))+'</dd>'+
  '<dt>Conversations since move</dt><dd>'+r.stage.meaningful+' meaningful'+(r.stage.lastMeaningful?' · last '+fmt(r.stage.lastMeaningful):'')+(r.priorMeaningful?' · '+r.priorMeaningful+' before the move':'')+'</dd>'+
  '<dt>Follow-up date</dt><dd>'+fmt(r.followUp)+'</dd></dl>'+outreachNotes(r)+
  '<div class="rx-next"><b>Next required action:</b> '+esc(r.next)+'</div>'+
  (hist?'<details><summary style="font-size:11.5px;cursor:pointer">Previous conversation history</summary><ul class="rx-hist">'+hist+'</ul></details>':'<div class="rx-sub" style="font-size:11px;color:#7a6d8d">No logged conversations with Amanda in the last year.</div>')+
  '<div class="rx-actions">'+
   '<a href="'+(digits?'tel:'+esc(digits):'#')+'"'+(digits?'':' aria-disabled="true"')+'>Call</a>'+
   '<a href="'+(digits?'sms:'+esc(digits):'#')+'"'+(digits?'':' aria-disabled="true"')+'>Text</a>'+
   '<a href="'+(email?'mailto:'+esc(email):'#')+'"'+(email?'':' aria-disabled="true"')+'>Email</a>'+
   '<button type="button" data-act="profile">Edit contact</button>'+
   (r.ledger.status!=='reactivated'?'<button type="button" class="primary" data-act="log">Log conversation</button>':'')+
   (canReady?'<button type="button" data-act="ready">Mark ready for LP introduction</button>':'')+
   (canIntro?'<label style="font-size:11.5px;display:inline-flex;gap:4px;align-items:center">LP <select data-lp>'+R.LPS.map(l=>'<option'+(l===e.previous_lp?' selected':'')+'>'+l+'</option>').join('')+'</select></label><button type="button" class="primary" data-act="intro">Record LP reintroduction</button>':'')+
  '</div><div class="rx-logHost"></div><div class="rx-msg" role="status"></div></article>';
 }
 function logForm(r){
  const opts=R.OUTCOMES.map(o=>'<option value="'+o.key+'">'+esc(o.label)+'</option>').join('');
  const first=R.OUTCOMES[0];
  return '<form class="rx-log"><label>Outcome<select name="outcome" required><option value="">Choose what happened…</option>'+opts+'</select></label>'+
   '<div class="rx-next" data-guide>Pick the outcome to see the next step.</div>'+
   '<label>What was discussed<textarea name="notes" rows="3" placeholder="Who you spoke with, what they said, what you agreed"></textarea></label>'+
   '<label>Follow-up date<input name="follow" type="date" value="'+R.addBusinessDays(today(),first.days)+'"></label>'+
   '<div style="display:flex;gap:6px;flex-wrap:wrap"><button type="submit" class="primary">Save conversation</button><button type="button" data-cancel>Cancel</button></div></form>';
 }
 function drawer(key,only){
  filter=key||filter||'all';let d=$('rmReactDrawer');
  if(!d){d=document.createElement('div');d.id='rmReactDrawer';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.addEventListener('click',onDrawer);d.addEventListener('change',onChange);d.addEventListener('submit',onSubmit);document.body.append(d);}
  let list,title;
  if(only){list=state.rows.filter(r=>r.name===only);title=list[0]?list[0].display:only;}
  else if(filter==='today'){list=todayFive().map(x=>x.row);title='Today’s 5 priorities';}
  else{const m=METRICS.find(x=>x[0]===filter)||METRICS[0];list=state.rows.filter(m[2]);title=m[1];}
  d.innerHTML='<div class="rx-panel"><div class="rx-top"><h2>Reactivation · '+esc(title)+' ('+list.length+')</h2><button type="button" data-close>Close</button></div>'+
  '<div class="rx-chips"><button type="button" class="rx-chip'+(filter==='today'&&!only?' on':'')+'" data-rx="today">Today’s 5</button>'+METRICS.map(x=>'<button type="button" class="rx-chip'+(x[0]===filter&&!only?' on':'')+'" data-rx="'+x[0]+'">'+esc(x[1])+' · '+count(x[0])+'</button>').join('')+'</div>'+
  (list.length?list.map(card).join(''):'<p class="rx-sub">Nothing in this list right now.</p>')+'</div>';
  d.dataset.only=only||'';
 }
 document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&$('rmReactDrawer'))$('rmReactDrawer').remove();});
 function onChange(ev){
  const sel=ev.target;if(sel.name!=='outcome')return;const f=sel.closest('form'),o=R.outcomeFor(sel.value);if(!o)return;
  f.querySelector('[data-guide]').innerHTML='<b>Next:</b> '+esc(o.next)+(o.meaningful?'':' <br><small>This is an attempt; it does not count as a conversation or as reactivation.</small>');
  f.follow.value=R.addBusinessDays(today(),o.days);
 }
 async function onSubmit(ev){
  ev.preventDefault();const f=ev.target,cardEl=f.closest('.rx-card'),r=state.rows.find(x=>x.name===cardEl.dataset.name),msg=cardEl.querySelector('.rx-msg'),btn=f.querySelector('[type=submit]');
  const o=R.outcomeFor(f.outcome.value),notes=f.notes.value.trim(),follow=f.follow.value;
  msg.style.color='#b0452c';
  if(!o){msg.textContent='Choose an outcome.';return;}
  if(o.meaningful&&notes.length<10){msg.textContent='Add a short note on what was discussed.';return;}
  if(!follow||follow<today()){msg.textContent='Choose a follow-up date from today forward.';return;}
  if(btn.disabled)return;btn.disabled=true;msg.style.color='';msg.textContent='Saving…';
  try{
   const saved=await api.post('amanda_activities',{agent_name:r.name,act_type:R.TASK_TYPE,act_date:today(),outcome:o.outcome,notes:(notes||o.label)+' [RX_OUTCOME:'+o.key+']',follow_up_date:follow});
   const act=Array.isArray(saved)?saved[0]:null;if(!act||act.id==null)throw Error('The conversation could not be verified as saved.');
   // Keep exactly one open reactivation task per agent: close today's, schedule the next.
   const open=await api.get('rm_work_queue?select=id,work_date&owner=eq.Amanda&source=eq.'+encodeURIComponent(R.SOURCE)+'&agent_name=eq.'+encodeURIComponent(r.name)+'&status=eq.open&order=work_date.asc');
   for(let i=0;i<(open||[]).length;i++){
    const body=i===0?{status:'worked',completed_at:new Date().toISOString(),completion_activity_id:act.id}:{status:'superseded'};
    await api.patch('rm_work_queue?id=eq.'+encodeURIComponent(open[i].id)+'&status=eq.open',body);
   }
   {
    const task=await api.post('rm_work_queue',{owner:'Amanda',agent_name:r.name,agent_key:R.canonicalKey(r.name),source:R.SOURCE,activity_type:R.TASK_TYPE,status:'open',
     reason:(o.recovery?'Service recovery · ':'Reactivation · ')+o.next,tier:r.level||null,priority_score:Number(r.ledger.priority_score||0)+(o.recovery?500:0),work_date:follow,week_start:R.mondayOf(follow)});
    if(!Array.isArray(task)||!task.length)throw Error('Conversation saved, but the next follow-up could not be scheduled. Refresh and try again.');
   }
   if(o.ready&&r.ledger.status==='reactivation'){
    const entry=Object.assign({},r.entry,{ready_for_lp_at:new Date().toISOString()});
    await api.patch('rm_work_queue?id=eq.'+encodeURIComponent(r.ledger.id)+'&status=eq.reactivation',{status:'ready_for_lp',reason:JSON.stringify(entry)});
   }
   if(typeof window.rmRefreshAfterMutation==='function'){try{window.rmRefreshAfterMutation('Reactivation conversation');}catch(e){}}
   await load(true);paint();drawer(filter,$('rmReactDrawer')?.dataset.only||'');
   const again=[...document.querySelectorAll('#rmReactDrawer .rx-card')].find(c=>c.dataset.name===r.name);
   const m2=again?again.querySelector('.rx-msg'):null;if(m2){m2.style.color='#1f5f52';m2.textContent='Saved. Next: '+o.next+' Follow-up '+fmt(follow)+'.';}
  }catch(e){btn.disabled=false;msg.style.color='#b0452c';msg.textContent=e.message||String(e);}
 }
 async function onDrawer(ev){
  const t=ev.target;if(t.id==='rmReactDrawer'||t.closest('[data-close]')){$('rmReactDrawer').remove();return;}
  if(t.closest('[data-cancel]')){t.closest('form').remove();return;}
  const chip=t.closest('[data-rx]');if(chip){drawer(chip.dataset.rx);return;}
  const b=t.closest('[data-act]');if(!b)return;const cardEl=b.closest('.rx-card'),name=cardEl.dataset.name,r=state.rows.find(x=>x.name===name),msg=cardEl.querySelector('.rx-msg');if(!r)return;
  if(b.dataset.act==='log'){const host=cardEl.querySelector('.rx-logHost');if(!host.innerHTML){host.innerHTML=logForm(r);host.querySelector('select').focus();}return;}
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
   await load(true);paint();drawer(filter,$('rmReactDrawer')?.dataset.only||'');
  }catch(e){b.disabled=false;msg.style.color='#b0452c';msg.textContent=e.message||String(e);}
 }

 /* Director Hub only (PIN-unlocked): review and run the reconciliation manually. */
 function hubOpen(){const hub=$('directorHub');return !!(hub&&!hub.hidden&&!$('dhPin')&&hub.offsetParent!==null);}
 function runPanel(){
  const existing=$('rmReactRun');
  if(!hubOpen()){if(existing)existing.remove();return;}
  if(existing)return;css();
  const box=document.createElement('section');box.id='rmReactRun';
  box.innerHTML='<div class="rx-title" style="font-weight:800;font-size:15px;color:#24144f">Power BI → Reactivation reconciliation</div><div style="font-size:12px;color:#6d6280;margin:3px 0 8px">Runs automatically after every complete Power BI upload. Use this to preview or re-run it manually.</div><button type="button" id="rmReactPreview" style="border:1px solid #cfc3e6;background:#fff;border-radius:9px;padding:7px 11px;font-weight:800;font-size:11.5px;cursor:pointer">Preview</button> <button type="button" id="rmReactExecute" disabled style="border:1px solid #66547e;background:#66547e;color:#fff;border-radius:9px;padding:7px 11px;font-weight:800;font-size:11.5px;cursor:pointer">Run reconciliation</button><div id="rmReactRunOut" style="margin-top:8px"></div>';
  $('directorHub').prepend(box);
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
  '<details open><summary>Duplicate records merged ('+(p.duplicates||[]).reduce((n,d)=>n+d.retire.length,0)+')</summary>'+list((p.duplicates||[]).flatMap(d=>d.retire.map(r=>({r,keep:d.keep}))),x=>'<li>'+esc(x.r.agent_name)+' ('+esc(x.r.lp)+') → merged into '+esc(x.keep.agent_name)+' ('+esc(x.keep.lp)+')</li>')+'</details>'+
  '<details><summary>Protected ('+p.protected.length+')</summary>'+list(p.protected,m=>'<li>'+esc(m.name)+' ('+esc(m.lp)+'): '+esc(m.reasons.join('; '))+'</li>')+'</details>'+
  '<details><summary>Name matches to confirm ('+p.uncertain.length+')</summary>'+list(p.uncertain,m=>'<li>'+esc(m.name)+' ('+esc(m.lp)+'): '+esc(m.note)+'</li>')+'</details>'+
  (o.result&&(o.result.errors.length||o.result.skipped.length)?'<details open><summary>Issues ('+(o.result.errors.length+o.result.skipped.length)+')</summary>'+list(o.result.errors.concat(o.result.skipped),m=>'<li>'+esc(m.name)+': '+esc(m.error||m.why)+'</li>')+'</details>':'');
 }
 const strategicCheck=(name,p)=>{try{return typeof wp18StrategicLabel==='function'&&wp18StrategicLabel(name,p||{})?'Strategic partner ('+wp18StrategicLabel(name,p||{})+')':'';}catch(e){return '';}};
 async function run(dry){
  const out=$('rmReactRunOut'),exe=$('rmReactExecute');out.textContent=dry?'Comparing assignments with the latest Power BI upload…':'Running reconciliation…';exe.disabled=true;
  try{
   const o=await R.reconcile(api,{dryRun:dry,strategicCheck});
   out.innerHTML=table(o);
   if(dry){exe.disabled=!(o.check.ok&&!o.plan.blocked&&o.plan.moves.length);const toA=o.plan.moves.filter(m=>m.route!=='director').length;exe.textContent='Run reconciliation ('+toA+' to Amanda, '+(o.plan.moves.length-toA)+' to Nyny)';}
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
 let observed=null;
 function watchGrid(){
  const grid=$('execCategoryGrid');if(!grid||observed===grid)return;observed=grid;
  new MutationObserver(()=>{const box=$('rmReactivationToday');if(!box||!box.innerHTML||!box.isConnected||box.parentElement!==grid){paint();}else place(box);}).observe(grid,{childList:true});
 }
 function tick(){
  if(document.hidden)return;
  runPanel();watchGrid();
  if(document.body.dataset.rmTab==='week'||$('view-week')?.classList.contains('active')){const box=$('rmReactivationToday');if(!box||!box.isConnected||!box.innerHTML)paint();else place(box);if(Date.now()-state.at>120000)refresh(false);}
 }
 document.addEventListener('click',ev=>{
  const t=ev.target.closest&&ev.target.closest('#rmReactivationToday [data-rx],#rmReactivationToday [data-rx-retry],#rmReactivationToday [data-rx-one]');if(!t)return;
  if(t.dataset.rxRetry!==undefined){refresh(true);return;}
  if(t.dataset.rxOne){drawer('today',t.dataset.rxOne);return;}
  drawer(t.dataset.rx);
 });
 window.rmReactivation={refresh,load,state:()=>state,open:drawer,run,todayFive};
 const start=()=>{refresh(true);setInterval(tick,2000);setTimeout(auto,20000);};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
