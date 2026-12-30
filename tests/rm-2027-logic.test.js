'use strict';
const assert=require('assert');
const Risk=require('../ui/retention-risk-2027.js');
const Act=require('../ui/retention-actions-2027.js');
let n=0;const t=(name,fn)=>{fn();n++;console.log('PASS',name);};
const asOf='2026-12-16';
const minus=d=>new Date(Date.parse(asOf+'T00:00:00Z')-d*864e5).toISOString().slice(0,10);
const one=d=>[{lead_key:'k'+d,referral_date:minus(d)}];
[[13,'healthy'],[14,'healthy'],[29,'healthy'],[30,'needs_attention'],[59,'needs_attention'],[60,'critical'],[89,'critical'],[90,'emergency'],[400,'emergency']]
 .forEach(([d,c])=>t('boundary '+d+' days -> '+c,()=>assert.strictEqual(Risk.assess({asOf,referrals:one(d)}).category,c)));
t('14-29 day gap is early warning only with frequent history',()=>{
  const hist=[...Array(8)].map((_,i)=>({lead_key:'h'+i,referral_date:minus(35+i*10)}));
  assert.strictEqual(Risk.assess({asOf,referrals:[...hist,{lead_key:'x',referral_date:minus(20)}]}).category,'early_warning');
  assert.strictEqual(Risk.assess({asOf,referrals:[{lead_key:'a',referral_date:minus(50)},{lead_key:'x',referral_date:minus(20)}]}).category,'healthy');});
t('slowdown vs prior 90-day monthly average',()=>{
  const hist=[...Array(9)].map((_,i)=>({lead_key:'h'+i,referral_date:minus(31+i*9)}));
  const s=Risk.assess({asOf,referrals:[...hist,{lead_key:'r',referral_date:minus(3)}]});
  assert.ok(s.slowdown);assert.strictEqual(s.category,'early_warning');});
t('duplicate lead keys counted once',()=>{
  const s=Risk.assess({asOf,referrals:[{lead_key:'a',referral_date:minus(5)},{lead_key:'a',referral_date:minus(5)}]});assert.strictEqual(s.referrals30,1);});
t('a closing never resets referral inactivity (only leads count)',()=>{
  assert.strictEqual(Risk.assess({asOf,referrals:one(70),latestClose:minus(1)}).category,'critical');});
t('Power BI latest lead counts as verified referral',()=>{
  assert.strictEqual(Risk.assess({asOf,referrals:one(100),pbiLatestLead:minus(10)}).days,10);});
t('no verified history is reported, not classified',()=>assert.strictEqual(Risk.assess({asOf,referrals:[]}).category,'insufficient_history'));
t('excluded agents are never classified',()=>assert.strictEqual(Risk.assess({asOf,referrals:one(120),excluded:'Do not contact'}).category,'excluded'));
t('explanation is plain and has no disclaimers',()=>{const e=Risk.explain(Risk.assess({asOf,referrals:one(65)}));assert.ok(/65 days/.test(e));assert.ok(!/not proof|compliance/i.test(e));});
const Lang=require('../ui/rm-language-2027.js');
t('display filter drops caveat sentences, keeps the facts',()=>{assert.strictEqual(Lang.clean('Birthday 12/25 · No gifts or paid items without compliance review'),'Birthday 12/25');assert.strictEqual(Lang.clean("Missing from Latest Power BI · previously Jordan's (B). Have a real conversation; a voicemail or unanswered text is not reactivation."),"Missing from Latest Power BI · previously Jordan's (B).");assert.strictEqual(Lang.clean('Meeting Cadence Compliance'),'Meeting Cadence Compliance');assert.strictEqual(Lang.clean('Voicemails and texts are attempts, not reactivation.'),'');});
t('no compliance or caveat wording in 2027 modules',()=>{const fs=require('fs');const src=['retention-actions-2027.js','retention-risk-2027.js','rm-2027-app.js'].map(f=>fs.readFileSync(__dirname+'/../ui/'+f,'utf8')).join('');assert.ok(!/compliance review|not proof|never guess|voluntarily/i.test(src));});
t('outcome groups match spec',()=>{assert.deepStrictEqual(Object.keys(Act.OUTCOMES),['Connected','Unable to connect','Meeting or engagement','Relationship status changed']);
  assert.strictEqual(Act.OUTCOMES['Connected'].length,8);assert.strictEqual(Act.OUTCOMES['Meeting or engagement'].length,7);
  for(const [o,ty] of [['Already working with another NFM loan officer','with_nfm'],['Covered through their team lead','team_covered']]){assert.ok(Act.OUTCOMES['Relationship status changed'].includes(o));const r=Act.recommend({outcome:o,risk:'critical',today:'2026-12-30'});assert.deepStrictEqual([r.length,r[0].type,r[0].owner],[1,ty,'Amanda']);}});
t('six strategy categories',()=>assert.strictEqual(Act.STRATEGIES.length,6));
t('recommendations change with outcome',()=>{
  const a=Act.recommend({outcome:'Business has slowed',today:'2026-12-17'}).map(x=>x.title), b=Act.recommend({outcome:'Working with another lender',today:'2026-12-17'}).map(x=>x.title);
  assert.ok(a.includes('Arrange business planning'));assert.ok(b.includes('Request Director outreach'));assert.notDeepStrictEqual(a,b);});
t('every outcome has at least one recommendation with a real workflow',()=>{
  Object.values(Act.OUTCOMES).flat().forEach(o=>{const r=Act.recommend({outcome:o,today:'2026-12-17'});assert.ok(r.length,o);r.forEach(x=>assert.ok(Act.ACTION_TYPES[x.type],x.type));});});
t('critical risk adds Director review for connected outcomes',()=>assert.ok(Act.recommend({outcome:'Relationship going well',risk:'critical',today:'2026-12-17'}).some(x=>x.owner==='Nyny')));
t('Director requests owned by Nyny',()=>assert.strictEqual(Act.recommend({outcome:'Working with another lender',today:'2026-12-17'}).find(x=>x.type==='director_review').owner,'Nyny'));
t('voicemail is not a meaningful conversation',()=>{assert.strictEqual(Act.isMeaningful('Unable to connect','Voicemail left'),false);assert.strictEqual(Act.isMeaningful('Connected','Business has slowed'),true);});
t('each action needs owner, details and due date',()=>{
  const p=Act.payload({agent_name:'X',group:'Connected',outcome:'Other feedback',actions:[{title:'a',detail:'',owner:'Amanda',due:'2027-01-02'}]});
  assert.ok(Act.validate(p).length);});
t('multiple actions keep independent owners and deadlines',()=>{
  const p=Act.payload({agent_name:'X',group:'Connected',outcome:'Other feedback',actions:[{title:'a',detail:'d',owner:'Amanda',due:'2027-01-02'},{title:'b',detail:'d',owner:'Gavin',due:'2027-01-09'}]});
  assert.deepStrictEqual(Act.validate(p),[]);assert.notStrictEqual(p.actions[0].owner,p.actions[1].owner);assert.notStrictEqual(p.actions[0].key,p.actions[1].key);});
t('payload has an idempotency key',()=>assert.ok(Act.payload({}).client_key.startsWith('rm27-')));
t('business days skip weekends',()=>assert.strictEqual(Act.addBusinessDays('2026-12-18',1),'2026-12-21'));
t('no prohibited outreach terminology in 2027 modules',()=>{
  const src=require('fs').readFileSync(__dirname+'/../ui/retention-actions-2027.js','utf8')+require('fs').readFileSync(__dirname+'/../ui/retention-risk-2027.js','utf8');
  assert.ok(!/check[\s-]?in/i.test(src));});
console.log(n+' tests passed');
