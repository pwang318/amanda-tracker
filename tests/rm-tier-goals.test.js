// Tier boundaries, Channel de-duplication, monthly goal schedule, movements, opportunities and the official scorecard.
const assert=require('assert'),fs=require('fs'),path=require('path');
const T=require('../ui/rm-tier-goals-2027.js');
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;};const eq=(a,b,m)=>{assert.deepStrictEqual(a,b,m);n++;};

// Tier boundaries from verified rolling 12-month funded closings
eq([0,1,2,3,4,9,10,25].map(T.tierOf),['C','C','B','B','A','A','Channel','Channel'],'tier boundaries C 0–1, B 2–3, A 4–9, Channel 10+');
eq(T.tierOf(null),'C','missing closings is C');

// Channel is not double counted
const rows=[{tier:'Channel'},{tier:'A'},{tier:'A'},{tier:'B'},{tier:'C'},{tier:'C'}];
const c=T.counts(rows);
eq([c.Channel,c.A,c.combinedA,c.B,c.C,c.total],[1,2,3,1,2,6],'Channel counted once; combined A = Channel + A');

// Monthly targets change with the month
eq(T.goalFor('2027-01-15').b,21,'January B goal');
eq(T.goalFor('2027-03-31').combinedA,21,'March combined A/Channel = 21 (CORE plan)');
eq(T.goalFor('2027-03-02').channel,2,'March Channel = 2');
eq(T.goalFor('2027-12-31').b,35,'December B goal');
eq(T.goalFor('2026-12-18'),null,'no 2027 goal before January');
eq(T.goalFor('2027-02-10',[{month:'2027-02-01',channel:3,a_ex_channel:18,b:23,source:'Leadership revision'}]).b,23,'database revision wins over default');
const sched=T.DEFAULT_GOALS.map(g=>[g.channel,g.a_ex_channel,g.b]);
eq(sched,[[1,17,21],[2,17,22],[2,19,24],[2,20,25],[3,20,26],[3,21,27],[3,22,28],[4,22,29],[4,23,30],[5,23,32],[5,24,33],[6,25,35]],'schedule matches the approved table');

// Promotions, demotions and net growth
const mig=[{from_tier:'C',to_tier:'B',migration_date:'2027-01-05'},{from_tier:'A',to_tier:'Channel',migration_date:'2027-01-09'},{from_tier:'Channel',to_tier:'A',migration_date:'2027-01-20'},{from_tier:'B',to_tier:null,migration_date:'2027-01-21'},{from_tier:null,to_tier:'C',migration_date:'2027-01-22'},{from_tier:'C',to_tier:'B',migration_date:'2026-12-30'}];
const mv=T.movements(mig,'2027-01-01','2027-01-31');
eq([mv.up.length,mv.down.length,mv.removed.length,mv.added.length],[2,1,1,1],'promotions, demotions, removals, additions counted separately');

// Projection and opportunities
const pipe=new Map([['a',{active_contracts:1,closing_this_month:1,preapproved:0}],['b',{active_contracts:0,preapproved:2}],['c',{expiring_60:1,expiring_month_end:1}]]);
const pr=[{agent_key:'a',display_name:'A',closes:3,tier:'B'},{agent_key:'b',display_name:'B',closes:1,tier:'C'},{agent_key:'c',display_name:'C',closes:4,tier:'A'}];
const pj=T.projection(pr,pipe);
eq(pj.rows.map(x=>x.tier),['A','C','B'],'projection adds contracts closing this month and removes ageing closings');
const op=T.opportunities(pr,pipe);
ok(op.find(o=>o.row.agent_key==='a'&&o.type==='promote_contract'),'active contract that completes a promotion is flagged');
ok(op.find(o=>o.row.agent_key==='b'&&o.type==='one_to_next'),'C with one closing is one from B');
ok(op.find(o=>o.row.agent_key==='b'&&o.types.includes('preapproved')),'preapproved buyers shown as future growth');
eq(new Set(op.map(o=>o.row.agent_key)).size,op.length,'one row per Realtor');
ok(op.find(o=>o.row.agent_key==='c'&&o.type==='at_risk'),'closing ageing out that drops a tier is at risk');
ok(!op.some(o=>o.type==='promote'&&o.row.closes<2),'never promotes on pipeline alone');
ok(T.opportunities([{agent_key:'z',display_name:'Z',closes:9,tier:'A'}],new Map()).find(o=>o.target==='Channel'&&o.needed===1),'A with nine closings is one from Channel');

// Official scorecard matches the approved formula in the existing tracker (index.html)
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const wSrc=html.match(/const DANIEL_TIER_WEIGHTS=\{[^}]+\};/)[0];
const fSrc=html.match(/function danielTierCountScore\(counts,target\)\{[\s\S]*?\n\}/)[0];
const legacy=new Function(wSrc+fSrc.replace('||danielTierMilestone(new Date())','')+';return danielTierCountScore;')();
const goal=T.goalFor('2027-03-01'),tiers={Channel:1,A:16,B:17};
const sc=T.scorecard({tiers,goal,leadsMTD:40,activeAgents:153,dayOfMonth:18,daysInMonth:31});
const lt=legacy({Channel:1,A:17,B:17},{Channel:2,A:21,B:24});
const tierPts=sc.rows.filter(r=>r.category==='Tier growth').reduce((a,r)=>a+r.raw,0);
ok(Math.abs(tierPts-lt.total)<1e-9,'tier points equal the approved scorecard ('+tierPts.toFixed(2)+' vs '+lt.total.toFixed(2)+')');
const projected=Math.round(40/18*31),ratioScore=Math.min(100,(projected/153/1.15)*100),countScore=Math.min(100,153/200*100);
const legacyWeighted=Math.round((lt.total+(ratioScore/100*30)+(countScore/100*20))*10)/10;
eq(sc.total,legacyWeighted,'weighted total equals the approved formula');
eq(sc.rows.map(r=>r.weight),[15,15,20,30,20],'weights unchanged: Channel 15, A 15, B 20, ratio 30, count 20');
eq(sc.passing,80,'passing goal 80%');
ok(sc.rows.every(r=>typeof r.how==='string'&&r.how.length>10),'every category explains its calculation');
eq(T.scorecard({tiers,goal,leadsMTD:null,activeAgents:153,dayOfMonth:18,daysInMonth:31}).total,null,'no total when a category is unavailable (never a fabricated score)');
{const rows=[{agent_key:'d',display_name:'D',closes:3,tier:'B',do_not_contact:true},{agent_key:'s',display_name:'S',closes:9,tier:'A',relationship_type:'strategic_partner'},{agent_key:'i',display_name:'I',closes:3,tier:'B',relationship_status:'inactive'},{agent_key:'h',display_name:'H',closes:1,tier:'C',hidden_in_tracker:true}];
const o=T.opportunities(rows,new Map());
eq(o.map(x=>x.row.agent_key),['i'],'do-not-contact and strategic partners are counted in tiers but never targeted; inactive Realtors still are');
eq(T.counts(rows).B,2,'tier counts include every Realtor in the Power BI upload');eq(T.counts(rows).C,1,'Realtors hidden in the tracker still count (scorecard follows Power BI)');}
console.log(n+' tier-goal tests passed');
