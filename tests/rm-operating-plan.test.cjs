const assert=require('node:assert/strict');
const {PLAN:p,portfolio,portfolioTarget,isRecent,eligible}=require('../ui/operating-plan-2027.js');
assert.equal(Object.values(p.sources).reduce((a,b)=>a+b,0),400);
assert.deepEqual(p.quarterlyFunding,[80,120,120,80]);
assert.deepEqual([p.relationshipLeads,p.starts,p.q1.relationshipLeads,p.q1.starts,p.q1.funded],[2200,1800,550,450,80]);
assert.deepEqual(p.conversion,{leadToApp:80,appToPre:55,appToPreStretch:60,preToContract:65,contractToFunded:75});
const base={relationship_type:'realtor',relationship_status:'active'};
const rows=[
 {...base,agent_name:'Alpha',closes_past_year:10,latest_lead_date:'2027-01-01'},
 {...base,agent_name:' alpha ',closes_past_year:10,latest_lead_date:'2027-01-01'},
 {...base,agent_name:'Beta',closes_past_year:4,latest_close_date:'2027-03-31'},
 {...base,agent_name:'Gamma',closes_past_year:2,latest_lead_date:'2026-12-31'},
 {...base,agent_name:'Delta',closes_past_year:1,latest_lead_date:'2027-04-01'},
 {...base,agent_name:'Epsilon'},
 {...base,agent_name:'Excluded',closes_past_year:12,display_name:'__HIDDEN__',latest_lead_date:'2027-03-31'},
 {...base,agent_name:'Builder',relationship_type:'builder_rep',closes_past_year:12},
 {...base,agent_name:'Strategic',relationship_type:'strategic_partner',closes_past_year:12},
 {...base,agent_name:'Archived',relationship_status:'archived',closes_past_year:12}
];
assert.deepEqual(portfolio(rows,'2027-03-31'),{active:2,A:2,Channel:1,B:1,AplusB:3,records:5,missingDates:2,missingCloses:1});
assert(!isRecent({latest_lead_date:'2027-02-30'},'2027-03-31'));
assert(!eligible({agent_name:'__test'}));
assert.equal(portfolio([{agent_name:'No Evidence'}],'2027-03-31').active,null);
assert.equal(portfolio([{agent_name:'No Evidence'}],'2027-03-31').A,null);
assert.equal(portfolioTarget('2026-12-31'),null);
assert.deepEqual(portfolioTarget('2027-01-01'),{Channel:2,A:21,B:24,label:'Q1 2027 checkpoint',date:'2027-03-31'});
assert.deepEqual(portfolioTarget('2027-04-01'),{Channel:5,A:25,B:35,label:'2027 year-end goal',date:'2027-12-31'});
console.log('2027 plan targets, active boundary, deduplication, missing evidence, exclusions and portfolio checkpoints passed.');
