'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync('ui/director-hub.js','utf8'),daily=fs.readFileSync('ui/rm-daily-outcomes.js','utf8')+fs.readFileSync('ui/daily-execution-coaching.js','utf8'),html=fs.readFileSync('index.html','utf8');
new vm.Script(src);new vm.Script(daily);
assert(src.includes('/functions/v1/director-device-access'));
assert(src.includes("request(pairing?'pair':'unlock'"));
assert(src.includes("localStorage.setItem(deviceKey,r.device)"));
assert(!src.includes('localStorage.setItem(deviceKey,r.session)'));
assert(!src.includes('signInWithPassword'));
assert(!src.includes('0319'));
assert(html.includes('./ui/director-hub.js?v=20261218-session'));
assert(src.includes("request('assign',{session:sessionToken"));
assert(src.includes("shared=r.shared||null"));
assert(src.includes("items=[];shared=null"));
assert(src.includes("go('account','Missing contact details')"));
assert(src.includes("go('account','Missing assignment')"));
assert(src.includes("request('profile',{session:sessionToken"));
assert(src.includes("revision:a.profile_revision||''"));
assert(src.includes('current.filter(missingOwner)'));
assert(src.includes('Past LP activity — review, not an assignment'));
assert(src.includes('const missingContact='));
assert(src.includes('function profileEditor'));
assert(src.includes('if(!Object.keys(values).length)'));
assert(!src.includes('localStorage.setItem(deviceKey,r.shared)'));
assert(src.includes('function sharedAccounts'));
assert(src.includes('function sharedTeam'));
assert(src.includes("exportRows('amanda-overdue.csv'"));
assert(src.includes("exportRows('lp-handoffs.csv'"));
assert(!src.includes('localStorage.setItem(deviceKey,r.shared)'));
assert(daily.includes('function dailyRotationPlan'));
assert(daily.includes('urgent.concat(routine.slice'));
console.log('PASS device PIN auth syntax, server-only verification, no PIN or session in persistent storage, daily pace');
// Exercise actual ranking and eligibility helpers without requiring a browser binary.
const context={document:{createElement:()=>({}),head:{append(){}},readyState:'loading',addEventListener(){}},window:{rmFormatPartnerName:n=>n,addEventListener(){}},Intl,Date};
vm.createContext(context);
vm.runInContext(src.replace(/\}\)\(\);\s*$/, 'globalThis.testHelpers={daysSinceLead,reconnectCandidates,currentGrowth,byDue,scoreSnapshot};})();'),context);
const {daysSinceLead,reconnectCandidates,currentGrowth,byDue,scoreSnapshot}=context.testHelpers;
const pool=[
 {agent_name:'A old',rm:'Nyny',current_source:true,level:'A',latest_lead_date:'2026-08-01'},
 {agent_name:'A recent',rm:'Nyny',current_source:true,level:'A',latest_lead_date:'2026-11-20'},
 {agent_name:'A missing',rm:'Nyny',current_source:true,level:'A'},
 {agent_name:'A other owner',rm:'Amanda',current_source:true,level:'A',latest_lead_date:'2025-01-01'},
 {agent_name:'B high',rm:'Nyny',current_source:true,level:'B',total_leads_past_year:20,closes_past_year:3},
 {agent_name:'B low',rm:'Nyny',current_source:true,level:'B',total_leads_past_year:5,closes_past_year:4},
 {agent_name:'B stale source',rm:'Nyny',current_source:false,level:'B',total_leads_past_year:100},
 {agent_name:'B other owner',rm:'Amanda',current_source:true,level:'B',total_leads_past_year:100}
];
assert.equal(daysSinceLead(pool[0],'2026-12-07'),128);
assert.equal(daysSinceLead(pool[2],'2026-12-07'),null);
assert.deepEqual(Array.from(reconnectCandidates(pool,'2026-12-07'),a=>a.agent_name),['A old']);
assert.deepEqual(Array.from(currentGrowth(pool),a=>a.agent_name),['B high','B low']);
assert.deepEqual([{title:'Unscheduled'},{title:'Today',due_date:'2026-12-07'},{title:'Late',due_date:'2026-12-06'}].sort(byDue).map(x=>x.title),['Late','Today','Unscheduled']);
console.log('PASS Director priority ranking, known referral gaps, Director-only ownership, current source and due dates');

assert.equal(scoreSnapshot(null),null);
assert.equal(scoreSnapshot({weighted:0}),null);
const model={weighted:72.5,tierPoints:35,ratioPoints:24.3,activePoints:13.2,monthlyLeadCount:85,projectedLeadCount:122,activePartnerCount:132,total:132,ratioTarget:1.15,counts:{Channel:2,A:17,B:24},target:{Channel:4,A:20,B:30},sourceStamp:'2026-12-07'};
const score=scoreSnapshot(model);
assert.equal(score.gap,7.5);
assert.equal(score.leadGap,15);
assert.equal(score.ratioGoal,152);
assert.equal(score.ratioGap,30);
assert.equal(score.activeGap,68);
assert.equal(scoreSnapshot({...model,monthlyLeadCount:null}),null);
assert.equal(scoreSnapshot({...model,weighted:81}).gap,0);
console.log('PASS Director scorecard uses existing source points, 80% goal, 100 monthly minimum and separate full ratio target; pending source remains pending');

assert(!src.includes("sectionHead(pipeline,'Your workspaces'"));
assert(!src.includes("Your team & feedback items"));
assert.equal((src.match(/scorePanel.id='dhScorecard'/g)||[]).length,1);
assert(src.includes("if(kind==='buyer')buyerHistory(s)"));
console.log('PASS no duplicate workspace cards, team actions or outreach history on home');

assert(src.includes("assignmentEditor(a,r,assign)"));
assert(src.includes("profileEditor(a,r,contact)"));
assert(src.includes("planAccount(a,r,plan)"));
assert(src.includes("host.append(node)"));
assert(src.includes("function appendScoreDetail"));
assert(src.includes("()=>scoreDrilldown('leads')"));
console.log('PASS inline account editor routing and in-Hub scorecard drilldown');

// Test real note parser, profile prioritization, form validation and no-action meeting semantics.
const mockNode=(tag='div')=>({tagName:tag.toUpperCase(),children:[],value:'',textContent:'',append(...children){this.children.push(...children)},prepend(...children){this.children.unshift(...children)},setAttribute(){},querySelector(){return null}});
const noteContext={document:{createElement:mockNode,head:{append(){}},readyState:'loading',addEventListener(){}},window:{rmFormatPartnerName:n=>n,addEventListener(){}},Intl,Date};
vm.createContext(noteContext);
vm.runInContext(src.replace(/\}\)\(\);\s*$/, 'globalThis.noteHelpers={parseNote,splitNoteEntries,dateValid,interactionKey,relationshipPriority,proactiveAccounts,interactionForm,suggestedReviewDate,nextRelationshipReview,lastInteraction,readyRelationshipOutreach,directorPrepModel,amandaDailySummary,setData:(accounts,records)=>{shared={accounts};items=records}};})();'),noteContext);
const n=noteContext.noteHelpers;
const fixture=[{agent_name:'Fixture, Taylor',rm:'Nyny',lp:'Jordan',current_source:true,level:'A',latest_lead_date:'2026-11-22'},{agent_name:'Agent Two',rm:'Nyny',lp:'Said',level:'B',current_source:true},{agent_name:'Agent Three',rm:'Amanda',lp:'Gavin',level:'A',current_source:true}];
n.setData(fixture,[]);
const sample='Talked to Taylor Fixture on 12/7. Appreciates our buyer outreach. Happy with the team. No action needed. Currently doing co-marketing with a vendor.';
const parsed=n.parseNote(sample,fixture,'2026-12-07');
assert.equal(parsed.agent,'Fixture, Taylor');assert.equal(parsed.date,'2026-12-07');assert.equal(parsed.sentiment,'Positive');assert.equal(parsed.original,sample);assert.equal(parsed.action,'');assert.match(parsed.topics,/vendor/);
assert.equal(n.parseNote('Talked to Taylor Fixture and Agent Two on 12/7',fixture,'2026-12-07').matchCount,2);
assert.equal(n.parseNote('Unknown agent on 12/7',fixture,'2026-12-07').agent,'');
assert.equal(n.parseNote('Talked to Taylor Fixture on 2/30',fixture,'2026-12-07').date,'');
assert.equal(n.parseNote('Talked to Taylor Fixture. Good conversation.',fixture,'2026-12-07').date,'');
assert.match(n.parseNote('Called Taylor Fixture on 12/7. I will send the product info.',fixture,'2026-12-07').action,/send the product info/);
assert.equal(n.interactionKey('Fixture, Taylor','2026-12-07',' A  Note '),n.interactionKey('Fixture, Taylor','2026-12-07','a note'));
const host=mockNode();const form=n.interactionForm(host,parsed);
const value=form.get();assert.equal(value.status,'Complete');assert.equal(value.kind,'account');assert.equal(value.due_date,null);assert.equal(value.details.originalNotes,sample);assert.equal(value.details.shareCategory,null);
const need=n.parseNote('Talked to Taylor Fixture on 12/7. He was unhappy with communication.',fixture,'2026-12-07');
assert.equal(need.sentiment,'Concern');assert.throws(()=>n.interactionForm(mockNode(),need).get(),/corrective next action/);
n.setData(fixture,[{id:'i',kind:'account',status:'Complete',agent_name:'Fixture, Taylor',details:{recordType:'interaction',interactionDate:'2026-12-07',sentiment:'Positive'}}]);
assert.equal(n.relationshipPriority(fixture[0],'2026-12-07').priority,4);
assert(!Array.from(n.proactiveAccounts(fixture,'2026-12-07')).some(x=>x.rm==='Amanda'));
assert(src.includes('Save all reviewed interactions'));assert(src.includes('LP handoff not verified'));assert(src.includes('Original notes (private)'));assert(src.includes('Weekly Director Recap'));
console.log('PASS natural-language note review, exact/ambiguous names, dates, no fictional task, proactive ownership, and preserved originals');
const migration=fs.readFileSync('supabase/migrations/20261207202100_director_relationship_workspace.sql','utf8');
assert.match(migration,/create unique index if not exists director_hub_interaction_dedup/);
assert.match(migration,/where device_workspace is not null and details->>'recordType'='interaction'/);
assert.match(migration,/values\(item_id,current_assignment\.agent_name,current_assignment\.lp,'Nyny',share_category,\(payload->>'due_date'\)::date\)/);
assert.match(migration,/LP handoff remains open/);
assert.match(migration,/and i\.device_workspace=c\.workspace_id/);
assert.match(migration,/session locked/i);
console.log('PASS authorized handoff linkage, duplicate index, private source and closure safeguard');

assert.equal(n.splitNoteEntries('Taylor Fixture 12/7: Happy.\nMore details.\nAgent Two 12/7: Needs help.',fixture).length,2);
assert.match(n.splitNoteEntries('Taylor Fixture 12/7: Happy.\nMore details.',fixture)[0],/More details/);
const actionable=n.interactionForm(mockNode(),need);
function control(node,label){for(const c of node.children||[]){if(c.tagName==='LABEL'&&c.textContent===label)return c.children[0];const found=control(c,label);if(found)return found}return null}
control(actionable.form,'Actual next action (leave blank if none)').value='Coordinate service follow-up';
control(actionable.form,'Responsible person').value='Jordan';
control(actionable.form,'Follow-up date').value='2026-12-08';
control(actionable.form,'LP handoff (optional; shares only selected operational category)').value='Service concern — coordinate securely';
const issue=actionable.get();assert.equal(issue.kind,'feedback');assert.equal(issue.status,'Action Required');assert.equal(issue.details.shareCategory,'Service concern — coordinate securely');
control(actionable.form,'Responsible person').value='Said';assert.throws(()=>actionable.get(),/assigned LP/);
control(actionable.form,'Responsible person').value='Jordan';
control(actionable.form,'Follow-up status').value='Complete';assert.throws(()=>actionable.get(),/actual resolution/);
console.log('PASS multiline note segmentation and explicit LP-owner / issue-closure validation');

assert.equal(value.details.visibility,'team');assert.match(value.details.teamSummary,/Happy with the team/);
control(form.form,'Visibility').value='Director Private';assert.equal(form.get().details.visibility,'private');assert.equal(form.get().details.teamSummary,'');
control(form.form,'Visibility').value='Team Shared';control(form.form,'Team-shared summary').value='';assert.throws(()=>form.get(),/team-shared summary/);
const sharedMigration=fs.readFileSync('supabase/migrations/20261207223000_shared_relationship_history.sql','utf8');
assert.match(sharedMigration,/grant select on public.relationship_shared_notes to anon, authenticated/);
assert.match(sharedMigration,/d->>'visibility' is distinct from 'team'/);
assert.match(sharedMigration,/d->>'teamSummary'/);
assert(!sharedMigration.includes("values(new.id,canon,new.notes"));
const {visible}=require('../ui/shared-relationship-history.js');
const events=[{id:'a',date:'2026-12-04',role:'RM',summary:'Referral'},{id:'b',date:'2026-12-07',role:'Director',summary:'Positive feedback'},{id:'c',date:'2026-12-05',role:'LP',summary:'Referral'}];
assert.deepEqual(visible(events,'All','').map(x=>x.id),['b','c','a']);assert.deepEqual(visible(events,'LP','referral').map(x=>x.id),['c']);
console.log('PASS reviewed sharing, private exclusion, role/search/date filters');

// Dates are suggestions, recalculate after meaningful contact or a portfolio review, and never become commitments.
const cadence=n.suggestedReviewDate(fixture[0],'2026-12-07');
assert(cadence>='2026-12-28'&&cadence<='2027-01-04');
assert(![0,6].includes(new Date(cadence+'T00:00:00Z').getUTCDay()));
assert(n.suggestedReviewDate({...fixture[0],level:'C'},'2026-12-07')>cadence);
assert.equal(n.suggestedReviewDate(fixture[0],'2026-12-07','Concern'),'2026-12-07');
const review=n.interactionForm(mockNode(),{...parsed,type:'Portfolio review (no new contact)'});
const reviewValue=review.get();
assert.equal(reviewValue.details.nextReviewDate,cadence);
assert.equal(reviewValue.due_date,null);
assert.equal(reviewValue.status,'Complete');
assert.match(reviewValue.details.teamRecommendation,/Suggested relationship review: /);
control(review.form,'Suggested next relationship review (not a promised follow-up)').value='2026-12-18';
assert.equal(review.get().details.nextReviewDate,'2026-12-18');
n.setData(fixture,[{...review.get(),id:'review'}]);
assert.equal(n.lastInteraction(fixture[0]),'');
assert.equal(n.nextRelationshipReview(fixture[0]).date,'2026-12-18');
assert(n.nextRelationshipReview({...fixture[0],last_meaningful_contact_date:'2026-12-20'}).date>'2026-12-20');
console.log('PASS suggested auto cadence, editable date, no false commitment or interaction, recalculation after new contact');

assert(n.suggestedReviewDate({...fixture[0],closes_past_year:13,current_source:true},'2026-12-07')<cadence);
assert.equal(n.nextRelationshipReview(fixture[0]).action,parsed.recommendation);
assert(src.includes('Why reach out / intended outcome'));
console.log('PASS Channel overlay cadence and individual review reason on profile/worklist');

const {latestDatedNote,latestNoteLabel}=require('../ui/shared-relationship-history.js');
const datedNotes=[{date:'2026-12-03',role:'RM',type:'Agent Talk-to',summary:'Talked'},{date:'2026-12-07',role:'Director',type:'Portfolio review (no new contact)',summary:'Reviewed'}];
assert.equal(latestDatedNote(datedNotes).date,'2026-12-07');
assert.equal(latestNoteLabel(datedNotes),'Latest relationship note: 12/7/26 · Director (portfolio review, no new contact)');
assert.equal(latestDatedNote([]),null);
assert.equal(latestDatedNote([{date:'2026-12-08',summary:''},...datedNotes]).date,'2026-12-07');

const {humanDate,formatNoteDates}=require('../ui/shared-relationship-history.js');
assert.equal(humanDate('2027-01-04'),'1/4/27');
assert.equal(formatNoteDates('Power BI (Dec 7, rolling 12 months). Last lead: Nov 30, 2026. Call Dec 3.','2026-12-07'),'Power BI (12/7/26, rolling 12 months). Last lead: 11/30/26. Call 12/3.');
assert.equal(formatNoteDates('2027-01-04; Jan 4, 2027; June 2027'),'1/4/27; 1/4/27; June 2027');

// Conversation prep: only shared history, real review dates and advisory questions.
{
 const {callPrepModel}=require('../ui/shared-relationship-history.js');
 const director={id:'1',role:'Director',date:'2026-12-07',summary:'Positive check-in',intelligence:'Power BI: 2 leads, 1 closing.\nGrowth opportunity: Check on active buyer.',recommendation:'- Ask about the buyer.\nConversation focus: Was the payment scenario helpful?\nSuggested relationship review: 2026-12-14.'};
 const rm={id:'2',role:'RM',date:'2026-12-08',summary:'Buyer update',type:'Call'};
 const model=callPrepModel([director,rm]);
 assert.equal(model.review,director);
 assert.equal(model.recent,rm);
 assert.equal(model.sections.growth,'Check on active buyer.');
 assert.equal(model.sections.suggested,'2026-12-14');
 assert.equal(model.conversation,'Was the payment scenario helpful?');
 assert.equal(callPrepModel([]).review,null);
 assert.match(callPrepModel([]).conversation,/buyers we can help/);
}

// Next outreach is Director-owned, avoids duplicate open commitments and rotates by last engagement.
// Pin the clock to the historical fixture date; undated reviews use today().
noteContext.Date=class FixtureDate extends Date{constructor(...args){super(...(args.length?args:['2026-12-08T17:00:00Z']))}static now(){return Date.parse('2026-12-08T17:00:00Z')}};
n.setData(fixture,[{id:'existing',kind:'account',status:'Action Required',agent_name:'Fixture, Taylor',due_date:'2026-12-08'}]);
assert.deepEqual(Array.from(n.readyRelationshipOutreach(fixture,'2026-12-08'),a=>a.agent_name),['Agent Two']);
assert.equal(n.readyRelationshipOutreach([{...fixture[1],next_meeting_date:'2026-12-12'}],'2026-12-08').length,0);
assert.match(n.directorPrepModel(fixture[1]).question,/goals/);
assert(src.includes('Prepare & log'));
console.log('PASS next outreach excludes existing actions and future meetings, supports direct prep and logging');

// Reuse the production call classifier and shared daily-outcome implementation.
const signal=html.slice(html.indexOf('function rmActivitySignals(a)'),html.indexOf('window.rmActivitySignals=rmActivitySignals;')+'window.rmActivitySignals=rmActivitySignals;'.length);
const helpers=daily.slice(daily.indexOf('const dailyOutcomeRows='),daily.indexOf('window.rmDailyOutcomeRows=dailyOutcomeRows;')+'window.rmDailyOutcomeRows=dailyOutcomeRows;'.length);
vm.runInContext('const MEETING_ACT_TYPES=["New Realtor Meeting","Business Planning","Break Bread","Break Breads"];function rmConfirmedHeldOutcome(x){return /^(meeting held|positive|held|completed meeting)$/i.test(x)};'+signal+'\n'+helpers,noteContext);
const dailyResults=n.amandaDailySummary([{id:1,agent_name:'Prospect',act_type:'Cold Calls',outcome:'No answer'},{id:2,agent_name:'New Agent',act_type:'New Realtor Meeting',outcome:'Meeting scheduled'},{id:3,agent_name:'Partner',act_type:'Break Breads',outcome:'Positive'},{id:4,agent_name:'Live Agent',act_type:'Agent Talk-to',outcome:'Positive'},{id:4,agent_name:'Live Agent',act_type:'Agent Talk-to',outcome:'Positive'}],[]);
assert.equal(dailyResults.records.length,4);
const counts=Object.fromEntries(Array.from(dailyResults.groups,x=>[x[0],x[1].length]));
assert.equal(counts['Cold-call attempts'],1);assert.equal(counts['Live relationship conversations'],1);assert.equal(counts['Meetings held'],1);assert.equal(counts['Meetings booked'],1);assert.equal(dailyResults.minutes,null);
assert.equal(n.amandaDailySummary([],[{block_type:'Daily Closeout',title:'Execution closeout',notes:'{"prospecting_minutes":60}'}]).minutes,60);
console.log('PASS daily results use saved unique activities, distinguish held from booked, no inferred time');

const outcomeFixtures=[
 {agent_name:'Agent A',act_type:'Cold Calls',outcome:'Positive'},
 {agent_name:'Agent A',act_type:'Agent Talk-to',outcome:'Connected'},
 {agent_name:'Agent B',act_type:'Agent Talk-to',outcome:'Positive',notes:'📱 text'},
 {agent_name:'Agent C',act_type:'Cold Calls',outcome:'Left voicemail'},
 {agent_name:'Agent D',act_type:'CTC Call',outcome:'Positive'},
 {agent_name:'Agent E',act_type:'New Realtor Meeting',outcome:'Meeting Scheduled'},
 {agent_name:'Agent F',act_type:'New Realtor Meeting',outcome:'Meeting Held'},
 {agent_name:'Agent G',act_type:'Break Breads',outcome:'Positive'},
 {agent_name:'Agent G',act_type:'Break Bread',outcome:'Held'}
];
const get=noteContext.window.rmDailyOutcomeRows;
assert.equal(get(outcomeFixtures,'live').length,1);
assert.equal(get(outcomeFixtures,'new').length,1);
assert.equal(get(outcomeFixtures,'bread').length,1);
assert.equal(get(outcomeFixtures,'held').length,2);
assert(daily.includes('liveFor(d)<8'));
assert(daily.includes('execOutcomeMetrics'));
console.log('PASS daily goals exclude voicemail, texts, transaction calls, booked meetings, and duplicate agent contacts');

const mixSource=daily.slice(daily.indexOf('const mixKey='),daily.indexOf('function rotationRows('));
vm.runInContext(mixSource+'\nthis.mix=conversationMix;',noteContext);
const mix=noteContext.mix(outcomeFixtures,[{sourceName:'Agent A',selected:true}]);
assert.equal(mix.grow,1);assert.equal(mix.protect+mix.generate+mix.other,0);
const modelSource=src.slice(src.indexOf('const weeklyKey='),src.indexOf('function amandaWeeklyReview('));
vm.runInContext(modelSource+'\nthis.weeklyModel=weeklyBusinessModel;',noteContext);
const owned=[{agent_name:'Partner A',rm:'Amanda',current_source:true,level:'C',closes_past_year:1},{agent_name:'Partner B',rm:'Nyny'}];
const ref=(key,name,day)=>({lead_key:key,referral_partner_name:name,date_added:day});
const leadRows=[ref('prior','Partner A','2026-08-01'),ref('new','Partner A','2026-12-07'),ref('new','Partner A','2026-12-07'),ref('other','Partner B','2026-12-07')];
const model2=noteContext.weeklyModel(owned,[{agent_name:'Partner A',act_type:'New Realtor Meeting',outcome:'Held',act_date:'2026-12-02'}],leadRows,[{agent_name:'Partner A',from_tier:'C',to_tier:'B',migration_date:'2026-12-07'},{agent_name:'Partner B',from_tier:'C',to_tier:'B',migration_date:'2026-12-07'}],[],'2026-12-07','2026-12-08');
assert.equal(model2.refs.length,1);assert.equal(model2.returns.length,1);assert.equal(model2.conversions.length,1);assert.equal(model2.moves.length,1);assert.equal(model2.near.length,1);assert.equal(model2.days.length,2);
assert.equal(noteContext.weeklyModel(owned,[],null,null,null,'2026-12-07','2026-12-08').refs,null);
console.log('PASS flexible conversation mix and weekly outcomes: verified distinct referrals, gap, conversion sequence and Amanda-only tier changes');
