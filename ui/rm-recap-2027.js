/* Daily recap: what Amanda worked on in her own words, one per day, including work not tied to an agent.
 * Saved to rm_daily_recaps through rm2027_save_recap and shown in Amanda's log on the Director Tracker.
 * It never adds to calls, conversations or the scorecard.
 * Required every workday from Jan 4, 2027 (first workday: Mon, Jan 4) (Director rule): today and any missed workday in the past week count as things to do. */
(function(root){
'use strict';
const doc=root.document,esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York'}).format(new Date());
const back=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()-n);return x.toISOString().slice(0,10);};
const nice=(d,o)=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric',...o});
const R={day:null,rows:null,at:0,err:'',msg:'',busy:false,drafts:{},open:null};
const START='2027-01-04';
// Set by the workspace: true on weekends, holidays and full days off.
const off=d=>typeof root.RM27Recap.isOff==='function'?root.RM27Recap.isOff(d):[0,6].includes(new Date(d+'T12:00:00Z').getUTCDay());
function missing(){if(!R.rows)return [];const t=today(),out=[];for(let i=7;i>=0;i--){const d=back(t,i);if(d>=START&&!off(d)&&!R.rows.some(r=>r.work_date===d))out.push(d);}return out;}
const due=()=>missing().length;
function changed(){root.dispatchEvent(new Event('rm-tuesday-count'));}
const saved=()=>(R.rows||[]).find(r=>r.work_date===R.day)||null;
const prefix='Submitted to Daniel · Outstanding at closeout\n', divider='\n\nWhy still open\n';
function parts(row){
  if(!row||!row.did.startsWith(prefix))return null;
  const end=row.did.indexOf(divider,prefix.length);
  if(end<0)return null;
  return {snapshot:row.did.slice(prefix.length,end),did:row.did.slice(end+divider.length),needs:row.needs||''};
}
const values=()=>R.drafts[R.day]||parts(saved())||{did:(saved()||{}).did||'',needs:(saved()||{}).needs||''};
const snapshot=()=>parts(saved())?.snapshot||(root.RM2027?.recapOutstanding?.(R.day)||['Outstanding counts unavailable.']).join('\n');
// Updating today's recap sends today's current counts. If they can't be read, the earlier ones stay.
const fresh=()=>{const l=R.day===today()&&root.RM2027?.recapOutstanding?.(R.day);return l&&!/still loading|unavailable/.test(l.join())?l.join('\n'):snapshot();};
// Show the saved text as two short lists with their totals. The saved wording itself is not changed.
const LOAN=/^(Tuesday listing-agent updates|New-contract calls|Clear-to-close calls)$/;
function countsHtml(text){
  let prosp='';const groups=[['Loan calls',[]],['Agents to reach',[]],['Quick answers',[]]],notes=[];
  String(text).split('\n').forEach(line=>{
    const p=/^Prospecting: (\d+ of \d+) calls, (\d+ of \d+) minutes\.$/.exec(line);
    if(p){prosp='<div class="rrGroup"><div class="rrHead"><span>Prospecting</span></div><div class="rrRow"><span>Cold calls</span><span>'+p[1]+'</span></div><div class="rrRow"><span>Minutes</span><span>'+p[2]+'</span></div></div>';return;}
    const m=/^(.+) — (?:(\d+) open|(unavailable))$/.exec(line);
    if(m)groups[LOAN.test(m[1])?0:/go quiet/.test(m[1])?2:1][1].push([m[1],m[2]==null?null:Number(m[2])]);
    else if(line.trim()&&!/^(Agent outreach in total|Agents to contact) — /.test(line))notes.push(line);
  });
  return prosp+groups.filter(g=>g[1].length).map(([name,rows])=>{
    const known=rows.every(r=>r[1]!=null),sum=rows.reduce((n,r)=>n+(r[1]||0),0);
    return '<div class="rrGroup"><div class="rrHead"><span>'+name+'</span><b>'+(known?sum:'—')+'</b></div>'+rows.map(r=>'<div class="rrRow"><span>'+esc(r[0])+'</span><span>'+(r[1]==null?'unavailable':r[1])+'</span></div>').join('')+'</div>';
  }).join('')+notes.map(n=>'<p class="muted">'+esc(n)+'</p>').join('');
}
const doneText=()=>{const p=root.RM2027?.workloadToday?.()?.prospecting;return 'All assigned work completed.'+(p&&p.goalCalls&&R.day===today()?' Prospecting: '+p.calls+' of '+p.goalCalls+' calls, '+p.min+' of '+p.goalMin+' minutes.':'');};
const allComplete=()=>snapshot()==='No outstanding items.';
const gateHost=()=>doc.querySelector('#rrCloseout[open] .card');
const host=()=>gateHost()||doc.getElementById('rm27Recap');
function html(){return '<div class="card" id="rm27Recap"></div>';}
async function load(){
  if(R.loading||R.busy)return;R.loading=true;
  try{R.rows=await root.sbFetch('rm_daily_recaps?owner=eq.Amanda&work_date=gte.'+back(today(),7)+'&select=work_date,did,needs,revision,created_at,updated_at&order=work_date.desc');R.err='';R.at=Date.now();}
  catch(e){R.err='1';}
  R.loading=false;paint();changed();checkGate();
}
function paint(){
  const h=host();if(!h)return;const a=doc.activeElement;if(h.contains(a)&&/TEXTAREA|SELECT/.test(a.tagName)&&!R.force)return;R.force=false;
  if(!R.rows){h.innerHTML='<div class="cardhead"><h3>Daily recap</h3></div>'+(R.err?'<p class="warn">Your recap could not load. <button type="button" class="lnk" data-rr="load">Retry</button></p>':'<p class="muted">Loading…</p>');return;}
  const t=today(),s=saved(),v=values(),dirty=!!R.drafts[R.day],
    // Sent is when the recap was first submitted. A later edit is shown beside it and never moves it.
    stamp=x=>{const d=new Date(x),day=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York'}).format(d);return day===R.day?d.toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'}):nice(day);},
    sentAt=s&&stamp(s.created_at||s.updated_at),editAt=s&&s.created_at&&stamp(s.updated_at);
  let days='';for(let i=0;i<=7;i++){const d=back(t,i);if(i>0&&!R.rows.some(r=>r.work_date===d)&&(d<START||off(d)))continue;days+='<option value="'+d+'"'+(d===R.day?' selected':'')+'>'+(i===0?'Today':i===1?'Yesterday':esc(nice(d)))+'</option>';}
  const miss=missing(),late=miss.filter(d=>d<t);if(!gateHost()&&late.length&&h.parentNode.firstElementChild!==h)h.parentNode.prepend(h);
  h.innerHTML='<div class="cardhead"><h3>Daily recap</h3><span class="'+(s?'r27ok':miss.includes(R.day)?'r27miss':'muted')+'">'+(s?'Sent '+sentAt+(editAt&&editAt!==sentAt?'<small style="display:block;font-weight:400;color:#6b6478">Edited '+editAt+'</small>':''):miss.includes(R.day)?'Required · not sent yet':'Not required this day')+'</span></div>'+
    (!gateHost()&&late.length?'<div class="recapLate"><b>Missing recap'+(late.length===1?'':'s')+'</b><div class="row">'+late.map(d=>'<button type="button" class="btn ghost sm" data-rr="day:'+d+'">'+esc(nice(d))+'</button>').join('')+'</div></div>':'')+
    '<label>Day<select data-rr-day'+(gateHost()||R.busy?' disabled':'')+'>'+days+'</select></label>'+
    (s&&!parts(s)?'<label>What did you work on?<textarea data-rr-did maxlength="4000">'+esc(v.did)+'</textarea></label><label>Stuck or needs from Nyny<textarea data-rr-needs maxlength="2000">'+esc(v.needs)+'</textarea></label>':
    '<h4>'+(parts(s)?'Open when you sent this':R.day===t?'Still open today':'Still open that day')+'</h4>'+(parts(s)||allComplete()||R.day!==t?'':'<p class="muted rrHint">This is today’s list added up. It isn’t extra work.</p>')+'<div data-rr-counts data-text="'+esc(snapshot())+'">'+countsHtml(snapshot())+'</div>'+
    (allComplete()?'<p>All assigned work is complete. Submit to confirm your daily recap.</p><input type="hidden" data-rr-did value="All assigned work completed."><input type="hidden" data-rr-needs value="None">':'<label>Why is this work still open?<textarea data-rr-did rows="3" maxlength="2400">'+esc(v.did)+'</textarea></label>'+
    '<label>What will you do next, and by when?<textarea data-rr-needs rows="2" maxlength="2000">'+esc(v.needs)+'</textarea></label>'))+
    '<button type="button" class="btn sm" data-rr="save"'+(R.busy?' disabled':'')+'>'+(R.busy?'Submitting…':s?'Update recap for Daniel':'Submit recap to Daniel')+'</button>'+
    '<p role="status" data-rr-msg>'+esc(R.msg||(dirty?'Not saved yet':''))+'</p><small>Daniel and Nyny can read submitted recaps in the Director Tracker under Amanda’s log.</small>';

}
async function save(){
  if(R.busy)return;const v=allComplete()?{did:doneText(),needs:'None'}:values(),day=R.day,s=saved();if(!v.did.trim()){R.msg='Explain why the work is still open, or enter None if everything is complete.';R.force=true;return paint();}
  if(!v.needs.trim()){R.drafts[day]=v;R.msg='Enter the next steps and timing, or None if no follow-up is needed.';R.force=true;return paint();}
  const did=s&&!parts(s)?v.did.trim():prefix+fresh()+divider+v.did.trim();
  R.drafts[day]=v;R.busy=true;R.msg='';R.force=true;paint();
  try{const r=await root.sbFetch('rpc/rm2027_save_recap',{method:'POST',body:JSON.stringify({p:{work_date:day,did,needs:v.needs.trim(),revision:s?s.revision:0}})});
    const row=Array.isArray(r)?r[0]:r;if(!row||row.work_date!==day||row.did!==did||row.needs!==v.needs.trim())throw Error('the save was not confirmed');
    R.rows=[row,...R.rows.filter(x=>x.work_date!==day)];delete R.drafts[day];R.msg='Submitted to Daniel’s daily recap view.';
  }catch(e){R.msg='Not saved: '+String(e&&e.message||e)+'. Your text is still here.';}
  R.busy=false;R.force=true;paint();changed();checkGate();
}
let wired=false;
function wire(){
  if(!wired){wired=true;
    doc.addEventListener('input',e=>{if(!e.target.matches('[data-rr-did],[data-rr-needs]'))return;const h=host();R.drafts[R.day]={did:h.querySelector('[data-rr-did]').value,needs:h.querySelector('[data-rr-needs]').value};R.msg='';h.querySelector('[data-rr-msg]').textContent='Not saved yet';});
    doc.addEventListener('change',e=>{if(e.target.matches('[data-rr-day]')){R.day=e.target.value;R.msg='';R.force=true;paint();}});
    doc.addEventListener('click',e=>{const b=e.target.closest('[data-rr]');if(b){const v=b.dataset.rr;if(v==='save')save();else if(v.startsWith('day:')){R.day=v.slice(4);R.msg='';R.force=true;paint();}else load();}});}
}
function attach(){
  if(!doc.getElementById('rm27Recap'))return;
  const t=today();if(!R.day||(R.seen!==t&&!gateHost()))R.day=t;R.seen=t;
  wire();paint();if(!R.rows||Date.now()-R.at>60000)load();
}
// January workdays only. Keep the missing-day requirement across reloads within
// the same seven-day backfill period enforced by the shared recap service.
function checkGate(){
  if(root.self!==root.top)return; // read in the background by the Director Tracker: never prompt there
  const t=today(),dialog=doc.getElementById('rrCloseout');
  if(t<START||!R.rows||!root.RM2027?.state?.loaded)return;
  const hour=Number(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',hourCycle:'h23'}).format(new Date()));
  if(root.RM2027.availability?.(t)==null)return;
  const day=missing().find(d=>d>=START&&(d<t||hour>=18));
  if(!day){if(dialog?.open){dialog.close();paint();}return;}
  if(R.busy||dialog?.open&&R.day===day)return;
  if(R.logging&&doc.body.getAttribute('data-rm-tab')==='log')return;
  R.logging=false;
  wire();
  const gate=dialog||doc.createElement('dialog');
  if(!dialog){
    gate.id='rrCloseout';gate.className='rm27';gate.setAttribute('aria-label','Required daily recap');
    gate.style.cssText='width:min(520px,92vw);max-height:88vh;overflow:auto;border:0;border-radius:16px;margin:auto;padding:18px;background:#fff';
    gate.innerHTML='<h3 style="margin:0 0 10px">One recap to finish</h3><div class="card"></div><button type="button" class="btn ghost sm">Log missing activity</button>';
    gate.lastElementChild.onclick=()=>{R.logging=true;gate.close();root.switchTab('log');};
    gate.addEventListener('cancel',e=>e.preventDefault());doc.body.append(gate);
  }
  R.day=day;if(!gate.open)gate.showModal();R.force=true;paint();
  const picker=gate.querySelector('[data-rr-day]');if(picker)picker.disabled=true;
}
root.addEventListener('rm-tuesday-count',()=>{const data=host()?.querySelector('[data-rr-counts]');if(data){const now=snapshot();if((data.dataset.text==='No outstanding items.')!==allComplete()){R.force=true;paint();}else if(data.dataset.text!==now){data.dataset.text=now;data.innerHTML=countsHtml(now);}}});
root.RM27Recap={html,attach,due,missing};
root.setInterval(()=>{if(doc.hidden||today()<START||!root.RM2027?.state?.loaded)return;

  if(!R.busy&&Date.now()-R.at>60000)load();else checkGate();
},15000);
})(window);
