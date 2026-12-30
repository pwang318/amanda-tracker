/* My calendar on Today's Work: a week strip, one day at a time, with that day's plan around its meetings (drive time included).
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
  if(!x)m.set(id,x={group:groupOf(f),date:f.event_date,time:f.event_time?String(f.event_time).slice(0,5):'',minutes:Number(f.minutes)||60,type:f.meeting_type||'Coffee or lunch',title:f.title||plain(f.notes)||f.agent_name,place:f.place||(String(f.notes||'').match(/\[LOCATION:([^\]]+)\]/)||[])[1]||'',details:f.details||'',lp:f.lp||'',status:f.status,drive:f.drive,agents:[]});
  if(x.type!=='Event or workshop')x.agents.push(f.agent_name);});
  return [...m.values()].sort((a,b)=>(a.date+(a.time||'99')).localeCompare(b.date+(b.time||'99')));}
const dayName=(d,o)=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',Object.assign({weekday:'long',month:'long',day:'numeric',timeZone:'UTC'},o));
const dow=d=>new Date(d+'T12:00:00Z').getUTCDay();
const joinNames=l=>l.length<2?l.join(''):l.slice(0,-1).join(', ')+' and '+l[l.length-1];
// Meetings away from the office get 20 minutes each way unless she sets something else.
const atOffice=p=>/easton oval|^\s*(the |our |nfm )*office/i.test(p||'');
const driveOf=m=>m.drive!=null?Number(m.drive):m.type==='Video or phone meeting'||atOffice(m.place)||!m.place?0:20;
const byDay=rows=>meetings(rows).filter(m=>m.status!=='cancelled').reduce((o,m)=>((o[m.date]||(o[m.date]=[])).push(m),o),{});
const samePlace=(p,q)=>p&&q&&(p.toLowerCase()===q.toLowerCase()||atOffice(p)&&atOffice(q));
// One working day, 9 to 5: meetings and drives are fixed, then a break, the recap, prospecting, contract calls, and agent calls in what is left.
function plan({meetings:ms=[],off=[],now=0,prosp=0,contract=0,tuesday=0,recap=15,calls=[]}){
  const S=540,E=1020,CALL=20,rows=[],busy=off.filter(o=>o[1]>o[0]).map(o=>[...o]),put=(from,to,kind,label,x)=>{rows.push({from,to,kind,label,...x});};
  off.forEach(o=>put(o[0],o[1],'off','Time off'));
  const timed=ms.filter(m=>m.time).map(m=>({m,s:mins(m.time),e:mins(m.time)+m.minutes,d:driveOf(m)})).sort((p,q)=>p.s-q.s);
  timed.forEach((x,i)=>{const p=timed[i-1],n=timed[i+1],need=p?samePlace(p.m.place,x.m.place)||x.m.type==='Video or phone meeting'?0:Math.max(p.d,x.d):x.d,room=p?x.s-p.e:need,go=Math.max(0,Math.min(need,room));
    if(go){put(x.s-go,x.s,'drive',atOffice(x.m.place)?'Drive to the office':'Drive to '+shortPlace(x.m.place));busy.push([x.s-go,x.s]);}
    put(x.s,x.e,'meeting',x.m.title,{meeting:x.m,tight:p&&room<need?room:null});busy.push([x.s,x.e]);
    if(!n&&x.d){put(x.e,x.e+x.d,'drive','Drive back');busy.push([x.e,x.e+x.d]);}});
  const free=(s,e)=>busy.every(b=>b[1]<=s||b[0]>=e);
  if(!timed.some(x=>x.s<810&&x.e>690&&/lunch|coffee|breakfast/i.test(x.m.type+' '+x.m.title))){const at=[720,750,690,780,810].find(s=>free(s,s+30));if(at!=null){busy.push([at,at+30]);put(at,at+30,'break','Break');}}
  let gaps=[],c=Math.max(S,Math.ceil(now/5)*5);busy.sort((p,q)=>p[0]-q[0]).forEach(b=>{if(b[0]>c)gaps.push([c,Math.min(b[0],E)]);c=Math.max(c,b[1]);});if(c<E)gaps.push([c,E]);gaps=gaps.filter(g=>g[1]-g[0]>=10);
  const size=g=>g[1]-g[0],last=gaps[gaps.length-1];if(recap&&last&&size(last)>=recap){put(last[1]-recap,last[1],'recap','Daily recap');last[1]-=recap;}
  // Prospecting goes in the longest open stretch; if none is long enough it is split.
  let left=prosp,short=0;while(left>0){const g=gaps.reduce((p,q)=>!p||size(q)>size(p)?q:p,null);if(!g||size(g)<15)break;const n=Math.min(left,size(g));if(g===gaps[0]&&gaps.length>1){put(g[1]-n,g[1],'prosp','Prospecting');g[1]-=n;}else{put(g[0],g[0]+n,'prosp','Prospecting');g[0]+=n;}left-=n;}short+=left;
  const queue=calls.slice();let slots=0;
  for(const g of gaps){for(const [k,l] of [['contract','Contract calls'],['tuesday','Tuesday listing-agent updates']]){const want=k==='contract'?contract:tuesday,n=Math.min(want,Math.floor(size(g)/5)*5);if(n>=10||n&&n===want){put(g[0],g[0]+n,k,l);g[0]+=n;if(k==='contract')contract-=n;else tuesday-=n;}}
    const n=Math.min(queue.length,Math.floor(size(g)/CALL));if(n){put(g[0],g[0]+n*CALL,'calls',n+(n===1?' call':' calls'),{calls:queue.splice(0,n)});g[0]+=n*CALL;}
    if(!queue.length)slots+=Math.floor(size(g)/CALL);}
  return {rows:rows.filter(x=>x.kind==='meeting'||x.to>now).sort((p,q)=>p.from-q.from||p.to-q.to),slots,over:queue,short:short+contract+tuesday};}
// How many calls fit a meeting day, leaving one opening so it isn't rushed.
const room=o=>Math.max(2,Math.min(15,plan({...o,calls:[],now:0}).slots-1));
const shortPlace=p=>String(p||'').split(',')[0].trim();
const small=n=>clock(n).replace(':00 ',' ');
let viewDay=null;
const nextOpen=(a,d)=>{let x=a.add(d,1);for(let k=0;k<14&&(a.off(x)||dow(x)%6===0);k++)x=a.add(x,1);return x;};
function meetRow(x,a,t){const e=a.esc,m=x.meeting||x,done=m.status==='completed',ask=!done&&m.date<=t&&(m.date<t||mins(m.time||'0:0')<=a.nowMin()),task=!m.agents.length&&ask?a.eventTask(m.group):null;
  const sub=[m.time?small(mins(m.time))+' to '+small(mins(m.time)+m.minutes):'Time not set',shortPlace(m.place)&&(atOffice(m.place)?'Our office':shortPlace(m.place)),m.lp&&'with '+m.lp].filter(Boolean).join(' · ');
  return '<div class="cal-row is-meeting'+(done?' done':'')+'"><span class="cal-t">'+(m.time?small(mins(m.time)):'')+'</span><div class="cal-b">'+(done?'<b>'+e(m.title)+'</b>':'<button type="button" class="cal-open" data-cal-edit="'+e(m.group)+'" aria-label="Change '+e(m.title)+'"><b>'+e(m.title)+'</b></button>')+'<small>'+e(sub)+(done?' · done':'')+'</small>'+(x.tight!=null?'<small class="r27miss">Only '+x.tight+' minutes to get here from the last one.</small>':'')+
    (ask?'<small>'+(m.agents.length?m.agents.map(n=>'<button type="button" class="lnk" data-outreach="'+e(n)+'">Log '+e(a.dn(n).split(' ')[0])+'</button>').join(' '):task?'<button type="button" class="lnk" data-done="'+e(task.id)+'">Mark done</button>':'')+'</small>':'')+'</div></div>';}
function dayView(d,a,t,list,info){
  const e=a.esc,ms=list.filter(m=>m.date===d),x=info.by[d]||{calls:[],moved:[]},off=a.holiday(d)||(a.off(d)?'Day off':''),title='<div class="cal-head"><b>'+(d===t?'Today':e(dayName(d)))+'</b><span>';
  if(d<t||off||dow(d)%6===0)return title+e(off||'')+'</span></div>'+(ms.length?ms.map(m=>meetRow(m,a,t)).join(''):off?'':'<p class="muted sm">No meetings.</p>');
  const now=d===t?a.nowMin():0,needs=a.needs(d,true),P=plan({...needs,meetings:ms,now,calls:x.calls}),n=x.calls.length,spare=P.over.length?0:Math.min(3,P.slots-1);
  const offers=spare>0?info.offers(d,spare,new Set(list.filter(m=>m.status==='scheduled'&&m.date>=t).flatMap(m=>m.agents.map(a.key)))):[],who=l=>l.map((c,i)=>'<button type="button" class="cal-name" data-agent="'+e(c.agent)+'">'+e(c.name)+(i<l.length-1&&!c.early?',':'')+'</button>'+(c.early?' <button type="button" class="lnk" data-cal-back="'+e(c.key)+'">put back</button>':'')).join(' ');
  const row=r=>r.kind==='meeting'?meetRow(r,a,t):'<div class="cal-row is-'+r.kind+'"><span class="cal-t">'+small(r.from)+'</span><div class="cal-b">'+e(r.label)+(r.kind==='calls'?'<small>'+who(r.calls)+'</small>':'<small>'+(r.to-r.from)+' minutes</small>')+'</div></div>';
  const meets=ms.filter(m=>!m.time).map(m=>meetRow(m,a,t)).join('');
  return title+[ms.length+(ms.length===1?' meeting':' meetings'),n+(n===1?' call':' calls')+(d===t?' left':'')].join(' · ')+'</span></div>'+
    (d===t&&now>=1020?ms.map(m=>meetRow(m,a,t)).join('')+'<p class="muted sm">That’s the workday.'+(n?' '+n+(n===1?' call is':' calls are')+' still open.':'')+'</p>':meets+P.rows.map(row).join('')+
    (P.over.length?'<p class="cal-note">'+P.over.length+(P.over.length===1?' call doesn’t':' calls don’t')+' fit around everything else: '+who(P.over)+'.</p>':'')+
    (offers.length?'<div class="cal-more"><span>Room for '+(offers.length===1?'one more':'a few more')+' if you want:</span>'+offers.map(o=>'<button type="button" class="cal-take" data-cal-take="'+e(o.key)+'" data-from="'+o.from+'" data-to="'+d+'">+ '+e(o.name)+'</button>').join('')+'</div>':''))+
    (x.moved.length&&ms.length?'<p class="cal-note">Moved to make room: '+x.moved.map(q=>e(q.name)+' ('+e(dayName(q.to,{weekday:undefined,month:'short'}))+')').join(', ')+'</p>':'');}
function html(){
  const a=A();if(!a)return '';const e=a.esc,t=a.today(),head='<div class="cal-top"><h3 class="sec">My calendar</h3><span class="noprint"><button type="button" class="cal-link" data-availability>Time off</button><button type="button" class="cal-add" data-cal-add>+ Meeting</button></span></div>';
  if(a.failed())return '<div class="card" id="rm27Calendar">'+head+'<p class="warn">Your meetings could not load. <button class="lnk" data-act="reload">Retry</button></p></div>';
  const list=meetings(a.rows()),info=a.days();
  const start=a.off(t)||dow(t)%6===0||(a.nowMin()>=1020||!((info.by[t]||{}).calls||[]).length)&&!list.some(m=>m.date===t&&m.status==='scheduled')&&a.nowMin()>=900?nextOpen(a,t):t;
  const d=viewDay||start,mon=a.add(d,-((dow(d)+6)%7)),days=[0,1,2,3,4,5,6].map(i=>a.add(mon,i)).filter(x=>dow(x)%6||list.some(m=>m.date===x));
  const strip='<div class="cal-week"><button type="button" class="cal-nav" data-cal-day="'+a.add(mon,-7)+'" aria-label="Week before"'+(mon<=a.add(t,-7)?' disabled':'')+'>‹</button>'+days.map(x=>{const k=list.filter(m=>m.date===x).length,off=a.holiday(x)||a.off(x);return '<button type="button" class="cal-dayb'+(x===d?' on':'')+(x===t?' now':'')+(off?' off':'')+'" data-cal-day="'+x+'" aria-pressed="'+(x===d)+'" aria-label="'+e(dayName(x))+', '+(off?'off':k+(k===1?' meeting':' meetings'))+'"><small>'+e(dayName(x,{weekday:'short',month:undefined,day:undefined}))+'</small><b>'+ +x.slice(8)+'</b><i>'+'•'.repeat(Math.min(k,4))+'</i></button>';}).join('')+'<button type="button" class="cal-nav" data-cal-day="'+a.add(mon,7)+'" aria-label="Next week">›</button></div>';
  const past=list.filter(m=>m.date<t&&m.status==='scheduled'&&m.date!==d),booked=new Set(list.filter(m=>m.date>=t).flatMap(m=>m.agents.map(a.key)));
  const mine=new Set(root.RM2027.quick.agents().filter(g=>g.mine).map(g=>g.key)),loose=[...new Map(a.acts().filter(r=>/^meeting scheduled$/i.test(r.outcome||'')&&r.follow_up_date>=t&&mine.has(a.key(r.agent_name))&&!booked.has(a.key(r.agent_name))).map(r=>[a.key(r.agent_name),r])).values()];
  return '<div class="card" id="rm27Calendar">'+head+strip+dayView(d,a,t,list,info)+
    (past.length?'<div class="cal-past"><small>Did '+(past.length===1?'this':'these')+' happen? Log it, or tap it to change the date.</small>'+past.map(m=>meetRow(m,a,t).replace('<small>','<small>'+e(dayName(m.date,{weekday:'short',month:'short'}))+' · ')).join('')+'</div>':'')+
    loose.map(r=>'<p class="cal-note">'+e(a.dn(r.agent_name))+': meeting logged but not on the calendar. <button class="lnk" data-cal-add="'+e(r.agent_name)+'" data-cal-date="'+e(r.follow_up_date)+'">Add it</button></p>').join('')+'</div>';
}
const opt=(v,l,s)=>'<option value="'+A().esc(v)+'"'+(String(v)===String(s)?' selected':'')+'>'+A().esc(l)+'</option>';
function form(x,preset={}){
  const a=A(),e=a.esc,t=a.today(),edit=!!x,agents=root.RM2027.quick.agents(),ck='cal-'+a.uid();
  x=x||{agents:preset.agent?[preset.agent]:[],type:'Coffee or lunch',date:preset.date||'',time:'',minutes:60,place:'',lp:'',details:'',title:''};
  const picked=[...x.agents],lens=LEN.some(l=>l[0]===x.minutes)?LEN:LEN.concat([[x.minutes,x.minutes+' minutes']]).sort((p,q)=>p[0]-q[0]);let agentsChanged=false,driveSet=edit&&x.drive!=null;
  const show=n=>{const g=agents.find(q=>q.key===a.key(n));return g?g.display:a.nm(n);};
  const v=a.openDrawer(edit?'Change meeting':'Add meeting','<form data-cal-form class="cal-form" autocomplete="off"><label>What is it?<select name="type">'+TYPES.map(k=>opt(k,k,x.type)).join('')+'</select></label>'+
    '<div data-cal-who><label for="calWho">Who are you meeting?</label><div data-cal-picked class="cal-picked"></div><input id="calWho" type="text" placeholder="Start typing a name" enterkeyhint="done"><div data-cal-find class="cal-find"></div></div>'+
    '<label data-cal-name>Name of the event<input name="title" type="text" maxlength="120" value="'+e(x.type==='Event or workshop'?x.title:'')+'"></label>'+
    '<div class="cal-two"><label>Date<input name="date" type="date" min="'+t+'" value="'+e(x.date)+'"></label><label>Start time<input name="time" type="time" step="300" value="'+e(x.time)+'"></label></div>'+
    '<div class="cal-two"><label>How long?<select name="minutes">'+lens.map(l=>opt(l[0],l[1],x.minutes)).join('')+'</select></label><label>Loan partner coming<select name="lp">'+opt('','None',x.lp)+(x.lp&&!LPS.includes(x.lp)?opt(x.lp,x.lp,x.lp):'')+LPS.map(l=>opt(l,l,x.lp)).join('')+'</select></label></div>'+
    '<div class="cal-two"><label>Where?<input name="place" type="text" maxlength="160" value="'+e(x.place)+'" placeholder="Office or restaurant"></label><label>Drive each way<select name="drive">'+[[0,'No drive'],[10,'10 minutes'],[15,'15 minutes'],[20,'20 minutes'],[30,'30 minutes'],[45,'45 minutes'],[60,'1 hour']].map(l=>opt(l[0],l[1],edit||x.place?driveOf(x):20)).join('')+'</select></label></div>'+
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
    try{const rows=a.rows().filter(r=>!edit||groupOf(r)!==x.group).concat({id:'new',group_key:'new',event_date:d,event_time:tm||'12:00',minutes:n,title:'new',place:val('place'),drive:+val('drive'),meeting_type:val('type'),status:'scheduled',agent_name:'new'}),drop=new Set([d,x.date]),saved=Object.fromEntries(Object.entries(a.saved()).filter(([,m])=>!drop.has(m.from)));
      const day=a.days({rows,saved}).by[d]||{calls:[],moved:[]},k=day.calls.length,mv=day.moved;out.push('<p>'+(others.length?'Also that day: '+e(joinNames(others.map(m=>m.title)))+'. ':'')+'You’ll have <b>'+k+(k===1?' call':' calls')+'</b> that day.'+(mv.length?' '+mv.length+(mv.length===1?' that can wait moves':' that can wait move')+' to a day with more room: '+e(joinNames(mv.map(m=>m.name)))+'.':'')+'</p>');}catch(err){}
    box.innerHTML=out.join('');box.hidden=!out.length;};
  drawWho();preview();
  who.addEventListener('input',find);who.addEventListener('keydown',ev=>{if(ev.key==='Enter'){ev.preventDefault();q('[data-cal-pick]')?.click();}});
  f.addEventListener('input',ev=>{if(ev.target===who)return;if(ev.target.name==='drive')driveSet=true;else if(!driveSet&&/^(place|type)$/.test(ev.target.name))f.elements.namedItem('drive').value=driveOf({type:val('type'),place:val('place')||'x'});say('');preview();});
  f.addEventListener('click',async ev=>{
    const p=ev.target.closest('[data-cal-pick]'),dr=ev.target.closest('[data-cal-drop]'),cx=ev.target.closest('[data-cal-cancel]');
    if(p){ev.stopPropagation();picked.push(p.dataset.calPick);agentsChanged=true;who.value='';find();drawWho();say('');const g=agents.find(r=>r.name===p.dataset.calPick);if(g&&!val('lp')&&LPS.includes(g.lp)&&!edit){f.elements.namedItem('lp').value=g.lp;}}
    if(dr){ev.stopPropagation();picked.splice(+dr.dataset.calDrop,1);agentsChanged=true;drawWho();find();}
    if(cx){ev.stopPropagation();if(!root.confirm('Cancel '+x.title+'?'))return;cx.disabled=true;try{await a.rpc('rm2027_save_meeting',{p:{action:'cancel',group:x.group,client_key:ck}});await finish('Meeting cancelled');}catch(err){cx.disabled=false;say(err.message);}}
  });
  const toast=m=>{try{root.toast(m,'success');}catch(err){}};
  const finish=async(m,d)=>{if(d)viewDay=d;a.closeDrawer();toast(m);const n=await a.refresh();if(n)toast(n+(n===1?' call':' calls')+' moved to a day with more room');};
  f.addEventListener('submit',async ev=>{ev.preventDefault();ev.stopPropagation();const btn=q('[type=submit]');if(btn.disabled)return;
    const need=!event()&&!picked.length?'Choose who you’re meeting from the list.':event()&&!val('title')?'Name the event.':!val('date')?'Choose the date.':val('date')<t?'Choose today or a later date.':!val('time')?'Add the start time.':!val('place')&&val('type')!=='Video or phone meeting'?'Add where you’re meeting.':'';
    if(need)return say(need);
    const keep=edit&&!agentsChanged&&val('type')===x.type,p={client_key:ck,group:edit?x.group:null,type:val('type'),agents:event()?[]:picked,title:event()?val('title'):keep?x.title:'',date:val('date'),time:val('time'),minutes:+val('minutes'),drive:+val('drive'),place:val('place'),lp:val('lp'),details:val('details')};
    btn.disabled=true;say('');try{await a.rpc('rm2027_save_meeting',{p});await finish(edit?'Meeting updated':'Added to your calendar',val('date'));}catch(err){btn.disabled=false;say(err.message);}});
}
const paint=()=>{const c=doc.getElementById('rm27Calendar');if(c)c.outerHTML=html();};
if(doc)doc.addEventListener('click',async ev=>{const go=ev.target.closest('[data-cal-day]'),tk=ev.target.closest('[data-cal-take]'),bk=ev.target.closest('[data-cal-back]');
  if(go){ev.preventDefault();let d=go.dataset.calDay;if(go.classList.contains('cal-nav')){const a=A();if(d<=a.today()&&a.today()<=a.add(d,6))d=a.today();else while(a.off(d)&&dow(d)<5)d=a.add(d,1);}viewDay=d;return paint();}
  if(tk||bk){ev.preventDefault();const b=tk||bk;if(b.disabled)return;b.disabled=true;try{if(tk)await A().take(tk.dataset.calTake,tk.dataset.from,tk.dataset.to);else await A().putBack(bk.dataset.calBack);}catch(err){b.disabled=false;try{root.toast('Not saved: '+err.message,'error');}catch(e){}}return;}
  const add=ev.target.closest('[data-cal-add]'),ed=ev.target.closest('[data-cal-edit]');
  if(add){ev.preventDefault();form(null,{agent:add.dataset.calAdd||'',date:add.dataset.calDate||''});}
  if(ed){ev.preventDefault();const x=meetings(A().rows()).find(m=>m.group===ed.dataset.calEdit&&m.status==='scheduled');if(x)form(x);}});
const M={html,meetings,span,plan,room,byDay,driveOf};if(typeof module==='object'&&module.exports)module.exports=M;else root.RM27Calendar=M;
})(typeof window==='undefined'?globalThis:window);
