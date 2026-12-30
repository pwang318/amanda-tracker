'use strict';
const assert=require('node:assert/strict'),A=require('../ui/rm-assignments-2027.js');
const T='2026-12-29',key=s=>String(s).toLowerCase(),sig={};
const S=(n,o={})=>sig[key(n)]={agent_name:n,owner:'Amanda',exclusion:null,do_not_contact:false,...o};
const at=(d,h='15:00:00')=>Date.parse(d+'T'+h+'Z');
const act=(n,d,type,outcome,next,id,h)=>({id:id||Math.random(),agent_name:n,act_date:d,act_type:type,outcome,follow_up_date:next||null,created_at:d+'T'+(h||'18:00:00')});
const run=(items,acts=[],logs=[],today=T)=>A.consolidate(items.map(i=>({agent:i.key,owner:'Amanda',...i})),{today,owner:'Amanda',signal:k=>sig[k],evidence:A.evidence(acts,logs,key,today)});
const reconnect=(k,due='2026-12-24',o={})=>({g:'development',react:true,key:k,objective:'Reconnect outreach',due,need:'contact',at:at('2026-12-14'),...o});
const retry=(k,due=T,o={})=>({g:'retry',key:k,objective:'Another outreach attempt',due,need:'contact',at:at('2026-12-28'),...o});
const plan=(k,due=T,o={})=>({g:'emergency',key:k,objective:'Set a recovery plan',due,need:'recovery',at:at('2026-12-18'),same:'risk',...o});
let n=0;const test=(name,f)=>{f();n++;console.log('ok '+name);};
['shayne','suni','brandon','solo','file'].forEach(x=>S(x));S('georgena',{owner:'Nyny'});S('dnc',{do_not_contact:true});S('merged',{exclusion:'Archived or merged record'});S('gone',{exclusion:'Removed from roster'});S('quiet',{exclusion:'Inactive relationship (reactivation portfolio)'});

test('overlapping reasons become one assignment that keeps every objective',()=>{
  const r=run([reconnect('shayne'),retry('shayne'),plan('shayne',T,{attach:true})]);
  assert.equal(r.assignments.length,1);assert.deepEqual(r.assignments[0].objectives.map(o=>o.objective),['Set a recovery plan','Reconnect outreach','Another outreach attempt']);
  const t=A.totals(r.assignments);assert.equal(t.assignments,1);assert.equal(t.objectives,3);assert.equal(t.combined,1);});
test('one conversation satisfies every contact objective and leaves the unwritten recovery plan open',()=>{
  const r=run([reconnect('suni'),retry('suni'),plan('suni')],[act('suni',T,'Agent Talk-to','Connected / meaningful conversation')]);
  assert.deepEqual(r.assignments[0].objectives.map(o=>o.objective),['Set a recovery plan']);assert.equal(r.assignments[0].done.length,2);
  assert.equal(run([reconnect('suni'),plan('suni',T,{planSaved:true})],[act('suni',T,'Agent Talk-to','Talked')]).assignments.length,0);});
test('voicemail, text and no answer satisfy nothing and move the next try to its planned date',()=>{
  for(const o of ['Left voicemail','No answer','Text sent','No answer + text sent','Left voicemail + text sent']){
    const r=run([reconnect('shayne')],[act('shayne',T,'Agent Talk-to',o,'2027-01-05')]);
    assert.equal(r.satisfied.length,0,o);assert.equal(r.assignments[0].due,'2027-01-05',o);assert.equal(r.assignments[0].plannedFrom,'2026-12-24',o);}
  assert.equal(run([reconnect('shayne')],[act('shayne',T,'Agent Talk-to','Left voicemail')]).assignments[0].due,'2026-12-30');
  assert.equal(run([reconnect('shayne')],[act('shayne','2026-12-28','Agent Talk-to','Left voicemail')]).assignments[0].due,'2026-12-24');});
test('the voicemail that scheduled a next try does not hide it',()=>{
  const e=act('solo','2026-12-28','Agent Talk-to','Left voicemail',T,1,'15:00:00');assert.equal(run([retry('solo')],[e]).assignments.length,1);});
test('mass email and transaction calls never count as relationship contact',()=>{
  for(const t of ['Holiday Outreach','Market Update','CTC Call','Under Contract Call','Listing Agent Update','New Contract','LP Tuesday File Update','LP New Build Client Touch'])
    assert.equal(run([reconnect('solo')],[act('solo',T,t,'Connected')]).assignments[0].due,'2026-12-24',t);});
test('commitments and growth work stay open after a conversation; a held meeting closes only the meeting',()=>{
  const items=[{g:'development',key:'brandon',objective:'Identify growth opportunities',due:T,need:'explicit',at:at('2026-12-18')},{g:'meeting',key:'brandon',objective:'Plan purposeful relationship engagement',due:T,need:'meeting',at:at('2026-12-23')},{g:'overdue',key:'brandon',objective:'Send the flyer',due:'2026-12-28',need:'explicit',at:at('2026-12-18')}];
  let r=run(items,[act('brandon',T,'Agent Talk-to','Connected')]);assert.equal(r.assignments[0].objectives.length,3);
  r=run(items,[act('brandon',T,'Break Bread','Positive')]);assert.deepEqual(r.assignments[0].objectives.map(o=>o.objective),['Send the flyer','Identify growth opportunities']);assert.equal(r.assignments[0].done[0].doneBy,'Break Bread');
  assert.equal(run([items[1]],[act('brandon',T,'Break Bread','Meeting Scheduled')]).assignments.length,1);});
test('Director-owned, removed, merged, inactive and do-not-contact agents are left out, with the reason',()=>{
  const r=run(['georgena','dnc','merged','gone','quiet','nobody'].map(k=>reconnect(k)));assert.equal(r.assignments.length,0);
  assert.deepEqual(r.excluded.map(x=>x.why),['Nyny owns this relationship','Do not contact','Archived or merged record','Removed from roster','Inactive relationship (reactivation portfolio)','No active relationship record']);});
test('ownership change takes the agent off the list; a handoff introduction stays',()=>{
  S('mover');assert.equal(run([reconnect('mover')]).assignments.length,1);S('mover',{owner:'Nyny'});
  const r=run([reconnect('mover'),{g:'meeting',key:'mover',objective:'Introduce Nyny',due:T,need:'explicit',handoff:true}]);assert.equal(r.assignments.length,1);assert.equal(r.assignments[0].objective,'Introduce Nyny');});
test('transaction calls stay separate per file, even for one agent and beside outreach',()=>{
  const tx=(id,o)=>({g:'transaction',lane:'transaction',slot:'tx|'+id,key:'file',objective:o,due:T,need:'engine'});
  const r=run([tx(1,'CTC call'),tx(2,'CTC call'),tx(2+'b','New contract call'),reconnect('file')]);assert.equal(r.assignments.length,4);
  assert.equal(run([tx(9,'CTC call')].map(x=>({...x,key:'georgena'}))).assignments.length,1);});
test('paused agents: a saved reconnect rides along with a scheduled try but never lists the agent by itself',()=>{
  assert.equal(run([reconnect('solo','2026-12-10',{attach:true})]).assignments.length,0);
  assert.equal(run([reconnect('solo','2026-12-10',{attach:true}),retry('solo')]).assignments[0].objectives.length,2);});
test('several planned tries are one, the newest',()=>{
  const r=run([retry('solo','2026-12-29',{at:at('2026-12-18')}),retry('solo','2027-01-05',{at:at('2026-12-23')})]);assert.equal(r.assignments.length,1);assert.equal(r.assignments[0].due,'2027-01-05');});
test('an agreed date from a recent conversation stands over an automatic one',()=>{
  const talk=act('solo','2026-12-14','Reconnect Outreach','Talked','2027-01-05');
  assert.equal(run([reconnect('solo','2026-12-25',{auto:true,at:at('2026-12-17')})],[talk]).assignments[0].due,'2027-01-05');
  assert.equal(run([reconnect('solo','2026-12-25',{auto:true,at:at('2026-12-17')})],[{...talk,act_date:'2026-11-20',created_at:'2026-11-20T15:00:00'}]).assignments[0].due,'2026-12-25');});
test('an earlier overdue contact is not hidden behind later work for the same agent',()=>{
  const r=run([reconnect('solo','2026-12-21'),plan('solo','2027-01-07')]);assert.equal(r.assignments[0].due,'2026-12-21');assert.equal(r.assignments[0].upcoming[0].due,'2027-01-07');});
test('a weekly call folds into real outreach and never becomes recovery work by itself',()=>{
  const w={g:'weekly',key:'solo',objective:'Weekly sales topic call',due:T,need:'contact',since:'2026-12-28'};
  assert.equal(run([w,plan('solo',T,{attach:true})]).assignments[0].g,'weekly');assert.equal(run([w,retry('solo')]).assignments.length,1);assert.equal(run([w],[act('solo',T,'Agent Talk-to','Connected')]).assignments.length,0);});
test('the outreach record decides what a guided entry was',()=>{
  const a=act('solo',T,'Agent Talk-to','Updated',null,77);assert.equal(A.classify(a),'none');assert.equal(A.classify(a,{outcome_group:'Relationship status changed',meaningful:false}),'status');assert.equal(A.classify(a,{outcome_group:'Unable to connect',meaningful:false}),'attempt');});
console.log(n+' assignment checks passed');
