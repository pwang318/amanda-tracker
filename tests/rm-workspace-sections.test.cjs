// Transactions section: WhatsApp format, outcome mapping, completion rules and save notes.
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const src=fs.readFileSync(__dirname+'/../ui/rm-workspace-sections-2027.js','utf8');
const listeners={};const doc={addEventListener:(t,f)=>{(listeners[t]=listeners[t]||[]).push(f)},querySelector:()=>null,getElementById:()=>null,body:{getAttribute:()=>''}};
const fixtureRows=[],fixtureSnaps=[];
const fixtureFetch=async (url,opt)=>{const path=new URL(url);const method=opt.method;let result;
 if(method==='POST'){const row={id:'fixture-'+fixtureRows.length,created_at:new Date().toISOString(),...JSON.parse(opt.body)};fixtureRows.push(row);result=[row];}
 else if(method==='PATCH'){const row=fixtureRows.find(r=>r.id===path.searchParams.get('id').slice(3));Object.assign(row,JSON.parse(opt.body));result=[row];}
 else result=url.includes('Transaction%20Snapshot')?fixtureSnaps:fixtureRows;
 return {ok:true,text:async()=>JSON.stringify(result)};
};
const win={};const ctx={SB_URL:'https://fixture.invalid',SB_KEY:'fixture-only',fetch:fixtureFetch,window:win,document:doc,setInterval:()=>0,clearInterval:()=>{},setTimeout,clearTimeout,navigator:{},CSS:{escape:s=>s},console};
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
// Unfinished files that left the latest report are not listed; finished files and open follow-ups are.
{const T=X.state,keep=[T.groups,T.filter,T.type,T.q],old={...g2,key:'nc|old',inLatest:false,date:'2026-12-01'};
 const later=new Date(Date.now()+864e5).toISOString().slice(0,10);
 T.groups=[{...g2,key:'nc|on',date:'2026-12-01'},old,{...g,key:'ctc|done',inLatest:false,date:'2026-12-01'},{...old,key:'nc|follow',sides:{Buyer:g2.sides.Buyer,Listing:side('L','',[call('Connected','',{follow_up_date:later})])}}];
 T.filter='all';T.type='all';T.q='';
 assert.deepStrictEqual([...X.filtered()].map(x=>x.key).sort(),['ctc|done','nc|follow','nc|on']);
 T.open.add('nc|old');assert.ok(X.filtered().some(x=>x.key==='nc|old'),'a file opened on purpose still shows');T.open.delete('nc|old');
 [T.groups,T.filter,T.type,T.q]=keep;}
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

// Regression: Phase 4 removed #view-week, but the old importer used it as its
// insertion anchor and removed the active view before throwing. Supply a mounted
// container and always restore the actual Transactions view.
const elements=new Map();
const node=id=>({id,dataset:{},classList:{values:new Set(),add(k){this.values.add(k)},remove(k){this.values.delete(k)},contains(k){return this.values.has(k)}},querySelector(){return this.wrap||null},insertAdjacentElement(_where,el){elements.set(el.id,el)},replaceChildren(el){this.child=el}});
const host=node('view-rm27transactions'),slot=node('rm27TxUpload'),wrap=node('fixture-importer');
host.classList.add('active');elements.set(host.id,host);elements.set(slot.id,slot);
doc.getElementById=id=>elements.get(id)||null;
doc.createElement=()=>node('');
doc.body.setAttribute=(k,v)=>{doc.body[k]=v};
win.rmTxnImportShow=()=>{
  assert.equal(doc.getElementById('view-week'),null,'legacy Today view truly retired');
  const v=doc.getElementById('view-txnimports');
  assert.ok(v,'connected importer mount exists before legacy initializer');
  host.classList.remove('active');v.classList.add('active');v.dataset.built='1';v.wrap=wrap;
};
X.mountImporter();
assert.equal(slot.child,wrap);
assert.equal(host.classList.contains('active'),true);
assert.equal(doc.getElementById('view-txnimports').classList.contains('active'),false);
assert.equal(doc.body['data-rm-tab'],'rm27transactions');
console.log('PASS Transactions importer mounts without retired Today view');

(async()=>{
 const today=new Date().toISOString().slice(0,10),tx='fixture-txn';
 const fields='[TXN_ID:'+tx+'][TXN_CLIENT:Fixture Client][TXN_PROPERTY:100 Example St][TXN_CLOSE_DATE:'+today+'][TXN_BUYER_AGENT:Buyer Sample][TXN_BUYER_PHONE:5550100100][TXN_LISTING_AGENT:Listing Sample][TXN_LISTING_PHONE:5550100200]';
 fixtureSnaps.push({notes:fields+'[TXN_BATCH:RM-CTC-20261221120000][TXN_SOURCE:RM Excel Import · CTC]'});
 for(const role of ['Buyer','Listing'])fixtureRows.push({id:role,act_type:'Clear to Close',agent_name:role+' Sample',act_date:today,created_at:today+'T12:00:00Z',notes:fields+'[TXN_ROLE:'+role+']',outcome:'Pending'});
 await X.loadTxn();
 const group=X.state.groups[0];assert.equal(group.id,tx);assert.equal(X.txnState(group).complete,false);
 await X.saveSide(group.key+'|Buyer',{outcome:'Left voicemail',feedback:'LM and texted',follow:''});
 assert.equal(X.txnState(group).complete,false);
 await X.saveSide(group.key+'|Listing',{outcome:'Connected',feedback:'TT- went well',follow:''});
 assert.equal(X.txnState(group).complete,true);
 await X.loadTxn();const reloaded=X.state.groups[0];assert.equal(X.txnState(reloaded).complete,true);
 assert.equal(X.waText(reloaded),'CLEAR TO CLOSE!\nClient: Fixture Client\nProperty: 100 Example St\n\nBuyer Agent: Buyer Sample | 555-010-0100\nContact: Left voicemail\nFeedback: LM and texted\n\nListing Agent: Listing Sample | 555-010-0200\nContact: Connected\nFeedback: TT- went well\n\nNote: Est close '+today);
 console.log('PASS in-memory CTC report records, separate saves, reload and exact update');
})().catch(e=>{console.error(e);process.exitCode=1});
