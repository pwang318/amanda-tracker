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
