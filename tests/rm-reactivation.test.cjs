'use strict';
// Reactivation portfolio wiring and shared reconciliation rules.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const R=require('../ui/powerbi-reactivation.js');
const html=fs.readFileSync('index.html','utf8'),ui=fs.readFileSync('ui/reactivation-portfolio.js','utf8');
new vm.Script(ui);
assert.ok(html.indexOf('ui/powerbi-reactivation.js')>0&&html.indexOf('ui/powerbi-reactivation.js')<html.indexOf('ui/reactivation-portfolio.js'),'module loads before the dashboard');
// Stage rules: unanswered outreach is not reactivation.
const led={status:'reactivation',created_at:'2026-12-08T10:00:00Z'},entry={reassigned_at:'2026-12-08T10:00:00Z'};
assert.equal(R.stageFor(entry,led,[{act_date:'2026-12-09',_meaningful:false}],[]).stage,'Not yet reached');
assert.equal(R.stageFor(entry,led,[{act_date:'2026-12-09',_meaningful:true}],[]).stage,'Meaningful conversation');
assert.equal(R.stageFor(entry,led,[{act_date:'2026-12-01',_meaningful:true}],[]).stage,'Not yet reached','conversations before the move do not count');
assert.equal(R.stageFor(entry,led,[{act_date:'2026-12-09',_meaningful:true},{act_date:'2026-12-12',_meaningful:true}],[{date_added:'2026-12-15'}]).referrals,1);
assert.equal(R.stageFor(entry,{status:'ready_for_lp'},[],[]).stage,'Ready for LP introduction');
// Exactly the six requested measures, all clickable.
const six=['Reactivation accounts','Outreach due today','Overdue follow-ups','Relationships being rebuilt','Ready for LP introduction','Verified new business'];
six.forEach(t=>assert.ok(ui.includes("'"+t+"'"),t));
assert.equal((ui.slice(ui.indexOf('const METRICS=['),ui.indexOf('];',ui.indexOf('const METRICS=['))).match(/^\s*\['/gm)||[]).length,6,'six metrics');
assert.ok(/class="rx-tile[^]*data-rx=/.test(ui));
// Placement: inside Protect and grow, never above Must complete; no reconciliation admin on Today.
assert.ok(/protect and grow/i.test(ui.slice(ui.indexOf('function place'),ui.indexOf('function section'))));
assert.ok(!/rmExecutionPlan'\)/.test(ui.slice(ui.indexOf('function section'),ui.indexOf('function paint'))),'section is not prepended to the plan');
['runPanel','R.reconcile(','autoRunIfNew','rmReactExecute','rmReactPreview','Run reconciliation'].forEach(x=>assert.ok(!ui.includes(x),'no reconciliation control or trigger in the RM tracker: '+x));
// Card fields and actions.
['Phone · Email','Previous LP','Historical production','Latest referral · closing','Previous conversation history','Reason for reactivation','Recommended strategy','Next required action','Follow-up date','>Call<','>Text<','>Email<','Edit contact','Log conversation'].forEach(t=>assert.ok(ui.includes(t),t));
// LP reintroduction requires readiness, and readiness requires a meaningful conversation.
assert.ok(ui.includes("canReady=r.ledger.status==='reactivation'&&r.stage.meaningful>0"));
assert.ok(ui.includes("&lp=eq.Unassigned'"),'reintroduction is conditional on the agent still being unassigned');
// Outcome → next action. Attempts never count as conversations.
assert.equal(R.OUTCOMES.length,9);
['no_answer','vm_text'].forEach(k=>{const o=R.outcomeFor(k);assert.equal(o.meaningful,false);assert.ok(/no answer|voicemail/i.test(o.outcome));});
assert.ok(/financing/i.test(R.outcomeFor('buyer').next));assert.ok(R.outcomeFor('service').recovery);assert.ok(/warm handoff/i.test(R.outcomeFor('ready').next));
assert.ok(/verify/i.test(R.outcomeFor('referral').next));assert.ok(/meeting|business-planning/i.test(R.outcomeFor('positive').next));
assert.equal(R.addBusinessDays('2026-12-11',1),'2026-12-14','skips the weekend');
assert.equal(R.lastOutcome([{act_date:'2026-12-09',notes:'x [RX_OUTCOME:no_answer]'},{act_date:'2026-12-10',notes:'y [RX_OUTCOME:buyer]'}],'2026-12-08').key,'buyer');
// Logging keeps one open task: existing open tasks are closed before the next one is created.
const sub=ui.slice(ui.indexOf('async function onSubmit'),ui.indexOf('async function onDrawer'));
assert.ok(sub.indexOf("status:'worked'")<sub.indexOf("status:'open'"));
// Daily five: commitments first, then production and relationship value.
const row=(name,extra)=>Object.assign({name,ledger:{status:'reactivation'},open:[],profile:{},entry:{},stage:{meaningful:0},score:100},extra);
const pick=R.dailyPriorities([row('A',{score:2000}),row('B',{open:[{work_date:'2026-12-01'}]}),row('C',{ledger:{status:'reactivated'},score:9000}),row('D'),row('E'),row('F'),row('G')],'2026-12-08',5);
assert.equal(pick.length,5);assert.equal(pick[0].row.name,'B','overdue outreach carries forward to the top');assert.ok(!pick.some(x=>x.row.name==='C'),'reactivated accounts are not recommended');
// Spelling variants are held for confirmation instead of being transferred.
const idx=R.buildReportIndex(['Heather Henry-Minor','Deron Bender']);
assert.equal(R.matchAgent('Heather Minor',idx).status,'present');assert.equal(R.matchAgent('Zach Repp',idx).status,'missing');
assert.notEqual(R.canonicalKey('Heather Minier'),R.canonicalKey('Heather Henry-Minor'),'two different people');assert.notEqual(R.matchAgent('Heather Minier',idx).status,'present');
assert.equal(R.findDuplicates([{agent_name:'Heather Minier',lp:'Osgood',rm:'Amanda'},{agent_name:'HEATHER HENRY-MINOR',lp:'Osgood',rm:'Amanda'}],[]).length,0,'never merged as duplicates');
// Future scheduled closings never make a report look newer than its upload day.
const rep=R.reportFromProfiles([{agent_name:'A',powerbi_last_seen_at:'2026-12-08T17:40:14Z',latest_close_date:'2026-12-18',latest_lead_date:'2026-12-03'}]);
assert.equal(rep.asOf,'2026-12-03');
assert.equal(R.reportFromRows([{Agent:'A',Level:'C','Latest Close':'2026-12-30','Latest Lead (In Velocify)':'2026-12-04'}],'2026-12-08').asOf,'2026-12-04');
// An archived record never wins a duplicate merge over an active or profile-less one.
const dd=R.findDuplicates([{agent_name:'DONALD PAYNE JR',lp:'Osgood'},{agent_name:'DONALD PAYNE',lp:'Unassigned',rm:'Amanda'}],[{agent_name:'DONALD PAYNE JR',display_name:'__HIDDEN__'}]);
assert.equal(dd[0].keep.agent_name,'DONALD PAYNE');assert.equal(dd[0].retire[0].agent_name,'DONALD PAYNE JR');
assert.ok(!ui.includes('RM before'),'previous RM is not shown to Amanda');
assert.ok(ui.includes('Why you are calling')&&ui.includes('Talking points')&&ui.includes('Opener'),'tailored outreach notes');
// Repeated runs are idempotent: an agent already in the ledger and already Unassigned is not planned again.
const ctx={assignments:[{agent_name:'Zach Repp',lp:'Unassigned',rm:'Amanda'}],profiles:[],leads:[],ledger:[{agent_name:'Zach Repp',status:'reactivation'}],openTasks:[]};
assert.equal(R.plan(ctx,{index:R.buildReportIndex(['X'])},{today:'2026-12-08'}).moves.length,0);
// Malformed or partial uploads never trigger mass reassignment.
assert.equal(R.validateReport({headers:['Agent'],index:R.buildReportIndex(['A'])},null,{}).ok,false);
assert.equal(R.validateReport({index:R.buildReportIndex(Array.from({length:60},(_,i)=>'N'+i+' Z'))},{named:140},{}).ok,false);
const big={assignments:Array.from({length:10},(_,i)=>({agent_name:'P'+i+' Q',lp:'Gavin'})),profiles:Array.from({length:10},(_,i)=>({agent_name:'P'+i+' Q',relationship_type:'realtor'})),leads:[],ledger:[],openTasks:[]};
assert.ok(R.plan(big,{index:R.buildReportIndex(['X Y'])},{today:'2026-12-08'}).blocked,'more than 60% of LP relationships cannot move in one run');
console.log('rm reactivation tests passed');
