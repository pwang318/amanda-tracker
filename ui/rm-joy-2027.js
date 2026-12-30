/* A little fun for Amanda: a greeting and a line that changes through the day, a count of what she has logged, a small
 * pop-up a few times a day and a cheer after a save. Every line here was written for this tracker. Nothing here changes
 * a count, a score or a due date, and pop-ups stay out of the way while she is typing or in a form. */
(function(root){
'use strict';
const doc=root.document,framed=root.self!==root.top;
const LINES=[
 'You’ve survived every bad day so far. Undefeated.',
 'Be the energy you want to attract. Unless it’s 6 a.m. Then just be quiet.',
 'Trust the process. If there’s no process, trust the snacks.',
 'Dream big. Nap often. Hydrate occasionally.',
 'You’re not a mess. You’re a limited edition.',
 'Main character energy only. Extras can wait in the car.',
 'Bloom where you’re planted. Even if the soil is mostly iced coffee.',
 'Fall down seven times, stand up eight, check if anyone saw.',
 'She believed she could, so she did. Then she took a nap.',
 'Life’s short. Buy the shoes. Return them. Buy them again.',
 'Your vibe called. It says you look amazing.',
 'Be a flamingo. Weird, pink and completely unbothered.',
 'Shoot for the moon. If you miss, at least you had a cute outfit on.',
 'Glow up? Honey, you’re the whole power grid.',
 'Inhale confidence. Exhale that weird thing you said in 2014.',
 'Some days you’re the pigeon. Some days you’re the statue. Today, pigeon.',
 'You are somebody’s reason to smile. Possibly the dog’s. Still counts.',
 'Normal is just a setting on the dryer.',
 'Dance like nobody’s watching. They’re not. They’re on their phones.',
 'If plan A fails, there are 25 more letters and also tacos.',
 'Be yourself. Beyoncé is taken.',
 'Progress, not perfection. Perfection is exhausting and has bad hair days too.',
 'You’re doing amazing, sweetie. Even your houseplants think so. The living ones.',
 'Not all heroes wear capes. Some wear leggings and call it an outfit.',
 'Chin up, crown on, sunglasses optional but recommended.',
 'Stay humble. But also, have you seen you?',
 'Everything happens for a reason. Sometimes the reason is Mercury.',
 'A smooth sea never made a skilled sailor. Or a good story.',
 'Do one thing today that future you will brag about.',
 'Sparkle anyway. Let them squint.'
];
const CHEERS=[
 'Look at you go!',
 'Iconic behavior.',
 'And the crowd goes wild!',
 'Ten out of ten. No notes.',
 'Somebody get this woman a crown.',
 'Tiny victory dance. Right now. We’ll wait.',
 'You make it look easy. Rude, honestly.',
 'That was woman-with-a-plan energy.',
 'Chef’s kiss.',
 'Mic drop. Please pick it up, those are expensive.',
 'Gold star. The big shiny kind.',
 'She did THAT.'
];
const POPS=[
 'Unclench your jaw. Drop your shoulders. There she is.',
 'Water break! Coffee is not water. We checked.',
 'Quick reminder: you’re kind of a big deal.',
 'Stand up and stretch like a cat who pays no bills.',
 'Play your favorite song. Yes, the embarrassing one.',
 'Compliment break: you have excellent taste in everything.',
 'Go look out a window like you’re in a music video.',
 'Snack check. Everything is better with a snack.'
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
