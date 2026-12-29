// Reconnect list (Realtor Relationships) — filters, summary and saves. Fictional names only.
const assert=require('assert'),fs=require('fs'),vm=require('vm'),path=require('path');
const src=fs.readFileSync(path.join(__dirname,'..','ui','rm-reconnect-2027.js'),'utf8');
const writes=[];
const rows=[
  {id:1,agent_name:'Pat Rivers',grade:'C',days_since:72,status:'active',closes_past_year:3},
  {id:2,agent_name:'Lee Stone',grade:null,days_since:120,status:'active',closes_past_year:6},
  {id:3,agent_name:'Sam Brook',grade:'C',days_since:95,status:'contacted',contacted_at:'2026-12-01T10:00:00Z'},
  {id:4,agent_name:'Kim Vale',grade:'C',days_since:61,status:'removed'},
  {id:5,agent_name:'Ana Field',grade:'B',days_since:80,status:'active'},
  {id:6,agent_name:'Partner Strategic',grade:'C',days_since:70,status:'active'}
];
const win={
  sbFetch:async(p,o)=>{if(o&&o.method){writes.push(o.method+' '+p.split('?')[0]+' '+(o.body||''));return [];}
    if(p.startsWith('reconnect_agents'))return rows.map(r=>({...r}));return [];},
  rm470LoadAllProfiles:async()=>[{agent_name:'Partner Strategic',relationship_type:'strategic_partner'},{agent_name:'Pat Rivers',phone:'614-555-0101'}],
  today:()=>'2026-12-20',toast(){},confirm:()=>true,prompt:()=>'retired',
  document:{addEventListener(){},getElementById:()=>null,querySelector:()=>null,querySelectorAll:()=>[]},
  dispatchEvent(){},CustomEvent:function(){}
};
win.window=win;
const ctx=vm.createContext(Object.assign(win,{console,setTimeout,clearTimeout,Promise,Date,Map,Set,JSON,Math,Number,String,Array,Object,encodeURIComponent}));
vm.runInContext(src,ctx);
(async()=>{
  const RC=ctx.RM27Reconnect;assert.ok(RC,'module exposed');
  await RC.load();
  const s=RC.summary();
  assert.equal(s.total,2,'active C/ungraded, strategic excluded');
  assert.equal(s.atRisk,1,'60–89 days');
  assert.equal(s.contacted,1);assert.equal(s.removed,1);
  const names=f=>{const out=[];for(const g of RC.list(Object.assign({grade:'all',urgency:'all',status:'active',sort:'stage',q:''},f)))for(const r of g[1])out.push(r.agent_name);return out;};
  assert.deepEqual(Array.from(RC.list({grade:'all',urgency:'all',status:'active',sort:'stage',q:''}),g=>g[0]),['Catch before they fall off · 60–89 days','Reactivate · 90+ days'],'section headers');
  assert.deepEqual(names({}),['Pat Rivers','Lee Stone'],'at-risk first, B and strategic hidden');
  assert.deepEqual(names({urgency:'reactivate'}),['Lee Stone']);
  assert.deepEqual(names({status:'contacted'}),['Sam Brook']);
  assert.deepEqual(names({q:'pat'}),['Pat Rivers']);
  assert.deepEqual(names({sort:'name'}),['Lee Stone','Pat Rivers']);
  assert.deepEqual(names({sort:'name-desc'}),['Pat Rivers','Lee Stone']);
  writes.length=0;await RC.markContacted(1);
  assert.ok(writes.some(w=>/^PATCH reconnect_agents .*"status":"contacted"/.test(w)),'mark contacted saves');
  writes.length=0;await RC.markActive(3);
  assert.ok(writes.some(w=>/^PATCH reconnect_agents .*"status":"active"/.test(w)),'undo saves');
  console.log('rm-reconnect: all checks passed');
})().catch(e=>{console.error(e);process.exit(1);});
