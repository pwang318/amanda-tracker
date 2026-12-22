'use strict';
// Regressions repaired in the December 22 audit. Fixture names only.
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8'),app=fs.readFileSync('ui/rm-2027-app.js','utf8');
const day=n=>{const d=new Date(Date.now()-n*864e5);return d.toISOString().slice(0,10)};
const c='RM-CONTRACT-20261203090000',k='RM-CTC-20261203100000';
const file='[TXN_CLIENT:Fixture Client][TXN_PROPERTY:1 Fixture Way][TXN_BUYER_AGENT:Fixture Buyer][TXN_LISTING_AGENT:FSBO FSBO]';
const snaps=[
 {notes:'[TXN_BATCH:'+c+'][TXN_ID:loan-1-new-contract-20261201][TXN_SOURCE:RM Excel Import · New Contract]'+file},
 {notes:'[TXN_BATCH:'+k+'][TXN_ID:loan-1-ctc-20261203][TXN_SOURCE:RM Excel Import · CTC]'+file},
 {notes:'[TXN_BATCH:RM-CONTRACT-20261130090000][TXN_ID:loan-2-new-contract-20261130][TXN_SOURCE:RM Excel Import · New Contract][TXN_CLIENT:Second Client][TXN_PROPERTY:2 Fixture Way][TXN_BUYER_AGENT:Fixture Two]'}];
// An older CTC upload stamped its ID onto the finished contract call.
const row=(id,t,a,o,n,d)=>({id,act_type:t,agent_name:a,outcome:o,act_date:day(d),created_at:day(d)+'T12:00:00Z',notes:n});
const acts=[row(1,'New Contract','Fixture Buyer','Pending','[TXN_TRIGGER][TXN_ROLE:Buyer][TXN_ID:loan-1-ctc-20261203]'+file,5),
 row(2,'Under Contract Call','Fixture Buyer','Connected','[TXN_STATUS:COMPLETE][TXN_ROLE:Buyer][TXN_ID:loan-1-ctc-20261203]',4),
 row(3,'New Contract','Fixture Two','Pending','[TXN_TRIGGER][TXN_ROLE:Buyer][TXN_ID:loan-2-new-contract-20261130][TXN_CLIENT:Second Client]',6)];
const ctx={window:{},document:{addEventListener(){}},setInterval(){},SB_URL:'https://fixture.test',SB_KEY:'x',fetch:async u=>({ok:true,text:async()=>JSON.stringify(u.includes('eq.Transaction')?snaps:acts)})};
vm.runInNewContext(fs.readFileSync('ui/rm-workspace-sections-2027.js','utf8'),ctx);
(async()=>{
 const T=ctx.window.RM27Sections._test,g=await T.loadTxn(),by=x=>g.find(f=>f.key===x);
 const nc=by('nc|loan-1-new-contract-20261201');assert(nc,'contract file keeps its own ID');
 assert.equal(T.txnState(nc).complete,true,'finished contract call stays with its contract file');
 assert.equal(T.txnState(by('ctc|loan-1-ctc-20261203')).done,0,'the closing call is still due');
 assert.equal(nc.sides.Listing.name,'','FSBO is not an agent to call');
 assert.equal(T.txnState(by('nc|loan-2-new-contract-20261130')).stale,true,'an unreached file that left the report is flagged for review');
 assert(html.includes('if(a.act_type!==wantedTrigger&&a.act_type!==wantedCall)continue;'),'an upload only updates records of its own kind');
 assert(app.includes('activeAgents:S.data.tierPortfolio?rows.length:null'),'the scorecard counts the Power BI roster');
 assert(/directorOpen\(\)\?\(rep=>/.test(app),'leadership report needs Director sign-in');
 assert(/!\/\^\(removed\|archived\)\$\/i\.test/.test(html),'browsing does not re-archive records');
 // Loan numbers are never read from a report or saved; a file is known by client, property, stage and date.
 assert(!/loanNumber|TXN_LOAN/i.test(html),'no loan numbers in uploads');
 console.log('PASS December 22 audit regressions');
})().catch(e=>{console.error(e);process.exitCode=1});
