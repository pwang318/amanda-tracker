(function(){
'use strict';
const css=document.createElement('style');css.id='rmSourceScorecardStyle';
css.textContent=[
'#rmActualScorecard{margin:0 0 12px;padding:14px;border:1px solid #e6dfef;border-radius:12px;background:#fff;color:#241d3a}',
// The daily page is a work queue, not a second scorecard. Hide native scorecard duplicate.
'#view-week #rm490Score,#rm350Workboard #rm490Score,body[data-rm-tab="week"] #rm490Score{display:none!important}',
'#view-scorecard .v254-scorecard-shell{max-width:920px;margin:0 auto;padding:12px!important;min-width:0}',
'#view-scorecard .v254-scorecard-head{margin:0 0 12px!important;padding:0!important}',
'#view-scorecard .v254-eyebrow,#view-scorecard .rm-playbook-kicker,#view-scorecard .rm-execution-kicker,#view-scorecard .rm-playbook-head>span,#view-scorecard .rm-execution-head p{display:none!important}',
'body:has(#view-scorecard.active) #rm-v503-sync-indicator{display:none!important}',
'#view-scorecard .rmScoreDisclosure{margin:8px 0;border:1px solid #e5dfeb;border-radius:9px;background:#fff;overflow:hidden}',
'#view-scorecard .rmScoreDisclosure>summary{padding:12px 14px;font-size:14px;font-weight:700;color:#46365c;cursor:pointer;list-style-position:inside}',
'#view-scorecard .rmScoreDisclosure[open]>summary{border-bottom:1px solid #eee9f1}',
'#view-scorecard .rmScoreDisclosure>section,#view-scorecard .rmScoreDisclosure>#rmFinalWeightedScore,#view-scorecard .rmScoreDisclosure>#amandaRmScorecardBody{margin:0!important;box-shadow:none!important;border:0!important;border-radius:0!important}',
'#view-scorecard .rmScoreDisclosure .rm-execution-head{margin:10px 14px!important}',
'#view-scorecard .rmScoreDisclosure #amandaTierScorecardInline{display:none!important}',
'#view-scorecard #amandaRmScorecardBody button small{display:none!important}',
'#view-scorecard .rmScoreDisclosure .rm-playbook-head{display:none!important}',
'#view-scorecard .rmScoreDisclosure .rm-playbook-grid button small,#view-scorecard .rmScoreDisclosure .rm-playbook-grid button em{display:none!important}',
'#rmActualScorecard .rmCompactScoreLine{display:flex;align-items:baseline;justify-content:space-between;gap:10px;flex-wrap:wrap}',
'#rmActualScorecard .rmCompactScoreLine strong{font-size:28px!important;margin:0!important}',
'#rmActualScorecard .rmCompactScoreLine span{font-size:12px;font-weight:600}',
'#rmActualScorecard .rmCompactScoreBar{height:7px;border-radius:8px;background:#e8e0ef;position:relative;margin:9px 0}',
'#rmActualScorecard .rmCompactScoreBar i{height:100%;display:block;border-radius:8px;background:#72569e}',
'#rmActualScorecard .rmCompactScoreBar:after{content:"";position:absolute;left:80%;top:-2px;bottom:-2px;border-left:2px solid #46365c}',
'#rmActualScorecard .rmCompactScoreParts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;background:none;margin:8px 0 12px}',
'#rmActualScorecard .rmCompactScoreParts button{display:flex;flex-direction:column;gap:3px;align-items:flex-start;text-align:left;padding:9px;min-height:54px;font-size:12px}',
'#rmActualScorecard .rmCompactScoreParts b{font-size:16px;color:#432e68}',
'#rmActualScorecard .rmCompactActions{display:flex;gap:7px;flex-wrap:wrap;margin:10px 0 6px}',
'#rmActualScorecard .rmCompactActions button{flex:1 1 135px;font-size:12px;font-weight:650;text-align:left;min-height:38px}',
'#rmActualScorecard #rmActualFooter{margin:7px 0 0!important}',
'@media(max-width:550px){#view-scorecard .v254-scorecard-shell{padding:5px!important}#rmActualScorecard .rmCompactScoreParts{grid-template-columns:1fr}#rmActualScorecard .rmCompactScoreParts button{flex-direction:row;justify-content:space-between;align-items:center;min-height:38px}}',
'#rmActualScorecard #rm85RoadmapScorecard{border:0;background:transparent;margin:6px 0 10px}',
'#rmActualScorecard .rm85Disclosure{border:1px solid #e5dfeb;border-radius:8px}',
'#rmActualScorecard h2{font-size:18px;margin:0 0 4px;color:#201734}',
'#rmActualScorecard .rmActualSubtitle{font-size:12px;color:#6e637b;line-height:1.5;margin:0 0 12px}',
'#rmActualScorecard .rmActualGrid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px}',
'#rmActualScorecard .rmActualTile{padding:8px 10px;border:1px solid #eee7f3;border-radius:9px;background:#faf9fc;text-align:left;width:100%;cursor:pointer}',
'#rmActualScorecard .rmActualTile strong{display:block;color:#523286;font-size:19px;line-height:1.3}',
'#rmActualScorecard .rmActualTile span{font-size:11px;color:#665b76}',
'#rmActualScorecard .rmActualFooter{font-size:11px;color:#6e647d;margin:12px 0 0}',
'#rmActualScorecard .rmCurrentWeighted{padding:12px 14px;margin:8px 0;background:#f7f2fb;border:1px solid #e7ddee;border-radius:10px;font-size:15px;font-weight:650;color:#402465}',
 '#rmTodayWeighted{padding:14px 16px;margin:12px 0;background:#f7f2fb;border:1px solid #e7ddee;border-radius:10px;font-size:15px;font-weight:650;color:#402465}',
 '#rmTodayWeighted strong{display:block;font-size:30px;color:#462776;margin:4px 0}',
 '#rmTodayWeighted small{display:block;font-size:12px;color:#665777;line-height:1.4}',
'#rmActualScorecard .rmCurrentWeighted strong{font-size:30px;display:block;margin:3px 0}',
'#rmActualScorecard button{border:1px solid #d8cbe8;border-radius:7px;background:white;color:#50317f;padding:7px 12px;cursor:pointer;font-size:11px}',
'#rmActualScorecard .rmActualHead{display:flex;justify-content:space-between;gap:10px;align-items:center}',
'.rm85Roadmap{margin:14px 0;padding:15px 0;border-top:1px solid #e4dfea;color:#2c2143}',
'.rm85Roadmap{margin:8px 0;padding:0;border:1px solid #e5dced;border-radius:10px;background:#fcfafe;overflow:hidden}',
'.rm85Disclosure summary{display:flex;align-items:center;gap:10px;flex-wrap:wrap;cursor:pointer;padding:13px 15px;font-size:13px;font-weight:750;color:#50377a;list-style-position:inside}',
'.rm85Disclosure summary:focus-visible{outline:2px solid #7953a8;outline-offset:-2px}',
'.rm85SummaryText{flex:1 1 190px}',
'.rm85SummaryHint{font-weight:600;font-size:11px;color:#766289}',
'.rm85DetailBody{padding:0 15px 15px;border-top:1px solid #ece4f3}',
'.rm85Disclosure[open] .rm85SummaryHint{display:none}',
'.rm85Roadmap h3{font-size:17px;margin:0 0 5px;color:#2c2143}',
'.rm85Roadmap p,.rm85Roadmap li{font-size:12px;line-height:1.55;color:#625574}',
'.rm85Roadmap .rm85Gap{font-weight:800;color:#4b3174;font-size:14px;margin:8px 0}',
'.rm85Roadmap .rm85Actions{display:flex;flex-wrap:wrap;gap:7px;margin:12px 0}',
'.rm85Roadmap button{border:1px solid #d6c8e7;border-radius:8px;padding:9px 11px;background:#fff;color:#50317f;font-size:12px;font-weight:700;min-height:42px;cursor:pointer}',
'.rm85Roadmap .rm85Scenario{font-size:12px;color:#5f5270;line-height:1.55}',
'#rmFinalWeightedScore:has(h2){display:block}',
'#rm490Score{padding:16px!important;border:1px solid #e5dfee!important;border-radius:12px!important;background:#fff!important;box-shadow:none!important}',
'#rm490Score>h2{font-size:18px!important;margin:0 0 10px!important}',
'#rm490Score .rm490-scoregrid{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px!important}',
'#rm490Score .rm490-scoregrid button{padding:12px!important;border:1px solid #e5dfee!important;border-radius:9px!important;box-shadow:none!important;text-align:left!important;min-height:90px!important}',
'#rm490Score .rm490-scoregrid button strong{font-size:23px!important;line-height:1.3!important}',
'#rm490Score .rm490-scoregrid progress{display:none!important}',
'#rm490Score .rm490-scoregrid small{font-size:11px!important;line-height:1.35!important;display:block!important}',
'#rm490Score:has(#rmTodayWeighted) #rmTodayWeighted{margin:7px 0!important;padding:12px 14px!important;min-height:0!important;font-size:13px!important}',
'#rm490Score:has(#rmTodayWeighted) #rmTodayWeighted strong{font-size:20px!important;line-height:1.35!important}',
'#rm490Score #rm85Roadmap{margin:8px 0!important}',
'#rm490Score #rm85Roadmap>details>summary{padding:10px 12px!important}',
'@media(max-width:720px){#rm490Score .rm490-scoregrid{grid-template-columns:1fr!important}}',
'@media(max-width:850px){#rmActualScorecard .rmActualGrid{grid-template-columns:repeat(2,minmax(0,1fr))}}'
].join('\n');document.head.append(css);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let busy=false, lastFetch=0,refreshing=false;
const rendered=new WeakMap();
function stableMarkup(node,html){if(rendered.get(node)===html)return;node.innerHTML=html;rendered.set(node,html)}
const num=x=>{const n=Number(x);return Number.isFinite(n)?n:NaN};
const points=(count,target,weight)=>Number.isFinite(count)&&Number.isFinite(target)&&target>0?Math.min(weight,Math.max(0,count)/target*weight):NaN;

function officialReceipt(row){
 if(!row||String(row.errors??'0')!=='0')throw Error('Latest import failed');
 const source=String(row.source_app||'');
 if(!source.startsWith('core-team-tracker;'))throw Error('Not a Power BI import receipt');
 const tiers=Object.fromEntries([...source.matchAll(/(?:^|;)(Channel|A|B|C|blank|other|raw)=(\d+)(?=;|$)/g)].map(m=>[m[1],Number(m[2])]));
 if(!['Channel','A','B','C','blank','other','raw'].every(k=>Number.isSafeInteger(tiers[k])&&tiers[k]>=0))throw Error('Incomplete tier breakdown');
 const total=tiers.A+tiers.B+tiers.C;
 if(tiers.Channel>tiers.A||total+tiers.blank+tiers.other!==tiers.raw||tiers.raw!==Number(row.rows_processed))throw Error('Import totals do not reconcile');
 return {tiers,total,raw:tiers.raw};
}

function liveScoreFromNative(){
 const d=window.rmV429ScoreData;
 if(!d||!d.target||!d.counts)return null;
 const t=d.target,k=d.counts;
 const tierA=num(k.A),tierB=num(k.B),channel=num(k.Channel);
 const tierPts=points(channel,num(t.Channel),15)+points(tierA,num(t.A),15)+points(tierB,num(t.B),20);
 const denominator=num(d.total),projected=num(d.projectedLeadCount);
 const ratioTarget=num(d.ratioTarget);
 const ratioPts=denominator>0&&ratioTarget>0&&Number.isFinite(projected)?Math.min(30,Math.max(0,projected/denominator)/ratioTarget*30):NaN;
 const activeCount=num(d.activePartnerCount);
 const activePts=points(activeCount,200,20);
 const total=tierPts+ratioPts+activePts;
 if(!Number.isFinite(total))return null;
 return {total,tierPts,ratioPts,activePts,projected,denominator};
}
// No weighted score is inferred when the authoritative scorecard data is unavailable.
// Practical scorecard planning is sourced from the same live model as the weighted score.
function renderPathTo85(live){
 const hosts=['rm85RoadmapScorecard'].map(id=>document.getElementById(id)).filter(Boolean);if(!hosts.length)return;
 for(const host of hosts){
 const data=window.rmV429ScoreData;
 if(!live||!data||!data.counts||!data.target){
  host.innerHTML='<div class="rmCompactActions"><button type="button" data-rm85-action="growth">Grow C → B</button><button type="button" data-rm85-action="prospects">New agent outreach</button><button type="button" data-rm85-action="leads">Review referrals</button></div>';bindActions(host);

  continue;
 }
 const t=data.target,k=data.counts;
 const channelNow=Math.max(0,num(k.Channel)),aNow=Math.max(0,num(k.A)),bNow=Math.max(0,num(k.B));
 const channelGoal=num(t.Channel),aGoal=num(t.A),bGoal=num(t.B);
 const active=num(data.activePartnerCount),denom=num(data.total),ratio=num(data.ratioTarget),projected=num(data.projectedLeadCount);
 const valid=[channelNow,aNow,bNow,channelGoal,aGoal,bGoal,active,denom,ratio,projected].every(Number.isFinite)&&ratio>0&&denom>0;
 if(!valid){host.innerHTML='<h3>Path to 80%+</h3><p>Waiting for current tier and referral data.</p>';continue}
 const tierGoal=points(channelGoal,channelGoal,15)+points(aGoal,aGoal,15)+points(bGoal,bGoal,20);
 const activePts=points(active,200,20);
 const neededLeadPoints=Math.max(0,80-tierGoal-activePts);
 const requiredProjection=Math.ceil(neededLeadPoints/30*ratio*denom);
 const possible=neededLeadPoints<=30;
 const leadGoal=Math.ceil(ratio*denom);
 const wasOpen=!!host.querySelector('details.rm85Disclosure[open]');
 host.innerHTML='<div class="rmCompactActions"><button type="button" data-rm85-action="growth">Grow C → B · '+Math.max(0,bGoal-bNow)+' to goal</button><button type="button" data-rm85-action="leads">Referrals · '+(Number.isFinite(num(data.monthlyLeadCount))?esc(num(data.monthlyLeadCount))+' / '+esc(leadGoal):'View leads')+'</button><button type="button" data-rm85-action="prospects">Active partners · '+esc(active)+' / 200</button></div>'+
 '<details class="rm85Disclosure"'+(wasOpen?' open':'')+'><summary>Plan to reach 80%</summary><div class="rm85DetailBody"><p><strong>Tier goals:</strong> B '+esc(bNow)+' / '+esc(bGoal)+' · A '+esc(aNow)+' / '+esc(aGoal)+' · Channel '+esc(channelNow)+' / '+esc(channelGoal)+' · Active '+esc(active)+' / 200</p>'+
 (possible?'<p>With all tier goals met and '+esc(active)+' active partners, a projected '+esc(requiredProjection)+' referrals would reach 80% (current projection '+esc(Math.round(projected))+').</p>':'<p>Grow the active roster as well as tier and referral results.</p>')+
 '<p>Monthly referral minimum: 100. Full ratio goal: '+esc(leadGoal)+'.</p><p>Prioritize due commitments, 25 prospecting calls, 8–10 live relationship conversations, one new meeting and one Break Bread per workday.</p></div></details>';
 bindActions(host);
 }
}
function bindActions(host){
 host.querySelector('[data-rm85-action="growth"]').onclick=()=>{if(typeof window.rmOpenCWork==='function')window.rmOpenCWork('near');else if(typeof window.v350OpenLane==='function')window.v350OpenLane('growth');else if(typeof window.switchTab==='function')window.switchTab('growth')};
 host.querySelector('[data-rm85-action="prospects"]').onclick=()=>{
  if(typeof window.rmOpenProspectList==='function')return window.rmOpenProspectList();
  if(typeof window.switchTab==='function')window.switchTab('pipeline');
 };

 host.querySelector('[data-rm85-action="leads"]').onclick=()=>{if(typeof window.rmV429OpenScoreDetail==='function')window.rmV429OpenScoreDetail('leads');else if(typeof window.switchTab==='function')window.switchTab('scorecard')};
}
function renderLiveScore(){
 const targets=[document.getElementById('rmCurrentWeighted')].filter(Boolean);if(!targets.length)return;
 const live=liveScoreFromNative();
 if(live){
  for(const el of targets)stableMarkup(el,'<div class="rmCompactScoreLine"><strong>'+live.total.toFixed(1)+' / 100</strong><span>Goal 80% · '+(live.total>=80?'Goal met':(80-live.total).toFixed(1)+' points to go')+'</span></div><div class="rmCompactScoreBar" aria-label="Score progress toward 80%"><i style="width:'+Math.min(100,Math.max(0,live.total))+'%"></i></div><small>Estimate</small>');
  const parts=document.getElementById('rmCompactScoreParts');
  if(parts){parts.innerHTML=[['Tier growth',live.tierPts,50,'tier'],['Referral pace',live.ratioPts,30,'leads'],['Active partners',live.activePts,20,'active']].map(([label,value,max,key])=>'<button type="button" data-score-detail="'+key+'"><span>'+label+'</span><b>'+value.toFixed(1)+' / '+max+'</b></button>').join('');parts.querySelectorAll('button').forEach(button=>button.onclick=()=>window.rmV429OpenScoreDetail?.(button.dataset.scoreDetail));}

  renderPathTo85(live);
  return;
 }
 for(const el of targets)stableMarkup(el,'<div class="rmCompactScoreLine"><strong>Score pending</strong><span>Goal 80%</span></div><small>Data unavailable</small>');
 const parts=document.getElementById('rmCompactScoreParts');if(parts)parts.innerHTML='';

 renderPathTo85(null);
}
let receiptBusy=false,receiptStamp='',lastReceiptCheck=0;
async function refreshTodayImportedCounts(force=false){
 if(receiptBusy||(!force&&Date.now()-lastReceiptCheck<45000))return;
 if(typeof sbFetch!=='function')return;
 receiptBusy=true;
 try{
  const result=await sbFetch('powerbi_import_log?select=imported_at,source_app,rows_processed,errors&source_app=like.core-team-tracker%25&order=imported_at.desc&limit=1');
  if(!Array.isArray(result)||!result.length||String(result[0].errors||'0')!=='0')throw Error('Latest report receipt missing or failed');
  const row=result[0],{tiers:vals,total}=officialReceipt(row);
  receiptStamp=String(row.imported_at||'');
  // Display read-only imported counts, explicitly not a substitute for reconciled scorecard.
  if(!liveScoreFromNative()){
   const mappings=[['rm490ValueB',String(vals.B),'rm490GapB','Imported B-tier total · roster validation pending'],
     ['rm490Valueactive',String(total),'rm490Gapactive','Official A/B/C total · roster validation pending'],
     ['rm490Valueleads','Pending','rm490Gapleads','Referral lead reconciliation pending']];
   for(const [valueId,value,noteId,note] of mappings){
    const el=document.getElementById(valueId),sub=document.getElementById(noteId);
    if(el)el.textContent=value;if(sub)sub.textContent=note;
   }
   const box=document.getElementById('rmTodayWeighted');
   if(box)box.innerHTML='Weighted score · verification pending<strong>Not yet reconciled</strong><small>Power BI import: '+esc(total)+ ' A/B/C agents · A '+esc(vals.A??'—')+' · B '+esc(vals.B)+' · C '+esc(vals.C??'—')+'. These counts are imported, not yet matched to the full agent roster. Referral and weighted results remain unverified.</small>';
  }
  lastReceiptCheck=Date.now();
 }catch(e){
  const mappings=[['rm490ValueB','Unavailable'],['rm490Valueactive','Unavailable'],['rm490Valueleads','Unavailable']];
  if(!liveScoreFromNative())for(const [id,value] of mappings){const el=document.getElementById(id);if(el)el.textContent=value}
  lastReceiptCheck=Date.now();
 }finally{receiptBusy=false}
}
async function refreshNativeScore(){
 if(refreshing)return;
 refreshing=true;
 try{if(typeof window.rmV428RenderOfficialScorecard==='function')await window.rmV428RenderOfficialScorecard(true)}
 catch(e){console.warn('Live scorecard refresh failed',e)}
 finally{refreshing=false;renderLiveScore()}
}

function mountTodayScore(){
 // Today's Work owns operational tasks; scorecard stays in its dedicated view.
 document.getElementById('rmTodayWeighted')?.remove();
 document.getElementById('rm85Roadmap')?.remove();
}
function mount(){
 mountTodayScore();
 const score=document.getElementById('view-scorecard');if(!score)return;
 let panel=document.getElementById('rmActualScorecard');
 if(!panel){
  panel=document.createElement('section');panel.id='rmActualScorecard';
  panel.innerHTML='<div class="rmActualHead"><h2>Performance this month</h2><button id="rmActualRefresh" type="button">Refresh</button></div><div id="rmCurrentWeighted" class="rmCurrentWeighted" role="status">Loading weighted score…</div><div id="rmCompactScoreParts" class="rmCompactScoreParts"></div><div class="rmActualGrid" id="rmActualGrid"><div class="rmActualTile">Loading totals…</div></div><p id="rmActualFooter" class="rmActualFooter"></p>';
  const official=document.getElementById('rmFinalWeightedScore');
  if(official)official.before(panel);else score.prepend(panel);
  panel.querySelector('#rmActualRefresh').onclick=()=>load(true);
 }
 if(!document.getElementById('rm85RoadmapScorecard')){
  const roadmap=document.createElement('section');roadmap.id='rm85RoadmapScorecard';roadmap.className='rm85Roadmap';roadmap.setAttribute('aria-label','Plan for an 80 percent scorecard');panel.querySelector('#rmCompactScoreParts')?.insertAdjacentElement('afterend',roadmap);
 }
 arrangeScorecard(score,panel);
 if(score.classList.contains("active")&&Date.now()-lastFetch>120000&&!busy)load(false);
 tidy();
}
// Reuse existing live panels and keep secondary details closed by default.
function arrangeScorecard(score,panel){
 const shell=score.querySelector('.v254-scorecard-shell');if(!shell)return;
 const heading=shell.querySelector('.v254-scorecard-head');
 if(heading&&panel.previousElementSibling!==heading)heading.after(panel);
 function disclosure(id,label,nodes){
  nodes=nodes.filter(Boolean);if(!nodes.length)return;
  let d=document.getElementById(id);
  if(!d){d=document.createElement('details');d.id=id;d.className='rmScoreDisclosure';const sum=document.createElement('summary');sum.textContent=label;d.append(sum);shell.append(d)}
  for(const node of nodes)if(node.parentElement!==d)d.append(node);
 }
 disclosure('rmScoreActivity','Relationship activity · month to date',[document.getElementById('rmOutcomeFunnel')]);
 disclosure('rmScoreBreakdown','Scorecard calculations & source details',[document.getElementById('rmFinalWeightedScore')]);
 disclosure('rmScoreExecution','Detailed activity · week / month / year',[shell.querySelector('.rm-execution-head'),document.getElementById('amandaRmScorecardBody')]);
 disclosure('rmScorePortfolio','Portfolio actions',[shell.querySelector('.rm-playbook-review')]);
}
function tidy(){
 // Keep historical validation guidance away from Amanda's operational scorecard.
 const official=document.getElementById('rmFinalWeightedScore');if(!official)return;
 const heading=[...official.querySelectorAll('h2')].find(el=>/scorecard verification required/i.test(el.textContent||''));
 if(!heading)return;
 const alert=heading.parentElement;
 if(alert&&alert!==official&&alert.textContent.length<1600)alert.hidden=true;
}
async function load(force){
 if(busy)return;busy=true;lastFetch=Date.now();
 const grid=document.getElementById('rmActualGrid'),footer=document.getElementById('rmActualFooter');
 if(!grid){busy=false;return}
 if(!grid.querySelector('[data-score-detail]'))grid.innerHTML='<div class="rmActualTile">Loading scorecard…</div>';
 try{
  if(typeof sbFetch!=='function')throw Error('Shared report connection unavailable');
  const month=new Date(),start=month.getFullYear()+'-'+String(month.getMonth()+1).padStart(2,'0')+'-01';
  const imports=await sbFetch('powerbi_import_log?select=imported_at,source_app,rows_processed,errors&source_app=like.core-team-tracker%25&order=imported_at.desc&limit=1');
  if(!Array.isArray(imports)||!imports.length)throw Error('Power BI import receipt not available');
  if(String(imports[0].errors||'0')!=='0')throw Error('Latest import did not finish cleanly');
  const log=imports[0],{tiers,total,raw}=officialReceipt(log);
  const vals=[['Active agents',total],['Channel',tiers.Channel],['A tier',tiers.A],['B tier',tiers.B],['C tier',tiers.C]];
  await refreshNativeScore();
  grid.innerHTML=vals.map(([label,value])=>'<button type="button" class="rmActualTile" data-score-detail="'+esc(label==='Active agents'?'active':label==='Channel'?'Channel':label==='A tier'?'A':label==='B tier'?'B':'C')+'"><strong>'+esc(value)+'</strong><span>'+esc(label)+'</span></button>').join('');
  grid.querySelectorAll('[data-score-detail]').forEach(button=>button.onclick=()=>{const key=button.dataset.scoreDetail;if(typeof window.rmV429OpenScoreDetail==='function')window.rmV429OpenScoreDetail(key)});
  footer.textContent='Power BI · '+new Date(log.imported_at).toLocaleDateString('en-US',{month:'numeric',day:'numeric',year:'2-digit'})+' · Channel included in A';

  lastFetch=Date.now();
 }catch(e){grid.innerHTML='<div class="rmActualTile" style="grid-column:1/-1">Current totals could not be refreshed.</div>';footer.textContent='Select Refresh to try again.';renderLiveScore();}
 finally{busy=false;tidy()}
}
function init(){
 mount();
 refreshTodayImportedCounts(true);
 [1200,3800,8000].forEach(ms=>setTimeout(()=>{mountTodayScore();renderLiveScore();refreshTodayImportedCounts(true)},ms));
 const root=document.getElementById('view-scorecard');
 if(root){let queued=false;new MutationObserver(()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;mount()})}).observe(root,{childList:true,subtree:true})}
 window.addEventListener('rm-scorecard-updated',renderLiveScore);
 const refreshVisible=()=>{if(document.hidden)return;if(root?.classList.contains('active')){if(Date.now()-lastFetch>15000)load(false)}else if(document.getElementById('view-week')?.classList.contains('active'))refreshTodayImportedCounts(false)};
 if(root)new MutationObserver(refreshVisible).observe(root,{attributes:true,attributeFilter:['class']});
 window.addEventListener('focus',refreshVisible);
 document.addEventListener('visibilitychange',refreshVisible);
 // Refresh only the visible workspace; manual refresh still bypasses this timer.
 setInterval(refreshVisible,120000);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();