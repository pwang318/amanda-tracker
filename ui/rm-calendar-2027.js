/* My calendar on Today's Work: this week's meetings, one simple form to add or change one, and a lighter call list on busy days.
   Saving goes through rm2027_save_meeting, which keeps the calendar row and Amanda's task together. */
(function(root){
'use strict';
const TYPES=['New Realtor Meeting','Coffee or lunch','Business planning','Office visit or headshots','Video or phone meeting','Event or workshop'];
const LPS=['Said','Osgood','Karen','Gavin','Isaak'];
const LEN=[[30,'30 minutes'],[45,'45 minutes'],[60,'1 hour'],[90,'1 hour 30 minutes'],[120,'2 hours'],[180,'3 hours'],[240,'4 hours'],[480,'All day']];
const A=()=>root.RM2027&&root.RM2027.calendar,doc=root.document;
const mins=t=>{const [h,m]=String(t||'').split(':').map(Number);return h*60+m;};
const clock=n=>{n=(n+1440)%1440;const h=Math.floor(n/60),m=n%60;return (h%12||12)+':'+String(m).padStart(2,'0')+(h<12?' AM':' PM');};
const span=(t,n)=>t?clock(mins(t))+' to '+clock(mins(t)+n):'Time not set';
const groupOf=f=>f.group_key||(String(f.notes||'').match(/\[MEETING_GROUP:([^\]]+)\]/)||[])[1]||f.id;
const plain=s=>String(s||'').replace(/\s*\[[A-Z_]+:[^\]]*\]/g,'').replace(/,\s*\d{1,2}:\d\d\s*[AP]M\s*$/i,'').trim();
// Several agents in one meeting show as one entry.
function meetings(rows){const m=new Map();(rows||[]).forEach(f=>{const id=groupOf(f)+'|'+f.event_date+'|'+f.status;let x=m.get(id);
  if(!x)m.set(id,x={group:groupOf(f),date:f.event_date,time:f.event_time?String(f.event_time).slice(0,5):'',minutes:Number(f.minutes)||60,type:f.meeting_type||'Coffee or lunch',title:f.title||plain(f.notes)||f.agent_name,place:f.place||(String(f.notes||'').match(/\[LOCATION:([^\]]+)\]/)||[])[1]||'',details:f.details||'',lp:f.lp||'',status:f.status,agents:[]});
  if(x.type!=='Event or workshop')x.agents.push(f.agent_name);});
  return [...m.values()].sort((a,b)=>(a.date+(a.time||'99')).localeCompare(b.date+(b.time||'99')));}
const dayName=(d,o)=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',Object.assign({weekday:'long',month:'long',day:'numeric',timeZone:'UTC'},o));
const dow=d=>new Date(d+'T12:00:00Z').getUTCDay();
const joinNames=l=>l.length<2?l.join(''):l.slice(0,-1).join(', ')+' and '+l[l.length-1];
function entry(x,a,t){const e=a.esc,done=x.status==='completed',past=x.date<t;
  const task=!x.agents.length&&!done?a.eventTask(x.group):null;
  const log=done||x.date>t?'':x.agents.length?x.agents.map(n=>'<button class="btn sm" data-outreach="'+e(n)+'">Log'+(x.agents.length>1?' '+e(a.dn(n).split(' ')[0]):'')+'</button>').join(''):task?'<button class="btn sm" data-done="'+e(task.id)+'">Done</button>':'';
  return '<div class="cal-item'+(done?' done':'')+'"><div class="cal-time">'+e(span(x.time,x.minutes))+'</div><div class="cal-what"><b>'+e(x.title)+'</b>'+(x.place||x.lp?'<small>'+e([x.place,x.lp&&'with '+x.lp].filter(Boolean).join(' · '))+'</small>':'')+(done?'<small class="r27ok">Done</small>':past?'<small class="r27miss">Did this happen? Log it, or change the date.</small>':'')+'</div><div class="cal-acts noprint">'+log+(done?'':'<button class="btn ghost sm" data-cal-edit="'+e(x.group)+'">Change</button>')+'</div></div>';}
function html(){
  const a=A();if(!a)return '';const e=a.esc,t=a.today(),head='<div class="cardhead"><h3 class="sec">My calendar</h3><button type="button" class="btn sm noprint" data-cal-add>Add meeting</button></div>';
  if(a.failed())return '<div class="card" id="rm27Calendar">'+head+'<p class="warn">Your meetings could not load. <button class="lnk" data-act="reload">Retry</button></p></div>';
  const list=meetings(a.rows()),by=a.days(),mon=a.add(t,-((dow(t)+6)%7)),weekEnd=a.add(mon,6),nextEnd=a.add(mon,13);
  const day=d=>{const m=list.filter(x=>x.date===d),b=by[d]||{calls:0,moved:[]},off=a.holiday(d)||(a.off(d)&&dow(d)%6?'Day off':'');
    if(dow(d)%6===0&&!m.length)return '';
    const info=off?off:b.calls+(b.calls===1?' call':' calls')+(d===t?' left on your list':' planned');
    return '<div class="cal-day"><div class="cal-date"><b>'+(d===t?'Today, ':'')+e(dayName(d))+'</b><span>'+e(info)+'</span></div>'+(m.length?m.map(x=>entry(x,a,t)).join(''):off?'':'<p class="muted sm">No meetings.</p>')+(b.moved.length&&m.some(x=>x.status==='scheduled')?'<details class="cal-moved"><summary>'+b.moved.length+(b.moved.length===1?' call':' calls')+' moved to make room</summary><p class="muted sm">'+b.moved.map(x=>e(x.name)+' to '+e(dayName(x.to,{weekday:'short',month:'short'}))).join(' · ')+'</p></details>':'')+'</div>';};
  const range=(x,y)=>{let o='';for(let d=x;d<=y;d=a.add(d,1))o+=day(d);return o;};
  const past=list.filter(x=>x.date<t&&x.status==='scheduled'),n=(x,y)=>list.filter(m=>m.date>=x&&m.date<=y).length,count=k=>k+(k===1?' meeting':' meetings');
  const later=list.filter(x=>x.date>nextEnd),quiet=!n(t,weekEnd);
  const booked=new Set(list.filter(x=>x.date>=t).flatMap(x=>x.agents.map(g=>a.key(g))));
  const mine=new Set(root.RM2027.quick.agents().filter(g=>g.mine).map(g=>g.key)),loose=[...new Map(a.acts().filter(r=>/^meeting scheduled$/i.test(r.outcome||'')&&r.follow_up_date>=t&&mine.has(a.key(r.agent_name))&&!booked.has(a.key(r.agent_name))).map(r=>[a.key(r.agent_name),r])).values()];
  return '<div class="card" id="rm27Calendar">'+head+past.map(x=>'<div class="cal-day"><div class="cal-date"><b>'+e(dayName(x.date))+'</b></div>'+entry(x,a,t)+'</div>').join('')+
    range(t,t)+(a.add(t,1)<=weekEnd&&range(a.add(t,1),weekEnd)?'<details class="grp"><summary>Rest of this week <span class="n">'+count(n(a.add(t,1),weekEnd))+'</span></summary>'+range(a.add(t,1),weekEnd)+'</details>':'')+
    '<details class="grp"'+(quiet&&n(a.add(weekEnd,1),nextEnd)?' open':'')+'><summary>Next week <span class="n">'+count(n(a.add(weekEnd,1),nextEnd))+'</span></summary>'+range(a.add(weekEnd,1),nextEnd)+'</details>'+
    (later.length?'<details class="grp"><summary>Later <span class="n">'+count(later.length)+'</span></summary>'+later.map(x=>'<div class="cal-day"><div class="cal-date"><b>'+e(dayName(x.date))+'</b></div>'+entry(x,a,t)+'</div>').join('')+'</details>':'')+
    loose.map(r=>'<p class="notice">You logged a meeting with '+e(a.dn(r.agent_name))+' but it isn’t on the calendar yet. <button class="lnk" data-cal-add="'+e(r.agent_name)+'" data-cal-date="'+e(r.follow_up_date)+'">Add it</button></p>').join('')+'</div>';
}
const opt=(v,l,s)=>'<option value="'+A().esc(v)+'"'+(String(v)===String(s)?' selected':'')+'>'+A().esc(l)+'</option>';
function form(x,preset={}){
  const a=A(),e=a.esc,t=a.today(),edit=!!x,agents=root.RM2027.quick.agents(),ck='cal-'+a.uid();
  x=x||{agents:preset.agent?[preset.agent]:[],type:'Coffee or lunch',date:preset.date||'',time:'',minutes:60,place:'',lp:'',details:'',title:''};
  const picked=[...x.agents],lens=LEN.some(l=>l[0]===x.minutes)?LEN:LEN.concat([[x.minutes,x.minutes+' minutes']]).sort((p,q)=>p[0]-q[0]);let agentsChanged=false;
  const show=n=>{const g=agents.find(q=>q.key===a.key(n));return g?g.display:a.nm(n);};
  const v=a.openDrawer(edit?'Change meeting':'Add meeting','<form data-cal-form class="cal-form" autocomplete="off"><label>What is it?<select name="type">'+TYPES.map(k=>opt(k,k,x.type)).join('')+'</select></label>'+
    '<div data-cal-who><label for="calWho">Who are you meeting?</label><div data-cal-picked class="cal-picked"></div><input id="calWho" type="text" placeholder="Start typing a name" enterkeyhint="done"><div data-cal-find class="cal-find"></div></div>'+
    '<label data-cal-name>Name of the event<input name="title" type="text" maxlength="120" value="'+e(x.type==='Event or workshop'?x.title:'')+'"></label>'+
    '<div class="cal-two"><label>Date<input name="date" type="date" min="'+t+'" value="'+e(x.date)+'"></label><label>Start time<input name="time" type="time" step="300" value="'+e(x.time)+'"></label></div>'+
    '<div class="cal-two"><label>How long?<select name="minutes">'+lens.map(l=>opt(l[0],l[1],x.minutes)).join('')+'</select></label><label>Loan partner coming<select name="lp">'+opt('','None',x.lp)+(x.lp&&!LPS.includes(x.lp)?opt(x.lp,x.lp,x.lp):'')+LPS.map(l=>opt(l,l,x.lp)).join('')+'</select></label></div>'+
    '<label>Where?<input name="place" type="text" maxlength="160" value="'+e(x.place)+'" placeholder="Office, restaurant or address"></label>'+
    '<label>What to cover (optional)<textarea name="details" rows="3" maxlength="600">'+e(x.details)+'</textarea></label>'+
    '<div data-cal-preview class="availability-preview" aria-live="polite" hidden></div><p class="warn" data-cal-msg role="alert" hidden></p>'+
    '<div class="row"><button type="submit" class="btn">'+(edit?'Save changes':'Add to calendar')+'</button>'+(edit?'<button type="button" class="btn ghost" data-cal-cancel>Cancel this meeting</button>':'')+'</div></form>');
  const f=v.querySelector('form'),q=s=>f.querySelector(s),val=n=>f.elements.namedItem(n).value.trim(),who=q('#calWho'),msg=q('[data-cal-msg]'),say=m=>{msg.hidden=!m;msg.textContent=m||'';};
  const event=()=>val('type')==='Event or workshop';
  const drawWho=()=>{q('[data-cal-picked]').innerHTML=picked.map((n,i)=>'<button type="button" class="chip" data-cal-drop="'+i+'" aria-label="Remove '+e(show(n))+'">'+e(show(n))+' ✕</button>').join('');};
  const find=()=>{const s=who.value.trim().toLowerCase(),has=new Set(picked.map(a.key));q('[data-cal-find]').innerHTML=s.length<2?'':(l=>l.length?l.map(g=>'<button type="button" data-cal-pick="'+e(g.name)+'">'+e(g.display)+(g.lp&&!/unassigned/i.test(g.lp)?' <small>'+e(g.lp)+'</small>':'')+'</button>').join(''):'<p class="muted sm">No agent by that name.</p>')(agents.filter(g=>!has.has(g.key)&&g.display.toLowerCase().includes(s)).sort((p,r)=>(r.mine-p.mine)||p.display.localeCompare(r.display)).slice(0,6));};
  const preview=()=>{const box=q('[data-cal-preview]'),d=val('date'),tm=val('time'),n=+val('minutes');box.hidden=true;q('[data-cal-who]').hidden=event();q('[data-cal-name]').hidden=!event();if(!d||d<t)return;
    const out=[],others=meetings(a.rows()).filter(m=>m.status==='scheduled'&&m.date===d&&m.group!==x.group);
    if(a.holiday(d)||a.off(d))out.push('<p><b>'+e(a.holiday(d)||'You’re off that day.')+'</b></p>');
    const clash=tm&&others.find(m=>m.time&&mins(tm)<mins(m.time)+m.minutes&&mins(m.time)<mins(tm)+n);if(clash)out.push('<p class="warn">This overlaps with '+e(clash.title)+', '+e(span(clash.time,clash.minutes))+'.</p>');
    try{const meet={...a.minutes()};if(edit&&x.date)meet[x.date]=Math.max(0,(meet[x.date]||0)-x.minutes);meet[d]=(meet[d]||0)+n;const drop=new Set([d,x.date]),saved=Object.fromEntries(Object.entries(a.saved()).filter(([,m])=>!drop.has(m.from)));
      const day=a.days({meet,saved})[d]||{calls:0,moved:[]};out.push('<p>'+(others.length?'Also that day: '+e(joinNames(others.map(m=>m.title)))+'. ':'')+'You’ll have <b>'+day.calls+(day.calls===1?' call':' calls')+'</b> that day.'+(day.moved.length?' '+day.moved.length+(day.moved.length===1?' that can wait moves':' that can wait move')+' to a day with more room: '+e(joinNames(day.moved.map(m=>m.name)))+'.':'')+'</p>');}catch(err){}
    box.innerHTML=out.join('');box.hidden=!out.length;};
  drawWho();preview();
  who.addEventListener('input',find);who.addEventListener('keydown',ev=>{if(ev.key==='Enter'){ev.preventDefault();q('[data-cal-pick]')?.click();}});
  f.addEventListener('input',ev=>{if(ev.target!==who){say('');preview();}});
  f.addEventListener('click',async ev=>{
    const p=ev.target.closest('[data-cal-pick]'),dr=ev.target.closest('[data-cal-drop]'),cx=ev.target.closest('[data-cal-cancel]');
    if(p){ev.stopPropagation();picked.push(p.dataset.calPick);agentsChanged=true;who.value='';find();drawWho();say('');const g=agents.find(r=>r.name===p.dataset.calPick);if(g&&!val('lp')&&LPS.includes(g.lp)&&!edit){f.elements.namedItem('lp').value=g.lp;}}
    if(dr){ev.stopPropagation();picked.splice(+dr.dataset.calDrop,1);agentsChanged=true;drawWho();find();}
    if(cx){ev.stopPropagation();if(!root.confirm('Cancel '+x.title+'?'))return;cx.disabled=true;try{await a.rpc('rm2027_save_meeting',{p:{action:'cancel',group:x.group,client_key:ck}});await finish('Meeting cancelled');}catch(err){cx.disabled=false;say(err.message);}}
  });
  const toast=m=>{try{root.toast(m,'success');}catch(err){}};
  const finish=async m=>{a.closeDrawer();toast(m);const n=await a.refresh();if(n)toast(n+(n===1?' call':' calls')+' moved to a day with more room');};
  f.addEventListener('submit',async ev=>{ev.preventDefault();ev.stopPropagation();const btn=q('[type=submit]');if(btn.disabled)return;
    const need=!event()&&!picked.length?'Choose who you’re meeting from the list.':event()&&!val('title')?'Name the event.':!val('date')?'Choose the date.':val('date')<t?'Choose today or a later date.':!val('time')?'Add the start time.':!val('place')&&val('type')!=='Video or phone meeting'?'Add where you’re meeting.':'';
    if(need)return say(need);
    const keep=edit&&!agentsChanged&&val('type')===x.type,p={client_key:ck,group:edit?x.group:null,type:val('type'),agents:event()?[]:picked,title:event()?val('title'):keep?x.title:'',date:val('date'),time:val('time'),minutes:+val('minutes'),place:val('place'),lp:val('lp'),details:val('details')};
    btn.disabled=true;say('');try{await a.rpc('rm2027_save_meeting',{p});await finish(edit?'Meeting updated':'Added to your calendar');}catch(err){btn.disabled=false;say(err.message);}});
}
if(doc)doc.addEventListener('click',ev=>{const add=ev.target.closest('[data-cal-add]'),ed=ev.target.closest('[data-cal-edit]');
  if(add){ev.preventDefault();form(null,{agent:add.dataset.calAdd||'',date:add.dataset.calDate||''});}
  if(ed){ev.preventDefault();const x=meetings(A().rows()).find(m=>m.group===ed.dataset.calEdit&&m.status==='scheduled');if(x)form(x);}});
const M={html,meetings,span};if(typeof module==='object'&&module.exports)module.exports=M;else root.RM27Calendar=M;
})(typeof window==='undefined'?globalThis:window);
