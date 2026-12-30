/* A little fun for Amanda: a greeting and a line that changes through the day, a count of what she has logged, a small
 * pop-up a few times a day and a cheer after a save. Every line here was written for this tracker. Nothing here changes
 * a count, a score or a due date, and pop-ups stay out of the way while she is typing or in a form. */
(function(root){
'use strict';
const doc=root.document,framed=root.self!==root.top;
const LINES=[
 'You don’t have to call everyone at once. Phones famously do one at a time.',
 'Somewhere out there a Realtor is hoping you’ll call. Possibly between showings. Definitely holding a coffee.',
 'Small calls, big closings.',
 'Voicemail is just a love letter with a beep.',
 'You’ve survived 100% of your Mondays. Impressive record.',
 'Confidence is calling without rehearsing it in the car first.',
 'One good conversation beats ten perfect plans.',
 'Drink some water. You’re basically a houseplant with a pipeline.',
 'Relationships are built one “just checking on you!” at a time.',
 'If they don’t pick up, that’s their loss. You had great hold energy.',
 'Progress counts even when it’s wearing sweatpants.',
 'Today’s forecast: 100% chance of charm.',
 'You’re not behind. You’re building suspense.',
 'Be the reason someone’s Tuesday file update was actually pleasant.',
 'Big dreams, tiny checkboxes.',
 'The list looks long because people trust you with it.',
 'You could sell sunshine in Ohio in January.',
 'Done is gorgeous. Perfect is on back order.',
 'Pick one name. Dial. Be delightful. Repeat as needed.',
 'Your follow-up game is stronger than airport coffee.',
 'Nobody ever closed a house by staring at a spreadsheet. Go be you.',
 'Reminder: you are the nice part of somebody’s mortgage story.',
 'Breathe in. Breathe out. Leave a voicemail.',
 'Purple was the color of royalty. Just saying.',
 'Even superheroes start with the first call.',
 'It’s only a cold call until you warm it up.',
 'You’re one “hey, how’s business?” away from a great afternoon.',
 'Slow progress still beats fast excuses.',
 'Rome wasn’t built in a day, but they did log their activity.',
 'You make hard things look like small talk.'
];
const CHEERS=['Look at you go!','One more relationship, watered and thriving.','That’s how it’s done.','Somebody give this woman a snack.','Logged like a legend.','Tiny victory dance, now.','Future you says thank you.','The tracker is blushing.','Smooth. Very smooth.','Another one! You’re on a roll.','Gold star. The big shiny kind.','And the crowd goes mild! (They’re Realtors, they’re on the phone.)'];
const POPS=['Halfway check: you’re doing better than you think.','Stretch break? Your shoulders have filed a complaint.','Just one more call before a treat. Those are the rules.','Quick reminder that you’re very good at this.','Coffee refill? Consider this your permission slip.','One tiny win before the hour’s up. Pick an easy one!','If today had a leaderboard, you’d be on it.','You’ve got this, and also great hair.'];
const now=()=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return {day:p.year+'-'+p.month+'-'+p.day,h:+p.hour,min:+p.hour*60+ +p.minute};};
const num=d=>Math.round(Date.parse(d+'T12:00:00Z')/864e5);
const esc=v=>String(v).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const KEY='rm_joy_v1',mem={get(){try{return JSON.parse(root.localStorage.getItem(KEY))||{}}catch(e){return {}}},set(v){try{root.localStorage.setItem(KEY,JSON.stringify(v))}catch(e){}}};
let count=null,cheerAt=Math.floor(Math.random()*CHEERS.length);
const line=()=>{const n=now();return LINES[(num(n.day)*4+(n.h<11?0:n.h<14?1:n.h<16?2:3))%LINES.length];}; // four a day, no repeat within a week
const hello=()=>{const h=now().h;return (h<12?'Good morning':h<17?'Good afternoon':'Good evening')+', Amanda';};
const cheer=()=>CHEERS[cheerAt++%CHEERS.length];
const tally=()=>count==null?'':count?count+' logged today'+(count>=20?' 👑':count>=10?' 🔥':count>=5?' ⭐':' 💜'):'Your first one starts the streak 💜';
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
