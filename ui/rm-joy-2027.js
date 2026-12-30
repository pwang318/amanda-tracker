/* A little fun for Amanda: a greeting and a line that changes through the day, a count of what she has logged, a small
 * pop-up a few times a day and a cheer after a save. Every line here was written for this tracker. Nothing here changes
 * a count, a score or a due date, and pop-ups stay out of the way while she is typing or in a form. */
(function(root){
'use strict';
const doc=root.document,framed=root.self!==root.top;
const LINES=[
 'Be the call they answer, not the one they watch ring.',
 'A Realtor said “let’s grab coffee.” That’s basically a contract.',
 'Follow up like you left your favorite hoodie at their house.',
 'Somebody on this list is about to say “I was just thinking about you.”',
 'They said “call me after the holidays.” Oh, we will.',
 '“I’ll keep you in mind.” Great. Go live there rent-free.',
 'You miss 100% of the calls you only rehearse in your head.',
 'Be so good at follow-up they think you have a twin.',
 'Some people chase dreams. You chase Realtors. Same cardio.',
 'Main character energy. Ten-second voicemail.',
 'Nobody remembers the rate sheet. Everybody remembers who called.',
 'Eat the frog first. The frog is the call you’ve moved three times.',
 'Sometimes “no” just means “not until my other lender ghosts me.”',
 'You don’t need motivation. You need one call and a decent playlist.',
 'Today’s goal: hard to forget, easy to text back.',
 'If they say “who’s this?”, congratulations, it’s a comeback story.',
 'Fortune favors the bold. Also the ones who wrote it down.',
 'Every favorite agent was once a stranger who picked up.',
 'Left on read? Cute. We have a follow-up date for that.',
 'Plot twist: the call you’re dreading is the one with a buyer.',
 'Charm gets the coffee. Follow-up gets the closing.',
 'Do it scared. Do it tired. Do it on speaker while the coffee brews.',
 'Not every call goes well. Some go to a full mailbox.',
 'You’re not bothering them. That was the other lender.',
 'Consistency: less glamorous than talent, closes more houses.',
 'Behind every great closing is someone who called one more time.',
 'Small talk is just market research with better manners.',
 'Realtors never sleep. They also never check voicemail. Text too.',
 'New day, same coffee order, stronger follow-up.',
 'Confidence level: calling without texting “is now a good time?” first.'
];
const CHEERS=[
 'Logged. Who’s next?',
 'And it’s in writing. Love that for you.',
 'One down. The list felt that.',
 'Receipts: saved.',
 'Smooth. They’ll be telling people about you.',
 'That’s one less thing living in your head.',
 'Look at that, it took ten seconds.',
 'Somebody get her a snack.',
 'The follow-up queen has logged on.',
 'If you didn’t log it, it didn’t happen. It happened.',
 'Clean. Quick. Iconic.',
 'No sticky notes were harmed.'
];
const POPS=[
 'Quick one before lunch? Pick the easiest name and run.',
 'Unclench your jaw. Now call someone nice.',
 'You’ve had worse days with worse coffee.',
 'Someone on your list is bored at an open house right now.',
 'Two calls, then a snack. That’s the whole plan.',
 'Stand up, stretch, terrify a voicemail.',
 'Future you would like this logged now, please.',
 'Call the one who always talks for 40 minutes. Fine, call someone else.'
];
const now=()=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return {day:p.year+'-'+p.month+'-'+p.day,h:+p.hour,min:+p.hour*60+ +p.minute};};
const num=d=>Math.round(Date.parse(d+'T12:00:00Z')/864e5);
const esc=v=>String(v).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const KEY='rm_joy_v1',mem={get(){try{return JSON.parse(root.localStorage.getItem(KEY))||{}}catch(e){return {}}},set(v){try{root.localStorage.setItem(KEY,JSON.stringify(v))}catch(e){}}};
let count=null,cheerAt=Math.floor(Math.random()*CHEERS.length);
const line=()=>{const n=now();return LINES[(num(n.day)*4+(n.h<11?0:n.h<14?1:n.h<16?2:3))%LINES.length];}; // four a day, no repeat within a week
const hello=()=>{const h=now().h;return (h<12?'Good morning':h<17?'Good afternoon':'Good evening')+', Amanda';};
const cheer=()=>CHEERS[cheerAt++%CHEERS.length];
const tally=()=>count==null?'':count?count+' logged today'+(count>=20?' 👑':count>=10?' 🔥':count>=5?' ⭐':' 💜'):'';
const html=()=>'<p class="joyLine" id="rm27JoyLine">'+esc(line())+'</p><p class="joyTally" id="rm27JoyTally">'+esc(tally())+'</p>';
const SYSTEM=/snapshot|classification|override|data sync|power bi|tier migration|^lp |^new contract$|^clear to close$|portfolio ·|missing/i;
async function recount(){
  if(framed||typeof root.sbFetch!=='function')return;
  try{const rows=await root.sbFetch('amanda_activities?act_date=eq.'+now().day+'&select=id,act_type,notes,outcome&limit=1000');
    const mine=(rows||[]).filter(r=>!SYSTEM.test(r.act_type||'')&&!/\[TXN_TRIGGER\]/.test(r.notes||'')&&(typeof root.getRmAttendees!=='function'||root.getRmAttendees(r).includes('Amanda')));
    count=mine.length;const t=doc.getElementById('rm27JoyTally');if(t)t.textContent=tally();}catch(e){}
}
const busy=()=>doc.hidden||doc.querySelector('#rm27QL,#rm27Drawer,dialog[open],.modal.show,.modal-overlay.open')||/^(INPUT|TEXTAREA|SELECT)$/.test((doc.activeElement||{}).tagName||'');
function pop(text){
  const o=doc.getElementById('rm27Pop');if(o)o.remove();const d=doc.createElement('div');d.id='rm27Pop';d.setAttribute('role','status');
  d.innerHTML='<span aria-hidden="true">💜</span><p>'+esc(text)+'</p><button type="button" data-joy="x" aria-label="Close">✕</button><button type="button" class="joyMute" data-joy="mute">No more today</button>';
  doc.body.appendChild(d);setTimeout(()=>{if(d.isConnected&&!d.matches(':hover,:focus-within'))d.remove();},10000);
}
const TIMES=[10*60+30,13*60,15*60+15]; // Eastern, on workdays
function tick(){
  const n=now(),m=mem.get(),w=new Date(n.day+'T12:00:00Z').getUTCDay();
  const l=doc.getElementById('rm27JoyLine');if(l&&l.textContent!==line())l.textContent=line();
  const g=doc.querySelector('.hero.joyful .hello');if(g&&g.textContent!==hello())g.textContent=hello();
  if(framed||w===0||w===6||m.mute===n.day||n.min>17*60||root.RM2027&&root.RM2027.availability&&root.RM2027.availability(n.day)===0)return;
  const slot=TIMES.filter(x=>x<=n.min).length;if(!slot||(m.day===n.day&&m.slot>=slot)||busy())return;
  mem.set({...m,day:n.day,slot});pop(POPS[(num(n.day)*3+slot)%POPS.length]);
}
let timer=0;
function logged(e){clearTimeout(timer);timer=setTimeout(recount,1200);const n=now();if(!(e&&e.detail&&e.detail.quick)&&mem.get().mute!==n.day&&!framed)setTimeout(()=>{if(!busy())pop(cheer());},900);}
if(!framed&&doc){
  doc.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-joy]');if(!b)return;if(b.dataset.joy==='mute')mem.set({...mem.get(),mute:now().day});const d=doc.getElementById('rm27Pop');if(d)d.remove();});
  ['rm-logged','rm-tuesday-updated'].forEach(x=>root.addEventListener(x,logged));root.addEventListener('rm-transaction-saved',()=>{clearTimeout(timer);timer=setTimeout(recount,1200);});
  setTimeout(recount,3500);setInterval(tick,30000);setTimeout(tick,9000);doc.addEventListener('visibilitychange',()=>{if(!doc.hidden)setTimeout(tick,2500);});
}
root.RM27Joy={hello,html,cheer,line,_test:{LINES,POPS,CHEERS,tick}};
})(window);
