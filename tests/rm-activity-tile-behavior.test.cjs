'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const code=fs.readFileSync('ui/rm-daily-outcomes.js','utf8')+fs.readFileSync('ui/daily-execution-coaching.js','utf8');
const detail=code.slice(code.indexOf('function openActivityDetail('),code.indexOf('// The prospect list'));
const filter=code.slice(code.indexOf('const dailyOutcomeRows='),code.indexOf('window.rmDailyOutcomeRows='));
const today='2026-12-08',events=[],nodes={};
for(const id of ['execHomeWork','execDetailArea','execDailyActivityDetail','execTaskSummary','execDailyActivityRows','execDetailTitle','execDailyActivityTitle','execLogRelated','execDailyLogRelated','execDailyActivityClose'])nodes[id]={hidden:true,scrollIntoView(){},querySelectorAll(){return []}};
nodes.rmFastAgent={focus(){events.push('cold')}};nodes.agentInput={focus(){events.push('agent')}};
const activities=[
 {agent_name:'Agent Alpha',act_type:'Cold Calls',act_date:today,outcome:'No answer'},
 {agent_name:'Agent Beta',act_type:'Cold Calls',act_date:today,outcome:'Positive'},
 {agent_name:'Agent Gamma',act_type:'Break Bread',act_date:today,outcome:'Held',notes:'Discussed business goals <script> [RM_OWNER:Amanda]'},
 {agent_name:'Agent Gamma',act_type:'Break Bread',act_date:today,outcome:'Held'},
 {agent_name:'Agent Booked',act_type:'Break Bread',act_date:today,outcome:'Booked'},
 {agent_name:'Agent New',act_type:'New Realtor Meeting',act_date:today,outcome:'Positive',notes:'⏳ Checklist incomplete · 1 of 6 done — still needed: Follow the first-meeting format\n\nGreat conversation'},
 {agent_name:'Other Date',act_type:'Cold Calls',act_date:'2026-12-07',outcome:'No answer'}
];
const ctx={iso:()=>today,activeFor:date=>activities.filter(x=>x.act_date===date),weeklyGoals:()=>({days:[today]}),heldMeeting:()=>true,$:id=>nodes[id],safe:x=>String(x??'').replace(/</g,'&lt;').replace(/>/g,'&gt;'),activityTime:()=> '9:30 AM',activeDetail:null,loaded:true,sourceWarnings:[],window:{switchTab:tab=>events.push(tab),v301CleanVisibleActivityNote:s=>s.replace(/\[RM_OWNER:[^\]]*\]/g,''),rmActivitySignals:a=>({liveCall:a.act_type==='Cold Calls'&&a.outcome==='Positive'})}};
vm.createContext(ctx);
vm.runInContext(filter+'\n'+detail+'\nthis.openDetail=openActivityDetail;',ctx);
ctx.openDetail('cold',false);
assert.equal(nodes.execDailyActivityTitle.textContent,'Cold calls logged today · 2');
assert(nodes.execDailyActivityRows.innerHTML.includes('Agent Alpha'));
assert(!nodes.execDailyActivityRows.innerHTML.includes('Other Date'));
assert.equal(nodes.execDailyActivityDetail.hidden,false);
assert.equal(nodes.execHomeWork.hidden,false);
assert.equal(nodes.execDetailArea.hidden,true);
nodes.execDailyLogRelated.onclick();assert.deepEqual(events,['log','cold']);
ctx.openDetail('live',false);assert.equal(nodes.execDailyActivityTitle.textContent,'Live conversations today · 1');assert(nodes.execDailyActivityRows.innerHTML.includes('Agent Beta'));
ctx.openDetail('newmeet',false);assert.equal(nodes.execDailyActivityTitle.textContent,'New Realtor meetings held today · 1');assert(nodes.execDailyActivityRows.innerHTML.includes('Agent New'));assert(nodes.execDailyActivityRows.innerHTML.includes('Great conversation'));assert(!nodes.execDailyActivityRows.innerHTML.includes('Checklist incomplete'));assert(!nodes.execDailyActivityRows.innerHTML.includes('Follow the first-meeting format'));
ctx.openDetail('bread',false);
assert.equal(nodes.execDailyActivityTitle.textContent,'Break Breads held today · 1');
assert(nodes.execDailyActivityRows.innerHTML.includes('Agent Gamma'));
assert(!nodes.execDailyActivityRows.innerHTML.includes('Agent Booked'));
assert(nodes.execDailyActivityRows.innerHTML.includes('12/8/26'));
assert(nodes.execDailyActivityRows.innerHTML.includes('&lt;script&gt;'));
assert(!nodes.execDailyActivityRows.innerHTML.includes('RM_OWNER'));
ctx.openDetail('bread',false);assert.equal(nodes.execDailyActivityDetail.hidden,false);
activities.splice(0,activities.length);ctx.openDetail('bread',false);
assert(nodes.execDailyActivityRows.innerHTML.includes('No Break Breads held today.'));
ctx.loaded=false;ctx.openDetail('bread',false);assert(nodes.execDailyActivityRows.innerHTML.includes('Activity unavailable'));
ctx.loaded=true;ctx.openDetail('meetings',false);assert.equal(nodes.execDetailArea.hidden,false);assert.equal(nodes.execHomeWork.hidden,true);
console.log('PASS daily evidence rows, exact counts, held-only deduplication, dates, notes, empty state and inline panel.');
