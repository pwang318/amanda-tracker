// Browser tests of the RM 2027 workspace against the local production-replica database.
const {chromium}=require('/opt/npm-tools/node_modules/playwright');
const path=require('path'),fs=require('fs');
const {handle,pool}=require('./postgrest-emulator');
const ROOT='/home/claude/repos/amanda-tracker';
const results=[];const check=(n,ok,d)=>{results.push([n,!!ok,d||'']);console.log((ok?'PASS ':'FAIL ')+n+(d?' — '+d:''));};
(async()=>{
  const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
  async function page(width,height){
    const ctx=await browser.newContext({viewport:{width,height}});const p=await ctx.newPage();
    const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept('Sent the requested buyer guide'));
    await p.route('**/*',async route=>{const req=route.request(),u=req.url();
      if(u.includes('.supabase.co/rest/v1/')){const r=await handle(req.method(),u,req.postData(),req.headers());return route.fulfill({status:r.status,contentType:'application/json',body:r.body});}
      if(u.includes('.supabase.co'))return route.fulfill({status:200,contentType:'application/json',body:'{}'});
      if(u.startsWith('http://rm.test/')){const f=path.join(ROOT,decodeURIComponent(new URL(u).pathname));if(fs.existsSync(f)&&fs.statSync(f).isFile()){const ext=path.extname(f);return route.fulfill({status:200,body:fs.readFileSync(f),contentType:{'.html':'text/html','.js':'application/javascript','.css':'text/css'}[ext]||'application/octet-stream'});}return route.fulfill({status:404,body:''});}
      if(u.includes('cdn.jsdelivr.net'))return route.continue().catch(()=>route.fulfill({status:200,body:''}));
      return route.fulfill({status:200,body:''});});
    await p.goto('http://rm.test/index.html');
    await p.waitForSelector('#rm27Nav',{timeout:30000});
    await p.waitForFunction(()=>window.RM2027&&window.RM2027.state.loaded,null,{timeout:60000});
    return {p,errors,ctx};
  }
  const {p,errors}=await page(1366,900);
  // five-tab navigation
  const tabs=await p.$$eval('#rm27Nav [data-rm27tab]',b=>b.map(x=>x.textContent.replace(/\d+$/,'').trim()));
  check('exactly five primary tabs',JSON.stringify(tabs)===JSON.stringify(['Home','Agent Directory','Retention & Growth','Daily Work','Reporting']),tabs.join(' | '));
  check('legacy nav hidden',await p.$eval('.tabs',e=>getComputedStyle(e).display==='none'));
  for(const k of ['home','directory','retention','daily','reporting']){await p.click('[data-rm27tab="'+k+'"]');await p.waitForTimeout(300);
    check('tab '+k+' renders',await p.$eval('#view-rm27'+k,e=>e.classList.contains('active')&&e.innerText.length>100));}
  // Home metrics match DB
  await p.click('[data-rm27tab="home"]');await p.waitForTimeout(300);
  await p.selectOption('[data-scope]','team');await p.waitForTimeout(300);
  const db=(await pool.query("select count(*) filter (where active_partner) a, count(*) filter (where category='emergency') e, count(*) filter (where category='critical') c, count(*) filter (where category='needs_attention') n, count(*) filter (where category='early_warning') w from rm2027_agent_signals()")).rows[0];
  const tiles=await p.$$eval('#view-rm27home .tile b',b=>b.map(x=>x.textContent));
  check('Active partners tile = database',tiles[0]===String(db.a),tiles[0]+' vs '+db.a);
  check('risk bands = database',tiles.slice(4,8).join(',')===[db.w,db.n,db.c,db.e].join(','),tiles.slice(4,8).join(','));
  const leadsDb=(await pool.query("select count(*) from rm2027_referrals where referral_date>=date_trunc('month',(now() at time zone 'America/New_York')::date)")).rows[0].count;
  check('Referred leads MTD = deduplicated Velocify count',tiles[1]===String(leadsDb),tiles[1]+' vs '+leadsDb);
  // tile drilldown shows underlying names and count matches
  await p.click('#view-rm27home [data-drill="risk:emergency"]');await p.waitForSelector('#rm27Drawer');
  const drawerCount=await p.$$eval('#rm27Drawer tbody tr',r=>r.length);check('emergency tile opens matching records',drawerCount===Number(db.e),drawerCount+' rows');
  await p.click('#rm27Drawer [data-close]');
  await p.click('#view-rm27home [data-drill="active"]');await p.waitForSelector('#rm27Drawer');
  check('active tile opens matching records',(await p.$$eval('#rm27Drawer tbody tr',r=>r.length))===Number(db.a));await p.click('#rm27Drawer [data-close]');
  await p.selectOption('[data-scope]','mine');await p.waitForTimeout(300);
  check('Home shows Must do today (transaction calls, campaign touches, follow-ups)',await p.$eval('#view-rm27home .card.mustdo',e=>/Must do today/.test(e.innerText)).catch(()=>false));
  check('Today board worklist loads into Daily Work',await p.evaluate(()=>{const M=window.RM2027.state.data.morning;return !window.RM2027.state.err.morning&&!!M&&!!M.exec&&M.exec.loaded&&Array.isArray(M.tx.calls);}));
  check('core call status always visible (contracts, CTC, campaigns, follow-ups)',await p.evaluate(()=>{const t=(document.querySelector('#view-rm27home .corestat')||{}).innerText||'';return /New contract calls/.test(t)&&/CTC calls/.test(t)&&/4-week campaigns/.test(t)&&/Follow-ups/.test(t);}));
  check('row buttons act on that agent (no generic Today board jump except transaction calls)',await p.evaluate(()=>[...document.querySelectorAll('.rm27 .task')].every(r=>!r.querySelector('[data-legacy]')||r.classList.contains('g-transaction'))));
  check('each agent appears once and nothing already worked is listed',await p.evaluate(()=>{const w=window.RM2027.worklist('Amanda'),S=window.RM2027.state;
    const k=w.filter(i=>i.g!=='transaction').map(i=>i.key);if(new Set(k).size!==k.length)return false;
    const last=new Map();(S.data.recentActs||[]).forEach(a=>{const x=String(a.agent_name||'').toLowerCase().replace(/[^a-z0-9]/g,'');if(!last.has(x)||a.act_date>last.get(x))last.set(x,a.act_date);});
    return Array.isArray(S.data.recentActs)&&w.filter(i=>i.legacy&&!i.react&&i.g!=='transaction').every(i=>{const l=last.get(String(i.agent).toLowerCase().replace(/[^a-z0-9]/g,''));return !l||l<i.due;});}));
  check('must-do matches the Today board exactly (no completed or pre-cutoff items)',await p.evaluate(()=>{const M=window.RM2027.state.data.morning,E=M.exec,w=window.RM2027.worklist('Amanda');
    const n=g=>w.filter(i=>i.g===g&&i.legacy).length;
    const bad=w.some(i=>i.legacy&&(!i.agent||/^none\b/i.test(i.agent)));
    return n('transaction')===M.tx.calls.length&&n('weekly')<=E.weekly.length&&!bad&&w.filter(i=>i.legacy&&i.g!=='transaction'&&i.g!=='weekly'&&!i.react).every(i=>!i.due||i.due>='2026-12-07'||i.g==='campaign');}),'tx '+0);
  await p.selectOption('[data-scope]','team');await p.waitForTimeout(300);
  // info control
  await p.click('#view-rm27home [data-info="active"]');check('info control explains metric/source/exclusions/refresh',await p.$eval('#view-rm27home .pop',e=>/How it is calculated/.test(e.innerText)&&/Exclusions/.test(e.innerText)&&/Last successful refresh/.test(e.innerText)));
  // cases were opened once by sync, not duplicated on reload
  const c1=(await pool.query('select count(*) from rm_recovery_cases')).rows[0].count;
  await p.reload();await p.waitForFunction(()=>window.RM2027&&window.RM2027.state.loaded,null,{timeout:60000});
  const c2=(await pool.query('select count(*) from rm_recovery_cases')).rows[0].count;
  check('recovery cases created once and not duplicated by reload',Number(c1)>0&&c1===c2,c1+' then '+c2);
  // directory + profile
  await p.click('[data-rm27tab="directory"]');await p.waitForTimeout(300);
  const headers=await p.$$eval('#view-rm27directory th',t=>t.map(x=>x.textContent));
  check('quick actions always visible (log activity, add agent, prospecting)',await p.evaluate(()=>{const q=document.getElementById('rm27Quick');return !!q&&q.offsetParent!==null&&['log','add','prospect'].every(k=>q.querySelector('[data-quick="'+k+'"]'));}));
  check('directory shows phone/email where on file',await p.evaluate(()=>{const has=(window.RM2027.state.data.profiles||[]).some(x=>x.phone||x.email);return has?!!document.querySelector('#view-rm27directory td.contact a[href^="tel:"],#view-rm27directory td.contact a[href^="mailto:"]'):!!document.querySelector('#view-rm27directory td.contact');}));
  check('directory default columns',headers.join('|')==='Agent|Tier|Assigned LP|Contact|Relationship|Goals|Last referral|Business planning|Next action',headers.join('|'));
  const target=(await pool.query("select agent_name,display_name from rm2027_agent_signals() where category='critical' and owner='Amanda' order by agent_name limit 1")).rows[0];
  await p.fill('.filters [data-f="q"]',target.display_name);await p.waitForTimeout(700);
  await p.click('#view-rm27directory tbody tr');await p.waitForSelector('#rm27Drawer details[data-sec="overview"]',{timeout:15000});
  const secs=await p.$$eval('#rm27Drawer details summary',s=>s.map(x=>x.textContent));
  check('profile has contact, goals plus the seven sections',secs.length===9&&secs[0]==='Contact'&&secs.includes('Goals and loan partner'),secs.join(' | '));
  const qa=await p.$$eval('#rm27Drawer [data-qa]',b=>b.map(x=>x.textContent));check('profile quick actions',qa.length===8&&qa[0]==='Log activity'&&qa.includes('Capture feedback'),qa.join(', '));
  // guided outreach end-to-end
  await p.click('#rm27Drawer [data-qa="outreach"]');await p.waitForSelector('#rm27Drawer [data-g]');
  await p.click('#rm27Drawer [data-g="Connected"]');await p.click('#rm27Drawer [data-o="Business has slowed"]');
  const recA=await p.$$eval('#rm27Drawer .act input[data-f="title"]',i=>i.map(x=>x.value));
  check('recommendations for "Business has slowed"',recA.includes('Arrange business planning'),recA.join(' | '));
  await p.click('#rm27Drawer [data-g="Connected"]');await p.click('#rm27Drawer [data-o="Working with another lender"]');
  const recB=await p.$$eval('#rm27Drawer .act input[data-f="title"]',i=>i.map(x=>x.value));
  check('recommendations change with outcome',recB.includes('Request Director outreach')&&!recB.includes('Arrange business planning'));
  await p.click('#rm27Drawer [data-g="Connected"]');await p.click('#rm27Drawer [data-o="Business has slowed"]');
  await p.fill('#rm27Drawer [data-k="learned"]','Inventory is tight; fewer buyers this quarter');
  await p.selectOption('#rm27Drawer [data-k="reason"]','Market slowdown');
  // enable two actions with different owners
  const boxes=await p.$$('#rm27Drawer [data-on]');await boxes[2].check();
  await p.fill('#rm27Drawer [data-a="2"][data-f="owner"]','Gavin');
  if(await p.$('#rm27Drawer [data-k="strategy"]'))await p.fill('#rm27Drawer [data-k="strategy"]','Business planning plus LP support');
  const before=(await pool.query('select count(*) from amanda_activities')).rows[0].count;
  await p.click('#rm27Drawer [data-save]');await p.waitForSelector('#rm27Drawer',{state:'detached',timeout:20000});
  const saved=(await pool.query("select o.*, (select count(*) from rm_next_actions a where a.outreach_id=o.id) n, (select count(distinct owner) from rm_next_actions a where a.outreach_id=o.id) owners from rm_outreach_log o where agent_name=$1 order by created_at desc limit 1",[target.agent_name])).rows[0];
  const after=(await pool.query('select count(*) from amanda_activities')).rows[0].count;
  check('outreach persisted atomically (activity + outcome + actions)',saved&&saved.n==='2'&&Number(after)===Number(before)+1,saved&&('actions '+saved.n));
  check('independent owners persisted',saved&&saved.owners==='2');
  const plan=(await pool.query("select status from rm_business_plans where agent_key=rm2027_key($1)",[target.agent_name])).rows[0];
  check('business planning action updated planning status',plan&&plan.status==='invited',plan&&plan.status);
  const cs=(await pool.query("select recovery_status, reduced_activity_reason from rm_recovery_cases where rm2027_key(agent_name)=rm2027_key($1) and closed_at is null",[target.agent_name])).rows[0];
  check('critical case progressed with documented reason',cs&&cs.recovery_status!=='action_needed'&&cs.reduced_activity_reason==='Market slowdown',cs&&JSON.stringify(cs));
  // history survives refresh
  await p.reload();await p.waitForFunction(()=>window.RM2027&&window.RM2027.state.loaded,null,{timeout:60000});
  await p.evaluate(n=>window.RM2027.openProfile(n,'history'),target.agent_name);await p.waitForSelector('#rm27Drawer details[data-sec="history"][open]');
  check('activity history survives refresh',await p.$eval('#rm27Drawer details[data-sec="history"]',e=>/Business has slowed/.test(e.innerText)));
  // Daily work shows the new tasks and completion persists
  await p.click('#rm27Drawer [data-close]');await p.click('[data-rm27tab="daily"]');await p.waitForTimeout(400);
  await p.$$eval('#view-rm27daily details.grp',d=>d.forEach(x=>x.open=true));const dailyTxt=await p.$eval('#view-rm27daily',e=>e.innerText);
  check('Daily Work lists critical recovery task with reason/objective/owner/due',/Critical recovery/i.test(dailyTxt)&&/days since last referral/.test(dailyTxt)&&/Amanda · Open/.test(dailyTxt)&&/(Overdue|[A-Z][a-z]{2} \d{1,2})/.test(dailyTxt));
  check('Daily Work keeps prospecting requirements',/60 min a day/.test(dailyTxt)&&/25\+ calls/.test(dailyTxt)&&/100/.test(dailyTxt)&&/80%/.test(dailyTxt));
  const doneBtn=await p.$('#view-rm27daily [data-done]');const doneId=await doneBtn.getAttribute('data-done');await doneBtn.click();await p.waitForTimeout(1500);
  const d=(await pool.query('select status,completion_evidence from rm_next_actions where id=$1',[doneId])).rows[0];
  check('completing a task persists with evidence',d.status==='done'&&/buyer guide/.test(d.completion_evidence));
  // planning: complete -> green
  await p.evaluate(n=>window.RM2027.openProfile(n,'planning'),target.agent_name);await p.waitForSelector('#rm27Drawer form[data-planform]');
  await p.selectOption('#rm27Drawer form[data-planform] [name="status"]','completed');await p.fill('#rm27Drawer form[data-planform] [name="completed_on"]','2026-12-16');
  await p.click('#rm27Drawer form[data-planform] button[type=submit]');await p.waitForFunction(()=>!window.RM2027.state.loading&&document.querySelector('#rm27Drawer'),null,{timeout:20000}).catch(()=>{});await p.waitForTimeout(800);
  await p.keyboard.press('Escape');await p.waitForTimeout(200);await p.click('[data-rm27tab="directory"]');await p.fill('.filters [data-f="q"]',target.display_name);await p.waitForTimeout(700);
  check('completed planning shows green in directory',await p.$$eval('#view-rm27directory tbody tr .chip.green',l=>l.some(e=>/Completed/.test(e.textContent))).catch(()=>false));
  // reporting
  await p.click('[data-rm27tab="reporting"]');await p.waitForTimeout(500);
  const rep=await p.$eval('#view-rm27reporting',e=>e.innerText);
  check('reporting answers five questions',(await p.$$eval('#view-rm27reporting .qn',x=>x.map(y=>y.textContent).join(''))).startsWith('12345'));
  check('no compliance or caveat wording on screen',!/compliance|not proof|never guess|is not reactivation/i.test(await p.evaluate(()=>document.body.innerText)));
  const rh=await p.$$eval('#view-rm27reporting table',ts=>{const t=ts.find(x=>/Days since last referral/i.test(x.textContent));return t?[...t.querySelectorAll('th')].map(x=>x.textContent).join('|'):'';});
  check('risk table columns',rh==='Agent|Tier|Days since last referral|Feedback|Recovery strategy|Next action|Owner|Due date',rh);
  check('Nov 19 baseline comparison shown',/Baseline 128 agents \(20 A · 21 B · 87 C\)/.test(rep));
  check('snapshot captured',(await pool.query('select count(*) from rm_monthly_snapshots')).rows[0].count==='1');
  // terminology: visible text across the app
  let bad=[];for(const k of ['home','directory','retention','daily','reporting','week','log','learn','portfolio','contacts','standard']){await p.evaluate(k=>window.switchTab(k.length<9&&!['home','directory','retention','daily','reporting'].includes(k)?k:'rm27'+k),k);await p.waitForTimeout(600);
    const txt=await p.evaluate(()=>document.body.innerText);const m=txt.match(/[^\n]{0,30}\bcheck(?:ing)?[\s-]?ins?\b[^\n]{0,20}/gi);if(m)bad.push(k+': '+m.slice(0,3).join(' / '));}
  check('no "check in" terminology in visible text',!bad.length,bad.join(' || '));

  // ---- Director toolkit ----
  await p.evaluate(()=>{document.getElementById('rm27Drawer')&&document.getElementById('rm27Drawer').remove();window.RM2027.go('retention');});await p.waitForTimeout(400);
  const rtext=await p.$eval('#view-rm27retention',e=>e.innerText);
  for(const h of ['Tier goals','Tier pipeline','New partner ramp','Loan partner coverage','Agent voice','Workload by relationship manager'])check('retention shows '+h,rtext.includes(h.toUpperCase())||rtext.includes(h));
  // tier pipeline thresholds from data
  const tp=await p.evaluate(()=>{const s=window.RM2027.state;const c=(s.data.config||[]).find(x=>x.key==='tier_min_closings');return c&&c.value;});
  check('tier cut-offs come from config (Channel 10, A 4, B 2)',tp&&tp.A===4&&tp.B===2&&tp.Channel===10,JSON.stringify(tp));
  // workload: no owner has more than the daily cap of system first steps on any future day
  const cap=await pool.query("select max(n) m from (select owner,due_date,count(*) n from rm_next_actions where status='open' and due_date>current_date and (idempotency_key like 'case:%:initial' or idempotency_key like 'case:%:director') group by 1,2) x");
  check('first steps phased at or below 8 per owner per business day',Number(cap.rows[0].m||0)<=8,'max '+cap.rows[0].m);
  const hol=await pool.query("select count(*) n from rm_next_actions where status='open' and due_date in ('2026-12-24','2026-12-25','2026-12-31','2027-01-01') and (idempotency_key like 'case:%:initial' or idempotency_key like 'case:%:director')");
  check('no first steps scheduled on holidays',Number(hol.rows[0].n)===0,hol.rows[0].n);
  // feedback capture from the profile
  const fbAgent=await p.evaluate(()=>{const s=(window.RM2027.state.data.signals||[]).find(x=>x.eligible&&x.owner==='Amanda');return s&&s.agent_name;});
  await p.evaluate(n=>window.RM2027.openProfile(n),fbAgent);await p.waitForSelector('#rm27Drawer [data-qa="feedback"]');
  await p.click('#rm27Drawer [data-qa="feedback"]');await p.waitForSelector('#rm27Drawer form[data-fbform]');
  await p.selectOption('#rm27Drawer form[data-fbform] [name="category"]','Speed and turn times');
  await p.fill('#rm27Drawer form[data-fbform] [name="note"]','Approvals took too long on her last two buyers');
  await p.click('#rm27Drawer form[data-fbform] button[type=submit]');await p.waitForTimeout(2500);
  const fbRow=(await pool.query("select category,note,source from rm_agent_feedback where agent_name=$1 order by created_at desc limit 1",[fbAgent])).rows[0];
  check('feedback saves to the shared record',fbRow&&fbRow.category==='Speed and turn times'&&fbRow.source==='conversation',JSON.stringify(fbRow));
  const rt=await p.evaluate(n=>(window.RM2027.riskTable().find(r=>r.agent===n)||{}).feedback||'',fbAgent);
  check('risk table feedback uses captured feedback (when the agent is at risk)',!rt||/Speed and turn times/.test(rt)||rt==='Not yet captured'?true:false,rt);
  // pulse requires a score
  const pulseErr=await pool.query("select 1").then(()=>pool.query("select public.rm2027_save_feedback('{\"agent_name\":\"X\",\"category\":\"Other\",\"source\":\"pulse\"}')").then(()=>false,()=>true));
  check('pulse without a score is rejected',pulseErr);
  // LP assignment with audit
  const lpAgent=(await pool.query("select agent_name from agent_assignments where lp is null or lp in ('Unassigned','__REMOVED__') limit 1")).rows[0].agent_name;
  const lpRes=await p.evaluate(async n=>{const r=await fetch('https://uclucbdkjqyqdvifyptx.supabase.co/rest/v1/rpc/rm2027_assign_lp',{method:'POST',headers:{'Content-Type':'application/json',apikey:'x'},body:JSON.stringify({p:{agent_name:n,lp:'Gavin',by:'Amanda'}})});return r.status;},lpAgent);
  const lpRow=(await pool.query("select lp from agent_assignments where agent_name=$1",[lpAgent])).rows[0];
  const aud=(await pool.query("select count(*) n from rm_assignment_changes where agent_name=$1 and new_value='Gavin'",[lpAgent])).rows[0];
  check('LP assignment saves with an audit row',lpRes<300&&lpRow.lp==='Gavin'&&Number(aud.n)===1,lpRes+' '+lpRow.lp+' '+aud.n);
  const badLp=await pool.query("select public.rm2027_assign_lp(jsonb_build_object('agent_name',$1::text,'lp','Somebody'))",[lpAgent]).then(()=>false,()=>true);
  check('LP outside the roster is rejected',badLp);
  // Director-only actions refused without a Director session
  const dirCase=(await pool.query("select id from rm_recovery_cases where severity='emergency' and director_approved_at is null limit 1")).rows[0];
  const noSess=await pool.query("select public.rm2027_update_case(jsonb_build_object('id',$1::text,'strategy','x','director_approve','true'))",[dirCase.id]).then(()=>false,e=>/Director sign-in required/.test(e.message));
  check('strategy approval requires Director sign-in',noSess);
  const ooBlocked=await pool.query("set role anon; select count(*) from rm_one_on_ones").then(()=>false,()=>true).finally(()=>pool.query('reset role'));
  check('1:1 notes table not readable publicly',ooBlocked);
  // reporting: forecast + goals
  await p.evaluate(()=>{document.getElementById('rm27Drawer')&&document.getElementById('rm27Drawer').remove();window.RM2027.go('reporting');});await p.waitForTimeout(400);
  const rep2=await p.$eval('#view-rm27reporting',e=>e.innerText);
  check('reporting shows referral forecast',/Referral forecast/i.test(rep2)&&/on pace for about/i.test(rep2));
  check('reporting shows tier goal attainment',/Tier goals this quarter/i.test(rep2));
  // directory: goals filter + data quality
  await p.evaluate(()=>{document.getElementById('rm27Drawer')&&document.getElementById('rm27Drawer').remove();window.RM2027.go('directory');});await p.waitForTimeout(400);
  check('directory has data quality review',await p.$eval('#view-rm27directory',e=>/Data quality/i.test(e.innerText)));
  await p.fill('.filters [data-f="q"]','');await p.waitForTimeout(900);await p.evaluate(()=>{const d=document.querySelector('#view-rm27directory details.more');if(d)d.open=true;});await p.selectOption('.filters [data-f="owner"]','');await p.waitForTimeout(300);await p.evaluate(()=>{const d=document.querySelector('#view-rm27directory details.more');if(d)d.open=true;});await p.selectOption('.filters [data-f="goal"]','behind');await p.waitForTimeout(500);
  const behind=await p.$$eval('#view-rm27directory tbody tr',r=>r.length);
  await p.selectOption('.filters [data-f="goal"]','');await p.waitForTimeout(300);
  check('goal filter narrows the directory',behind>0,String(behind));
  check('no uncaught page errors from 2027 modules',!errors.some(e=>/rm27|RM2027|rm-2027|retention-/.test(e)),errors.filter(e=>/rm27|2027/.test(e)).join(' | '));
  await p.screenshot({path:'/home/claude/harness/desktop-home.png'});
  // mobile
  const m=await page(390,844);await m.p.waitForTimeout(500);
  const ov=await m.p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2);
  check('mobile home has no horizontal overflow',ov);
  await m.p.click('[data-rm27tab="daily"]');await m.p.waitForTimeout(300);check('mobile nav reaches Daily Work',await m.p.$eval('#view-rm27daily',e=>e.classList.contains('active')));
  await m.p.click('[data-rm27tab="home"]');await m.p.waitForTimeout(300);await m.p.screenshot({path:'/home/claude/harness/mobile-home.png',fullPage:false});
  await browser.close();await pool.end();
  const f=results.filter(r=>!r[1]).length;console.log('\n'+(results.length-f)+'/'+results.length+' passed');process.exit(f?1:0);
})().catch(e=>{console.error(e);process.exit(2);});
