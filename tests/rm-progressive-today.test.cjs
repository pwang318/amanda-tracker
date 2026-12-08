const assert=require('node:assert/strict'),test=require('node:test'),vm=require('node:vm'),fs=require('node:fs');
const src=fs.readFileSync(require.resolve('../ui/daily-execution-coaching.js'),'utf8');
const start=src.indexOf("const coreNames="),end=src.indexOf('\nlet rmImportSummary',start);
function setup({read,portfolio}){
 const paints=[],status={textContent:''},els={execSourceStatus:status,rm350Workboard:{classList:{add(){},remove(){}}},execCategoryGrid:{children:[1]}};
 const ctx={console:{warn(){}},AbortController,setTimeout:(fn,ms)=>{const id=setTimeout(fn,ms>=30000?5000:ms/1000);id.unref();return id},clearTimeout,document:{hidden:true},
  $:id=>els[id],window:{rmV440GetPortfolioData:portfolio,rmV462LoadMorningRows:async()=>({rows:[{'Agent / Item':'Verified partner'}]})},
  sbFetch:read,COACHING_START:'2026-11-09',iso:()=> '2026-12-08',addDays:()=> '2026-12-29',mount(){},render(){paints.push({activities:[...ctx.activities],queue:[...ctx.queue],fullVerified:ctx.fullVerified})},
  paintWaiting(){},refreshBusinessResults:async()=>{},blocks:[],activities:[],queue:[],completedQueue:[],sourceWarnings:[],fullWork:[],fullVerified:false,loaded:false,working:false,lastVerifiedRefresh:null};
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
 assert.equal(paints.length,1);assert.equal(paints[0].activities[0].id,42);assert.equal(paints[0].fullVerified,false);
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
test('slow read has a deadline and aborts without blocking other reads',async()=>{
 const {ctx,paints}=setup({read:async p=>p.startsWith('amanda_activities')?[{id:42}]:p.includes('status=eq.open')?new Promise(()=>{}):[],portfolio:async()=>({rows:[],partnerSignalSource:{verified:true}})});
 const hold=setTimeout(()=>{},100);
 try{await ctx.refresh(true);assert.ok(paints.length);assert.ok(ctx.sourceWarnings.includes('Outstanding assignments'));assert.equal(ctx.working,false)}finally{clearTimeout(hold)}
});
