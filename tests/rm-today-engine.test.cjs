// Today engine: the ported 4-week campaign rule must match the original (V462) exactly, and the
// follow-up / ownership / system-row rules must behave as before.
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const E=require('../ui/rm-today-engine-2027.js');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
const m=html.match(/<script id="rm-v462-morning-export">([\s\S]*?)<\/script>/);
if(m){ // differential check while the original still exists (removed in Phase 4)
  const src=m[1],start=src.indexOf('const key='),end=src.indexOf('function row(');
  const ctx={window:{}};vm.createContext(ctx);vm.runInContext(src.slice(start,end)+';this.cw=completedWeeks;',ctx);
  let seed=7;const rnd=n=>{seed=(seed*1103515245+12345)%2147483648;return seed%n;};
  const add=(d,n)=>{const x=new Date(d+'T12:00:00');x.setDate(x.getDate()+n);return x.toISOString().slice(0,10);};
  const long='Talked through the market and next steps for their buyers this coming month together';
  for(let t=0;t<400;t++){const meet=add('2026-10-01',rnd(60)),acts=[];const k=rnd(7);
    for(let i=0;i<k;i++){const tag=rnd(4)===0?'[4-WEEK CONVERSION W'+(1+rnd(4))+'] ':'';acts.push({agent_name:rnd(5)?'Pat Sample':'Other Person',act_type:rnd(3)?'New Agent Follow-up':'Agent Talk-to',act_date:add(meet,rnd(40)-3),created_at:'2026-01-01T00:00:0'+i,notes:tag+(rnd(2)?long:'short note')});}
    assert.deepStrictEqual(Array.from(E.rules.completedWeeks(acts,'Pat Sample',meet)),Array.from(ctx.cw(acts,'Pat Sample',meet)),'case '+t);}
}
const R=E.rules;
assert.strictEqual(R.amandaAllowed('A',{tier:'C'},{}),true);
assert.strictEqual(R.amandaAllowed('A',{tier:'B'},{}),false);
assert.strictEqual(R.amandaAllowed('A',{tier:'B'},{a:'Amanda'}),true,'assignment to Amanda wins');
assert.strictEqual(R.amandaAllowed('A',{tier:'C',do_not_contact:true},{a:'Amanda'}),false);
assert.strictEqual(R.amandaAllowed('A',{relationship_type:'strategic_partner'},{}),false);
assert.strictEqual(R.systemActivity({act_type:'Tuesday Call Plan Snapshot'}),true);
assert.strictEqual(R.systemActivity({act_type:'Agent Talk-to',notes:'x'}),false);
const day='2026-12-18';
const out=R.compute(day,{profiles:[{agent_name:'Cee Agent',tier:'C',phone:'1',email:'e'},{agent_name:'Bee Agent',tier:'B',phone:'1',email:'e'},{agent_name:'New Agent',tier:'',phone:'1',email:'e'}],assignments:[],
  followups:[{agent_name:'Cee Agent',act_type:'Agent Talk-to',follow_up_date:'2026-12-18',notes:'call back'},{agent_name:'Bee Agent',act_type:'Agent Talk-to',follow_up_date:'2026-12-18',notes:'x'},
    {agent_name:'Cee Agent',act_type:'Tuesday Call Plan Snapshot',follow_up_date:'2026-12-10',notes:''},{agent_name:'Cee Agent',act_type:'Cold Calls',follow_up_date:'2026-12-18',notes:''}],
  meetings:[{agent_name:'New Agent',act_date:'2026-12-04'}],campaignActs:[],queue:[{id:1,agent_name:'Cee Agent',activity_type:'Reconnect Outreach',work_date:'2026-12-01',reason:'r'}],recentActs:[]});
assert.deepStrictEqual(out.dueToday.map(q=>q.agent_name+'|'+q.activity_type),['Cee Agent|Follow-up'],'B-tier and system rows excluded');
assert.deepStrictEqual(out.review.map(q=>q.agent_name+'|'+q.activity_type+'|'+q.work_date),['New Agent|4-Week Campaign|2026-12-11'],'week 1 of the campaign is due 7 days after the meeting');
assert.strictEqual(out.overdue.length,0,'saved outreach before 2026-12-07 is not resurfaced');
console.log('PASS Today engine: campaign rule identical to original on 400 generated cases, ownership, system rows and follow-ups');
// Dec 21 fix: a "4-Week Campaign" touch logged from Today's Work counts, and missed weeks before Dec 7 stay on the list.
{
  const fs2=require('fs'),vm2=require('vm'),p2=require('path');
  const c2={window:{}};vm2.createContext(c2);vm2.runInContext(fs2.readFileSync(p2.join(__dirname,'..','ui','rm-today-engine-2027.js'),'utf8'),c2);
  const R2=c2.window.RM27Today.rules;
  const key=encodeURIComponent(JSON.stringify(['pat sample','4-week campaign','2026-11-23','new realtor meeting 2026-11-16','complete week 1 required relationship touch.']));
  const acts=[{agent_name:'Pat Sample',act_type:'4-Week Campaign',act_date:'2026-11-23',notes:'[RM_SUPPLEMENT_KEY:'+key+'] Called, talked about first buyer.'}];
  assert.deepStrictEqual(Array.from(R2.completedWeeks(acts,'Pat Sample','2026-11-16')),[true,false,false,false],'4-Week Campaign touch completes Week 1');
  const out2=R2.compute('2026-12-21',{profiles:[{agent_name:'Pat Sample',tier:'C',phone:'1',email:'e'}],assignments:[{agent_name:'Pat Sample',rm:'Amanda'}],meetings:[{agent_name:'Pat Sample',act_date:'2026-11-16'}],campaignActs:acts,followups:[],queue:[],recentActs:[]});
  const c=out2.campaigns.find(x=>x.agent_name==='Pat Sample');
  assert.ok(c&&c.work_date==='2026-11-30'&&/Week 2/.test(c['Next Action']),'Week 2 (due Nov 30, before the Dec 7 outreach launch) is still listed');
  console.log('PASS Today engine: 4-Week Campaign touches count and missed weeks before Dec 7 stay listed');
}

// Dec 23 fix: an unanswered attempt never hides an unfinished week, a real conversation completes it, and new agents show before Week 1 is due.
{
  const run=(touches,meet='2026-11-16',d='2026-12-23')=>R.compute(d,{profiles:[{agent_name:'Pat Sample',phone:'1',email:'e'}],assignments:[{agent_name:'Pat Sample',rm:'Amanda'}],meetings:[{agent_name:'Pat Sample',act_date:meet}],campaignActs:[],touches,followups:[],queue:[],recentActs:[]});
  const T=(act_date,outcome,follow_up_date,act_type='Agent Talk-to')=>({agent_name:'Pat Sample',act_type,act_date,outcome,follow_up_date});
  let c=run([T('2026-12-22','No answer','2026-12-29')]).campaigns[0];
  assert.ok(/Week 1/.test(c['Next Action'])&&c.next_attempt==='2026-12-29','no answer keeps Week 1 open, back on the promised date');
  c=run([T('2026-12-01','Talked')]).campaigns[0];
  assert.ok(/Week 2/.test(c['Next Action'])&&!c.next_attempt,'one conversation completes one week');
  assert.ok(/Week 1/.test(run([T('2026-12-11','Positive',null,'Holiday Outreach')]).campaigns[0]['Next Action']),'mass email does not count');
  assert.ok(/Week 1/.test(run([T('2026-12-11','Connected',null,'CTC Call')]).campaigns[0]['Next Action']),'transaction call does not count');
  const fresh=run([],'2026-12-21');assert.strictEqual(fresh.campaigns.length,0);assert.strictEqual(fresh.campaignsComing[0].work_date,'2026-12-28','a new agent shows as coming up right after the meeting');
  const A=require('../ui/rm-assignments-2027.js'),camp=(acts,extra)=>A.consolidate([{g:'campaign',key:'a',agent:'A',owner:'Amanda',objective:'Week 2 relationship touch',due:'2026-12-22',need:'engine',...extra}],{today:'2026-12-29',owner:'Amanda',signal:()=>({owner:'Amanda'}),evidence:A.evidence(acts,[],()=>'a','2026-12-29')}).assignments[0].due;
  const vm=d=>[{id:1,agent_name:'A',act_date:d,act_type:'4-Week Campaign',outcome:'Voicemail',created_at:d+'T15:00:00'}];
  assert.strictEqual(camp(vm('2026-12-29')),'2026-12-30','an attempt clears a campaign week only for that day');assert.strictEqual(camp(vm('2026-12-28')),'2026-12-22','yesterday’s voicemail does not hide an unfinished week');
  console.log('PASS Today engine: campaign weeks stay visible until the relationship touch is complete');
}
