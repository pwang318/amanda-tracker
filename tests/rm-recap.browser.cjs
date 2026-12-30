const {chromium}=require('playwright'),assert=require('node:assert/strict'),http=require('http'),fs=require('fs'),path=require('path');const root=path.join(__dirname,'..');
const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x').pathname,f=path.join(root,u==='/'?'index.html':u);if(!fs.existsSync(f)||!fs.statSync(f).isFile()){r.writeHead(404);return r.end()}r.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':f.endsWith('.css')?'text/css':'text/html');r.end(fs.readFileSync(f))});
(async()=>{await new Promise(r=>srv.listen(0,'127.0.0.1',r));const o='http://127.0.0.1:'+srv.address().port,b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
try{const p=await b.newPage({viewport:{width:390,height:900},timezoneId:'America/New_York'});await p.clock.setFixedTime(new Date('2027-01-04T20:00:00Z'));let row=null,fail=true;const errs=[],sent=[];p.on('pageerror',e=>errs.push(e.message));
await p.route('**/*',async rt=>{const u=new URL(rt.request().url());if(u.origin===o)return rt.continue();const h={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'*'};if(rt.request().method()==='OPTIONS')return rt.fulfill({status:200,headers:h});if(!u.pathname.includes('/rest/v1/'))return rt.abort();
 const t=u.pathname.split('/rest/v1/')[1],json=(d,s=200)=>rt.fulfill({status:s,headers:h,contentType:'application/json',body:JSON.stringify(d)});
 if(t==='rm_daily_recaps')return json(row?[row]:[]);if(t==='rpc/rm2027_save_recap'){const q=rt.request().postDataJSON().p;sent.push(q);if(fail){fail=false;return json({message:'server busy'},400)}row={owner:'Amanda',work_date:q.work_date,did:q.did.trim(),needs:q.needs||null,revision:q.revision+1,updated_at:'2027-01-04T20:00:00Z'};return json(row)}
 if(t==='rm_retention_config')return json([{key:'holidays',value:['2026-12-25','2027-01-01']}]);
 if(t==='amanda_activities'&&/act_type=eq\.Cold/.test(u.search)&&/act_date=lt\./.test(u.search))return json([{id:1,act_date:'2027-01-05'},{id:2,act_date:'2027-01-05'},{id:3,act_date:'2027-01-04'}]);if(t==='rm_prospecting_time')return json([{day:'2027-01-05',rm:'Amanda',minutes:35},{day:'2027-01-06',rm:'Amanda',minutes:10}]);
 return json([])});
await p.addInitScript(()=>localStorage.setItem('team-gate-session-v1',JSON.stringify({session:'local-test',expires:'2030-01-01T00:00:00Z'})));
await p.goto(o,{waitUntil:'domcontentloaded'});const c=p.locator('#rm27Recap'),open=async l=>{await p.waitForFunction(()=>window.RM2027&&RM2027.state.loaded);await p.evaluate(l=>{RM2027.recapOutstanding=()=>l;dispatchEvent(new Event('rm-tuesday-count'));},l);};await open(['New-contract calls — 2 open']);await c.getByText('Required · not sent yet').waitFor({timeout:60000});assert.deepEqual(await p.evaluate(()=>RM27Recap.missing()),['2027-01-04'],'nothing before January 4, 2027 is required');assert.equal(await c.locator('[data-rr-day]').inputValue(),'2027-01-04','defaults to today');assert.equal(await c.locator('[data-rr-day] option').count(),1,'no days before the start date');
await c.getByRole('button',{name:'Submit recap to Daniel'}).click();await c.getByText('Explain why the work is still open').waitFor();assert.equal(sent.length,0);
await c.locator('[data-rr-did]').fill('Mailers <b>and</b> CRM cleanup');await c.getByRole('button',{name:'Submit recap to Daniel'}).click();await c.getByText('Enter the next steps').waitFor();assert.equal(sent.length,0);await c.locator('[data-rr-needs]').fill('None');await c.locator('[data-rr-needs]').blur();await p.evaluate(()=>{const n=document.getElementById('rm27Recap');n.innerHTML='';window.RM27Recap.attach()});
assert.equal(await c.locator('[data-rr-did]').inputValue(),'Mailers <b>and</b> CRM cleanup','a page refresh keeps unsaved text');
await c.getByRole('button',{name:'Submit recap to Daniel'}).click();await c.getByText('Not saved:').waitFor();assert.match(await c.locator('[data-rr-did]').inputValue(),/CRM/);
await c.getByRole('button',{name:'Submit recap to Daniel'}).click();await c.getByText('Submitted to Daniel’s daily recap view.').waitFor();await c.getByText('Sent 3:00 PM').waitFor();assert.equal(await p.evaluate(()=>RM27Recap.due()),0);
await c.locator('[data-rr-needs]').fill('Flyers');await c.getByRole('button',{name:'Update recap for Daniel'}).click();await c.getByText('Submitted to Daniel’s daily recap view.').waitFor();assert.equal(sent.at(-1).revision,1);assert.match(sent.at(-1).did,/Submitted to Daniel · Outstanding at closeout/);assert.match(sent.at(-1).did,/New-contract calls/);assert.match(sent.at(-1).did,/Why still open/);
assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));if(process.env.SHOT)await c.screenshot({path:process.env.SHOT});await p.clock.setFixedTime(new Date('2027-01-04T23:05:00Z'));
row=null;
await p.reload({waitUntil:'domcontentloaded'});await open(['Follow-ups due — 1 open']);
const gate=p.getByRole('dialog',{name:'Required daily recap'});
await gate.waitFor();assert.equal(await gate.locator('[data-rr-day]').inputValue(),'2027-01-04');
await p.keyboard.press('Escape');assert.ok(await gate.isVisible());
await gate.locator('[data-rr-did]').fill('Waiting for the agent');
await gate.locator('[data-rr-needs]').fill('Call Tuesday morning');
await gate.getByRole('button',{name:'Submit recap to Daniel'}).click();
await gate.waitFor({state:'hidden'});assert.equal(row.work_date,'2027-01-04');
// Counts read as two short lists; the total line is not shown as extra work, and old saved recaps read the same way.
row=null;await p.clock.setFixedTime(new Date('2027-01-04T20:00:00Z'));await p.reload({waitUntil:'domcontentloaded'});await open(['Tuesday listing-agent updates — 17 open','New-contract calls — 2 open','No lead in 90+ days — 13 open','4-week campaign touches — 8 open','Agents to contact — 21 in total']);
await c.getByText('Agents to reach').waitFor();assert.deepEqual(await c.locator('.rrHead').allInnerTexts().then(x=>x.map(t=>t.replace(/\s+/g,' '))),['Loan calls 19','Agents to reach 21']);assert.equal(await c.locator('.rrRow').count(),4);assert.doesNotMatch(await c.innerText(),/objectives|in total/);if(process.env.SHOT2)await c.screenshot({path:process.env.SHOT2});
await c.locator('[data-rr-did]').fill('Typing');await open(['New-contract calls — 1 open','Agent outreach in total — 2 agents to contact, covering 3 objectives']);assert.equal(await c.locator('[data-rr-did]').inputValue(),'Typing');assert.match((await c.locator('.rrHead').innerText()).replace(/\s+/g,' '),/Loan calls 1/);assert.equal(await c.locator('.rrRow').count(),1);
// Everything done: a plain confirmation and one button, no questions.
row=null;await p.clock.setFixedTime(new Date('2027-01-04T20:00:00Z'));await p.reload({waitUntil:'domcontentloaded'});await open(['No outstanding items.']);
await c.getByText('All assigned work is complete.').waitFor();assert.equal(await c.locator('textarea').count(),0);await c.getByRole('button',{name:'Submit recap to Daniel'}).click();await c.getByText('Submitted to Daniel’s daily recap view.').waitFor();assert.match(row.did,/^Submitted to Daniel · Outstanding at closeout\nNo outstanding items\./);
// Sent a day late: that day's own prospecting shows, not today's.
row={owner:'Amanda',work_date:'2027-01-04',did:'x',needs:'None',revision:1,updated_at:'2027-01-04T20:00:00Z'};await p.clock.setFixedTime(new Date('2027-01-06T15:00:00Z'));await p.reload({waitUntil:'domcontentloaded'});await p.waitForFunction(()=>window.RM2027&&RM2027.state.loaded);
await gate.waitFor();assert.equal(await gate.locator('[data-rr-day]').inputValue(),'2027-01-05');await gate.getByText('2 of 25').waitFor();await gate.getByText('35 of 60').waitFor();
await gate.locator('[data-rr-did]').fill('Out at meetings');await gate.locator('[data-rr-needs]').fill('Call block Thursday at 9');await gate.getByRole('button',{name:'Submit recap to Daniel'}).click();await gate.waitFor({state:'hidden'});
assert.equal(row.work_date,'2027-01-05');assert.match(row.did,/Prospecting: 2 of 25 calls, 35 of 60 minutes\./);
assert.deepEqual(errs,[]);console.log('Daily recap browser passed');
}finally{await b.close();srv.close()}})().catch(e=>{console.error(e);process.exit(1)});
