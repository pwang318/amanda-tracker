'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const daily=fs.readFileSync('ui/rm-meeting-plan-2027.js','utf8'),growth=fs.readFileSync('rm-growth-command.js','utf8'),names=fs.readFileSync('ui/rm-name-display.js','utf8');
for(const [name,code] of [['daily',daily],['growth',growth],['names',names],['score',fs.readFileSync('ui/scorecard-source-summary.js','utf8')]])new vm.Script(code,{filename:name});
const source=growth.slice(growth.indexOf('const weekMonday='),growth.indexOf('let weeklyState='));
const f=new Function('const key=s=>String(s||"").toLowerCase();const date=s=>String(s||"").slice(0,10);const window={rmActivitySignals:()=>({liveCall:false})};'+source+';return {weekMonday,distinctContacts,recoveryStage};')();
const rows=[{agent_name:'Fixture One',act_type:'Cold Calls',outcome:'Talked',act_date:'2026-12-07'},{agent_name:'Fixture One',act_type:'Cold Calls',outcome:'Connected',act_date:'2026-12-08'},{agent_name:'Fixture Two',act_type:'Cold Calls',outcome:'Voicemail',act_date:'2026-12-08'},{agent_name:'Fixture Three',act_type:'New Realtor Meeting',outcome:'Meeting scheduled',act_date:'2026-12-08'},{agent_name:'Fixture Four',act_type:'New Realtor Meeting',outcome:'Meeting Held',act_date:'2026-12-09'}];
assert.equal(f.weekMonday('2026-12-13'),'2026-12-07');
assert.equal(f.distinctContacts(rows.map(a=>a.agent_name),rows).size,2);
const c={agent_name:'Fixture One',opened_at:'2026-12-07',recovery_action_at:'2026-12-08T16:00:00Z'};
assert.equal(f.recoveryStage(c,rows,[{lead_key:'fixture',referral_partner_name:'Fixture One',date_added:'2026-12-08'}]).evidence.length,0);
const lead={lead_key:'fixture',referral_partner_name:'Fixture One',date_added:'2026-12-09'};
assert.equal(f.recoveryStage(c,rows,[lead,lead]).evidence.length,1);
assert.equal(f.recoveryStage({...c,recovery_action_at:null},rows,[lead]).stage,'Meaningful conversation');
assert.equal(f.recoveryStage(c,rows,null).stage,'Recovery action · evidence unavailable');
const m=daily.slice(daily.indexOf('function meetingFamily('),daily.indexOf('function meetingRecommendations('));
const match=new Function('const nameKey=s=>String(s||"").toLowerCase();'+m+'return linkBookedToHeld;')();
const booked=[{id:'1',agent_name:'Fixture One',act_type:'New Realtor Meeting',act_date:'2026-12-01',follow_up_date:'2026-12-09'},{id:'2',agent_name:'Fixture One',act_type:'New Realtor Meeting',act_date:'2026-12-02',follow_up_date:'2026-12-09'}],held=[{id:'3',agent_name:'Fixture One',act_type:'Break Bread',act_date:'2026-12-09'},{id:'4',agent_name:'Fixture One',act_type:'New Realtor Meeting',act_date:'2026-12-09'}];
assert.equal(match(booked,held).length,1);assert.equal(match(booked,held)[0].held.id,'4');
const tuesday=fs.readFileSync('ui/rm-tuesday-2027.js','utf8');
const badge=tuesday.slice(tuesday.indexOf('function syncBadge()'),tuesday.indexOf('function syncBadge()')+tuesday.slice(tuesday.indexOf('function syncBadge()')).indexOf('\n'));
const badgeEl={textContent:'…'};
const sync=new Function('document','VM',badge+';syncBadge()');
sync({getElementById:()=>badgeEl},{error:'offline'});assert.equal(badgeEl.textContent,'…');
sync({getElementById:()=>badgeEl},{due:11});assert.equal(badgeEl.textContent,'11');
const fmt=new Function(names.slice(names.indexOf('function displayName('),names.indexOf('window.rmFormatPartnerName'))+'return partnerLabel;')();
assert.equal(fmt('JANE DOE'),'Jane Doe');assert.equal(fmt('DOE, JANE'),'Jane Doe');assert.equal(fmt('John Doe Jr.'),'John Doe Jr.');assert.equal(fmt('JOHN VAN DYKE'),'John Van Dyke');assert.equal(fmt('Jane Doe'),'Jane Doe');assert.equal(fmt('Van Dyke, John'),'John Van Dyke');
assert(growth.includes('revision=eq.')&&growth.includes('rm_weekly_growth'));
console.log('PASS: weekly dates, distinct conversations, retention evidence, meeting match, Tuesday count, name format, shared save guards');

const stamp='20261203090000',batch='RM-CTC-'+stamp,contractBatch='RM-CONTRACT-'+stamp;
const snap=(id,batch,src,buyer,listing)=>({notes:'[TXN_ID:'+id+'][TXN_BATCH:'+batch+'][TXN_SOURCE:'+src+'][TXN_BUYER_AGENT:'+buyer+'][TXN_LISTING_AGENT:'+listing+']'});
const call=(type,id,role,agent,outcome,status='COMPLETE')=>({act_type:type,agent_name:agent,outcome,notes:'[TXN_ID:'+id+'][TXN_ROLE:'+role+'][TXN_STATUS:'+status+']'});
const snapshots=[snap('C1',batch,'RM Excel Import · CTC','Fixture Buyer Agent','Fixture Listing Agent'),snap('C1',batch,'RM Excel Import · CTC','Fixture Buyer Agent','Fixture Listing Agent'),snap('OLD','RM-CTC-20261101090000','RM Excel Import · CTC','Old Agent','Old Listing'),snap('N1',contractBatch,'RM Excel Import · New Contract','Fixture Buyer Agent','None None')];
let txnActivity=[call('CTC Call','C1','buyer','Fixture Buyer Agent','Connected'),call('CTC Call','C1','listing','Wrong Agent','Connected'),call('Under Contract Call','N1','buyer','Fixture Buyer Agent','Pending')];
const ctx={window:{},document:{addEventListener(){}},setInterval(){},SB_URL:'https://fixture.test',SB_KEY:'fixture',
 fetch:async url=>({ok:true,text:async()=>JSON.stringify(url.includes('eq.Transaction')?snapshots:txnActivity)})};
vm.runInNewContext(fs.readFileSync('ui/rm-workspace-sections-2027.js','utf8'),ctx);
async function read(){
 const api=ctx.window.RM27Sections;
 const groups=await api._test.loadTxn();
 const calls=await api.openTransactionCalls();
 const ctc=groups.filter(g=>g.inLatest&&g.ms==='ctc');
 return {ctc:{count:ctc.length,completed:api._test.txnState(ctc[0]).done,outstanding:calls.filter(x=>x.kind==='ctc').length},
 contract:{outstanding:calls.filter(x=>x.kind==='contract').length}};
}
(async()=>{
 let state=await read(true);
 assert.equal(state.ctc.count,1,'Old import and duplicate snapshot excluded');assert.equal(state.ctc.outstanding,1,'One completed buyer call cannot clear listing side');assert.equal(state.contract.outstanding,1,'Placeholder listing does not count; pending buyer call remains');
 txnActivity.push(call('CTC Call','C1','listing','Fixture Listing Agent','Connected'),call('Under Contract Call','N1','buyer','Fixture Buyer Agent','Connected'));
 state=await read(true);assert.equal(state.ctc.outstanding,0);assert.equal(state.ctc.completed,2);assert.equal(state.contract.outstanding,0);
 console.log('PASS transaction latest-batch, duplicate, role, correct agent, placeholder and both-side completion fixtures');
})().catch(e=>{console.error(e);process.exitCode=1});

// Background refreshes preserve an update Amanda is typing on the Tuesday card (ui/rm-tuesday-2027.js).
{
 const src=fs.readFileSync('ui/rm-tuesday-2027.js','utf8');
 assert(src.includes("if(b&&(force||!drafting()))b.innerHTML=cardBody(VM);"),'background repaint skips an open draft');
 assert(src.includes("async function refresh(force){try{await load(force);}catch(e){VM={error:e.message,open:[]};}paint(false);}"),'refresh never forces over a draft');
 assert(/async function load\(force\)\{if\(loading\)return loading;/.test(src),'concurrent refreshes share one read');
 const refreshHtml=fs.readFileSync('index.html','utf8');
 assert(refreshHtml.includes("new CustomEvent('rm-shared-data-changed')"),'saved changes are announced to open screens');
 console.log('PASS RM quiet refresh and Tuesday draft preservation');
}
require('./rm-operating-plan.test.cjs');
