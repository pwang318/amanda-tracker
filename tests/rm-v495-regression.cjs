'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8');
function match(re,label){const m=html.match(re);assert(m,label+' missing');return m[0]}
const tuesday='<script>'+fs.readFileSync('ui/rm-tuesday-2027.js','utf8')+'</script>'; // Tuesday Updates moved to Today's Work (phase 3)
const portfolio='<script>'+fs.readFileSync('ui/rm-portfolio-data-2027.js','utf8')+'</script>'; const board=match(/<script id="rm-v440-portfolio-today-flow">[\s\S]*?<\/script>/,'Amanda portfolio');
const detail=match(/<script id="rm-v442-portfolio-today-drawer">[\s\S]*?<\/script>/,'flag detail');
for(const [id,block] of [['Tuesday',tuesday],['Portfolio',portfolio],['Flag detail',detail]]){
 const source=block.replace(/^<script[^>]*>/,'').replace(/<\/script>$/,'');
 new vm.Script(source,{filename:id+'.js'});
}
assert(tuesday.includes("displayRows.filter(r=>!noCall(listingClass(r,S))&&!done(r,S))"),'Completed or cleared Tuesday work must be absent from outstanding rows');
assert(tuesday.includes("complete=displayRows.filter"),'Tuesday completed counts must be retained for reporting');
assert(tuesday.includes("rowMatchKey(a)===mk"),'Tuesday completion must match stable transaction identity');
assert(board.includes("r.owner!=='Amanda'"),'Weekly work must count Amanda-owned relationships only');
assert(portfolio.includes("seenPortfolioNames"),'Portfolio rows must be unique');
assert(portfolio.includes("String(a.display_name||'').trim()==='__HIDDEN__'"),'Hidden profiles must be excluded');
assert(portfolio.includes("inactive|deleted|archived|removed"),'Inactive and removed relationships must be excluded');
assert(fs.readFileSync('ui/rm-weekly-calls-2027.js','utf8').includes("String(p.display_name||'').trim()==='__HIDDEN__'"),'Weekly calls must exclude tombstone profiles');
assert(fs.readFileSync('ui/rm-weekly-calls-2027.js','utf8').includes("/^(inactive|deleted|archived|removed)$/i.test(p.relationship_status||'')"),'Weekly calls must exclude removed relationship status');
assert(detail.includes("Competitor risk flagged"),'Performance warnings must include specific reasons');
assert(html.includes("rm-v495-health-details"),'Secondary health tiles should be collapsed by default');
assert(html.includes("#rm350Workboard #rm490Referral{display:none!important}"),'Homepage must not duplicate the referral counter');
const fn=match(/function weeklyCallsDue\(\)\{[^\n]+\}/,'weeklyCallsDue');
const norm=match(/function norm\(v\)\{[^\n]+\}/,'normalize');
const missing=match(/function missingGrowthPlansDue\(data\)\{[^\n]+\}/,'missingGrowthPlansDue');
const ctx={window:{_rmV267BuyerAgentState:{rows:[
 {name:'Agent A',owner:'Amanda',due:true,waiting:false},
 {name:' Agent A ',owner:'Amanda',due:true,waiting:false},
 {name:'Agent B',owner:'Nyny',due:true,waiting:false},
 {name:'Agent C',owner:'Amanda',due:false,waiting:false},
 {name:'Agent D',owner:'Amanda',due:true,waiting:true},
 {name:'Agent E',owner:'Amanda',due:true,waiting:false}
]}},Set};
vm.createContext(ctx);vm.runInContext(norm+';'+fn+';'+missing,ctx);
assert.equal(ctx.weeklyCallsDue(),2,'Amanda weekly calls must count only distinct due Amanda agents');
assert.equal(ctx.missingGrowthPlansDue({rows:[{name:'Agent A',next_growth_opportunity:''},{name:'Agent A',next_growth_opportunity:''},{name:'Agent B',next_growth_opportunity:'Grow pipeline'}]}),1,'Missing growth plans must be unique per agent');
console.log('PASS RM Tuesday, Amanda ownership, unique growth plans, explicit flags, inactive guards, streamlined home');


const outcomeContext={window:{}};
const meetingTypes=match(/const MEETING_ACT_TYPES=\[[^\n]+\];/,'meeting types');
const existingTypes=match(/const EXISTING_MEETING_TYPES=\[[^\n]+\];/,'existing meeting types');
const held=match(/function rmConfirmedHeldOutcome\([^\n]+\}/,'held outcome predicate');
const existing=match(/function isExistingMeeting\([^\n]+\}/,'existing meeting predicate');
const partner=match(/function isPartnerMeetingActivity\([^\n]+\}/,'partner meeting predicate');
const signals=match(/function rmActivitySignals\(a\)\{[\s\S]*?\n\}/,'activity signals');
const talkExcludes=match(/const V403_TALKTO_EXCLUDED=new Set\([^\n]+\);/,'transaction exclusion');
const talk=match(/function rmCountsAsTalkTo\(a\)\{[\s\S]*?\n\}/,'relationship conversation predicate');
vm.runInNewContext([meetingTypes,existingTypes,held,existing,partner,signals,talkExcludes,talk].join('\n'),outcomeContext);
const record=(act_type,outcome,notes='')=>({act_type,outcome,notes});
assert.equal(outcomeContext.isPartnerMeetingActivity(record('New Realtor Meeting','Meeting Scheduled')),false);
assert.equal(outcomeContext.isPartnerMeetingActivity(record('New Realtor Meeting','Meeting Held')),true);
assert.equal(outcomeContext.isPartnerMeetingActivity(record('Partner Meeting','Positive')),true);
assert.equal(outcomeContext.isPartnerMeetingActivity(record('Break Breads','No answer')),false);
assert.equal(outcomeContext.rmCountsAsTalkTo(record('Agent Talk-to','Connected')),true,'Legacy confirmed talk-to must be recognized');
assert.equal(outcomeContext.rmCountsAsTalkTo(record('Agent Talk-to','Positive','📱 text')),false);
assert.equal(outcomeContext.rmCountsAsTalkTo(record('Agent Talk-to','Meeting Scheduled','☎ phone')),false);
assert.equal(outcomeContext.rmCountsAsTalkTo(record('Agent Talk-to','Talked with agent + sent follow-up text','☎ call')),true);
assert.equal(outcomeContext.rmCountsAsTalkTo(record('Listing Agent Update','Reached / talked')),false);
assert.equal(outcomeContext.rmActivitySignals(record('Listing Agent Update','Reached / talked')).liveCall,true);
assert.equal(outcomeContext.rmActivitySignals(record('Agent Talk-to','Left voicemail')).liveCall,false);
assert(html.includes("el.hidden=new Date().getDay()!==2&&complete"),'Tuesday work stays visible until verified complete');
assert(!html.includes("if(isTue&&tue>0)return{kind:'tuesday'"),'Unfinished Tuesday work must remain a priority on other days');
console.log('PASS confirmed outcome and outstanding Tuesday regressions');
