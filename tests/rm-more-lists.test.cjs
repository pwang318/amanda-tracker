// More lists (Today's Work): board-only lists move into the new section; the harmful transaction scrub is gone.
const assert=require('assert'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..');
const src=fs.readFileSync(path.join(root,'ui','rm-more-lists-2027.js'),'utf8');
for(const id of ['zeroProductionCard','buddyAskTrigger','bdayAlertList','v181CalendarUrgent'])assert.ok(src.includes("'"+id+"'"),'moves #'+id);
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
assert.ok(html.includes('ui/rm-more-lists-2027.js'),'module loaded');
assert.ok(!/scrubLegacyExtras|rm_v240_minimal_txn_scrub_complete/.test(html),'transaction scrub that deleted close dates is removed');
for(const id of ['zeroProductionCard','buddyAskTrigger','bdayAlertList','v181CalendarUrgent'])assert.ok(html.includes('id="'+id+'"'),'#'+id+' still filled by its loader');
const app=fs.readFileSync(path.join(root,'ui','rm-2027-app.js'),'utf8');
assert.ok(/RM27MoreLists\.attach\(\)/.test(app)&&/RM27MoreLists\.html\(\)/.test(app)&&/RM27Calendar\.html\(\)/.test(app),'wired into Today');
console.log('rm-more-lists: all checks passed');
