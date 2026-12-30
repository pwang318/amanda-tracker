const assert=require('node:assert/strict'),N=require('../ui/rm-note-standard-2027.js'),D='2027-01-05';
const u=(notes,o={})=>N.check({act_type:'Listing Agent Update',outcome:'Reached / talked',notes:'[TUESDAY_LISTING][TXN_CLIENT:Mitchell, Shelly R]'+' '+notes+'[RM_OWNER:Amanda][RM_ATTENDEES:Amanda]',...o},D);
// The notes from December 30 that Nyny could not use.
for(const n of ['Sent to Don Grey','TT- sent update','LM and texted- sent update',"TT- need to get an appraisal, can't do waiver, touched base",'CTC- SC file'])assert.ok(u(n),n);
assert.ok(u('Closing may get pushed to 1/18- sent update',{outcome:'Left voicemail + text sent'}));
// The same updates, written so someone else could take over.
assert.equal(u('Talked to Don Grey on Theresa’s team. The appraisal came back at value and we’re on track to close January 8. Next, I’ll send Don the clear to close Tuesday.'),null);
assert.equal(u('Talked to Kristina. The file can’t use an appraisal waiver, so we ordered an appraisal and she knows closing could move. I will update her when the appraisal is back.'),null);
assert.equal(u('Left Byron a message that closing may move to January 18 because of the title work. Will call him again Friday.',{outcome:'Left voicemail + text sent'}),null);
// A follow-up date answers "when"; "what happens next" still has to be written.
const s='Talked to Zach about his two buyers in Hilliard, one needs a preapproval and the other is still deciding.';
assert.match(u(s),/what happens next/);assert.match(u(s+' Osgood will call the first buyer.'),/when/);assert.equal(u(s+' Osgood will call the first buyer.',{follow_up_date:'2027-01-08'}),null);
// Outreach form: the next action is saved as a task, so only the story is needed.
assert.equal(N.check({act_type:'Agent Talk-to',outcome:'Relationship going well',notes:s,hasNext:true},D),null);assert.ok(N.check({act_type:'Agent Talk-to',outcome:'Relationship going well',notes:'TT all good',hasNext:true},D));
// Transaction calls: only her feedback counts, not the file details around it.
const tx=f=>N.check({act_type:'CTC Call',outcome:'Connected',notes:'[TXN_STATUS:COMPLETE] CTC · Listing agent | Client: Camara, Muhammed | Property: 2110 Dry Ridge Rd | Contact: Connected | Feedback: '+f+' | File note: Est close 2026-12-18'},D);
assert.ok(tx('TT- all good'));assert.equal(tx('Told Dana the file is clear to close and she was happy with how smooth it went. Next, I will confirm the closing time with title tomorrow.'),null);
// Every kind of agent contact is covered: cold calls, greetings that turned into a talk, lunches and notes edited later.
const k=(act_type,outcome,notes,o={})=>N.check({act_type,outcome,notes,...o},D);
// A cold call nobody answered needs no note; a talk still does, and other missed calls are unchanged.
for(const o of ['No answer','Left voicemail'])for(const n of [null,'','☎️ LM'])assert.equal(k('Cold Calls',o,n),null);
assert.ok(k('Cold Calls','Meeting Scheduled','Meeting booked.'));assert.ok(k('Cold Calls','Requires follow-up',''));assert.ok(k('Reconnect Outreach','Left voicemail','LM'));assert.ok(k('New Agent Follow-up','No answer','no answer'));
assert.ok(k('Cold Calls','Positive','☎️ TT- she is open to meeting'));
assert.equal(k('Cold Calls','Left voicemail','☎️📱 Left Sam a message about our January realtor class and texted my number. Next, I will call him.',{follow_up_date:'2027-01-08'}),null);
assert.ok(k('Holiday Outreach','Positive','TT all good'));assert.equal(k('Holiday Outreach','Left voicemail','Happy New Year text'),null);assert.equal(k('Agent Appreciation','Completed','Sent cookies'),null);
assert.ok(k('Break Breads','Positive','Face Time completed.'));assert.ok(k('New Realtor Meeting','Meeting Held','✅ New Realtor Meeting quick checklist complete: format ✓ · Top 3 ✓ · pain point ✓ · Standards of Service ✓ · contact info ✓ · opportunity ask ✓\n\ngood'));
assert.ok(k('Follow-up','Talked','TT',{act_date:'2027-01-04'}),'a new entry for an earlier day is covered');assert.equal(k('Follow-up','Talked','TT',{created_at:'2026-12-30T17:41:03.12'}),null,'saved before the rule');assert.ok(k('Follow-up','Talked','TT',{created_at:'2027-01-05T14:41:03.12'}));
// Not covered: entries saved before the rule, imports, contact changes and Nyny’s own entries.
assert.equal(N.check({act_type:'Listing Agent Update',outcome:'Reached / talked',notes:'TT'},'2027-01-04'),null);
for(const r of [{act_type:'Transaction Snapshot',notes:''},{act_type:'New Contract',outcome:'Pending',notes:'[TXN_TRIGGER]'},{act_type:'Transaction Contact Override',outcome:'Updated',notes:'x'},{act_type:'Agent Talk-to',outcome:'Talked',notes:'[RM_OWNER:Nyny] Spoke today'}])assert.equal(N.check(r,D),null);
assert.equal(N.plain('TT- sent update'),'Talked to them: sent update');assert.equal(N.plain('LM and texted'),'Left a message and texted');assert.equal(N.plain('TT with Dana'),'Talked with Dana');
console.log('note standard ok');
