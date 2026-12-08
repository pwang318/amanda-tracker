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
// Nine dashboard measures exist and every tile is clickable.
['Reactivation accounts','Newly reassigned','Outreach due today','Overdue follow-ups','Meaningful conversations','Being rebuilt','Ready for LP introduction','Successfully reactivated','Verified new referrals'].forEach(t=>assert.ok(ui.includes("'"+t+"'"),t));
assert.ok(/class="rx-tile[^]*data-rx=/.test(ui));
// LP reintroduction requires readiness, and readiness requires a meaningful conversation.
assert.ok(ui.includes("canReady=r.ledger.status==='reactivation'&&r.stage.meaningful>0"));
assert.ok(ui.includes("&lp=eq.Unassigned'"),'reintroduction is conditional on the agent still being unassigned');
// Future scheduled closings never make a report look newer than its upload day.
const rep=R.reportFromProfiles([{agent_name:'A',powerbi_last_seen_at:'2026-12-08T17:40:14Z',latest_close_date:'2026-12-18',latest_lead_date:'2026-12-03'}]);
assert.equal(rep.asOf,'2026-12-03');
assert.equal(R.reportFromRows([{Agent:'A',Level:'C','Latest Close':'2026-12-30','Latest Lead (In Velocify)':'2026-12-04'}],'2026-12-08').asOf,'2026-12-04');
assert.ok(!/dhPin|isDirector\(\)\?/.test(ui.slice(ui.indexOf('function runPanel'),ui.indexOf('function table'))),'reconciliation control needs no PIN');
// An archived record never wins a duplicate merge over an active or profile-less one.
const dd=R.findDuplicates([{agent_name:'DONALD PAYNE JR',lp:'Osgood'},{agent_name:'DONALD PAYNE',lp:'Unassigned',rm:'Amanda'}],[{agent_name:'DONALD PAYNE JR',display_name:'__HIDDEN__'}]);
assert.equal(dd[0].keep.agent_name,'DONALD PAYNE');assert.equal(dd[0].retire[0].agent_name,'DONALD PAYNE JR');
assert.ok(!ui.includes('RM before'),'previous RM is not shown to Amanda');
assert.ok(ui.includes('Why you are calling')&&ui.includes('Talking points')&&ui.includes('Opener'),'tailored outreach notes');
console.log('rm reactivation tests passed');
