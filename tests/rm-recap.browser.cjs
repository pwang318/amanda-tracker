const {chromium}=require('playwright'),assert=require('node:assert/strict'),http=require('http'),fs=require('fs'),path=require('path');const root=path.join(__dirname,'..');
const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x').pathname,f=path.join(root,u==='/'?'index.html':u);if(!fs.existsSync(f)||!fs.statSync(f).isFile()){r.writeHead(404);return r.end()}r.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':f.endsWith('.css')?'text/css':'text/html');r.end(fs.readFileSync(f))});
(async()=>{await new Promise(r=>srv.listen(0,'127.0.0.1',r));const o='http://127.0.0.1:'+srv.address().port,b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
try{const p=await b.newPage({viewport:{width:390,height:900},timezoneId:'America/New_York'});await p.clock.setFixedTime(new Date('2026-12-28T20:00:00Z'));let row=null,fail=true;const errs=[],sent=[];p.on('pageerror',e=>errs.push(e.message));
await p.route('**/*',async rt=>{const u=new URL(rt.request().url());if(u.origin===o)return rt.continue();const h={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'*'};if(rt.request().method()==='OPTIONS')return rt.fulfill({status:200,headers:h});if(!u.pathname.includes('/rest/v1/'))return rt.abort();
 const t=u.pathname.split('/rest/v1/')[1],json=(d,s=200)=>rt.fulfill({status:s,headers:h,contentType:'application/json',body:JSON.stringify(d)});
 if(t==='rm_daily_recaps')return json(row?[row]:[]);if(t==='rpc/rm2027_save_recap'){const q=rt.request().postDataJSON().p;sent.push(q);if(fail){fail=false;return json({message:'server busy'},400)}row={owner:'Amanda',work_date:q.work_date,did:q.did.trim(),needs:q.needs||null,revision:q.revision+1,updated_at:'2026-12-28T20:00:00Z'};return json(row)}
 return json([])});
await p.goto(o,{waitUntil:'domcontentloaded'});const c=p.locator('#rm27Recap');await c.getByText('Not sent yet').waitFor({timeout:60000});
await c.getByRole('button',{name:'Send recap'}).click();await c.getByText('Write what you worked on first').waitFor();assert.equal(sent.length,0);
await c.locator('[data-rr-did]').fill('Mailers <b>and</b> CRM cleanup');await c.locator('[data-rr-did]').blur();await p.evaluate(()=>{const n=document.getElementById('rm27Recap');n.innerHTML='';window.RM27Recap.attach()});
assert.equal(await c.locator('[data-rr-did]').inputValue(),'Mailers <b>and</b> CRM cleanup','a page refresh keeps unsaved text');
await c.getByRole('button',{name:'Send recap'}).click();await c.getByText('Not saved:').waitFor();assert.match(await c.locator('[data-rr-did]').inputValue(),/CRM/);
await c.getByRole('button',{name:'Send recap'}).click();await c.getByText('Saved. Nyny can see it now.').waitFor();await c.getByText('Sent 3:00 PM').waitFor();
await c.locator('[data-rr-day]').selectOption('2026-12-27');assert.equal(await c.locator('[data-rr-did]').inputValue(),'');await c.locator('[data-rr-day]').selectOption('2026-12-28');
await c.locator('[data-rr-needs]').fill('Flyers');await c.getByRole('button',{name:'Update recap'}).click();await c.getByText('Saved.').waitFor();assert.equal(sent.at(-1).revision,1);
assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));if(process.env.SHOT)await c.screenshot({path:process.env.SHOT});assert.deepEqual(errs,[]);console.log('Daily recap browser passed');
}finally{await b.close();srv.close()}})().catch(e=>{console.error(e);process.exit(1)});
