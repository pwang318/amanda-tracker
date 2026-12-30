'use strict';
const {chromium}=require('playwright'),fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict');
const root=process.cwd(),mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};
const server=http.createServer((req,res)=>{let file=path.resolve(root,'.'+new URL(req.url,'http://local').pathname);if(!file.startsWith(root+path.sep)&&file!==root){res.writeHead(403);return res.end()}if(fs.existsSync(file)&&fs.statSync(file).isDirectory())file=path.join(file,'index.html');if(!fs.existsSync(file)){res.writeHead(404);return res.end()}res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res)});
const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),stamp=today+'T12:00:00Z';
const profiles=Array.from({length:12},(_,i)=>({agent_name:'Fixture Agent '+(i+1),powerbi_level:'C',tier:'C',closes_past_year:1,total_leads_past_year:12-i,powerbi_last_seen_at:stamp,latest_lead_date:today,relationship_status:'active',next_growth_opportunity:'Secure next referral',growth_opportunity_deadline:today,last_meaningful_contact_date:today}));
const assignments=profiles.map((p,i)=>({agent_name:p.agent_name,rm:i===11?'Nyny':'Amanda',lp:'Gavin',level:'C'}));
profiles.push({agent_name:'Thompson, Brandon',relationship_status:'active'});assignments.push({agent_name:'Thompson, Brandon',rm:'Nyny',lp:'Gavin'});
profiles.push({agent_name:'Fixture Strategic Partner',relationship_type:'strategic_partner',strategic_partner_category:'Stager',relationship_status:'active'});assignments.push({agent_name:'Fixture Strategic Partner',rm:'Amanda'});
const activity=[{id:'fixture-activity',agent_name:profiles[0].agent_name,act_type:'Cold Calls',act_date:today,outcome:'Talked',notes:'☎ Phone call',created_at:stamp}];
let selection=null,recoveries=[],handoffs=[],writes=0,unexpectedWrites=0;
function filter(rows,url){for(const [k,v] of url.searchParams){if(v.startsWith('ilike.')){const q=v.slice(6).toLowerCase();rows=rows.filter(r=>{const val=String(r[k]||'').toLowerCase();return q.startsWith('*')||q.endsWith('*')?val.includes(q.replace(/^\*|\*$/g,'')):val===q;});}if(v.startsWith('eq.')&&k!=='select')rows=rows.filter(r=>String(r[k])===v.slice(3));if(v.startsWith('gte.'))rows=rows.filter(r=>String(r[k]||'')>=v.slice(4));if(v.startsWith('lte.'))rows=rows.filter(r=>String(r[k]||'')<=v.slice(4));}return rows.slice(Number(url.searchParams.get('offset')||0),Number(url.searchParams.get('offset')||0)+Number(url.searchParams.get('limit')||1000))}
async function setup(page){
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url()),method=route.request().method();
  if(url.hostname==='127.0.0.1')return route.continue();
  if(url.pathname.endsWith('/functions/v1/director-device-access')){
   const headers={'access-control-allow-origin':'*','access-control-allow-methods':'POST,OPTIONS','access-control-allow-headers':'*','content-type':'application/json'};
   if(method==='OPTIONS')return route.fulfill({status:204,headers});
   const req=route.request().postDataJSON();let result={error:'Not authorized'};
   if(req.op==='pair'&&req.code==='a'.repeat(64)&&req.pin==='8462')result={ok:true,device:'b'.repeat(64),session:'c'.repeat(64)};
   if(req.op==='unlock'&&req.device==='b'.repeat(64)&&req.pin==='8462')result={ok:true,session:'c'.repeat(64)};
   if(req.op==='list'&&req.session==='c'.repeat(64))result={ok:true,items:[]};
   if(req.op==='lock'&&req.session==='c'.repeat(64))result={ok:true};
   return route.fulfill({status:result.ok?200:401,headers,body:JSON.stringify(result)});
  }
  if(!url.pathname.includes('/rest/v1/'))return route.abort();
  const table=url.pathname.split('/rest/v1/')[1];
  let rows=table==='agent_profiles'?profiles:table==='agent_assignments'?assignments:table==='amanda_activities'?activity:table==='rm_weekly_growth'?(selection?[selection]:[]):table==='rm_recovery_cases'?recoveries:table==='rm_lp_flags'?handoffs:table==='powerbi_import_log'?[{imported_at:stamp,source_app:'core-team-tracker;raw=12;Channel=0;A=0;B=0;C=12;blank=0;other=0;reportVerified=1',rows_processed:12,errors:'0'}]:[];
  if(method==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,PATCH,DELETE,OPTIONS','access-control-allow-headers':'*'}});
  if(table==='rpc/relationship_history'&&method==='POST'){
   const name=route.request().postDataJSON().search_name;
   const match=profiles.find(p=>p.agent_name===name);
   return route.fulfill({status:200,headers:{'access-control-allow-origin':'*','content-type':'application/json'},body:JSON.stringify({agent_name:match?.agent_name,events:match?[{id:'shared-fixture',role:'Director',author:'Director',date:today,type:'Portfolio review (no new contact)',summary:'Verified shared note for Brandon',recommendation:'Schedule a check-in'}]:[]})});
  }
  if(method==='POST'||method==='PATCH'){
   if(table==='rm_weekly_growth'){const b=route.request().postDataJSON();selection={...selection,...b,revision:(selection?.revision||0)+1,updated_at:stamp};rows=[selection];writes++}
   else if(table==='rm_recovery_cases'){const b=route.request().postDataJSON();recoveries=[{id:'fixture-case',opened_at:stamp,revision:1,...b}];rows=recoveries;writes++}
   else if(table==='amanda_activities'&&method==='POST'&&/^(Relationship Follow-up|Break Bread|Business Planning|Strategic Partner Meeting|New Realtor Meeting)$/.test(route.request().postDataJSON()?.act_type||'')){const b=route.request().postDataJSON();const saved={id:'fixture-rotation-'+activity.length,created_at:stamp,...b};activity.push(saved);rows=[saved];}
   else if(table==='rm_lp_flags'){const b=route.request().postDataJSON();handoffs=[{id:'fixture-handoff',created_at:stamp,resolved:false,due_date:today,...b}];rows=handoffs;writes++}
   else{unexpectedWrites++;rows=[];}
  }else if(method==='GET')rows=filter(rows,url);
  else rows=[];
  return route.fulfill({status:200,headers:{'access-control-allow-origin':'*','content-type':'application/json'},body:JSON.stringify(rows)});
 });
}
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:900},timezoneId:'America/New_York'});await setup(page);
  const errors=[];page.on('pageerror',e=>errors.push(e.stack));
  await page.goto(base,{waitUntil:'domcontentloaded',timeout:60000});
  await page.locator('#view-rm27today').waitFor({state:'attached',timeout:45000});
  await page.locator('#directorHubNav').click();
  await page.getByRole('heading',{name:'Director sign-in',exact:true}).waitFor({state:'visible'});
  assert.equal(await page.locator('#directorHub nav button').count(),0,'Private navigation must remain locked before sign-in');
  assert.equal(await page.locator('#directorHub .dhCount').count(),0,'No private counts before authorization');
  await page.getByRole('button',{name:'Back to RM Tracker',exact:true}).click();
  await page.locator('#directorHub').waitFor({state:'hidden'});
  console.log('PASS Director Hub entry opens locked workspace and returns to RM');
  await page.locator('#directorHubNav').click();
  await page.locator('#dhPairCode').fill('a'.repeat(64));
  await page.locator('#dhPin').fill('8462');
  await page.getByRole('button',{name:'Authorize device and unlock',exact:true}).click();
  await page.locator('#directorHub nav button').first().waitFor({state:'visible'});
  assert.equal(await page.locator('#directorHub nav button').count(),6);
  assert.equal(await page.evaluate(()=>localStorage.getItem('rm-director-authorized-device-v1')),'b'.repeat(64));
  assert.equal(await page.evaluate(()=>Object.values(localStorage).includes('c'.repeat(64))),false);
  await page.getByRole('button',{name:'Lock Director Hub',exact:true}).click();
  await page.locator('#dhPin').waitFor({state:'visible'});
  assert.equal(await page.locator('#dhPairCode').count(),0);
  await page.locator('#dhPin').fill('8462');
  await page.getByRole('button',{name:'Unlock',exact:true}).click();
  await page.locator('#directorHub nav button').first().waitFor({state:'visible'});
  await page.getByRole('button',{name:'Back to RM Tracker',exact:true}).click();
  await page.locator('#directorHub').waitFor({state:'hidden'});
  console.log('PASS one-time device pairing, PIN unlock, session lock and no persisted session token (mock API)');
  // The weekly focus loads when it is opened, not on every visit.
  await page.evaluate(()=>window.rmGrowthCommand.openWeekly());
  await page.waitForFunction(()=>window.rmGrowthCommand?.state?.loaded===true,{timeout:45000});
  await page.locator('#rmSuggestedTop10').waitFor({state:'visible',timeout:20000});
  await page.waitForFunction(()=>window.rmGrowthCommand?.weeklyResult()?.names?.length===5,{timeout:30000});
  assert.equal(selection.agent_names.length,5);assert(!selection.agent_names.includes(profiles[11].agent_name));assert.equal(writes,1);
  console.log('PASS automatic current-week weekly focus initialization without manual selection');
  // Header search must show results while typing and open the exact saved profile.
  await page.evaluate(()=>switchTab('contacts'));
  await page.waitForFunction(()=>window.rmContactLoadState==='ready');
  await page.locator('#rm352SearchInput').fill('brandon thompson');
  await page.locator('#rm352SearchResults button').filter({hasText:'Brandon Thompson'}).click();
  await page.locator('#historyResult .shared-rel-history').getByText('Verified shared note for Brandon').waitFor({state:'visible'});
  assert.equal(await page.locator('#historySearch').inputValue(),'Brandon Thompson');
  assert.match(await page.locator('#agentLatestNoteDate').innerText(),/Latest relationship note: .*Director \(portfolio review, no new contact\)/);
  assert(await page.locator('#historyResult').evaluate(host=>host.children[1].classList.contains('shared-rel-history')),'Shared notes appear ahead of legacy activity timeline');
  assert.equal(await page.locator('#view-history').isVisible(),true);
  await page.locator('#rm352SearchInput').fill('no such person');
  await page.locator('#rm352SearchInput').press('Enter');
  await page.locator('#historyResult').getByText(/No contact history found/).waitFor();
  await page.evaluate(()=>switchTab('contacts'));
  await page.waitForFunction(()=>window.rmContactLoadState==='ready');
  await page.locator('#contactsSearch').fill('Brandon Thompson');
  assert.equal(await page.locator('#contacts-list .contact-row').count(),1);
  const stable=await page.evaluate(async()=>{const first=document.querySelector('#contacts-list .contact-row');await Promise.all([loadContacts(),loadContacts(),loadContacts()]);return first===document.querySelector('#contacts-list .contact-row')});
  assert(stable,'Unchanged contact rows should not be removed/rebuilt by refresh');
  await page.locator('#contacts-list').getByRole('button',{name:'View history',exact:true}).click();
  await page.locator('#historyResult .shared-rel-history').getByText('Verified shared note for Brandon').waitFor({state:'visible'});
  console.log('PASS live header search, reverse name matching, contact history navigation, stable refresh, no-match handling and shared notes');
  const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'America/New_York'});await setup(mobile);const mobileErrors=[];mobile.on('pageerror',e=>mobileErrors.push(e.message));
  await mobile.goto(base,{waitUntil:'domcontentloaded',timeout:60000});
  await mobile.locator('#directorHubNav').evaluate(el=>el.click());
  await mobile.getByRole('heading',{name:'Director sign-in',exact:true}).waitFor({state:'visible'});
  assert(await mobile.locator('#directorHub').evaluate(el=>el.scrollWidth<=innerWidth+2),'Director sign-in fits mobile');
  await mobile.getByRole('button',{name:'Back to RM Tracker',exact:true}).click();
  await mobile.evaluate(()=>window.rmGrowthCommand.openWeekly());
  await mobile.waitForFunction(()=>window.rmGrowthCommand?.weeklyResult()?.names?.length===5,{timeout:45000});
  await mobile.locator('#rmSuggestedTop10').waitFor({state:'visible',timeout:20000});
  const mobileWidth=await mobile.locator('#rmSuggestedTop10').evaluate(el=>({width:el.getBoundingClientRect().width,viewport:innerWidth}));
  assert.equal(writes,1,'Second device must not overwrite weekly selection');assert(mobileWidth.width<=mobileWidth.viewport+2,'weekly focus panel overflows mobile viewport');
  console.log('PASS second browser context loads saved weekly focus and mobile panel fits');
  await page.evaluate(()=>window.switchTab('week'));
  await page.locator('#view-rm27today').waitFor({state:'visible'});
  assert.equal(await page.locator('#view-week,#rm350Workboard').count(),0);
  await page.evaluate(()=>window.rmOpenProspectList());
  await page.locator('#rm27ProspectList[open]').waitFor({state:'visible'});
  await page.evaluate(()=>window.rmOpenMeetingPlan());
  const plan=page.getByRole('dialog',{name:'Meeting opportunities'});
  await plan.getByText('Booked meetings',{exact:true}).waitFor({state:'visible'});
  await plan.getByRole('button',{name:'Log invitation or outcome'}).first().click();
  await page.locator('#view-log').waitFor({state:'visible'});
  assert(await page.inputValue('#agentInput'));
  assert.equal(await page.inputValue('#activityType'),'Break Breads');
  console.log('PASS retired Today route, prospect list and meeting invitation log');
  await page.evaluate(()=>window.switchTab('scorecard'));
  await page.locator('#rmActualScorecard').waitFor({state:'visible'});
  await page.locator('#rmScoreActivity').waitFor({state:'visible'});
  assert(await page.locator('#rmActualScorecard').evaluate(e=>e.nextElementSibling?.id==='rmScoreActivity'||e.compareDocumentPosition(document.getElementById('rmScoreActivity'))&Node.DOCUMENT_POSITION_FOLLOWING),'Score is first');
  for(const id of ['rmScoreActivity','rmScoreBreakdown','rmScoreExecution','rmScorePortfolio'])assert.equal(await page.locator('#'+id).evaluate(e=>e.open),false,'Secondary scorecard panels start closed');
  await page.locator('#rmScoreActivity>summary').click();assert(await page.locator('#rmOutcomeFunnel').isVisible(),'Activity report still accessible');
  await page.locator('#rmScoreActivity>summary').click();
  await mobile.evaluate(()=>window.switchTab('scorecard'));
  await mobile.locator('#rmActualScorecard').waitFor({state:'visible'});
  assert(await mobile.locator('#view-scorecard .v254-scorecard-shell').evaluate(e=>e.scrollWidth<=e.clientWidth+2),'Compact scorecard fits mobile');
  console.log('PASS compact score first, optional reports accessible, mobile scorecard');
  await page.evaluate(()=>window.switchTab('log'));
  await page.locator('#rmSimpleLog').waitFor({state:'visible'});
  assert.equal(await page.locator('#rmAeLearning,#rmRelFields,#rmAeStaticLog').count(),0,'No duplicate logging form or coaching panel');
  assert.equal(await page.locator('#rmFastLog').evaluate(e=>e.open),false,'Quick prospecting stays collapsed by default');
  assert.equal(await page.locator('#rmLogOptional').evaluate(e=>e.open),false);
  assert.equal(await page.locator('#rmLogShortcuts,#rmLogGuide').count(),0,'No duplicated activity selector or training prompts');
  assert.equal(await page.locator('#activityWordCount').isVisible(),false,'No persistent word counter');
  assert.equal(await page.locator('#view-learn #rmLearnConversationGuide').count(),1,'Guide remains available under Resources');
  await page.locator('#activityType').selectOption('New Realtor Meeting');
  await page.locator('#agentInput').fill('Fixture New Booking');
  await page.locator('#activityOutcome').selectOption('Meeting Scheduled');
  assert(await page.locator('#followupDate').isVisible(),'Booking date shown');
  assert.equal(await page.locator('#rmLogChecklist').isVisible(),false,'Booking must not require first meeting checklist');
  assert.equal(await page.locator('#activityNextStepOwner').inputValue(),'Amanda');
  await page.locator('#followupDate').fill(today);
  await page.locator('#activityNotes').fill('Booked our first meeting to talk through her current buyers and how our team can help. Next, Amanda will confirm the time with her that morning.');
  const bookedResponse=page.waitForResponse(res=>res.url().includes('/rest/v1/amanda_activities')&&res.request().method()==='POST',{timeout:15000});
  await page.locator('#logBtn').click();
  const bookedPayload=(await bookedResponse).request().postDataJSON();
  assert.equal(bookedPayload.outcome,'Meeting Scheduled');assert.equal(bookedPayload.follow_up_date,today);
  assert(!String(bookedPayload.notes||'').includes('INTAKE PENDING'),'Booked is not an intake');
  await page.waitForFunction(()=>document.getElementById('agentInput')?.value==='',null,{timeout:30000});
  await page.locator('#activityType').selectOption('New Realtor Meeting');
  await page.locator('#agentInput').fill('Fixture New Held');
  await page.locator('#activityOutcome').selectOption('Meeting Held');
  assert.equal(await page.locator('#rmLogChecklist').isVisible(),false,'Meeting checklist must not expand the everyday log');
  assert.equal(await page.locator('#rmLogOptional').isVisible(),false,'Optional meeting fields stay out of the main form');
  const saveRect=await page.locator('#logBtn').boundingBox();assert(saveRect&&saveRect.y+saveRect.height<=900,'Save is accessible without scrolling on desktop');
  await page.locator('#rmLogMore').click();await page.locator('#rmLogOptional').waitFor({state:'visible'});
  assert(await page.locator('#rmLogChecklist').isVisible(),'Checklist available only in the optional dialog');
  assert.equal(await page.locator('#rmLogChecklist').evaluate(e=>e.open),false);
  await page.locator('#activityLpAttendee').selectOption('Gavin');
  await page.locator('#rmLogDone').click();
  assert.equal(await page.locator('#rmLogOptional').isVisible(),false);
  assert.equal(await page.locator('#activityLpAttendee').inputValue(),'Gavin','Optional choice persists when dialog closes');
  assert.equal(await page.locator('#followupDate').isVisible(),false);
  await page.locator('#activityNotes').fill('Discussed buyer introductions and service expectations, and she wants help with two buyers who need preapprovals. Next, Gavin will call both buyers today.');
  await page.locator('#rmLogFollowToggle').check();await page.locator('#followupDate').fill(today);
  const heldResponse=page.waitForResponse(res=>res.url().includes('/rest/v1/amanda_activities')&&res.request().method()==='POST',{timeout:15000});
  await page.locator('#logBtn').click();
  const heldPayload=(await heldResponse).request().postDataJSON();
  assert.equal(heldPayload.outcome,'Meeting Held','A follow-up must never turn a held meeting into a follow-up-only activity');
  assert.equal(heldPayload.follow_up_date,today);assert.deepEqual(await page.evaluate(notes=>extractRmMeta(notes).lpAttendees,heldPayload.notes),['Gavin'],'LP attendee metadata stays on held meeting');
  await mobile.evaluate(()=>window.switchTab('log'));
  await mobile.locator('#rmSimpleLog').waitFor({state:'visible'});
  assert(await mobile.locator('#rmSimpleLog').evaluate(e=>e.scrollWidth<=e.clientWidth+2),'Compact form fits mobile');
  await mobile.locator('#rmLogMore').click();
  assert(await mobile.locator('#rmLogOptional').isVisible(),'More options opens on mobile');
  assert(await mobile.locator('#rmLogOptional').evaluate(e=>e.getBoundingClientRect().width<=innerWidth),'Options dialog fits mobile');
  await mobile.locator('#rmLogDone').click();
  assert.equal(await mobile.locator('#rmLogOptional').isVisible(),false);
  console.log('PASS compact native logging, straightforward booking, held meeting with optional follow-up, and mobile layout');
  for(const width of [320,390,430]){
   await mobile.setViewportSize({width,height:844});
   // 2027 redesign: six primary sections replace the grouped legacy nav; every legacy workspace stays reachable from its area.
   const nav=mobile.locator('#rm27Nav');
   await nav.waitFor({state:'visible'});
   const layout=await nav.evaluate(el=>({w:el.clientWidth,sw:el.scrollWidth,vw:innerWidth,items:[...el.querySelectorAll('[data-rm27tab]')].map(n=>({key:n.dataset.rm27tab,right:n.getBoundingClientRect().right,height:n.getBoundingClientRect().height}))}));
   assert.deepEqual(layout.items.map(n=>n.key),['today','portfolio','transactions','scorecard','activity'],'Exactly five primary sections');
   assert(layout.sw<=layout.w+2&&layout.items.every(n=>n.right<=layout.vw+2&&n.height>=44),'Primary tabs fit on '+width+'px phone: '+JSON.stringify(layout));
   for(const [area,route,selector] of [['today','log','#rmSimpleLog'],['scorecard','standard','#rmCorePortfolio']]){
    await nav.locator('[data-rm27tab="'+area+'"]').tap();
    const entry=mobile.locator('#view-rm27'+area+' [data-legacy="'+route+'"]').first();
    await mobile.locator('#view-rm27'+area+' [data-legacy="'+route+'"]').first().waitFor({state:'attached'});
    const holder=mobile.locator('#view-rm27'+area+' details:has([data-legacy="'+route+'"])');
    if(await holder.count()&&await holder.first().getAttribute('open')===null)await holder.first().locator(':scope > summary').tap();
    await entry.tap();
    const panel=mobile.locator(selector);
    if(route==='standard'){
     const goals=mobile.locator('#view-standard details.rm-compact-disclosure').filter({has:panel});
     if(await goals.getAttribute('open')===null)await goals.locator(':scope > summary').tap();
    }
    await panel.waitFor({state:'visible'});
    const fit=await panel.evaluate(e=>({sw:e.scrollWidth,cw:e.clientWidth,r:e.getBoundingClientRect().right,vw:innerWidth,doc:document.documentElement.scrollWidth,wide:[...e.querySelectorAll('*')].filter(x=>x.getBoundingClientRect().right>e.getBoundingClientRect().right+1||x.scrollWidth>x.clientWidth+2&&x.clientWidth>0).slice(0,4).map(x=>x.tagName+'#'+x.id+'.'+x.className+':'+Math.round(x.getBoundingClientRect().right)+':'+x.textContent.slice(0,40))}));
    assert(fit.sw<=fit.cw+2&&fit.r<=fit.vw+2,'Mobile '+route+' fits '+width+'px '+JSON.stringify(fit));
   }
   console.log('PASS '+width+'px RM navigation, Today, scorecard, activity and operating standard');
  }

  console.log('Browser uncaught errors (desktop/mobile): '+errors.length+'/'+mobileErrors.length+'; blocked unrelated fixture writes: '+unexpectedWrites);
  if(errors.length||mobileErrors.length)throw Error('Browser exceptions: '+[...new Set([...errors,...mobileErrors])].slice(0,8).join(' | '));
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e.stack);server.close();process.exitCode=1});
