/* Daily recap: what Amanda worked on in her own words, one per day, including work not tied to an agent.
 * Saved to rm_daily_recaps through rm2027_save_recap and shown in Amanda's log on the Director Tracker.
 * It never adds to calls, conversations or the scorecard.
 * Required every workday from Dec 27, 2026 (first workday: Mon, Dec 28) (Director rule): today and any missed workday in the past week count as things to do. */
(function(root){
'use strict';
const doc=root.document,esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York'}).format(new Date());
const back=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()-n);return x.toISOString().slice(0,10);};
const nice=(d,o)=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric',...o});
const R={day:null,rows:null,at:0,err:'',msg:'',busy:false,drafts:{},open:null};
const START='2026-12-27';
// Set by the workspace: true on weekends, holidays and full days off.
const off=d=>typeof root.RM27Recap.isOff==='function'?root.RM27Recap.isOff(d):[0,6].includes(new Date(d+'T12:00:00Z').getUTCDay());
function missing(){if(!R.rows)return [];const t=today(),out=[];for(let i=7;i>=0;i--){const d=back(t,i);if(d>=START&&!off(d)&&!R.rows.some(r=>r.work_date===d))out.push(d);}return out;}
const due=()=>missing().length;
function changed(){root.dispatchEvent(new Event('rm-tuesday-count'));}
const saved=()=>(R.rows||[]).find(r=>r.work_date===R.day)||null;
const values=()=>R.drafts[R.day]||{did:(saved()||{}).did||'',needs:(saved()||{}).needs||''};
function html(){return '<div class="card" id="rm27Recap"></div>';}
async function load(){
  try{R.rows=await root.sbFetch('rm_daily_recaps?owner=eq.Amanda&work_date=gte.'+back(today(),7)+'&select=work_date,did,needs,revision,updated_at&order=work_date.desc');R.err='';R.at=Date.now();}
  catch(e){R.err='1';}
  paint();changed();
}
function paint(){
  const h=doc.getElementById('rm27Recap');if(!h)return;const a=doc.activeElement;if(h.contains(a)&&/TEXTAREA|SELECT/.test(a.tagName)&&!R.force)return;R.force=false;
  if(!R.rows){h.innerHTML='<div class="cardhead"><h3>Daily recap</h3></div>'+(R.err?'<p class="warn">Your recap could not load. <button type="button" class="lnk" data-rr="load">Retry</button></p>':'<p class="muted">Loading…</p>');return;}
  const t=today(),s=saved(),v=values(),dirty=!!R.drafts[R.day],at=s&&new Date(s.updated_at).toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'});
  let days='';for(let i=0;i<=7;i++){const d=back(t,i);days+='<option value="'+d+'"'+(d===R.day?' selected':'')+'>'+(i===0?'Today':i===1?'Yesterday':esc(nice(d)))+'</option>';}
  const miss=missing(),late=miss.filter(d=>d<t);if(late.length&&h.parentNode.firstElementChild!==h)h.parentNode.prepend(h);
  h.innerHTML='<div class="cardhead"><h3>Daily recap</h3><span class="'+(s?'r27ok':miss.includes(R.day)?'r27miss':'muted')+'">'+(s?'Sent '+(new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York'}).format(new Date(s.updated_at))===R.day?at:nice(String(s.updated_at).slice(0,10))):miss.includes(R.day)?'Required · not sent yet':'Not required this day')+'</span></div>'+
    (late.length?'<div class="recapLate"><b>Missing recap'+(late.length===1?'':'s')+'</b><div class="row">'+late.map(d=>'<button type="button" class="btn ghost sm" data-rr="day:'+d+'">'+esc(nice(d))+'</button>').join('')+'</div></div>':'')+
    '<label>Day<select data-rr-day>'+days+'</select></label>'+
    '<label>What did you work on?<textarea data-rr-did rows="4" maxlength="4000" placeholder="Include anything you didn’t log: office work, training, events, mailers, projects">'+esc(v.did)+'</textarea></label>'+
    '<label>Anything stuck, or that you need from Nyny? Write “None” if not.<textarea data-rr-needs rows="2" maxlength="2000">'+esc(v.needs)+'</textarea></label>'+
    '<div class="row"><button type="button" class="btn sm" data-rr="save"'+(R.busy?' disabled':'')+'>'+(R.busy?'Saving…':s?'Update recap':'Send recap')+'</button><span role="status" class="muted" data-rr-msg>'+esc(R.msg||(dirty?'Not saved yet':''))+'</span></div><p class="muted">Nyny sees this in your daily log. Calls and conversations still need their own entry to count.</p>';
}
async function save(){
  if(R.busy)return;const v=values(),day=R.day,s=saved();if(!v.did.trim()){R.msg='Write what you worked on first.';R.force=true;return paint();}
  if(!v.needs.trim()){R.drafts[day]=v;R.msg='Fill in the second box too. “None” is fine.';R.force=true;return paint();}
  R.drafts[day]=v;R.busy=true;R.msg='';R.force=true;paint();
  try{const r=await root.sbFetch('rpc/rm2027_save_recap',{method:'POST',body:JSON.stringify({p:{work_date:day,did:v.did,needs:v.needs,revision:s?s.revision:0}})});
    const row=Array.isArray(r)?r[0]:r;if(!row||row.work_date!==day||row.did!==v.did.trim())throw Error('the save was not confirmed');
    R.rows=[row,...R.rows.filter(x=>x.work_date!==day)];delete R.drafts[day];R.msg='Saved. Nyny can see it now.';
  }catch(e){R.msg='Not saved: '+String(e&&e.message||e)+'. Your text is still here.';}
  R.busy=false;R.force=true;paint();changed();
}
let wired=false;
function attach(){
  if(!doc.getElementById('rm27Recap'))return;const t=today();if(!R.day||(R.seen!==t&&!R.drafts[R.day]))R.day=t;R.seen=t;
  if(!wired){wired=true;
    doc.addEventListener('input',e=>{if(!e.target.matches('#rm27Recap textarea'))return;const h=doc.getElementById('rm27Recap');R.drafts[R.day]={did:h.querySelector('[data-rr-did]').value,needs:h.querySelector('[data-rr-needs]').value};R.msg='';h.querySelector('[data-rr-msg]').textContent='Not saved yet';});
    doc.addEventListener('change',e=>{if(e.target.matches('#rm27Recap [data-rr-day]')){R.day=e.target.value;R.msg='';R.force=true;paint();}});
    doc.addEventListener('click',e=>{const b=e.target.closest('#rm27Recap [data-rr]');if(b){const v=b.dataset.rr;if(v==='save')save();else if(v.startsWith('day:')){R.day=v.slice(4);R.msg='';R.force=true;paint();}else load();}});}
  paint();if(!R.rows||Date.now()-R.at>60000)load();
}
root.RM27Recap={html,attach,due,missing};
})(window);
