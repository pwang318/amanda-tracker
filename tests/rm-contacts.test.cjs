// Contacts section (Realtor Relationships): markup keeps the ids the shared pop-ups and search rely on.
const assert=require('assert'),fs=require('fs'),vm=require('vm'),path=require('path');
const root=path.join(__dirname,'..');
const src=fs.readFileSync(path.join(root,'ui','rm-contacts-2027.js'),'utf8');
const win={document:{getElementById:()=>null,querySelectorAll:()=>[],readyState:'complete',addEventListener(){}}};win.window=win;
vm.runInContext(src,vm.createContext(Object.assign(win,{allContacts:[],activityOnlyContacts:[],console,setTimeout,Promise,JSON,Map,Set,Array,Object,String,Number,Date,URL,Blob})));
const C=win.RM27Contacts;assert.ok(C&&typeof C.html==='function'&&typeof C.open==='function'&&typeof C.finishOpen==='function','module exposed');
const h=C.html();
for(const id of ['rm27Contacts','contactsSearch','contactsFilter','contacts-list','contactsDupeBanner','rmContactManage','rmV468SelectAllShown','rmV468DeleteSelectedBtn'])assert.ok(h.includes('id="'+id+'"'),'has #'+id);
assert.ok(/openAddAgentModal\(\)/.test(h),'Add agent button');
assert.ok(!/check[ -]?in/i.test(h),'no "check in" wording');
for(const fn of ['rmV468SelectShown','rmV468ClearSelection','rmV468ToggleProfile','rmV468DeleteSelected','rmV468DeleteCurrentProfile','filterContacts','renderContacts'])assert.equal(typeof win[fn],'function',fn+' defined');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
assert.ok(!html.includes('id="view-contacts"'),'old Contacts screen removed');
for(const fn of ['quickLogBuddyAsk','quickLogBuddyIntro','openPortfolioNotes','openContactsEdit','saveContactModal','openAddAgentModal','loadContactsOnce'])assert.ok(new RegExp('function '+fn+'\\(').test(html),fn+' still shared in index.html');
console.log('rm-contacts: all checks passed');

const fixtures=[
 {agent_name:'Zoe Adams',display_name:'Zoe Adams',tier:'C',lp:'Said',owner:'Amanda',category:'healthy'},
 {agent_name:'Amy Young',display_name:'Amy Young',tier:'Channel',lp:'Gavin',owner:'Nyny',category:'critical'},
 {agent_name:'Ben King Jr.',display_name:'Ben King Jr.',tier:'A',lp:'Gavin',owner:'Amanda',category:'healthy'},
 {agent_name:'Cal Doe',display_name:'Cal Doe',tier:null,lp:'Unassigned',owner:'Unassigned',category:'healthy'}
];
const byName=c=>c.display_name||c.agent_name, ownership=c=>({lp:c.lp,rm:c.owner});
const ordered=(mode)=>Array.from(C._test.sortContactRows(fixtures,mode,byName,ownership),c=>c.agent_name).join('|');
assert.equal(ordered('first'),'Amy Young|Ben King Jr.|Cal Doe|Zoe Adams');
assert.equal(ordered('first-desc'),'Zoe Adams|Cal Doe|Ben King Jr.|Amy Young');
assert.equal(ordered('last'),'Zoe Adams|Cal Doe|Ben King Jr.|Amy Young');
assert.equal(ordered('last-desc'),'Amy Young|Ben King Jr.|Cal Doe|Zoe Adams');
assert.equal(ordered('tier'),'Amy Young|Ben King Jr.|Zoe Adams|Cal Doe');
assert.equal(ordered('lp'),'Amy Young|Ben King Jr.|Zoe Adams|Cal Doe');
assert.equal(ordered('rm'),'Ben King Jr.|Zoe Adams|Amy Young|Cal Doe');
assert.equal(fixtures[0].agent_name,'Zoe Adams','source rows stay untouched');
const app=fs.readFileSync(path.join(root,'ui','rm-2027-app.js'),'utf8');
const dir=app.slice(app.indexOf('const DIR_SORTS='),app.indexOf('function opt(v,l,sel)'));
const state={data:{signals:fixtures},planBy:new Map()};
const dc={nm:String,Risk:{CATEGORIES:{healthy:{rank:2},critical:{rank:0}}},localStorage:{getItem:()=> 'last'},S:state,inScope:()=>true,key:s=>String(s).toLowerCase()};
vm.createContext(dc);vm.runInContext(dir+'\nthis.result={F,dirRows,compareDir};',dc);
const D=dc.result;
assert.equal(D.F.sort,'last','restore saved directory sort');
const names=mode=>{D.F.sort=mode;return Array.from(D.dirRows(),s=>s.agent_name).join('|');};
assert.equal(names('name'),'Amy Young|Ben King Jr.|Cal Doe|Zoe Adams');
assert.equal(names('name-desc'),'Zoe Adams|Cal Doe|Ben King Jr.|Amy Young');
assert.equal(names('last'),'Zoe Adams|Cal Doe|Ben King Jr.|Amy Young');
assert.equal(names('last-desc'),'Amy Young|Ben King Jr.|Cal Doe|Zoe Adams');
assert.equal(names('tier'),'Amy Young|Ben King Jr.|Zoe Adams|Cal Doe');
assert.equal(names('lp'),'Amy Young|Ben King Jr.|Zoe Adams|Cal Doe');
assert.equal(names('owner'),'Ben King Jr.|Zoe Adams|Amy Young|Cal Doe');
assert.equal(names('risk'),'Amy Young|Ben King Jr.|Cal Doe|Zoe Adams');
D.F.lp='Gavin';assert.equal(names('name-desc'),'Ben King Jr.|Amy Young','sorting respects existing LP filter');
assert.equal(fixtures.length,4,'directory never changes agent count');
console.log('PASS relationship directory and contact sorting: alphabetical, last name, tier and ownership');
