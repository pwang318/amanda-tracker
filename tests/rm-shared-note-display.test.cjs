const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {cleanNote,visible,latestDatedNote}=require('../ui/shared-relationship-history.js');
test('display strips transaction and ownership markers but preserves intact conversation',()=>{
 const original='[TUESDAY_LISTING][TUE_PLAN_KEY:LISTING-123][TUE_PLAN_DATE:9/7/26][UPDATE_KIND:File remains on track] Spoke with Alexander- he appreciated the call! [RM_ATTENDEES:Nyny]';
 assert.equal(cleanNote(original),'Spoke with Alexander- he appreciated the call!');
 assert.equal(cleanNote('[TXN_TRIGGER][TXN_ID:123] First line | Second line [LP_ATTENDEE:Karen]'),'First line\nSecond line');
 assert.equal(cleanNote('He liked [our new flyer].\nFollow up 12/18/26.'),'He liked [our new flyer].\nFollow up 12/18/26.');
 assert.equal(cleanNote('Note\u2063\u2063\u2063\u200b\u200c\u2064\u2064\u2064'),'Note');
 assert.equal(visible([{id:1,role:'RM',summary:original}],'All','TUE_PLAN_KEY').length,0);
 assert.equal(latestDatedNote([{id:1,role:'RM',date:'2026-12-08',summary:'[TXN_TRIGGER]'}]),null);
});
test('prospect opens from rendered prospect record rather than contact lookup',()=>{
 const html=fs.readFileSync(require.resolve('../index.html'),'utf8');
 const renderer=html.slice(html.indexOf('function renderRows(items,followup)'),html.indexOf('window.RM_NEW_AGENT_QUEUE=coldRows;'));
 assert.match(renderer,/rmOpenCallProfile/);
 assert.doesNotMatch(renderer,/openPipelineContact/);
 assert.match(html,/callRows=new Map\(rows.map\(r=>\[String\(r.p.id\),r\]\)\)/);
 assert.match(html,/if\(!dialog.open\)dialog.showModal\(\);\s*sbFetch/);
});

// The agent box shows the newest real note, never a stale saved paragraph.
{
 const assert=require('node:assert/strict'),{currentNote,splitBackground,tidyNote}=require('../ui/shared-relationship-history.js');
 const ev=[{id:1,date:'2026-12-11',type:'Holiday Outreach',summary:'Year-end holiday email sent'},{id:2,date:'2026-12-07',role:'Director',type:'Portfolio review (no new contact)',summary:'Tom sent two referrals.'}];
 assert.equal(currentNote(ev).text,'Tom sent two referrals.');
 assert.equal(currentNote(ev.slice(0,1)).date,'2026-12-11');
 assert.equal(currentNote([]),null);
 assert.equal(currentNote([{id:1,date:'2026-12-30',summary:'Short'},{id:2,date:'2026-12-30',summary:'The longer account note'}]).text,'The longer account note');
 assert.equal(currentNote([{id:1,date:'2026-12-30',summary:'Note',recommendation:'Nyny calls January 14.'}]).next,'Nyny calls January 14.');
 assert.equal(currentNote([{id:1,date:'2026-12-07',summary:'Note',recommendation:'- Call her.\n- Ask Karen.\nSuggested relationship review: 2026-12-14.'}]).next,'Call her. Ask Karen.');
 assert.equal(currentNote([{id:1,date:'2026-12-07',summary:'Note'}]).next,'');
 assert.equal(tidyNote('RM assignment: Reconnect Outreach. TT- wants to double | Assignment reason: x'),'Talked to them: wants to double');
 const b=splitBackground('2026-12-30 update: now\n\n2026-11-10 relationship note: old\n\n2 kids','2026-12-30');
 assert.deepEqual(b,{now:['2026-12-30 update: now','2 kids'],earlier:['2026-11-10 relationship note: old']});
 assert.deepEqual(splitBackground('2 older daughters, husband Tim.\n12/14/26 – Amanda to reach out','2026-12-30'),{now:['2 older daughters, husband Tim.'],earlier:['12/14/26 – Amanda to reach out']});
}
