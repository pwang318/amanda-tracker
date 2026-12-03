/* Consistent visible Realtor name casing across RM views.
   Presentation only: never rewrite input values, data IDs, saved names or search keys. */
(function(){
'use strict';
const selector=[
 '.rmGrowAgentLink',
 '#rmInvitePlanner tbody td:first-child button',
 '.execWorkCardHeader b',
 '.execEodTask b',
 '.execManagerTask > strong',
 '.rm-v312-name',
 '.contact-name',
 '.rmGrowAgentName',
 '.rmGrowTable td:first-child .rmGrowAgentLink',
 '#rmSuggestedTop10 [data-agent-label]',
 '#rmRecoveryLifecycle [data-agent-label]',
 '#execWeeklyRecords [data-agent-label]'
].join(',');
function displayName(value){
 return String(value||'').split(/(\s+|-|')/).map(part=>{
  if(!part||/^\s+$/.test(part)||part==='-'||part==="'")return part;
  if(/^(II|III|IV)$/i.test(part))return part.toUpperCase();
  if(/^(Jr\.?|Sr\.?)$/i.test(part))return part[0].toUpperCase()+part.slice(1).toLowerCase();
  if(part===part.toUpperCase()||part===part.toLowerCase()){
   const x=part.toLocaleLowerCase('en-US');return x[0].toLocaleUpperCase('en-US')+x.slice(1);
  }
  return part;
 }).join('');
}
function partnerLabel(value){
 const input=String(value||'').trim().replace(/\s+/g,' ');
 if(!input||/^(unknown|unassigned|realtor not recorded|agent not recorded|general|rm tracker)$/i.test(input))return displayName(input);
 const comma=input.indexOf(',');
 if(comma>=0)return displayName(input.slice(0,comma).trim())+', '+displayName(input.slice(comma+1).trim());
 // Explicitly preserve company/team names and non-person records rather than guessing.
 if(/\b(team|group|realty|properties|homes|partners|llc|inc|brokerage)\b/i.test(input))return displayName(input);
 const parts=input.split(' ');if(parts.length<2)return displayName(input);
 let suffix='';if(/^(jr\.?|sr\.?|ii|iii|iv)$/i.test(parts.at(-1)))suffix=parts.pop();
 if(parts.length<2)return displayName(input);
 let last=parts.pop();while(parts.length>1&&/^(de|del|da|dos|das|di|van|von|der|den|la|le)$/i.test(parts.at(-1)))last=parts.pop()+' '+last;
 return displayName(last)+(suffix?' '+displayName(suffix):'')+', '+displayName(parts.join(' '));
}
window.rmFormatPartnerName=partnerLabel;
function updateLabel(el){
 if(el.closest('input,textarea,select,[contenteditable="true"]'))return;
 const node=Array.from(el.childNodes).find(n=>n.nodeType===Node.TEXT_NODE&&n.nodeValue.trim());
 if(!node)return;
 const original=node.nodeValue;
 const pieces=original.split(' · ');
 const revised=partnerLabel(pieces[0])+(pieces.length>1?' · '+pieces.slice(1).join(' · '):'');
 if(original!==revised)node.nodeValue=revised;
}
let queued=false;
function sync(){
 queued=false;
 document.querySelectorAll(selector).forEach(updateLabel);
}
function request(){
 if(queued)return;
 queued=true;
 requestAnimationFrame(sync);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{
 request();new MutationObserver(request).observe(document.body,{childList:true,subtree:true});
});else{
 request();new MutationObserver(request).observe(document.body,{childList:true,subtree:true});
}
window.addEventListener('rm-growth-updated',request);
window.addEventListener('rm-work-queue-changed',request);
})();
