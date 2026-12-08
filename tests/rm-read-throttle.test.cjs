const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8'),src=html.slice(html.indexOf('const rmInFlightReads='),html.indexOf('async function sbFetchRequest('));
let active=0,max=0,started=[],tasks=new Map();
const context={structuredClone,JSON,Date,sbFetchRequest(path,options){started.push(path);if(options.method==='PATCH')return Promise.resolve({saved:true});active++;max=Math.max(active,max);return new Promise((resolve,reject)=>tasks.set(path,{resolve(value){active--;resolve(value)},reject(e){active--;reject(e)}}))}};
vm.createContext(context);vm.runInContext(src+';this.read=sbFetch;this.invalidate=rmInvalidateReads;',context);
const tick=()=>new Promise(r=>setImmediate(r));
(async()=>{
 const work=['a','b','c','background'].map(x=>context.read(x));
 const today=context.read('today',{priority:'today'});assert.deepEqual(started,['a','b','c']);
 tasks.get('a').resolve([]);await tick();assert.equal(started[3],'today');
 tasks.get('b').resolve([]);await tick();assert.equal(started[4],'background');
 for(const k of ['c','today','background'])tasks.get(k).resolve([]);await Promise.all([...work,today]);await tick();assert.equal(max,3);
 const key='agent_profiles?select=*';const first=context.read(key);tasks.get(key).resolve([{id:1}]);await first;await tick();
 const cached=await context.read(key);cached[0].id=7;assert.equal((await context.read(key))[0].id,1);assert.equal(started.filter(x=>x===key).length,1);
 await context.read('write',{method:'PATCH'});const fresh=context.read(key);tasks.get(key).resolve([{id:2}]);assert.equal((await fresh)[0].id,2);
 await tick();context.invalidate();const failed=context.read(key);tasks.get(key).reject(Error('timeout'));await assert.rejects(failed);await tick();const recovered=context.read(key);tasks.get(key).resolve([{id:3}]);assert.equal((await recovered)[0].id,3);
 console.log('RM read throttle PASS: max concurrency, Today priority, reference dedup/cache, post-write invalidation, failure recovery');
})().catch(e=>{console.error(e);process.exitCode=1});
