'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8');
const script=html.match(/<script id="rm-v503-shared-data-health">([\s\S]*?)<\/script>/)[1];
const stamp='2026-12-07T12:00:00Z';
let now=Date.now();class TestDate extends Date {static now(){return now;}}
let active='week',interval,indicator=null,fail=false,missing=false,calls=[],pending=[];
const document={visibilityState:'visible',readyState:'complete',activeElement:null,getElementById:id=>id==='rm-v503-sync-indicator'?indicator:id.startsWith('view-')?{classList:{contains:()=>id==='view-'+active}}:null,createElement:()=>({style:{},setAttribute(){}}),body:{appendChild:x=>indicator=x},addEventListener(){}};
const window={addEventListener(){},rmV453RefreshPowerBi:async()=>calls.push('powerbi'),rmV428RenderOfficialScorecard:async()=>calls.push('score'),rmV494RefreshLeads:async()=>calls.push('leads'),v23LoadAmandaSnapshot:async()=>calls.push('snapshot'),rmV495RefreshOutstanding:async()=>calls.push('outstanding'),rmRefreshExecutionCoaching:async()=>calls.push('today'),rmRefreshOpenDirectorHub:async()=>calls.push('director')};
const context={window,document,rmInvalidateReads(){},console:{warn(){}},Date:TestDate,setTimeout:f=>pending.push(f),setInterval:(f,ms)=>{assert.equal(ms,120000);interval=f;},sbFetch:async path=>{
 if(fail)throw Error('Synthetic network failure');
 if(path.startsWith('agent_profiles'))return [{agent_name:'Fixture',powerbi_last_seen_at:stamp,powerbi_level:'C'}];
 if(path.startsWith('powerbi_import_log'))return [{imported_at:stamp,source_app:missing?'core-team-tracker;raw=3;blank=1;A=0;B=0;C=2':'core-team-tracker;raw=2;blank=1;A=0;B=0;C=1',rows_processed:missing?3:2}];
 return [];
}};
vm.createContext(context);vm.runInContext(script,context);
(async()=>{
 await window.rmV503RefreshAll();
 assert.deepEqual(calls,['today','outstanding','powerbi','leads','snapshot','director']);
 assert.match(indicator.textContent,/1 unclassified/);assert.match(indicator.textContent,/synced/);
 calls=[];now+=60000;await interval();assert.equal(calls.length,0,'Unchanged data must not repaint workspaces');
 now+=240000;await interval();assert(calls.includes('today')&&calls.includes('director'),'Safety refresh includes both actual workspaces');
 active='scorecard';calls=[];await window.rmV503RefreshAll();assert(calls.includes('score')&&!calls.includes('today'));
 missing=true;now+=60000;await interval();assert.match(indicator.textContent,/1 unmatched/);missing=false;
 fail=true;await window.rmV503RefreshAll();assert.match(indicator.textContent,/retrying automatically/);
 fail=false;now+=60000;await interval();assert.match(indicator.textContent,/synced/);
 document.activeElement={matches:()=>true};calls=[];await interval();assert.equal(calls.length,0,'Polling does not interrupt active edits');
 console.log('RM shared sync PASS: 120-second change check and 300-second safety refresh, all affected workspace hooks, classification, visible failure, recovery and edit protection.');
})().catch(e=>{console.error(e);process.exitCode=1});
