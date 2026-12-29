// Tuesday listing-agent calls show the right property address, and never one from an older deal.
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const win={addEventListener(){},dispatchEvent(){}};
const ctx={window:win,document:{readyState:'loading',addEventListener(){},querySelector:()=>null,getElementById:()=>null},localStorage:{getItem:()=>null},console,setTimeout,Event:class{}};
vm.createContext(ctx);vm.runInContext(fs.readFileSync(__dirname+'/../ui/rm-tuesday-2027.js','utf8'),ctx);
const f=win.RM27Tuesday.rules.propertyFor;
const row=(client,close,agent,phone)=>({notes:'[TXN_KEY:k1][TXN_CLIENT:'+client+'][TXN_CLOSE_DATE:'+close+'][TUE_CONTACT_NAME:'+agent+'][TUE_PHONE:'+phone+']'});
const src=(client,property,close,agent,phone)=>({client,property,close,agent,phone});
const r=row('Sample, Alex J','2027-01-08','Listing One','614-555-0101');
assert.equal(f(r,[src('Sample, Alex Jordan','1 New St','2027-01-08','Listing One','')],[]),'1 New St','same client and listing agent');
assert.equal(f(r,[src('Alex Sample','1 New St','','Other','(614) 555-0101')],[]),'1 New St','same listing agent phone');
assert.equal(f(r,[src('Sample, Alex J','9 Old St','2026-08-28','Listing Two','')],[]),'','an earlier purchase is not used');
assert.equal(f(r,[src('Sample, Alex J','9 Old St','2026-08-28','Listing One','')],[]),'','not even with the same agent');
assert.equal(f(r,[src('Sample, Alex J','1 A St','2027-01-08','X',''),src('Sample, Alex J','2 B St','2027-01-08','Y','')],[]),'','two possible homes: ask rather than guess');
assert.equal(f(r,[src('Sample, Alex Quinn','3 C St','2027-01-08','Listing One','')],[]),'','a different middle name is a different client');
assert.equal(f(r,[src('Sample, Alex J','4 D St','2027-02-20','Listing One',''),src('Sample, Alex J','1 New St','2027-01-09','Listing One','')],[]),'1 New St','two deals with one agent: nearest closing date');
assert.equal(f(r,[],[{notes:'[TUE_SIDE:PROPERTY][TXN_KEY:k1][TXN_PROPERTY:5 Typed St]'}]),'5 Typed St','typed address wins');
console.log('PASS Tuesday property address matching');

const sort=win.RM27Tuesday._test.sortOpen;
const calls=[
  {key:'z',name:'Zoe Agent',client:'Able, Sam',close:'2027-01-20',lp:'Said'},
  {key:'a2',name:'anna Agent',client:'Jones, Sam',close:'2027-01-08',lp:'Gavin'},
  {key:'a1',name:'Anna Agent',client:'Young, Alex',close:'2026-12-29',lp:'Gavin'},
  {key:'m',name:'',client:'Missing, Name',close:'',lp:''}
];
const ids=mode=>Array.from(sort(calls,mode),x=>x.key).join(',');
assert.equal(ids('agent-asc'),'a1,a2,z,m','same agent grouped, dates earliest first, blank name last');
assert.equal(ids('agent-desc'),'z,a1,a2,m','reverse alphabetical, blank name last');
assert.equal(ids('close-asc'),'a1,a2,z,m','earliest closing across year boundary');
assert.equal(ids('close-desc'),'z,a2,a1,m','latest closing, unknown date last');
assert.equal(ids('borrower-asc'),'z,a2,m,a1','borrowers alphabetical');
assert.equal(ids('lp-asc'),'a1,a2,z,m','LP alphabetical with blank last');
assert.equal(ids('invalid'),'a1,a2,z,m','invalid preference falls back to closing date');
assert.equal(calls.map(x=>x.key).join(','),'z,a2,a1,m','sorting never mutates the underlying call plan');
const mk=(key,name,auto='')=>({notes:'[TXN_KEY:'+key+'][TUE_PLAN_KEY:LISTING-'+key+'][TUE_CONTACT_NAME:'+name+'][TXN_CLOSE_DATE:2027-01-08]'+(auto?'[AUTO_CLASS:'+auto+']':'')});
const model=win.RM27Tuesday.compute({w:'2026-12-28',batch:'sample',rows:[mk('b','Builder Agent'),mk('n','New Build','NEW_BUILD'),mk('c','Classified Build'),mk('a','Regular Agent'),mk('z','Zoe Agent')],builders:new Set(['builder agent']),classes:{c:'NEW_BUILD'},classTimes:{},logs:[],hiddenDupes:0});
assert.equal(Array.from(sort(model.open,'agent-asc'),x=>x.key).join(','),'a,z','sorting preserves all three builder/new-build exclusions');
console.log('PASS Tuesday listing-agent, closing date, borrower and LP sorting');
