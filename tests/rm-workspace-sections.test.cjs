// Transactions section: WhatsApp format, outcome mapping, completion rules and save notes.
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const src=fs.readFileSync(__dirname+'/../ui/rm-workspace-sections-2027.js','utf8');
const listeners={};const doc={addEventListener:(t,f)=>{(listeners[t]=listeners[t]||[]).push(f)},querySelector:()=>null,getElementById:()=>null,body:{getAttribute:()=>''}};
const win={};const ctx={window:win,document:doc,setInterval:()=>0,clearInterval:()=>{},setTimeout,clearTimeout,navigator:{},CSS:{escape:s=>s},console};
vm.createContext(ctx);vm.runInContext(src,ctx);
const X=win.RM27Sections._test;
const side=(name,phone,calls)=>({name,phone,calls:calls||[],trigger:{}});
const call=(outcome,feedback,extra)=>({outcome,notes:'[TXN_STATUS:COMPLETE][TXN_ROLE:Buyer] CTC · Buyer agent | Contact: '+outcome+(feedback?' | Feedback: '+feedback:'')+'\u200b\u200c',created_at:'2026-12-18T15:00:00Z',...(extra||{})});
const g={key:'ctc|x',ms:'ctc',id:'x',client:'Sample, Client',property:'100 Example St',close:'2026-12-18',inLatest:true,
  sides:{Buyer:side('Buyer Sample','5550100100',[call('Left voicemail','LM and texted')]),Listing:side('Listing Sample','555-010-0200',[call('Connected','TT- went well, glad to work together again.')])}};
const expected='CLEAR TO CLOSE!\nClient: Sample, Client\nProperty: 100 Example St\n\nBuyer Agent: Buyer Sample | 555-010-0100\nContact: Left voicemail\nFeedback: LM and texted\n\nListing Agent: Listing Sample | 555-010-0200\nContact: Connected\nFeedback: TT- went well, glad to work together again.\n\nNote: Est close 2026-12-18';
assert.strictEqual(X.waText(g),expected,'WhatsApp text matches the approved format');
assert.ok(X.waText({...g,ms:'nc'}).startsWith('NEW CONTRACT!\n'),'New Contract heading');
// copy before both agents are reached
const g2={...g,sides:{Buyer:side('Buyer Sample','5550100100',[]),Listing:g.sides.Listing}};
assert.ok(X.waText(g2).includes('Buyer Agent: Buyer Sample | 555-010-0100\nContact: Pending\nFeedback:\n'),'pending side still copies');
const st=X.txnState(g2);assert.strictEqual(st.done,1);assert.strictEqual(st.complete,false);assert.strictEqual(st.open,true);
assert.strictEqual(X.txnState(g).complete,true);
assert.strictEqual(X.txnState({...g2,inLatest:false}).open,false,'off the latest report is not open unless a follow-up is set');
// progress rows are not counted as recorded (same rule as the Today board)
const g3={...g,sides:{Buyer:side('A','',[call('Left voicemail','',{notes:'[TXN_STATUS:PROGRESS] | Contact: Left voicemail'})]),Listing:side('','',[])}};
assert.strictEqual(X.txnState(g3).complete,false);
['Positive','Talked','Connected / meaningful conversation'].forEach(o=>assert.strictEqual(X.outcomeLabel(o),'Connected'));
assert.strictEqual(X.outcomeLabel('Voicemail'),'Left voicemail');assert.strictEqual(X.outcomeLabel('No answer + text sent'),'No answer');
const n=X.buildNotes(g,'Buyer',{outcome:'Texted',feedback:'sent text | follow up'},'COMPLETE');
assert.ok(/^\[TXN_STATUS:COMPLETE\]\[TXN_ROLE:Buyer\]\[TXN_ID:x\]\[TXN_TEXT_SENT:Y\] CTC · Buyer agent/.test(n),'notes keep the tags the Today board reads');
assert.ok(n.includes('| Contact: Texted | Feedback: sent text / follow up'),'feedback cannot break the note fields');
assert.ok(!/TEXT_SENT/.test(X.buildNotes(g,'Buyer',{outcome:'Connected',feedback:'TT- talked'},'COMPLETE')),'"TT" means talked to, not texted');
assert.strictEqual(X.contactKind({outcome:'Left voicemail + text sent'}),'voicemail');
assert.strictEqual(X.workKind({act_type:'New Realtor Meeting',outcome:'Meeting Scheduled'}),'mtgSched');
assert.strictEqual(X.workKind({act_type:'Break Breads',outcome:'Positive'}),'mtgDone');
console.log('PASS transactions WhatsApp format, completion rules, save notes and activity categories');
