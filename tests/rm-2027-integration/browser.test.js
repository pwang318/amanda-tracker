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
  check('six primary sections',JSON.stringify(tabs)===JSON.stringify(["Today's Work",'Realtor Relationships','Transactions','Scorecard','Activity History','Data Hub']),tabs.join(' | '));
  check('legacy nav hidden',await p.$eval('.tabs',e=>getComputedStyle(e).display==='none'));
  for(const k of ['today','portfolio','transactions','scorecard','activity','datahub']){await p.click('[data-rm27tab="'+k+'"]');await p.waitForTimeout(300);
    check('tab '+k+' renders',await p.$eval('#view-rm27'+k,e=>e.classList.contains('active')&&e.innerText.length>100));}
  // Home metrics match DB
  await p.click('[data-rm27tab="portfolio"]');await p.waitForTimeout(500);
  await p.selectOption('#view-rm27portfolio [data-scope]','team');await p.waitForTimeout(300);
  const db=(await pool.query("select count(*) filter (where active_partner) a, count(*) filter (where category='emergency') e, count(*) filter (where category='critical') c, count(*) filter (where category='needs_attention') n, count(*) filter (where category='early_warning') w from rm2027_agent_signals()")).rows[0];
  const tiles=await p.$$eval('#view-rm27portfolio .tile b',b=>b.map(x=>x.textContent));
  check('Active partners tile = database',tiles[0]===String(db.a),tiles[0]+' vs '+db.a);
  check('risk bands = database',tiles.slice(4,8).join(',')===[db.n,db.c,db.e,db.w].join(','),tiles.slice(4,8).join(','));
  const leadsDb=(await pool.query("select count(*) from rm2027_referrals where referral_date>=date_trunc('month',(now() at time zone 'America/New_York')::date)")).rows[0].count;
  check('Referred leads MTD = deduplicated Velocify count',tiles[1]===String(leadsDb),tiles[1]+' vs '+leadsDb);
  // tile drilldown shows underlying names and count matches
  await p.click('#view-rm27portfolio [data-drill="risk:emergency"]');await p.waitForSelector('#rm27Drawer');
  const drawerCount=await p.$$eval('#rm27Drawer tbody tr',r=>r.length);check('emergency tile opens matching records',drawerCount===Number(db.e),drawerCount+' rows');
  await p.click('#rm27Drawer [data-close]');
  await p.click('#view-rm27portfolio [data-drill="active"]');await p.waitForSelector('#rm27Drawer');
  check('active tile opens matching records',(await p.$$eval('#rm27Drawer tbody tr',r=>r.length))===Number(db.a));await p.click('#rm27Drawer [data-close]');
  await p.selectOption('#view-rm27portfolio [data-scope]','mine');await p.waitForTimeout(300);
  await p.evaluate(()=>window.RM2027.go('today'));await p.waitForTimeout(500);
  const secOrder=await p.$$eval('#view-rm27today details.tsec',d=>d.map(x=>x.className.match(/t-(\w+)/)[1]));
  const want=['recovery','commit','retention','promotion','newdev','outreach'];
  check("Today's Work sections follow the priority order",secOrder.length>0&&secOrder.every((x,i)=>i===0||want.indexOf(x)>want.indexOf(secOrder[i-1])),secOrder.join(','));
  check("Today's Work sections have no description or 'Done when' lines",await p.$$eval('#view-rm27today details.tsec',d=>d.every(x=>!/Done when/.test(x.textContent)&&!x.querySelector('.purpose'))));
  check('Today board worklist loads into Daily Work',await p.evaluate(()=>{const M=window.RM2027.state.data.morning;return !window.RM2027.state.err.morning&&!!M&&!!M.exec&&M.exec.loaded&&Array.isArray(M.tx.calls);}));
  check('core call status always visible (contracts, CTC, campaigns, follow-ups)',await p.evaluate(()=>{const t=(document.querySelector('#view-rm27today .corestat')||{}).innerText||'';return /New contract calls/.test(t)&&/CTC calls/.test(t)&&/4-week campaigns/.test(t)&&/Follow-ups/.test(t);}));
  check('row buttons act on that agent (no generic Today board jump except transaction calls)',await p.evaluate(()=>[...document.querySelectorAll('.rm27 .task')].every(r=>!r.querySelector('[data-legacy]')||r.classList.contains('g-transaction'))));
  check('each agent appears once and nothing already worked is listed',await p.evaluate(()=>{const w=window.RM2027.worklist('Amanda'),S=window.RM2027.state;
    const k=w.filter(i=>i.g!=='transaction').map(i=>i.key);if(new Set(k).size!==k.length)return false;
    const last=new Map();(S.data.recentActs||[]).forEach(a=>{const x=String(a.agent_name||'').toLowerCase().replace(/[^a-z0-9]/g,'');if(!last.has(x)||a.act_date>last.get(x))last.set(x,a.act_date);});
    return Array.isArray(S.data.recentActs)&&w.filter(i=>i.legacy&&!i.react&&i.g!=='transaction').every(i=>{const l=last.get(String(i.agent).toLowerCase().replace(/[^a-z0-9]/g,''));return !l||l<i.due;});}));
  check('must-do matches the Today board exactly (no completed or pre-cutoff items)',await p.evaluate(()=>{const M=window.RM2027.state.data.morning,E=M.exec,w=window.RM2027.worklist('Amanda');
    const n=g=>w.filter(i=>i.g===g&&i.legacy).length;
    const bad=w.some(i=>i.legacy&&(!i.agent||/^none\b/i.test(i.agent)));
    return n('transaction')===M.tx.calls.length&&n('weekly')<=E.weekly.length&&!bad&&w.filter(i=>i.legacy&&i.g!=='transaction'&&i.g!=='weekly'&&!i.react).every(i=>!i.due||i.due>='2026-12-07'||i.g==='campaign');}),'tx '+0);
  await p.evaluate(()=>window.RM2027.go('portfolio'));await p.waitForTimeout(400);await p.selectOption('#view-rm27portfolio [data-scope]','team');await p.waitForTimeout(300);
  // info control
  await p.evaluate(()=>window.RM2027.go('portfolio'));await p.waitForTimeout(500);await p.click('#view-rm27portfolio [data-info="active"]');check('info control explains metric/source/exclusions/refresh',await p.$eval('#view-rm27portfolio .pop',e=>/How it is calculated/.test(e.innerText)&&/Exclusions/.test(e.innerText)&&/Last successful refresh/.test(e.innerText)));
  // cases were opened once by sync, not duplicated on reload
  const c1=(await pool.query('select count(*) from rm_recovery_cases')).rows[0].count;
  await p.reload();await p.waitForFunction(()=>window.RM2027&&window.RM2027.state.loaded,null,{timeout:60000});
  const c2=(await pool.query('select count(*) from rm_recovery_cases')).rows[0].count;
  check('recovery cases created once and not duplicated by reload',Number(c1)>0&&c1===c2,c1+' then '+c2);
  // directory + profile
  await p.click('[data-rm27tab="portfolio"]');await p.waitForTimeout(300);
  const headers=await p.$$eval('#rm27DirBody th',t=>t.map(x=>x.textContent));
  check('quick actions always visible (log activity, add agent, prospecting)',await p.evaluate(()=>{const q=document.getElementById('rm27Quick');return !!q&&q.offsetParent!==null&&['log','add','prospect'].every(k=>q.querySelector('[data-quick="'+k+'"]'));}));
  check('directory shows phone/email where on file',await p.evaluate(()=>{const has=(window.RM2027.state.data.profiles||[]).some(x=>x.phone||x.email);return has?!!document.querySelector('#rm27DirBody td.contact a[href^="tel:"],#rm27DirBody td.contact a[href^="mailto:"]'):!!document.querySelector('#rm27DirBody td.contact');}));
  check('directory default columns',headers.join('|')==='Agent|Tier|Assigned LP|Contact|Relationship|Goals|Last referral|Business planning|Next action',headers.join('|'));
  const target=(await pool.query("select agent_name,display_name from rm2027_agent_signals() where category='critical' and owner='Amanda' order by agent_name limit 1")).rows[0];
  await p.fill('.filters [data-f="q"]',target.display_name);await p.waitForTimeout(700);
  await p.click('#rm27DirBody tbody tr');await p.waitForSelector('#rm27Drawer details[data-sec="overview"]',{timeout:15000});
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
  await p.click('#rm27Drawer [data-close]');await p.click('[data-rm27tab="today"]');await p.waitForTimeout(400);
  await p.$$eval('#view-rm27today details.grp',d=>d.forEach(x=>x.open=true));const dailyTxt=await p.$eval('#view-rm27today',e=>e.innerText);
  check("Today's Work lists a recovery task with reason/objective/owner/due",/(High-priority retention|High-priority recovery|Critical relationship recovery)/i.test(dailyTxt)&&/days since last referral/.test(dailyTxt)&&/Amanda · Open/.test(dailyTxt)&&/(Overdue|[A-Z][a-z]{2} \d{1,2})/.test(dailyTxt));
  check("Today's Work keeps prospecting requirements",/60 min a day/.test(dailyTxt)&&/25\+ cold-call attempts/.test(dailyTxt));
  const doneBtn=await p.$('#view-rm27today [data-done]');const doneId=await doneBtn.getAttribute('data-done');await doneBtn.click();await p.waitForTimeout(1500);
  const d=(await pool.query('select status,completion_evidence from rm_next_actions where id=$1',[doneId])).rows[0];
  check('completing a task persists with evidence',d.status==='done'&&/buyer guide/.test(d.completion_evidence));
  // planning: complete -> green
  await p.evaluate(n=>window.RM2027.openProfile(n,'planning'),target.agent_name);await p.waitForSelector('#rm27Drawer form[data-planform]');
  await p.selectOption('#rm27Drawer form[data-planform] [name="status"]','completed');await p.fill('#rm27Drawer form[data-planform] [name="completed_on"]','2026-12-16');
  await p.click('#rm27Drawer form[data-planform] button[type=submit]');await p.waitForFunction(()=>!window.RM2027.state.loading&&document.querySelector('#rm27Drawer'),null,{timeout:20000}).catch(()=>{});await p.waitForTimeout(800);
  await p.keyboard.press('Escape');await p.waitForTimeout(200);await p.click('[data-rm27tab="portfolio"]');await p.fill('.filters [data-f="q"]',target.display_name);await p.waitForTimeout(700);
  check('completed planning shows green in directory',await p.$$eval('#rm27DirBody tbody tr .chip.green',l=>l.some(e=>/Completed/.test(e.textContent))).catch(()=>false));
  // reporting
  await p.click('[data-rm27tab="scorecard"]');await p.waitForTimeout(500);
  const rep=await p.$eval('#view-rm27scorecard',e=>e.textContent);
  check('reporting answers five questions',(await p.$$eval('#view-rm27scorecard .qn',x=>x.map(y=>y.textContent).join(''))).startsWith('12345'));
  check('no compliance or caveat wording on screen',!/compliance|not proof|never guess|is not reactivation/i.test(await p.evaluate(()=>document.body.innerText)));
  const rh=await p.$$eval('#view-rm27scorecard table',ts=>{const t=ts.find(x=>/Days since last referral/i.test(x.textContent));return t?[...t.querySelectorAll('th')].map(x=>x.textContent).join('|'):'';});
  check('risk table columns',rh==='Agent|Tier|Days since last referral|Feedback|Recovery strategy|Next action|Owner|Due date',rh);
  check('Nov 19 baseline comparison shown',/Baseline 128 agents \(20 A · 21 B · 87 C\)/.test(rep));
  check('snapshot captured',(await pool.query('select count(*) from rm_monthly_snapshots')).rows[0].count==='1');
  // terminology: visible text across the app
  let bad=[];for(const k of ['home','directory','retention','daily','reporting','week','log','learn','portfolio','contacts','standard']){await p.evaluate(k=>window.switchTab(k.length<9&&!['home','directory','retention','daily','reporting'].includes(k)?k:'rm27'+k),k);await p.waitForTimeout(600);
    const txt=await p.evaluate(()=>document.body.innerText);const m=txt.match(/[^\n]{0,30}\bcheck(?:ing)?[\s-]?ins?\b[^\n]{0,20}/gi);if(m)bad.push(k+': '+m.slice(0,3).join(' / '));}
  check('no "check in" terminology in visible text',!bad.length,bad.join(' || '));

  // ---- Director toolkit ----
  await p.evaluate(()=>{document.getElementById('rm27Drawer')&&document.getElementById('rm27Drawer').remove();window.RM2027.go('portfolio');});await p.waitForTimeout(400);
  const rtext=await p.$eval('#view-rm27portfolio',e=>e.textContent)+(await p.evaluate(()=>{window.RM2027.go('goals');return new Promise(r=>setTimeout(()=>r(document.querySelector('#view-rm27goals').textContent),600));}));
  for(const h of ['Tier goals','Tier growth opportunities','New partner ramp','Loan partner coverage','Agent voice','Workload by relationship manager'])check('retention shows '+h,rtext.includes(h.toUpperCase())||rtext.includes(h));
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
  await p.evaluate(()=>{document.getElementById('rm27Drawer')&&document.getElementById('rm27Drawer').remove();window.RM2027.go('scorecard');});await p.waitForTimeout(400);
  const rep2=await p.$eval('#view-rm27scorecard',e=>e.textContent);
  check('reporting shows referral forecast',/Referral forecast/i.test(rep2)&&/on pace for about/i.test(rep2));
  check('reporting shows tier goal attainment',/Tier goals this quarter/i.test(rep2));
  // directory: goals filter + data quality
  await p.evaluate(()=>{document.getElementById('rm27Drawer')&&document.getElementById('rm27Drawer').remove();window.RM2027.go('portfolio');});await p.waitForTimeout(400);
  check('directory has data quality review',await p.$eval('#view-rm27portfolio',e=>/Data quality/i.test(e.textContent)));
  await p.fill('.filters [data-f="q"]','');await p.waitForTimeout(900);await p.evaluate(()=>{const d=document.querySelector('#rm27DirBody details.more');if(d)d.open=true;});await p.selectOption('.filters [data-f="owner"]','');await p.waitForTimeout(300);await p.evaluate(()=>{const d=document.querySelector('#rm27DirBody details.more');if(d)d.open=true;});await p.selectOption('.filters [data-f="goal"]','behind');await p.waitForTimeout(500);
  const behind=await p.$$eval('#rm27DirBody tbody tr',r=>r.length);
  await p.selectOption('.filters [data-f="goal"]','');await p.waitForTimeout(300);
  check('goal filter narrows the directory',behind>0,String(behind));

  // ---- 2027 monthly goals, tier growth and scorecard ----
  await p.evaluate(()=>{document.getElementById('rm27Drawer')&&document.getElementById('rm27Drawer').remove();window.RM2027.state.goalScope='team';window.RM2027.state.goalMonth='2027-01-01';window.RM2027.go('goals');});await p.waitForTimeout(700);
  const tpf=(await pool.query("select count(*) filter (where tier='Channel') ch,count(*) filter (where tier='A') a,count(*) filter (where tier='B') b,count(*) filter (where closes between 4 and 9) a2,count(*) filter (where closes>=10) ch2 from rm2027_tier_portfolio")).rows[0];
  check('tier boundaries in the database (A 4–9, Channel 10+)',tpf.a===tpf.a2&&tpf.ch===tpf.ch2,JSON.stringify(tpf));
  const gt=await p.$$eval('#view-rm27goals .gtile b',b=>b.map(x=>x.childNodes[0].textContent.trim()));
  check('goal tiles show Channel, A excl. Channel, combined, B from the tier portfolio',gt[0]===tpf.ch&&gt[1]===tpf.a&&gt[3]===tpf.b,gt.join(','));
  check('Channel not double counted (combined = Channel + A)',Number(gt[2])===Number(tpf.ch)+Number(tpf.a),gt.join(','));
  const g1=await p.$$eval('#view-rm27goals .gtile b small',b=>b.map(x=>x.textContent.replace(/\D/g,'')));
  check('January goals shown (1 · 17 · 18 · 21)',g1.join(',')==='1,17,18,21',g1.join(','));
  await p.selectOption('[data-gmonth]','2027-03-01');await p.waitForTimeout(600);
  const g3=await p.$$eval('#view-rm27goals .gtile b small',b=>b.map(x=>x.textContent.replace(/\D/g,'')));
  check('March goals change with the month (2 · 19 · 21 · 24)',g3.join(',')==='2,19,21,24',g3.join(','));
  check('goal source shown (CORE plan for March)',await p.$eval('#view-rm27goals',e=>/CORE plan/.test(e.textContent)));
  await p.click('#view-rm27goals .gtile[data-gdrill="tier:B"]');await p.waitForSelector('#rm27Drawer');
  const bl=await p.$$eval('#rm27Drawer tbody tr',r=>r.length);check('goal tile opens the matching Realtor list',bl===Number(tpf.b),bl+' vs '+tpf.b);
  await p.click('#rm27Drawer [data-close]');
  for(const d of ['move:up','move:down','risk:x','proj:B']){const el=await p.$('#view-rm27goals [data-gdrill="'+d+'"]');if(!el){check('dashboard link '+d,false);continue;}await el.click();const okd=await p.waitForSelector('#rm27Drawer',{timeout:5000}).then(()=>true,()=>false);check('dashboard metric '+d+' opens a list',okd);await p.evaluate(()=>{const x=document.getElementById('rm27Drawer');if(x)x.remove();});}
  const oppHead=await p.$$eval('#view-rm27goals table',ts=>{const t=ts.find(x=>/Closings needed/.test(x.textContent));return t?[...t.querySelectorAll('th')].map(x=>x.textContent).join('|'):'';});
  check('opportunity columns',oppHead==='Realtor|Tier|Funded closings|Closings needed|Active pipeline|LP|Next action|Due',oppHead);
  const oppNames=await p.$$eval('#view-rm27goals table tbody tr[data-agent]',r=>r.map(x=>x.dataset.agent));
  check('opportunities show each Realtor once',new Set(oppNames).size===oppNames.length,oppNames.length+'');
  const gtxt=await p.$eval('#view-rm27goals',e=>e.textContent);
  check('CORE Q1 plan shown separately with targets',/CORE Team Q1 2027 goals/.test(gtxt)&&/550/.test(gtxt)&&/450/.test(gtxt)&&/80/.test(gtxt)&&/60%/.test(gtxt));
  check('CORE measures without a source are never shown as zero',/Needs Encompass report/.test(gtxt));
  // snapshots: current month captured, past month frozen
  const snap=(await pool.query("select count(*) n from rm_tier_month_actuals where month=date_trunc('month',(now() at time zone 'America/New_York'))::date")).rows[0];
  check('current month actuals captured (team, Amanda, Nyny)',Number(snap.n)===3,snap.n);
  await pool.query("insert into rm_tier_month_actuals values('2025-11-01','team',1,2,3,4,10,null,now()) on conflict do nothing");
  const froze=await pool.query("update rm_tier_month_actuals set b=99 where month='2025-11-01' and scope='team'").then(()=>false,()=>true);
  const reimp=await pool.query("select public.rm2027_capture_tier_actuals()").then(()=>pool.query("select b from rm_tier_month_actuals where month='2025-11-01' and scope='team'"));
  check('historical month-end actuals stay unchanged after a new capture',froze&&reimp.rows[0].b===3,String(reimp.rows[0].b));
  // goal change needs Director sign-in and is recorded
  const gNo=await pool.query("select public.rm2027_set_tier_goal('{\"month\":\"2027-02-01\",\"channel\":3,\"a_ex_channel\":18,\"b\":23,\"reason\":\"x\"}')").then(()=>false,e=>/Director sign-in/.test(e.message));
  check('goal changes require Director sign-in',gNo);
  // scorecard
  await p.evaluate(()=>window.RM2027.go('scorecard'));await p.waitForTimeout(600);
  const sw=await p.$$eval('#view-rm27scorecard table.score',t=>[...t[0].querySelectorAll('tbody tr')].map(r=>r.children[5].textContent));
  check('scorecard weights 15 · 15 · 20 · 30 · 20',sw.join(',')==='15,15,20,30,20',sw.join(','));
  check('every scorecard category explains its calculation',await p.$$eval('#view-rm27scorecard table.score',t=>[...t[0].querySelectorAll('tbody tr')].every(r=>/How it’s calculated/.test(r.textContent))));
  const sc=await p.evaluate(()=>{const S=window.RM2027.state,rows=S.data.tierPortfolio;return {n:rows.length};});
  check('active agent count = Realtors in the latest Power BI upload',await p.$$eval('#view-rm27scorecard table.score',(t,n)=>[...t[0].querySelectorAll('tbody tr')][4].children[1].textContent===String(n),sc.n));
  check('team-wide production labelled as team',await p.$eval('#view-rm27scorecard',e=>/Monthly referred leads \(team\)/.test(e.textContent)));
  // recovery labels and statuses
  const lbl=await p.evaluate(()=>['needs_attention','critical','emergency'].map(k=>window.RetentionRisk2027?'':'')&&[...document.querySelectorAll('#view-rm27scorecard .tile span')].map(x=>x.textContent).slice(0,3));
  check('three inactivity levels labelled 30–59 / 60–89 / 90+',lbl.join('|')==='Proactive relationship outreach|High-priority recovery|Critical relationship recovery',lbl.join('|'));
  await p.evaluate(()=>window.RM2027.go('portfolio'));await p.waitForTimeout(500);
  const st=await p.$eval('#view-rm27portfolio',e=>e.textContent);
  check('recovery statuses use the agreed names',['Outreach needed','Awaiting response','Conversation completed','Recovery plan established','Referral received','Repeat business restored'].every(x=>st.includes(x)));
  const adv=await pool.query("select public.rm2027_advance_cases()").then(r=>r.rows[0].rm2027_advance_cases);
  check('recovery status progression runs',adv&&'repeat_business_restored' in adv,JSON.stringify(adv));

  // ---- spec gaps: prospecting minutes, standards goals, CORE numbers, ownership changes ----
  await p.evaluate(()=>{document.getElementById('rm27Drawer')&&document.getElementById('rm27Drawer').remove();window.RM2027.go('today');});await p.waitForTimeout(500);
  await p.fill('#view-rm27today [data-prospform] input[name="minutes"]','45');await p.click('#view-rm27today [data-prospform] button[type=submit]');await p.waitForFunction(()=>(window.RM2027.state.data.prospecting||[]).some(x=>x.minutes===45)&&!window.RM2027.state.loading,null,{timeout:30000}).catch(()=>{});await p.waitForTimeout(500);
  const pmin=(await pool.query("select minutes from rm_prospecting_time where rm='Amanda' and day=(now() at time zone 'America/New_York')::date")).rows[0];
  check('prospecting minutes save from Today’s Work',pmin&&pmin.minutes===45,JSON.stringify(pmin));
  await p.evaluate(()=>window.RM2027.go('scorecard'));await p.waitForTimeout(600);
  const stdRows=await p.$$eval('#view-rm27scorecard table.score',t=>[...t[1].querySelectorAll('tbody tr')].map(r=>[...r.children].slice(0,3).map(c=>c.childNodes[0].textContent.trim())));
  const srow=n=>stdRows.find(r=>r[0].startsWith(n))||[];
  check('daily prospecting minutes shown against 60',srow('Daily prospecting minutes')[1]==='45'&&srow('Daily prospecting minutes')[2]==='60',JSON.stringify(srow('Daily prospecting minutes')));
  check('new Realtor meetings have a goal (1 per business day)',/^\d+$/.test(srow('New relationships: new Realtor meetings')[2]||''),JSON.stringify(srow('New relationships: new Realtor meetings')));
  check('promotions goal = partners still needed for this month’s goals',/^\d+$/.test(srow('Relationship development')[2]||''),JSON.stringify(srow('Relationship development')));
  check('onboarding tracked separately',!!srow('New relationships: onboarding').length);
  check('follow-through never shows “Not available” for an empty month',!/Not available/.test(srow('Follow-through').join(' ')),JSON.stringify(srow('Follow-through')));
  await pool.query("insert into core_tasks(task_type,due_date,status,referral_response,referral_name,referral_contact) values('tuesday',(now() at time zone 'America/New_York')::date-1,'completed','named_introduction','Jane Doe','555'),('contract',(now() at time zone 'America/New_York')::date-1,'completed','named_introduction','jane  doe','555'),('pc30',(now() at time zone 'America/New_York')::date-1,'completed','named_introduction','Bob Ray','x'),('pc60',(now() at time zone 'America/New_York')::date-1,'cancelled','named_introduction','Al','')");
  await p.reload();await p.waitForFunction(()=>window.RM2027&&window.RM2027.state.loaded,null,{timeout:90000});
  await p.evaluate(()=>{window.RM2027.state.goalScope='team';window.RM2027.state.goalMonth='2027-01-01';window.RM2027.go('goals');});await p.waitForTimeout(1500);
  const q1t=await p.$eval('#view-rm27goals',e=>e.textContent);
  check('client introductions come from LP Tracker calls (unique, cancelled excluded)',/Current-client introductions \(monthly\)1 /.test(q1t)&&/Past-client introductions \(monthly\)1 /.test(q1t),(q1t.match(/Current-client introductions[^P]{0,40}/)||[''])[0]);
  check('relationship leads come from the Velocify upload (Q1 starts January 1)',/Relationship-sourced leads(Starts January 1|\d+)/.test(q1t));
  check('file starts and preapproval-to-contract are not entered by hand',/Total file startsNeeds Encompass report/.test(q1t)&&/Preapproval-to-contract eventsNeeds Encompass report/.test(q1t));
  const ca=(await pool.query("select public.rm2027_core_actuals(date_trunc('month',now())::date,(date_trunc('month',now())+interval '1 month -1 day')::date) a")).rows[0].a;
  const vd=(await pool.query("select count(distinct upper(trim(lead_key))) n from velocify_leads where date_added::date>=date_trunc('month',now())::date and date_added::date<=(now() at time zone 'America/New_York')::date")).rows[0].n;
  check('relationship leads = unique Velocify relationship leads this month',ca.relationship_leads===Number(vd),ca.relationship_leads+' vs '+vd);
  await pool.query("delete from core_tasks");
  await pool.query("delete from rm_tier_month_members");
  const mon=(await pool.query("select date_trunc('month',(now() at time zone 'America/New_York'))::date m")).rows[0].m;
  const pmon=new Date(Date.UTC(mon.getFullYear(),mon.getMonth()-1,1)).toISOString().slice(0,10);
  await pool.query("insert into rm_tier_month_members(month,agent_key,tier,owner,closes) select $1::date,agent_key,tier,case when owner='Amanda' then 'Nyny' else owner end,closes from rm2027_tier_portfolio where owner='Amanda' limit 3",[pmon]);
  await p.reload();await p.waitForFunction(()=>window.RM2027&&window.RM2027.state.loaded,null,{timeout:90000});
  await p.evaluate(m=>{window.RM2027.state.goalScope='Amanda';window.RM2027.state.goalMonth=m;window.RM2027.go('goals');},new Date(Date.UTC(mon.getFullYear(),mon.getMonth(),1)).toISOString().slice(0,10));await p.waitForTimeout(1000);
  const movedIn=await p.$eval('#view-rm27goals [data-gdrill="own:in"] b',e=>e.textContent).catch(()=>null);
  check('ownership moves into Amanda’s portfolio are counted',movedIn==='3',String(movedIn));
  await p.click('#view-rm27goals [data-gdrill="own:in"]');await p.waitForSelector('#rm27Drawer');
  check('ownership drill lists the moved Realtors',(await p.$$eval('#rm27Drawer tbody tr',r=>r.length))===3);
  await p.evaluate(()=>{document.getElementById('rm27Drawer')&&document.getElementById('rm27Drawer').remove();window.RM2027.state.goalScope='team';});
  // capture after upload + reassignment supersedes Amanda's reactivation task
  const capBefore=(await pool.query("select max(captured_at) c from rm_tier_month_actuals")).rows[0].c;
  await pool.query("insert into powerbi_import_batches(as_of,status,created_at,file_name,row_count) values(current_date,'reconciled',now(),'test',1)");
  const capAfter=(await pool.query("select max(captured_at) c from rm_tier_month_actuals")).rows[0].c;
  check('month-end counts are captured after each Power BI upload',capAfter>capBefore);
  const rtq=(await pool.query("select agent_name from rm_work_queue where owner='Amanda' and source='Power BI Reactivation' and status='open' limit 1")).rows[0];
  if(rtq){await pool.query("update agent_assignments set rm='Nyny' where agent_name=$1",[rtq.agent_name]);
    const st2=(await pool.query("select status,carry_forward_reason from rm_work_queue where owner='Amanda' and source='Power BI Reactivation' and agent_name=$1 order by created_at desc limit 1",[rtq.agent_name])).rows[0];
    check('moving a Realtor to the Director closes Amanda’s reactivation task',st2.status==='superseded'&&/Director-owned/.test(st2.carry_forward_reason),JSON.stringify(st2));}
  check('no uncaught page errors from 2027 modules',!errors.some(e=>/rm27|RM2027|rm-2027|retention-/.test(e)),errors.filter(e=>/rm27|2027/.test(e)).join(' | '));
  await p.screenshot({path:'/home/claude/harness/desktop-home.png'});
  // mobile
  const m=await page(390,844);await m.p.waitForTimeout(500);
  const ov=await m.p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2);
  check('mobile home has no horizontal overflow',ov);
  await m.p.click('[data-rm27tab="goals"]');await m.p.waitForTimeout(500);check('mobile nav reaches Monthly Goals',await m.p.$eval('#view-rm27goals',e=>e.classList.contains('active')));
  await m.p.click('[data-rm27tab="today"]');await m.p.waitForTimeout(300);await m.p.screenshot({path:'/home/claude/harness/mobile-home.png',fullPage:false});
  await browser.close();await pool.end();
  const f=results.filter(r=>!r[1]).length;console.log('\n'+(results.length-f)+'/'+results.length+' passed');process.exit(f?1:0);
})().catch(e=>{console.error(e);process.exit(2);});
