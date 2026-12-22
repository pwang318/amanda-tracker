/* RM workspace layout: keep existing live data/actions, remove duplicate legacy tool drawer. */
(function(){
'use strict';
if(document.getElementById('rmTodayCleanV5'))return;
const style=document.createElement('style');
style.id='rmTodayCleanV5';
style.textContent=[
 '#view-scorecard *{box-sizing:border-box;min-width:0}',
 '#view-scorecard h1,#view-scorecard h2,#view-scorecard p{overflow-wrap:break-word;word-break:normal;white-space:normal}',
 '#rmSharedPowerBiWarning{position:static!important;z-index:auto!important;white-space:normal!important;overflow-wrap:anywhere!important;line-height:1.45!important;max-width:100%!important}',
 'body:not([data-rm-tab="director"]) #rmSharedPowerBiWarning{display:none!important;visibility:hidden!important;pointer-events:none!important}',
].join('\n');
document.head.append(style);
})();

/* Grouped workspace navigation: original routes and actions remain authoritative. */
(function(){
'use strict';
const groups=[
 {key:'week',label:'Today',routes:['week']},
 {key:'log',label:'Log Activity',routes:['log','feed'],items:[['log','Log activity'],['feed','Activity history']]},
 {key:'tuesday',label:'Transactions',routes:['tuesday','txnimports'],items:[['tuesday','Tuesday updates'],['txnimports','Transaction imports'],['contract','New contract calls'],['ctc','CTC calls']]},
 {key:'portfolio',label:'My Partners',routes:['portfolio','growth-command','growth','history','face'],items:[['portfolio','Portfolio'],['growth-command','Protect & grow'],['face','Face time'],['history','Agent history'],['growth','Tier history']]},
 {key:'contacts',label:'Contacts',routes:['contacts']},
 {key:'pipeline',label:'Prospecting',routes:['pipeline','reconnect'],items:[['pipeline','New agents'],['reconnect','Reconnect']]},
 {key:'scorecard',label:'My Scorecard',routes:['scorecard']},
 {key:'standard',label:'Resources',routes:['standard','learn'],items:[['standard','Operating standard'],['learn','Scripts & training']]}
];
const style=document.createElement('style');style.id='rmGroupedWorkspaceCss';style.textContent=
'.tabs.rmGroupedNav>.tab:not([data-rm-main]),.tabs.rmGroupedNav>.nav-group-label{display:none!important}'+
'.tabs.rmGroupedNav>.tab[data-rm-main]{display:flex!important;min-height:42px!important;margin-bottom:3px!important}'+
'.tabs.rmGroupedNav>.tab[data-rm-main].rmGroupActive{background:#5942a5!important;color:#fff!important}'+
'.rmGroupSubnav{display:flex;flex-wrap:wrap;gap:5px;margin:0 0 14px;padding:6px;background:#f5f3f8;border:1px solid #e5e0ed;border-radius:9px;max-width:100%;box-sizing:border-box}'+
'.rmGroupSubnav button{font:inherit;font-size:12px;font-weight:600;color:#514367;background:transparent;border:0;border-radius:6px;padding:8px 11px;cursor:pointer;min-height:34px}'+
'.rmGroupSubnav button[aria-current="page"]{background:white;color:#352458;box-shadow:0 1px 3px #24184318}'+
'.rmGroupSubnav button:focus-visible{outline:2px solid #8060b0;outline-offset:2px}'+
'#view-portfolio .pf390-card{min-height:0!important;align-self:start!important}#view-portfolio .pf390-card-head{margin-bottom:8px!important}'+
'#view-portfolio .pf390-head-actions,#view-portfolio .pf390-action-banner{gap:8px!important}'+
'#view-portfolio .pf390-action-banner{padding:9px 12px!important}'+
'@media(max-width:600px){.rmGroupSubnav{gap:3px;margin-bottom:10px}.rmGroupSubnav button{font-size:11.5px;padding:7px 8px}}';
document.head.append(style);
const navFor=k=>document.querySelector(k==='face'?'.tabs .rmFaceTimeNav':k==='txnimports'?'.tabs .rm-txnimport-nav':'.tabs .tab[data-tab="'+k+'"]');
function go(k){
 if(k==='contract'||k==='ctc'){
  const open=()=>{const btn=[...document.querySelectorAll('#execCategoryGrid button')].find(b=>b.querySelector('span')?.textContent.trim()===(k==='contract'?'New contract calls':'CTC calls'));if(btn){btn.click();return true}return false};
  window.switchTab?.('week');if(!open())setTimeout(()=>{if(!open())window.alert('Call list is still loading. Open Today and refresh live activity.');},500);return;
 }
 const n=navFor(k);if(n){n.click();return}window.switchTab?.(k);
}
function mount(){
 const nav=document.querySelector('.tabs');if(!nav)return;
 nav.classList.add('rmGroupedNav');
 const route=document.body.dataset.rmTab||document.querySelector('.tabs .tab.active')?.dataset.tab||'week';
 const group=groups.find(g=>g.routes.includes(route));
 for(const g of groups){
  const n=navFor(g.key);if(!n)continue;
  n.dataset.rmMain=g.key;
  const label=n.querySelector('span:nth-child(2)');if(label&&label.textContent!==g.label)label.textContent=g.label;
  n.classList.toggle('rmGroupActive',g===group);
 }
 const view=document.getElementById('view-'+route)||document.querySelector('.view.active');
 document.querySelectorAll('.rmGroupSubnav').forEach(el=>{if(el.parentElement!==view||!group?.items)el.remove()});
 if(!view||!group?.items)return;
 let bar=view.querySelector(':scope > .rmGroupSubnav');
 if(!bar){bar=document.createElement('nav');bar.className='rmGroupSubnav';bar.setAttribute('aria-label',group.label+' sections');view.prepend(bar)}
 if(bar.dataset.group!==group.key){
  bar.dataset.group=group.key;bar.replaceChildren();
  for(const [key,label] of group.items){const btn=document.createElement('button');btn.type='button';btn.dataset.route=key;btn.textContent=label;btn.onclick=()=>go(key);bar.append(btn)}
 }
 for(const b of bar.children){if(b.dataset.route===route)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')}window.dispatchEvent(new Event('rm-outstanding-changed'));
}
let pending=false;function schedule(){if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;mount()})}
function start(){mount();window.addEventListener('rm-workspace-changed',schedule);window.addEventListener('rm-work-queue-changed',schedule);window.addEventListener('focus',schedule);[300,1200,3500,7000].forEach(ms=>setTimeout(mount,ms));}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
window.addEventListener('load',mount);window.addEventListener('rm-execution-plan-ready',mount);window.addEventListener('rm-growth-updated',mount);
document.addEventListener('click',()=>setTimeout(mount,50),true);
})();


/* Outstanding badges: reuse authoritative visible worklist statuses; never infer zero from missing data. */
(function(){
'use strict';
const css=document.createElement('style');css.textContent='.rmOutstandingBadge{display:inline-flex!important;align-items:center;justify-content:center;min-width:20px;padding:2px 6px;margin-left:auto;border-radius:12px;background:#fff0cc;color:#754400;font-size:11.5px;font-weight:750;line-height:1.4;white-space:nowrap}.rmOutstandingBadge[data-tone="overdue"]{background:#fee2e2;color:#991b1b}.rmOutstandingBadge[data-tone="unknown"]{background:#e9e8ec;color:#55515d}.rmOutstandingBadge[data-tone="done"]{background:#e0f3e6;color:#21633b}.rmGroupSubnav button .rmOutstandingBadge{margin-left:6px}.tabs.rmGroupedNav #rmV1TuesdayBadge{display:none!important}#rmDeskAssignmentDetails>summary .rmOutstandingBadge{margin-left:8px}';document.head.append(css);
const number=raw=>/^\d+$/.test(String(raw??'').trim())?Number(raw):null;
const statusFor=label=>{const b=[...document.querySelectorAll('#execCategoryGrid button, #execOtherWorklists [data-category]')].find(x=>x.querySelector('span')?.textContent.trim()===label);const t=b?.querySelector('strong')?.textContent.trim()||'';const m=t.match(/^(\d+)\s+(?:calls outstanding|outstanding|open)/i);return m?Number(m[1]):/^(?:✓\s*)?Complete$/i.test(t)?0:null};
function badge(el,value,tone='open',label='',showDone=false){
 if(!el)return;
 let b=el.querySelector(':scope > .rmOutstandingBadge');
 const display=value===null?'Check':value===0?(showDone?'✓':''):String(value);
 if(!display){b?.remove();return}
 if(!b){b=document.createElement('span');b.className='rmOutstandingBadge';el.append(b)}
 if(b.textContent!==display)b.textContent=display;
 b.dataset.tone=value===null?'unknown':value===0?'done':tone;
 const title=value===null?label+': unable to verify':value===0?label+': complete':label+': '+value+' outstanding';
 if(b.title!==title)b.title=title;
 b.setAttribute('aria-label',title);
}
function paint(){
 const tue=number(document.getElementById('rmV1TuesdayBadge')?.textContent);
 const contract=statusFor('New contract calls'),ctc=statusFor('CTC calls');
 const overdue=statusFor('Overdue commitments'),due=number(document.querySelector('#execDueList strong')?.textContent);
 const tx=[tue,contract,ctc];const known=tx.filter(n=>n!==null);const total=known.reduce((a,b)=>a+b,0);
 const nav=k=>document.querySelector('.tabs [data-rm-main="'+k+'"]');
 badge(nav('week'),overdue===null||due===null?null:overdue+due,overdue>0?'overdue':'open','Saved overdue commitments and due today');
 badge(nav('tuesday'),known.length===3?total:null,'open','Transaction calls and Tuesday updates');
 const txBadge=nav('tuesday')?.querySelector('.rmOutstandingBadge');if(txBadge&&known.length<3&&total>0){const v=total+'+';if(txBadge.textContent!==v)txBadge.textContent=v;txBadge.title=total+' verified outstanding; other counts unavailable';txBadge.setAttribute('aria-label',txBadge.title)}
 const accountQueue=statusFor('Portfolio attention reviews'),follow=statusFor('Relationship follow-ups'),campaign=statusFor('4-week campaigns');
 const account=number(document.querySelector('[data-pf390-work="attention"] .pf390-count')?.textContent);
 // My Partners is the portfolio, not the generic daily assignments queue. Only show its actual verified count.
 const portfolioBadge=el=>{if(!el)return;if(account===null){el.querySelector(':scope > .rmOutstandingBadge')?.remove();return}badge(el,account,'open','Partners needing attention')};
 portfolioBadge(nav('portfolio'));
 const sub=k=>document.querySelector('.rmGroupSubnav [data-route="'+k+'"]');
 badge(sub('tuesday'),tue,'open','Tuesday updates',true);badge(sub('contract'),contract,'open','New contract calls',true);badge(sub('ctc'),ctc,'open','CTC calls',true);
 portfolioBadge(sub('portfolio'));
 badge(document.querySelector('#rmDeskAssignmentDetails>summary'),overdue,'overdue','Overdue assignments');
 for(const [label,n] of [['Relationship follow-ups',follow],['4-week campaigns',campaign],['Weekly Realtor calls',statusFor('Weekly Realtor calls')],['Meetings and growth plans',statusFor('Meetings and growth plans')],['Portfolio attention reviews',accountQueue],['Tuesday transaction updates',tue],['New contract calls',contract],['CTC calls',ctc]]){
  const el=[...document.querySelectorAll('#execCategoryGrid button, #execOtherWorklists [data-category]')].find(x=>x.querySelector('span')?.textContent.trim()===label);
  if(el){el.classList.toggle('rmWorkOutstanding',n!==null&&n>0);if(n!==null&&n>0){el.querySelector('strong')?.style.setProperty('color','#815000','important')}else el.querySelector('strong')?.style.removeProperty('color')}
 }
}
let timer;function schedule(){clearTimeout(timer);timer=setTimeout(paint,100)}
function start(){paint();window.addEventListener('rm-workspace-changed',schedule);window.addEventListener('rm-outstanding-changed',schedule);window.addEventListener('rm-portfolio-rendered',schedule);[300,1200,3500,7000].forEach(ms=>setTimeout(paint,ms));}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
window.addEventListener('rm-work-queue-changed',schedule);window.addEventListener('rm-execution-plan-ready',schedule);window.addEventListener('focus',schedule);document.addEventListener('click',schedule,true);
})();
