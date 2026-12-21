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
