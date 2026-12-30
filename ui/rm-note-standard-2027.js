/* Notes that explain themselves (Nyny, Dec 30 2026). From the afternoon of December 30, 2026 a logged conversation or attempt has to say
 * what is going on, what happens next and when, so anyone can pick up the account without asking Amanda for an update.
 * check() is the one rule. Every save path calls it, and the checklist under each note box shows the same answer while she types. */
(function(root){
'use strict';
const FROM='2026-12-30',SINCE='2026-12-30T18:50'; // UTC, the way the database saves it: anything logged before this is never sent back for a better note
// Records the tracker writes itself, plus the one-tap buddy buttons.
const EXEMPT=/snapshot|classification|override|^new contract$|^clear to close$|buddy|new build client|missing contact|ownership|sync|power bi/i;
// A greeting that was only sent or left as a message needs no story. If the agent talked back, it is a conversation like any other.
const GREETING=/holiday|birthday|market update|appreciation/i;
// A cold call nobody picked up is one tap, no note (Nyny, Dec 30 2026). Once the agent talks, the full note applies.
const coldMiss=(type,out)=>/^cold calls?$/i.test(String(type||'').trim())&&/voicemail|\bvm\b|no answer/i.test(String(out||''));
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York'}).format(new Date());
// Her words only: tags, checklist data and the text the forms add around them are removed first.
function words(notes){
  let s=String(notes||'').replace(/\u2063{3}[\s\S]*?\u2064{3}/g,' ').replace(/\[[A-Z0-9_]+(?::[^\]]*)?\]/g,' ').replace(/INTAKE PENDING\s*\{[^}]*\}/gi,' ').replace(/[\u200B-\u200F\u2060-\u206F\uFEFF]/g,'');
  const fb=/\|\s*Feedback:\s*([\s\S]*?)(?:\s*\|\s*File note:|$)/i.exec(s);
  if(fb)s=fb[1];else if(/^\s*(CTC|NEW CONTRACT) · /.test(s))s='';
  return s.replace(/✅ New Realtor Meeting quick checklist complete:[^\n]*✓/g,' ').replace(/^\s*RM assignment:[^.|]*[.|]\s*/i,'').replace(/\s*\|\s*Assignment reason:[\s\S]*$/i,'').replace(/\s+/g,' ').trim();
}
const FILLER=/\b(tt|lm|vm|talked to (?:them|him|her)|left (?:a )?(?:message|voicemail|vm)|(?:sent|send|gave)(?: (?:an?|the|them|him|her))?(?: follow[- ]?up)? (?:update|text|email)|(?:and )?texted|touch(?:ed)?[- ]?base|check(?:ed|ing) in|follow(?:ed|ing)? up|reached out|all set|no updates?)\b/gi;
const NEXT=/\b(next steps?|next[:,]|next (?:i|we|he|she|they|amanda|gavin|karen|osgood|said|isaak|nyny)\b|(?:i|we|he|she|they|it)(?:['’]ll| will)|will (?:call|text|email|send|follow|check|update|reach|meet|confirm|let|share|set|schedule|introduce|ask|try|get)|going to|plan(?:s|ning)? to|needs? to|waiting (?:on|for)|follow(?:ing)?[- ]?up (?:on|with|in|by|next|after|monday|tuesday|wednesday|thursday|friday)|call (?:him|her|them|back)|try (?:again|back)|nothing (?:else )?(?:is )?needed|no next step|scheduled (?:for|a))/i;
const WHEN=/\b(today|tomorrow|tonight|monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tues?|wed|thurs?|fri|this week|next week|next month|this month|end of (?:the )?(?:week|month|day)|\d{1,2}\/\d{1,2}|(?:jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]*\.? \d{1,2}|january|february|march|april|august|september|october|november|december|in \d+ (?:days?|weeks?|months?)|in an? (?:few days|couple (?:of )?(?:days|weeks)|week|month)|(?:after|once|when|until|before) (?:the |she|he|they|we|it|i|closing|appraisal|underwriting|new year))/i;
const ATTEMPT=/voicemail|\bvm\b|no answer|text(?:ed)?(?: sent)?$|unable to connect|repeated unsuccessful|email or text/i;
const count=s=>(s.replace(FILLER,' ').match(/[A-Za-z0-9$%][A-Za-z0-9'’$%\/.-]*/g)||[]).length;
// {story,next,when}: true when that part is there. A tried-but-missed call needs less of a story than a conversation.
function parts(text,o){
  o=o||{};const s=words(text),try_=!!o.attempt;
  return {story:count(s)>=(try_?6:12),next:!!o.hasNext||NEXT.test(s),when:!!o.hasNext||!!o.follow||WHEN.test(s)};
}
const ASK={story:a=>a?'say why you reached out and what you left them':'say what’s going on: what they told you and where things stand',next:()=>'add what happens next and who does it',when:()=>'add when, or pick a follow-up date'};
function message(p,attempt){const l=['story','next','when'].filter(k=>!p[k]).map(k=>ASK[k](attempt));return l.length?'This note needs a little more so anyone can pick it up. Please '+l.join('; ')+'.':'';}
// null = fine (or not covered by the rule). Otherwise the sentence to show her.
function check(r,day){
  if(!r)return null;
  // Everything newly logged is covered, whatever day it happened. Fixing a typo in an entry saved before the rule is never blocked.
  if((day||today())<FROM||r.created_at&&String(r.created_at).replace(' ','T').slice(0,16)<SINCE)return null;
  const type=String(r.act_type||''),raw=String(r.notes||''),out=String(r.outcome||'');
  if(coldMiss(type,out))return null;
  if(/^no update needed$/i.test(out))return count(words(raw))+(words(raw)?1:0)>=2?null:'Say why no update is needed, like “already closed” or “Dave Summers file.”';
  if(EXEMPT.test(type)||/\[TXN_TRIGGER\]|^\s*✉️ Year-end/.test(raw)||/non-call|^updated$|^pending$|cancel|no.?show/i.test(out)||/\[RM_OWNER:Nyny\]/.test(raw)&&!/\[RM_ATTENDEES:[^\]]*Amanda/.test(raw))return null;
  const attempt=ATTEMPT.test(out);if(GREETING.test(type)&&(attempt||/sent|deliver|complete/i.test(out)))return null;
  return message(parts(raw,{attempt,follow:r.follow_up_date,hasNext:r.hasNext||/no further contact/i.test(out)}),attempt)||null;
}
// Her shorthand, written out wherever a note is shown.
function plain(s){return String(s||'').replace(/(^|[\s.;,(])TT\b\s*[-–:]?\s*(\S+)?/g,(m,a,w)=>a+(!w?'Talked to them':/^(with|about|to|and)$/i.test(w)?'Talked '+w:'Talked to them: '+w)).replace(/(^|[\s.;,(])(?:LM|Lm)\b\s*[-–:]?\s*/g,'$1Left a message ').replace(/\s{2,}/g,' ').replace(/ ([.,;])/g,'$1').trim();}
const api={FROM,coldMiss,words,parts,check,plain,message};
if(typeof module==='object'&&module.exports)module.exports=api;
root.RM27Notes=api;
if(!root.document)return;
const doc=root.document,BOX='[data-qltext],[data-txf="feedback"],[data-tuef="notes"],[data-k="learned"],#activityNotes,#v175OutreachNotes,#editNotes,[data-rcf="notes"],.rx-card textarea[name="notes"]';
const css='.nsBox{margin:6px 0 10px;padding:9px 11px;border-radius:10px;background:#f6f1ff;border:1px solid #ddd0f5;font-size:13px;line-height:1.5;color:#3b2b5c;text-align:left;font-weight:400;text-transform:none;letter-spacing:normal}.nsBox ul{list-style:none;margin:4px 0 0;padding:0;display:flex;flex-wrap:wrap;gap:3px 14px}.nsBox li{display:inline-flex;gap:5px}.nsBox li.ok{color:#25664f;font-weight:650}.nsBox details{margin-top:4px}.nsBox summary{cursor:pointer;font-weight:650;padding:4px 0}.nsBox p{margin:3px 0}';
const EX={file:'“Talked to Don Grey on Theresa’s team. The appraisal came back at value and we’re still on track to close January 8. Next, I’ll send Don the clear to close as soon as underwriting signs off, likely Tuesday.”',rel:'“Talked to Zach. He has two buyers looking in Hilliard, and one needs a preapproval. He’s been slow since the holidays. Next, Osgood will call the buyer tomorrow and I’ll check in with Zach on Friday.”',miss:'“Left a message asking about his buyers for January and offered a business planning session. Next, I’ll try a text Thursday morning.”'};
function context(t){
  const box=t.closest('.qlSheet,.tue-form,.rc27-form,.tx-side,[data-txcard],form,.pad,.modal,.v175-modal,#view-log')||t.parentElement.parentElement,d=[...box.querySelectorAll('input[type=date]')].filter(x=>!/act_?date|date$/i.test((x.id||'')+(x.dataset.k||'')+(x.name||''))||/follow/i.test((x.id||'')+(x.dataset.k||''))).some(x=>x.value);
  let out='';const how=box.querySelector('[data-qls="how"][aria-pressed="true"]'),sel=box.querySelector('[data-tuef="outcome"],select[data-txf="outcome"],#activityOutcome,#v175OutreachOutcome,#editOutcome,[data-rcf="outcome"],select[name="outcome"]'),group=box.querySelector('[data-g][aria-pressed="true"]');
  if(how)out=/voicemail|text|none/.test(how.dataset.v)?'voicemail':'';else if(sel)out=sel.name==='outcome'&&sel.selectedOptions[0]?sel.selectedOptions[0].textContent:sel.value;else if(group)out=group.dataset.g;
  return {free:t.id==='activityNotes'&&coldMiss(doc.getElementById('activityType')?.value,out),attempt:ATTEMPT.test(out),follow:d,hasNext:t.matches('[data-k="learned"]'),file:t.matches('[data-txf],[data-tuef]')||!!box.querySelector('[data-qls="file"][aria-pressed="true"]')};
}
function paint(t){
  let b=t._ns;if(!b||!b.isConnected){b=doc.createElement('div');b.className='nsBox';b.setAttribute('aria-live','polite');const mic=t.nextElementSibling;(mic&&mic.matches('.qlMic')?mic:t.closest('.qlTalk')||t).insertAdjacentElement('afterend',b);t._ns=b;}
  const c=context(t);if(c.free){b.innerHTML='<b>No note needed for a voicemail or no answer. Just save. 💜</b>';return;}
  const p=parts(t.value,c),open=b.querySelector('details')?.open,item=(k,l)=>'<li class="'+(p[k]?'ok':'')+'"><span aria-hidden="true">'+(p[k]?'✓':'○')+'</span>'+l+'</li>';
  b.innerHTML='<b>'+(p.story&&p.next&&p.when?'Great note. Anyone could pick this up. 💜':'Could someone else pick this up from here?')+'</b><ul>'+item('story',c.attempt?'Why you reached out':'What’s going on')+(c.hasNext?'':item('next','What happens next')+item('when','When'))+'</ul>'+'<details'+(open?' open':'')+'><summary>See an example</summary><p>'+(c.attempt?EX.miss:c.file?EX.file:EX.rel)+'</p></details>';
}
if(root.self===root.top){
  const st=doc.createElement('style');st.textContent=css;(doc.head||doc.documentElement).appendChild(st);
  doc.addEventListener('focusin',e=>{if(e.target.matches&&e.target.matches(BOX))setTimeout(()=>{if(e.target.isConnected)paint(e.target);},0);});
  const again=e=>{if(!e.target.closest)return;if(e.target.matches(BOX)){paint(e.target);return;}setTimeout(()=>doc.querySelectorAll('.nsBox').forEach(b=>{const t=[...doc.querySelectorAll(BOX)].find(x=>x._ns===b);if(t)paint(t);}),0);};
  doc.addEventListener('input',again);doc.addEventListener('change',again);doc.addEventListener('click',e=>{if(e.target.closest&&e.target.closest('[data-qls],[data-g],[data-o]'))again(e);});
}
})(typeof window!=='undefined'?window:globalThis);
