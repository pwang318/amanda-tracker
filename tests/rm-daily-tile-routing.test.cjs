'use strict';
const fs=require('fs'),assert=require('assert/strict'),vm=require('vm');
const app=fs.readFileSync('ui/rm-2027-app.js','utf8');
const html=fs.readFileSync('index.html','utf8');
for(const [src,map] of [[app,'MOVED_TO'],[html,'moved']]){
 const value=src.match(new RegExp('const '+map+'=(\\{[^}]+\\})'))[1];
 const routes=vm.runInNewContext('('+value+')');
 for(const route of ['week','tuesday','pipeline','followups'])assert.equal(routes[route],'today');
}
assert(!app.includes('data-legacy="week"'));
const calls=[];
const window={RM27Prospecting:{open:where=>calls.push(where)},RM2027:{load:force=>calls.push(force)}};
vm.runInNewContext(fs.readFileSync('ui/rm-meeting-plan-2027.js','utf8'),{window});
window.rmOpenProspectList();window.rmRefreshExecutionCoaching();
assert.deepEqual(calls,['list',true]);
