const assert=require('node:assert/strict'),test=require('node:test'),vm=require('node:vm'),fs=require('node:fs');
const src=fs.readFileSync(require.resolve('../ui/daily-execution-coaching.js'),'utf8');
const start=src.indexOf("const coreNames="),end=src.indexOf('\nlet rmImportSummary',start);
function setup({read,portfolio,morning=async()=>({rows:[{Category:'Follow-up','Agent / Item':'Verified partner'}]})}){
 const paints=[],status={textContent:''},els={execSourceStatus:status,rm350Workboard:{classList:{add(){},remove(){}}},execCategoryGrid:{children:[1]}};
 const ctx={console:{warn(){}},AbortController,setTimeout:(fn,ms)=>{const id=setTimeout(fn,ms/1000);id.unref();return id},clearTimeout,document:{hidden:true},
  $:id=>els[id],window:{rmV440GetPortfolioData:portfolio,rmV462LoadMorningRows:morning},
  sbFetch:read,COACHING_START:'2026-11-09',iso:()=> '2026-12-08',addDays:()=> '2026-12-29',mount(){},activeFor(){return []},render(){paints.push({activities:[...ctx.activities],queue:[...ctx.queue],fullVerified:ctx.fullVerified,work:[...ctx.fullWork]})},
  paintWaiting(){},refreshBusinessResults:async()=>{},blocks:[],activities:[],queue:[],completedQueue:[],outreachProfiles:[],sourceWarnings:[],supplementVerified:{},supplementDay:null,fullWork:[],fullVerified:false,loaded:false,working:false,lastVerifiedRefresh:null};
 vm.createContext(ctx);
 // Use a controlled substitute for the DOM painter; test the same actual refresh orchestration.
 const block=src.slice(start,end).replace(/function paintWaiting\([\s\S]*?\nfunction refresh\(/,'function refresh(');
 vm.runInContext(block+';this.refresh=refresh;',ctx);return {ctx,paints,status};
}
test('verified primary activity renders without waiting for slow portfolio work',async()=>{
 let release;const pending=new Promise(r=>release=r);
 const {ctx,paints}=setup({read:async p=>p.startsWith('amanda_activities')?[{id:42,agent_name:'Test'}]:[],portfolio:()=>pending});
 const refresh=ctx.refresh(true);
 await new Promise(r=>setImmediate(r));
 assert.ok(paints.length>=1);assert.equal(paints[0].activities[0].id,42);assert.equal(paints[0].fullVerified,false);
 release({rows:[],partnerSignalSource:{verified:true}});await refresh;
 assert.equal(paints.at(-1).fullVerified,true);
});
test('all sources fail without fabricating empty activity/assignment counts',async()=>{
 let message='';
 const {ctx,paints}=setup({read:async()=>{throw Error('offline')},portfolio:()=>{throw Error('must not start portfolio')}});
 ctx.paintWaiting=text=>{message=text};
 await ctx.refresh(true);
 assert.equal(paints.length,0);assert.match(message,/unavailable/i);assert.equal(ctx.working,false);
});
test('slow read has a deadline without blocking other reads',async()=>{
 const {ctx,paints}=setup({read:async p=>p.startsWith('amanda_activities')?[{id:42}]:p.includes('status=eq.open')?new Promise(()=>{}):[],portfolio:async()=>({rows:[],partnerSignalSource:{verified:true}})});
 const hold=setTimeout(()=>{},100);
 try{await ctx.refresh(true);assert.ok(paints.length);assert.ok(ctx.sourceWarnings.includes('Outstanding assignments'));assert.equal(ctx.working,false)}finally{clearTimeout(hold)}
});
test('shared GETs coalesce, isolate result objects, and never reuse pre-write reads',async()=>{
 const html=fs.readFileSync(require.resolve('../index.html'),'utf8');
 const source=html.slice(html.indexOf('const rmInFlightReads='),html.indexOf('async function sbFetchRequest('));
 const pending=[];let calls=0;
 const ctx={structuredClone,JSON,sbFetchRequest:(path,opts)=>{calls++;return new Promise((resolve,reject)=>pending.push({resolve,reject,opts}))}};
 vm.createContext(ctx);vm.runInContext(source+';this.read=sbFetch;',ctx);
 const a=ctx.read('activity'),b=ctx.read('activity');assert.equal(calls,1);
 pending[0].resolve([{id:1}]);const [aa,bb]=await Promise.all([a,b]);aa[0].id=9;assert.equal(bb[0].id,1);
 await new Promise(r=>setImmediate(r));const old=ctx.read('activity');const write=ctx.read('activity',{method:'PATCH'});const fresh=ctx.read('activity');assert.equal(calls,4);
 pending[1].resolve([]);pending[2].resolve({});pending[3].resolve([{id:2}]);await Promise.all([old,write]);assert.equal((await fresh)[0].id,2);
 const custom=ctx.read('activity',{headers:{Authorization:'custom'}});assert.equal(calls,5);pending[4].resolve([]);await custom;
});
test('campaigns and follow-ups survive portfolio failure independently',async()=>{
 const {ctx,paints}=setup({read:async()=>[],portfolio:async()=>{throw Error('slow portfolio')},morning:async()=>({verified:{followups:true,campaigns:true},rows:[{Category:'4-Week Campaign','Agent / Item':'Agent'},{Category:'Follow-up','Agent / Item':'Partner'}]})});
 await ctx.refresh(true);
 assert.equal(ctx.supplementVerified.campaigns,true);
 assert.equal(ctx.supplementVerified.followups,true);
 assert.equal(ctx.fullVerified,false);
 assert.equal(paints.at(-1).work.length,2);
});
test('verified transaction calls remain the next action during a partial refresh',()=>{
 const source=src.slice(src.indexOf('let nextPriorityContext='),src.indexOf('function paintImportedCallCounters()'));
 const nodes=Object.fromEntries(['execNextBestTitle','execNextBestHint','execNextBestGo'].map(x=>[x,{}]));
 let route='';
 const ctx={loaded:true,$:id=>nodes[id],readTuesdayOutstanding:()=>0,rmImportSummary:{contract:{outstanding:8}},openManagementTemplate:k=>route=k};
 vm.createContext(ctx);vm.runInContext(source+';this.paint=paintNextPriority;',ctx);ctx.paint(0,0,0,0);
 assert.equal(nodes.execNextBestTitle.textContent,'Complete new contract calls');
 assert.equal(nodes.execNextBestHint.textContent,'8 calls outstanding');
 nodes.execNextBestGo.onclick();assert.equal(route,'contract');
});
