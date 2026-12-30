const assert=require('node:assert/strict'),A=require('../ui/rm-availability-2027.js'),C=require('../ui/rm-calendar-2027.js');
const it=(key,due,o={})=>({key,owner:'Amanda',due,g:'nurture',...o});
const day='2027-01-06',meet={[day]:180},base=Array.from({length:14},(_,i)=>it('a'+String(i).padStart(2,'0'),day)).concat([it('promise',day,{g:'followup'}),it('camp',day,{g:'campaign'}),it('contract',day,{g:'transaction'}),it('booked',day,{g:'meeting',event:true}),it('other',day,{owner:'Nyny'})]);
const opt={meet,dates:{'2027-01-07':0},holidays:['2027-01-08'],today:'2027-01-05'},r=A.room(base,opt);
assert.equal(r.items.filter(i=>A.isCall(i)&&i.due===day).length,6,'three hours of meetings leaves six calls');
for(const k of ['promise','camp','contract','booked','other'])assert.equal(r.items.find(i=>i.key===k).due,day,k+' keeps its date');
assert.ok(Object.values(r.moves).every(m=>m.to==='2027-01-11'),'days off, holidays and weekends are skipped');
// Saved moves hold still while calls get finished, and nothing new moves.
const kept=r.items.filter(i=>i.due===day).slice(0,3).map(i=>i.key),later=A.room(base.filter(i=>!kept.includes(i.key)),{...opt,saved:r.moves,today:day,done:3});
assert.deepEqual(later.moves,{});assert.equal(later.items.filter(i=>i.movedFor==='meeting').length,10);
assert.deepEqual(A.room(base,{...opt,meet:{}}).moves,{},'a day with no meetings is left alone');
const m=C.meetings([{id:1,group_key:'g',event_date:day,event_time:'10:00:00',agent_name:'Nia',status:'scheduled',minutes:30,title:'Headshots'},{id:2,group_key:'g',event_date:day,event_time:'10:00:00',agent_name:'Sable',status:'scheduled',minutes:30,title:'Headshots'},{id:3,event_date:day,event_time:'09:00:00',agent_name:'Bob',status:'scheduled',notes:'Lunch with Bob, 9:00 AM [LOCATION:Brio] [MEETING_GROUP:x]'}]);
assert.equal(m.length,2);assert.deepEqual(m[1].agents,['Nia','Sable']);assert.equal(m[0].title,'Lunch with Bob');assert.equal(m[0].place,'Brio');assert.equal(C.span('11:30',60),'11:30 AM to 12:30 PM');
console.log('PASS calendar: meeting days are lighter, commitments stay put, moves hold still, shared meetings show once');
