'use strict';
// One live channel tells every open screen that saved records changed; bursts are combined and caches cleared first.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8');
const script=html.match(/<script id="rm-shared-live-watch">([\s\S]*?)<\/script>/)[1];
let timers=new Map(),n=0,events=[],invalidated=0,tables=[],handler;
const channel={on(_,f,h){tables.push(f.table);handler=h;return channel},subscribe(){return channel}};
const window={supabase:{createClient:()=>({channel:()=>channel})},addEventListener(){},dispatchEvent:e=>{assert(invalidated>0,'cached reads are cleared before screens reload');events.push(e.type)}};
vm.runInNewContext(script,{window,document:{readyState:'complete'},console,SB_URL:'x',SB_KEY:'y',rmInvalidateReads:()=>invalidated++,CustomEvent:class{constructor(t){this.type=t}},setTimeout:f=>(timers.set(++n,f),n),clearTimeout:i=>timers.delete(i)});
for(const t of ['agent_profiles','agent_assignments','amanda_activities','rm_day_blocks','powerbi_import_log'])assert(tables.includes(t),t+' is watched');
for(let i=0;i<200;i++)handler();
assert.equal(timers.size,1,'an upload of many rows causes one refresh');[...timers.values()].forEach(f=>f());
assert.deepEqual(events,['rm-shared-data-changed']);
assert.equal((html.match(/createClient\(/g)||[]).length,1,'one live connection only');
console.log('RM shared sync PASS');
