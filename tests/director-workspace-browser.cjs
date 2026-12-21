'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const source=fs.readFileSync('ui/director-hub.js','utf8');
const daily=fs.readFileSync('ui/rm-daily-outcomes.js','utf8')+fs.readFileSync('ui/daily-execution-coaching.js','utf8'),html=fs.readFileSync('index.html','utf8');
const sharedOutcome=daily.slice(daily.indexOf('const dailyOutcomeRows='),daily.indexOf('window.rmDailyOutcomeRows=dailyOutcomeRows;')+'window.rmDailyOutcomeRows=dailyOutcomeRows;'.length);
const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const items=[
 {id:'1',kind:'account',title:'Call back today',agent_name:'First Agent',status:'Action Required',due_date:today,notes:'Discuss buyer introduction'},
 {id:'2',kind:'team',title:'Past due check',status:'Action Required',due_date:'2020-01-01',notes:'Confirm follow-up'},
 {id:'3',kind:'account',title:'Closed task',status:'Complete',due_date:today,notes:'Finished'},
 {id:'4',kind:'campaign',title:'Confirmed fixture outreach',status:'Complete',details:{sentDate:today,buyerRefs:['fixture']}}
];
const accounts=[
 {agent_name:'First Agent',rm:'Nyny',lp:'Jordan',level:'B',current_source:true,total_leads_past_year:9,closes_past_year:4,phone:'6145550101',email:'fixture@example.com'},
 {agent_name:'Second Agent',rm:'Nyny',lp:'Gavin',level:'A',current_source:true,latest_lead_date:'2020-01-01',total_leads_past_year:15,closes_past_year:8},
 {agent_name:'Other Agent',rm:'Amanda',lp:'Unassigned',level:'B',current_source:true,total_leads_past_year:30,closes_past_year:20}
];
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 try {
  for(const width of [1280,390]){
   const testAccounts=accounts.map(a=>({...a}));const testItems=items.map(x=>({...x}));const testHandoffs=[];
   const page=await browser.newPage({viewport:{width,height:850}});const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('https://fixture.test/**',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><div class="tabs"></div><script>const SB_URL="https://fixture-api.test",SB_KEY="fixture";window.rmFormatPartnerName=x=>x;window.rmV429ScoreData={weighted:72.5,tierPoints:35,ratioPoints:24.3,activePoints:13.2,monthlyLeadCount:85,projectedLeadCount:122,activePartnerCount:132,total:132,ratioTarget:1.15,counts:{Channel:2,A:17,B:24},target:{Channel:4,A:20,B:30},sourceStamp:"2026-12-07",monthLeads:[{referral_partner_name:"Lead Fixture",date_added:"2026-12-07"}],activePartners:[{agent_name:"Active Fixture",powerbi_level:"A"}],active:[{agent_name:"Tier Fixture",powerbi_level:"B"}]};</script>'}));
   await page.route('https://fixture-api.test/**',async route=>{
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'POST,OPTIONS','content-type':'application/json'};
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
    const req=route.request().postDataJSON();let data={ok:true};
    if(req.op==='pair')data={ok:true,device:'d'.repeat(64),session:'s'.repeat(64)};
    if(req.op==='list')data={ok:true,items:testItems,shared:{accounts:testAccounts,amanda_overdue:[],handoffs:testHandoffs.filter(x=>!x.resolved),director_handoffs:testHandoffs,amanda_ownership_review:[],portfolio:{raw_graded:3,excluded_graded:0}}};
    if(req.op==='save'){const id=req.id||'fixture-'+(testItems.length+1);const i=testItems.findIndex(x=>x.id===id);const v={...req.values,id};if(i<0)testItems.push(v);else testItems[i]=v;if(v.details?.shareCategory&&!testHandoffs.some(x=>x.id===id))testHandoffs.push({id,agent_name:v.agent_name,lp:v.lp_name,note:v.details.shareCategory,due_date:v.due_date,resolved:false});data={ok:true,id}}
    if(req.op==='assign'){const a=testAccounts.find(a=>a.agent_name===req.agent_name);assert(a);a.rm=req.rm;a.lp=req.lp;data={ok:true}}
    if(req.op==='profile'){const a=testAccounts.find(a=>a.agent_name===req.agent_name);assert(a);Object.assign(a,req.values);data={ok:true}}
    return route.fulfill({status:200,headers,body:JSON.stringify(data)});
   });
   await page.goto('https://fixture.test/');await page.addScriptTag({content:`window.rm411Amanda=rows=>rows.filter(a=>a.owner==='Amanda');window.sbFetch=async path=>path.startsWith('amanda_activities?')?[{id:1,owner:'Amanda',agent_name:'Fixture Prospect',act_type:'Cold Calls',outcome:'No answer'},{id:2,owner:'Amanda',agent_name:'Fixture Partner',act_type:'Business Planning',outcome:'Positive'},{id:3,owner:'Nyny',agent_name:'Director only',act_type:'Agent Talk-to',outcome:'Positive'}]:[{id:1,block_type:'Daily Closeout',title:'Execution closeout',notes:'{"prospecting_minutes":45,"reason":"Meeting","note":"Resume tomorrow"}'}];`});await page.addScriptTag({content:sharedOutcome});await page.addScriptTag({path:require("node:path").join(__dirname,"../ui/operating-plan-2027.js")});await page.addScriptTag({content:source});
   await page.locator('#directorHubNav').click();await page.locator('#dhPairCode').fill('a'.repeat(64));await page.locator('#dhPin').fill('1234');
   await page.getByRole('button',{name:'Authorize device and unlock'}).click();
   await page.getByRole('heading',{name:'Today',exact:true}).waitFor();
   const hub=page.locator('#directorHub');
   await hub.getByRole('button',{name:'Amanda · Daily results',exact:true}).click();
   const daily=hub.locator('#dhWorkEditor');
   await daily.getByText('2 saved Amanda activities', {exact:false}).waitFor();
   assert.match(await daily.textContent(),/45 minutes/);
   assert.match(await daily.textContent(),/Live relationship conversations/);
   assert.match(await daily.textContent(),/New Realtor meetings held/);
   assert.match(await daily.textContent(),/Break breads held/);
   await daily.getByRole('button',{name:/Cold-call attempts/}).click();
   assert.equal(await daily.getByText('Fixture Prospect',{exact:true}).count(),1);
   assert.equal(await daily.getByText('Director only',{exact:true}).count(),0);
   await daily.getByRole('button',{name:'Weekly business outcomes ↗'}).click();
   await hub.getByRole('heading',{name:'Amanda · Weekly business outcomes'}).waitFor();
   await hub.getByRole('button',{name:/Returning referral partners/}).waitFor();
   await hub.getByRole('button',{name:/Returning referral partners/}).click();
   await hub.getByRole('button',{name:'Close',exact:true}).click();

   assert.equal(await hub.locator('#dhScorecard').getByText('72.5 / 100',{exact:true}).count(),1);
   assert.equal(await hub.locator('#dhScorecard').getByText('85 / 100',{exact:true}).count(),1);
   assert.equal(await hub.locator('#dhScorecard').getByText('122 / 152',{exact:true}).count(),1);
   await hub.locator('#dhScorecard summary').click();
   assert.match(await hub.locator('#dhScorecard').innerText(),/400 fundings \(420 stretch\)/);
   assert.equal(await hub.getByRole('link',{name:'Open 2027 operating plan and huddle ↗'}).getAttribute('href'),'https://pwang318.github.io/DirectorRM/#growth');
   await hub.locator('#dhScorecard summary').click();

   assert.equal(await hub.locator('[data-priority="Overdue"]').textContent(),'1 overdue');
   assert.equal(await hub.locator('[data-priority="Due today"]').textContent(),'1 due today');
   assert.equal(await hub.getByText('Past due check',{exact:true}).count(),1);
   assert.equal(await hub.getByText('Call back today',{exact:true}).count(),1);
   assert.equal(await hub.getByText('Your workspaces',{exact:true}).count(),0);
   assert.equal(await hub.getByText('Confirmed fixture outreach',{exact:true}).count(),0);
   assert.equal(await hub.locator('.dhMenu').count(),1);
   assert.equal(await hub.locator('#dhScorecard').count(),1);
   assert.equal(await hub.locator('#dhPriorities').getByText('Closed task').count(),0);
   assert.equal(await hub.getByText('Other Agent',{exact:true}).count(),0);
   const next=hub.locator('#dhNextOutreach');
   assert.equal(await next.getByRole('button',{name:'Prepare & log'}).count(),1);
   await next.getByRole('button',{name:'Prepare & log'}).click();
   assert.equal(await hub.getByLabel('Agent / partner').inputValue(),'Second Agent');
   assert.equal(await hub.getByRole('heading',{name:'Conversation prep'}).count(),1);
   assert.match(await hub.locator('.dhPrep').textContent(),/15 leads · 8 closings/);
   assert.match(await hub.locator('.dhPrep').textContent(),/Conversation starter/);
   await hub.getByRole('button',{name:'Cancel',exact:true}).click();

   await hub.locator('.dhScoreMetric').filter({hasText:'Referred leads MTD'}).click();
   assert.equal(await hub.locator('#dhScoreDetail').getByText('Lead Fixture',{exact:true}).count(),1);
   assert.equal(await hub.isVisible(),true);
   await hub.getByRole('button',{name:'Close details'}).click();
   await hub.locator('.dhScoreMetric').filter({hasText:'Active Power BI agents'}).click();
   assert.equal(await hub.locator('#dhScoreDetail').getByText('Active Fixture',{exact:true}).count(),1);
   await hub.getByRole('button',{name:'Close details'}).click();
   await hub.getByRole('button',{name:'72.5 / 100',exact:true}).click();
   assert.equal(await hub.locator('#dhScoreDetail').getByText('Tier Fixture',{exact:true}).count(),1);
   await hub.getByRole('button',{name:'Close details'}).click();
   if(process.env.SCREENSHOT_DIR)await page.screenshot({path:process.env.SCREENSHOT_DIR+'/director-'+width+'.png',fullPage:false});
   await hub.getByText('Portfolio details & team exceptions',{exact:true}).click();
   await hub.locator('.dhCompactRow').filter({hasText:'B-to-A growth'}).click();
   assert.equal(await hub.getByLabel('Show').inputValue(),'My B-level growth');
   assert.equal(await hub.getByText('First Agent',{exact:true}).count(),1);
   assert.equal(await hub.getByText('Other Agent',{exact:true}).count(),0);
   assert.equal(await hub.getByRole('link',{name:'Call'}).getAttribute('href'),'tel:6145550101');
   await hub.getByRole('button',{name:'Plan follow-up'}).click();
   assert.equal(await hub.getByLabel('Title',{exact:true}).inputValue(),'B-to-A growth plan · First Agent');
   assert.equal(await hub.getByLabel('Show').inputValue(),'My B-level growth');
   assert.equal(await hub.locator('.dhRow > #dhWorkEditor').count(),1);
   assert.equal(await hub.getByLabel('Realtor / partner').inputValue(),'First Agent');
   await hub.getByRole('button',{name:'Cancel'}).click();
   await hub.getByRole('button',{name:'Home',exact:true}).click();
   await hub.getByText('Portfolio details & team exceptions',{exact:true}).click();
   await hub.locator('.dhCompactRow').filter({hasText:'A-level reconnect review'}).click();
   assert.equal(await hub.getByLabel('Show').inputValue(),'A-level reconnect review');
   assert.equal(await hub.getByText('Second Agent',{exact:true}).count(),1);
   await hub.getByRole('button',{name:'Buyer Opportunities',exact:true}).click();
   await hub.getByText('Confirmed outreach history · 1',{exact:true}).click();
   assert.equal(await hub.getByText('Confirmed fixture outreach',{exact:true}).count(),1);
   await hub.getByRole('button',{name:'Home',exact:true}).click();
   await hub.getByText('Portfolio details & team exceptions',{exact:true}).click();
   await hub.getByRole('button',{name:/Missing assignments/}).click();
   assert.equal(await hub.getByLabel('Show').inputValue(),'Missing assignment');
   assert.equal(await hub.getByText('Other Agent',{exact:true}).count(),1);
   assert.equal(await hub.getByText('First Agent',{exact:true}).count(),0);
   await hub.getByLabel('Find agent').fill('Other');
   const accountRow=hub.locator('.dhRow').filter({hasText:'Other Agent'});
   await accountRow.getByRole('button',{name:'Edit assignment',exact:true}).click();
   assert.equal(await accountRow.locator('#dhAccountEditor').count(),1);
   assert.equal(await accountRow.getByRole('button',{name:'Edit assignment',exact:true}).getAttribute('aria-expanded'),'true');
   await accountRow.getByRole('button',{name:'Edit contact',exact:true}).click();
   assert.equal(await accountRow.locator('#dhAccountEditor').count(),1);
   assert.equal(await accountRow.getByRole('button',{name:'Edit assignment',exact:true}).getAttribute('aria-expanded'),'false');
   await accountRow.getByLabel('Email',{exact:true}).fill('other@example.com');
   await accountRow.getByRole('button',{name:'Save contact changes'}).click();
   await hub.getByText('Shared contact details saved and refreshed.',{exact:true}).waitFor();
   assert.equal(await hub.getByLabel('Find agent').inputValue(),'Other');
   await accountRow.getByRole('button',{name:'Edit assignment',exact:true}).click();
   await accountRow.getByLabel('Loan partner').selectOption('Jordan');
   await accountRow.getByRole('button',{name:'Save assignment',exact:true}).click();
   await hub.getByText('Shared assignment saved and refreshed.',{exact:true}).waitFor();
   assert.equal(await hub.getByLabel('Show').inputValue(),'Missing assignment');
   assert.equal(await hub.getByLabel('Find agent').inputValue(),'Other');
   assert.equal(await hub.getByText('No partners match this view.',{exact:true}).count(),1);
   assert.equal(await hub.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true,'No horizontal overflow');
   // Director's core daily workflow: import a positive interaction with no fictional action,
   // persist it in the authorized record store and reopen the matching profile.
   await hub.getByRole('button',{name:'Home',exact:true}).click();
   await hub.getByRole('button',{name:'Quick Notes',exact:true}).click();
   const original='Talked to First Agent on '+today+'. Happy with the team. Appreciated our pre-approved buyer emails. Currently co-marketing with a vendor.';
   await hub.getByLabel('Raw notes').fill(original);
   await hub.getByRole('button',{name:'Review notes',exact:true}).click();
   assert.equal(await hub.getByLabel('Agent / partner').inputValue(),'First Agent');
   assert.equal(await hub.getByLabel('Feedback sentiment').inputValue(),'Positive');
   await hub.getByRole('button',{name:'Save all reviewed interactions'}).click();
   await hub.getByText('1 interaction saved and refreshed.',{exact:true}).waitFor();
   assert.equal(testItems.filter(x=>x.details?.recordType==='interaction').length,1);
   assert.equal(testItems.at(-1).status,'Complete');assert.equal(testItems.at(-1).notes,original);assert.equal(testItems.at(-1).due_date,null);
   await hub.getByRole('button',{name:'My Partners',exact:true}).click();
   const first=hub.locator('.dhRow').filter({hasText:'First Agent'}).first();
   await first.getByRole('button',{name:'View profile'}).click();
   assert.equal(await first.getByText('Interaction history · 1',{exact:true}).count(),1);
   assert.equal(await first.getByText(original,{exact:true}).count(),1);
   await hub.getByRole('button',{name:'Home',exact:true}).click();
   await hub.getByRole('button',{name:'Quick Notes',exact:true}).click();
   const concern='Called First Agent on '+today+'. Unhappy with communication. I will coordinate service follow-up.';
   await hub.getByLabel('Raw notes').fill(concern);
   await hub.getByRole('button',{name:'Review notes',exact:true}).click();
   assert.equal(await hub.getByLabel('Feedback sentiment').inputValue(),'Concern');
   await hub.getByLabel('Responsible person').selectOption('Jordan');
   await hub.getByLabel('Follow-up date').fill(today);
   await hub.getByLabel('LP handoff (optional; shares only selected operational category)').selectOption('Service concern — coordinate securely');
   await hub.getByRole('button',{name:'Save all reviewed interactions'}).click();
   await hub.getByText('1 interaction saved and refreshed.',{exact:true}).waitFor();
   assert.equal(testHandoffs.length,1);
   assert.equal(testHandoffs[0].note,'Service concern — coordinate securely');
   assert.equal(testItems.filter(x=>x.details?.recordType==='interaction').length,2);
   await hub.getByRole('button',{name:'Quick Notes',exact:true}).click();
   await hub.getByLabel('Raw notes').fill(original);
   await hub.getByRole('button',{name:'Review notes',exact:true}).click();
   await hub.getByRole('button',{name:'Save all reviewed interactions'}).click();
   await hub.getByText('This interaction already exists or appears twice in the batch.',{exact:true}).waitFor();
   assert.equal(testItems.filter(x=>x.details?.recordType==='interaction').length,2);
   await hub.getByRole('button',{name:'Close',exact:true}).click();
   await hub.getByRole('button',{name:'Weekly recap',exact:true}).click();
   await hub.getByText('Recorded interactions: 2',{exact:true}).waitFor();
   await hub.getByRole('button',{name:'Close',exact:true}).click();
   assert.equal(await hub.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true,'No horizontal overflow');
   await hub.getByRole('button',{name:'Lock Director Hub'}).click();
   await hub.getByRole('heading',{name:'Director sign-in'}).waitFor();
   assert.equal(await hub.getByText('Other Agent',{exact:true}).count(),0);
   assert.deepEqual(errors,[]);
   await page.close();console.log('PASS Director workspace '+width+'px');
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
