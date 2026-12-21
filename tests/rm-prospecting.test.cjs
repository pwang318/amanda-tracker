// Prospect list section (Today's Work): keeps the element ids the shared prospect code and the upload rely on.
const assert=require('assert'),fs=require('fs'),vm=require('vm'),path=require('path');
const root=path.join(__dirname,'..');
const src=fs.readFileSync(path.join(root,'ui','rm-prospecting-2027.js'),'utf8');
const win={document:{getElementById:()=>null,createElement:()=>({set innerHTML(v){this._h=v;},get firstElementChild(){return {addEventListener(){},open:false,isConnected:false,_h:this._h};}})}};win.window=win;
vm.runInContext(src,vm.createContext(Object.assign(win,{console,setTimeout,Promise,JSON})));
const P=win.RM27Prospecting;assert.ok(P&&['html','attach','open','paint','busy'].every(k=>typeof P[k]==='function'),'module exposed');
assert.equal(P.html(),'<div id="rm27ProspectSlot"></div>');
assert.equal(P.busy(),false,'nothing typed → background refresh allowed');
const m=src.match(/const INNER=(".*?");\n/s);assert.ok(m,'markup present');const inner=JSON.parse(m[1]);
for(const id of ['ps-total','ps-due','ps-dnc','ps-nfm','addProspectForm','np-name','np-phone','np-status','np-followup','saveProspectBtn','pipelineSearch','pipelineFilter','prospectList'])assert.ok(inner.includes('id="'+id+'"'),'has #'+id);
assert.ok(inner.includes('rm-prospect-title'),'upload manager anchor');
assert.ok(!/check[ -]?in/i.test(inner),'no "check in" wording');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
assert.ok(!html.includes('id="view-pipeline"'),'old Prospecting screen removed');
assert.ok(/function ensure\(\)\{const v=document\.getElementById\('rm27ProspectBody'\)/.test(html),'upload manager mounts in the new section');
assert.ok(/const h=document\.getElementById\('rmNewAgentCallRows'\)\|\|document\.createElement\('div'\);/.test(html),'call queue still computed when the list is closed');
for(const fn of ['saveProspect','editProspect','toggleAddForm','loadPipeline','unmarkDNC'])assert.ok(new RegExp('function '+fn+'\\(').test(html),fn+' still shared');
console.log('rm-prospecting: all checks passed');
