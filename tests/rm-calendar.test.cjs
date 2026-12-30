const assert=require('node:assert/strict'),A=require('../ui/rm-availability-2027.js'),C=require('../ui/rm-calendar-2027.js');
const it=(key,due,o={})=>({key,owner:'Amanda',due,g:'nurture',...o});
const day='2027-01-06',base=Array.from({length:14},(_,i)=>it('a'+String(i).padStart(2,'0'),day)).concat([it('promise',day,{g:'followup'}),it('camp',day,{g:'campaign'}),it('contract',day,{g:'transaction'}),it('booked',day,{g:'meeting',event:true}),it('other',day,{owner:'Nyny'})]);
const opt={meet:{[day]:180},rooms:{[day]:6},dates:{'2027-01-07':0},holidays:['2027-01-08'],today:'2027-01-05'},r=A.room(base,opt);
assert.equal(r.items.filter(i=>A.isCall(i)&&i.due===day).length,6,'the day keeps only the calls that fit');
for(const k of ['promise','camp','contract','booked','other'])assert.equal(r.items.find(i=>i.key===k).due,day,k+' keeps its date');
assert.ok(Object.values(r.moves).every(m=>m.to==='2027-01-11'),'days off, holidays and weekends are skipped');
const kept=r.items.filter(i=>i.due===day).slice(0,3).map(i=>i.key),later=A.room(base.filter(i=>!kept.includes(i.key)),{...opt,saved:r.moves,today:day,done:3});
assert.deepEqual(later.moves,{});assert.equal(later.items.filter(i=>i.movedFor==='meeting').length,10);
assert.deepEqual(A.room(base,{...opt,meet:{},rooms:{}}).moves,{},'a day with no meetings is left alone');
{const q=A.room(base,{...opt,dates:{},holidays:[],fits:d=>d==='2027-01-07'?2:15});assert.equal(q.items.filter(i=>i.due==='2027-01-07').length,2,'a day only takes what fits');}
// A call she takes early shows on that day, and goes back to its own day if she doesn't get to it.
const early={x:{from:'2027-01-12',to:'2027-01-05',early:true}},one=t=>A.room([it('x','2027-01-12')],{meet:{},saved:early,today:t}).items[0];
assert.equal(one('2027-01-05').due,'2027-01-05');assert.equal(one('2027-01-06').due,'2027-01-12');
const m=C.meetings([{id:1,group_key:'g',event_date:day,event_time:'10:00:00',agent_name:'Nia',status:'scheduled',minutes:30,title:'Headshots'},{id:2,group_key:'g',event_date:day,event_time:'10:00:00',agent_name:'Sable',status:'scheduled',minutes:30,title:'Headshots'},{id:3,event_date:day,event_time:'09:00:00',agent_name:'Bob',status:'scheduled',notes:'Lunch with Bob, 9:00 AM [LOCATION:Brio] [MEETING_GROUP:x]'}]);
assert.equal(m.length,2);assert.deepEqual(m[1].agents,['Nia','Sable']);assert.equal(m[0].title,'Lunch with Bob');assert.equal(m[0].place,'Brio');assert.equal(C.span('11:30',60),'11:30 AM to 12:30 PM');
// The plan for a day.
const mt=(time,minutes,place,o={})=>({time,minutes,place,type:'Coffee or lunch',title:'M',agents:['A'],...o}),calls=n=>Array.from({length:n},(_,i)=>({name:'c'+i}));
const wed={meetings:[mt('10:00',60,'Paris Baguette'),mt('12:00',60,'Cooper’s Hawk'),mt('13:45',60,'1 Easton Oval, Suite 500')],prosp:60,contract:30,calls:calls(6)},p=C.plan(wed);
assert.equal(p.over.length,0);assert.equal(C.room(wed),5);assert.equal(p.rows.filter(x=>x.kind==='drive').length,3,'one drive between places, none back when she ends at the office');
const s=p.rows.slice();for(let i=1;i<s.length;i++)assert.ok(s[i].from>=s[i-1].to,'nothing overlaps: '+s[i-1].label+' / '+s[i].label);
assert.equal(s.filter(x=>x.kind==='prosp').reduce((n,x)=>n+x.to-x.from,0),60);
const tight=C.plan({meetings:[mt('10:00',60,'Easton Oval'),mt('11:10',60,'Polaris')]});assert.equal(tight.rows.filter(x=>x.kind==='meeting')[1].tight,10,'warns when the drive does not fit');
const full=C.plan({prosp:60,contract:30});assert.ok(full.rows.some(x=>x.kind==='break'));assert.equal(C.room({prosp:60,contract:30}),15);
const half=C.plan({off:[[540,780]],prosp:30,calls:calls(20)});assert.ok(half.rows.every(x=>x.kind==='off'||x.from>=780));assert.ok(half.over.length>0);
const late=C.plan({now:905,calls:calls(2)});assert.ok(late.rows.every(x=>x.from>=905),'today’s plan starts from now');
assert.equal(C.driveOf({place:'Brio',type:'Coffee or lunch'}),20);assert.equal(C.driveOf({place:'Our office',type:'Business planning'}),0);assert.equal(C.driveOf({place:'Brio',drive:45}),45);
console.log('PASS calendar: day plan with drives, no overlaps, meeting days fit, commitments stay put, early calls return to their day');
