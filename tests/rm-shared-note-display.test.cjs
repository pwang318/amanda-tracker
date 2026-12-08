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
