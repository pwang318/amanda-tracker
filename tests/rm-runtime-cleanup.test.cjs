'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8');
const compact=fs.readFileSync('ui/compact-workspace.js','utf8');
const daily=fs.readFileSync('ui/rm-today-engine-2027.js','utf8');
const fast=fs.readFileSync('ui/fast-activity-workflow.js','utf8');
for(const [name,code] of [['compact',compact],['daily',daily],['fast',fast]])new vm.Script(code,{filename:name});
for(const name of ['compact-workspace','rm-daily-outcomes','fast-activity-workflow','relationship-funnel','scorecard-source-summary']){
 const count=html.split('./ui/'+name+'.js?v=').length-1;
 assert.equal(count,1,'Expected one script loader for '+name);
}
assert.equal(html.split('id="rm-uniform-prospecting-row"').length-1,1,'Old repeated style should exist once');
assert(!html.includes('outstanding-daily-checklist.js'),'Obsolete checklist must not load');
assert(html.includes('<style id="rm-prepaint-legacy-guard">'),'Retired home template must be suppressed before first paint');
assert(!html.includes('id="rm492-consolidate"'),'Obsolete Today template renderer must not run');
assert(!fs.existsSync('ui/outstanding-daily-checklist.js'),'Obsolete checklist source must be deleted');
assert(!compact.includes('MutationObserver'),'Compact style must not re-render on every DOM change');
assert(compact.includes('body:not([data-rm-tab="director"]) #rmSharedPowerBiWarning'), 'Floating Power BI warning is hidden for RM while retaining director diagnostics');
assert(!fast.includes("setInterval(()=>{if($('view-week')"),'Fast logger should not poll the Today view continuously');
assert(!html.includes('setInterval(function(){iconifyNav()'),'No 1.5-second whole-page restyling');
assert(!html.includes('setInterval(()=>refresh(false),30000)'),'No 30-second dashboard polling');
assert(!html.includes('setInterval(function(){if(document.visibilityState===\'visible\')refreshLeadCounter(false);},30000)'),'No 30-second lead polling');
console.log('PASS RM cleanup: unique scripts and styles, retired checklist, removed high-frequency polling');


assert(!html.includes("e.textContent='⚠ Shared Power BI cannot be verified:"),'No blocking Power BI warning banner in daily workspace');
assert(html.includes('unique_stamped_profiles:names.size'),'Power BI report and unique profile counts must remain separate');
assert(html.includes('raw:expected,total:receipt.total'),'Source receipt totals must not silently become stamped-profile counts');
assert(html.includes('reconciliation_gap:discrepancy'),'Agent-row reconciliation gap must remain auditable');

assert(!fs.existsSync('ui/daily-execution-coaching.js'));
assert(!/id="view-week"|loadWeeklyWorkPlans|daily-execution-coaching\.js/.test(html));
assert(daily.includes('warnings:warn') && daily.includes('Promise.all(['));
