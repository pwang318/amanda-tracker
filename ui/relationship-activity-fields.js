/* One compact native log form. Existing save, history, follow-up and ownership rules remain authoritative. */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const isMeeting=()=>/^(New Realtor Meeting|Business Planning|Break Breads?|Team Meeting|Partner Meeting|Strategic Partner Meeting|Channel Meeting|Team \/ Office Presentation|Retention Meeting)$/.test($('activityType')?.value||'');
const isHeld=()=>isMeeting()&&/^(Meeting Held|Positive)$/.test($('activityOutcome')?.value||'');
const style=document.createElement('style');style.textContent=`
#view-log #logNormalFields{max-width:850px;margin:0 auto}
#view-log #rmSimpleLog{display:grid;gap:11px}
#view-log #rmSimpleLog .form-row{margin:0!important;gap:12px!important}
#view-log #rmSimpleLog .field{margin:0!important;min-width:0}
#view-log #rmSimpleLog .field>label{font-size:12px!important;text-transform:none!important;letter-spacing:0!important;color:#41364c!important;margin-bottom:5px!important}
#view-log #rmSimpleLog input:not([type=checkbox]),#view-log #rmSimpleLog select,#view-log #rmSimpleLog textarea{box-sizing:border-box;min-height:40px;font-size:14px!important;width:100%}
#view-log #activityNotes{min-height:88px!important;height:auto!important}
#view-log #rmLogShortcuts{display:flex;gap:6px;flex-wrap:wrap}
#view-log #rmLogShortcuts button{padding:8px 12px;min-height:36px;border:1px solid #ded5e9;border-radius:7px;color:#583e7e;background:#fff;font-size:12px;cursor:pointer}
#view-log #rmLogShortcuts button[aria-pressed=true]{background:#ede7f6;border-color:#9a81bc;color:#432b6c;font-weight:700}
#view-log #rmLogHeading{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:0}
#view-log #rmLogHeading strong{font-size:18px;color:#29213d}
#view-log #rmLogHeading button{font-size:12px}
#view-log #rmSimpleLog details{border-top:1px solid #eee9f3;padding:9px 0 0;margin:0}
#view-log #rmSimpleLog summary,#view-log #rmFastLog summary{font-size:12px;font-weight:650;color:#62468a;cursor:pointer}
#view-log #rmSimpleLog details[open]>summary{margin-bottom:10px}
#view-log #rmSimpleLog .rmLogHelp{font-size:12px;line-height:1.5;color:#625971;margin:6px 0}
#view-log #rmSimpleLog #intakeBlock{border:0!important;padding:0!important;background:transparent!important;margin:0!important}
#view-log #rmSimpleLog #intakeBlock .intake-block-title,#view-log #rmSimpleLog #intakeBlock .v161-first-meeting-standard{display:none!important}
#view-log #rmSimpleLog #v333MeetingLaneHint,#view-log #rmSimpleLog #v332StrategicMeetingGuide,#view-log #rmSimpleLog #playbookHelperBox{display:none!important}
#view-log #rmSimpleLog #activityWordCount{font-size:11px!important}
#view-log #rmSimpleLog #followup-hint{display:none}
#view-log #rmSimpleLog [hidden]{display:none!important}
#view-log #rmSimpleLog #rmAeLog:has(#rmAeOwnerField[hidden]){display:none}
#view-log #rmSimpleLog .rmLogFollowup{display:grid;grid-template-columns:1fr 1fr;gap:10px}
#view-log #rmSimpleLog .rmLogFollowup #followupRow{display:block!important}
#view-log #rmSimpleLog #rmLogFollowCheck{display:flex;gap:7px;align-items:center;font-size:13px;font-weight:600;color:#4d3a69}
#view-log #rmSimpleLog #rmLogFollowCheck input{width:auto!important;margin:0}
#view-log #rmFastLog{max-width:850px;margin:10px auto!important;padding:10px 14px!important}
#view-log #rmFastLog[open] summary{margin-bottom:10px}
#view-log #rmFastLog .rmFastStatus:empty{display:none}
#view-log #rmFastLog h3,#view-log #rmFastLog p{display:none}
#view-log #rmSimpleLog .rmLogNotesCaption{font-size:11px;color:#6a6076;margin:4px 0}
#view-log #rmSimpleLog #rmAeFollowFields textarea{height:56px;min-height:56px}
#view-log #logBtn{max-width:850px;display:block;margin:12px auto 0;width:100%;min-height:44px}
@media(max-width:600px){#view-log #rmSimpleLog .form-row,#view-log #rmSimpleLog .rmLogFollowup{display:grid!important;grid-template-columns:1fr!important;gap:9px!important}#view-log #rmLogShortcuts button{flex:1 1 42%;text-align:center}#view-log #rmSimpleLog{gap:10px}}
`;document.head.append(style);
const field=id=>$(id)?.closest('.field');
function make(tag,id,html=''){const e=document.createElement(tag);if(id)e.id=id;if(html)e.innerHTML=html;return e}
let manualFollow=false, priorOutcome='',priorType='';
function sync(){
 const form=$('rmSimpleLog');if(!form)return;
 const outcome=$('activityOutcome').value,type=$('activityType').value,meeting=isMeeting(),held=isHeld(),booked=outcome==='Meeting Scheduled',required=outcome==='Requires follow-up';
 const changed=type!==priorType||outcome!==priorOutcome;if(changed){manualFollow=false;priorType=type;priorOutcome=outcome;}
 const follow=$('rmLogFollowToggle'),box=$('rmLogFollowFields'),needs=booked||required||manualFollow;
 follow.checked=needs;follow.disabled=booked||required;
 $('rmLogFollowCheck').hidden=booked||required;
 box.hidden=!needs;
 if(needs){if(!$('activityNextStepOwner').value)$('activityNextStepOwner').value=$('activityOwner')?.value||'Amanda';$('followupRow').classList.add('show')}
 else{$('followupDate').value='';$('activityNextStepOwner').value='';$('rmAeOwner').value='none';$('rmAeNext').value='';}
 $('followupLabelText').textContent=booked?'Meeting date':'Follow-up date';
 if(booked){$('rmAeOwner').value='none';$('rmAeNext').value='';}$('rmAeOwnerField').hidden=booked||!needs;
 $('rmAeFollowFields').hidden=booked||!needs||$('rmAeOwner').value==='none';
 $('rmLogChecklist').hidden=!(held&&type==='New Realtor Meeting');
 $('rmLogNotesCaption').textContent=booked?'Optional — location or meeting purpose.':held?'What mattered to them? Any opportunity or next step?':'What happened? Agent feedback, opportunity or next step.';
 if(changed){$('activityContactMethod').value=meeting&&held?'In Person':'Call';} 
 const hint=$('notesReqHint'),count=$('activityWordCount');if(hint)hint.hidden=booked||held&&type==='New Realtor Meeting';if(count)count.hidden=booked||held&&type==='New Realtor Meeting';
 $('rmLogShortcuts').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.type===type)));
 $('rmLogOptional').querySelector('summary').textContent=meeting?'Meeting details & participants':'Additional details';
 if(type==='Strategic Partner Meeting')$('rmLogOptional').open=true;
}
function mount(){
 const form=$('logNormalFields'),log=$('view-log');if(!form||!log||$('rmSimpleLog'))return;
 const staticGuide=$('rmAeStaticLog'),fast=$('rmFastLog'),card=form.closest('.card');
 const wrapper=make('div','rmSimpleLog');
 // Reuse original controls (including all event listeners and database validation).
 $('activityOutcome').querySelector('option[value=""]').textContent='Choose outcome';
 for(const [value,label] of [['Meeting Held','Held'],['Meeting Scheduled','Booked']]){const opt=[...$('activityOutcome').options].find(o=>o.value===value);if(opt){opt.value=value;opt.textContent=label}}
 const name=field('agentInput'),type=field('activityType'),date=field('activityDate'),outcome=field('activityOutcome'),notes=field('activityNotes'),method=field('activityContactMethod');
 const rm=field('activityRmAmanda'),lp=field('activityLpAttendee'),owner=field('activityNextStepOwner'),focus=$('meetingFocusField'),lane=$('v333MeetingLane'),referred=$('referredByRow'),follow=$('followupRow');
 const heading=form.querySelector('.card-title');heading?.remove();
 const title=make('div','rmLogHeading','<strong>Log activity</strong><button class="btn-sm" type="button" id="rmLogFastOpen">Quick prospecting</button>');
 const shortcuts=make('div','rmLogShortcuts','<button type="button" data-type="Agent Talk-to">Partner call</button><button type="button" data-type="New Realtor Meeting">New Realtor meeting</button><button type="button" data-type="Break Bread">Break Bread</button><button type="button" data-type="Cold Calls">Prospecting</button>');
 const row=(...children)=>{const e=make('div');e.className='form-row';e.append(...children.filter(Boolean));return e};
 const optional=make('details','rmLogOptional','<summary>Additional details</summary>');
 optional.append(row(rm,lp),row(focus),lane,referred);
 const checklist=make('details','rmLogChecklist','<summary>First meeting checklist (optional to complete now)</summary>');checklist.append($('intakeBlock'));
 const strategic=$('v332StrategicMeetingGuide');if(strategic)optional.append(strategic);
 const helper=$('playbookHelperBox');if(helper)optional.append(helper);
 const followToggle=make('label','rmLogFollowCheck','<input type="checkbox" id="rmLogFollowToggle"> Add follow-up');
 const followFields=make('div','rmLogFollowFields');followFields.className='rmLogFollowup';
 followFields.append(follow,owner);
 const ae=make('div','rmAeLog');ae.innerHTML='<div class="field" id="rmAeOwnerField"><label for="rmAeOwner">Follow-up type</label><select id="rmAeOwner"><option value="none">Routine check-in</option><option value="rm">Service issue · RM action</option><option value="lp">Service issue · LP action</option></select></div><div id="rmAeFollowFields" hidden class="field"><label for="rmAeNext">Action & agent update plan</label><textarea id="rmAeNext" placeholder="What needs to happen?"></textarea></div>';
 const caption=make('div','rmLogNotesCaption');caption.className='rmLogNotesCaption';notes.append(caption);
 const help=make('details','rmLogGuide','<summary>Conversation prompts</summary>');if(staticGuide){const original=staticGuide.querySelector('details');if(original){for(const child of [...original.children].filter(e=>e.tagName!=='SUMMARY'))help.append(child)}staticGuide.remove()}
 // Keep native warnings, personal notes and offline queue visible.
 const warnings=['offline-queue-badge','dedupWarn','doubleDialWarn'].map(k=>$(k)||form.querySelector('.'+k)).filter(Boolean);wrapper.append(title,shortcuts,...warnings,row(name,type));if($('personalNotesReminder'))wrapper.append($('personalNotesReminder'));wrapper.append(row(date,outcome,method),notes,followToggle,followFields,ae,optional,checklist,help);
 form.prepend(wrapper);
 // Remove empty old layout rows; original controls now live in the compact form.
 for(const e of [...form.children])if(e!==wrapper&&e.classList.contains('form-row')&&!e.querySelector('input,select,textarea,button'))e.remove();
 if(fast&&card){const details=make('details','rmFastLog','<summary>Quick prospecting</summary>');fast.removeAttribute('id');while(fast.firstChild)details.append(fast.firstChild);fast.replaceWith(details);card.after(details);$('rmLogFastOpen').onclick=()=>{details.open=true;details.scrollIntoView({block:'nearest',behavior:'smooth'});$('rmFastAgent')?.focus()}}
 else $('rmLogFastOpen').hidden=true;
 shortcuts.addEventListener('click',event=>{const b=event.target.closest('button[data-type]');if(!b)return;$('activityType').value=b.dataset.type;$('activityType').dispatchEvent(new Event('change',{bubbles:true}));if(isMeeting()){$('activityOutcome').value='';$('activityOutcome').dispatchEvent(new Event('change',{bubbles:true}))}else{$('activityContactMethod').value='Call'}$('agentInput').focus()});
 ['activityType','activityOutcome'].forEach(id=>$(id).addEventListener('change',sync));
 $('rmLogFollowToggle').onchange=function(){manualFollow=this.checked;sync()};
 $('rmAeOwner').onchange=()=>{$('rmAeFollowFields').hidden=$('rmAeOwner').value==='none';if($('rmAeOwner').value==='rm')$('activityNextStepOwner').value='Amanda';else if($('rmAeOwner').value==='lp')$('activityNextStepOwner').value=''};

 // Save resets native inputs without dispatching change. Refresh the compact UI after save.
 sync();
}
function install(){
 mount();
 if(typeof window.logActivity==='function'&&!window.logActivity.__rmAeWrapped){
  const original=window.logActivity;
  const wrapped=async function(){
   const kind=$('rmAeOwner')?.value||'none',notes=$('activityNotes'),raw=notes?.value||'',next=$('rmAeNext')?.value.trim()||'',outcome=$('activityOutcome')?.value;
   const date=$('followupDate')?.value,owner=$('activityNextStepOwner');
   if(($('rmLogFollowToggle')?.checked||kind!=='none')&&!date){window.toast?.('Choose a follow-up date.','error');return}
   if(date&&owner&&!owner.value&&kind!=='lp')owner.value=$('activityOwner')?.value||'Amanda';
   if(kind!=='none'){
    if(!raw.trim()||!next){window.toast?.('Add the issue and next action.','error');return}
    if(kind==='lp'&&(!owner?.value||['Amanda','Nyny'].includes(owner.value))){window.toast?.('Choose the responsible LP.','error');return}
    notes.value=raw+'\nAE FOLLOW-UP OPEN | '+(kind==='lp'?'LP action and verification needed; ':'RM action needed; ')+'Amanda to update agent and confirm satisfaction | Next: '+next;
   }
   try{return await original.apply(this,arguments)}
   finally{
    if(notes&&notes.value.includes('AE FOLLOW-UP OPEN'))notes.value=raw;
    if(!$('agentInput')?.value){manualFollow=false;priorType='';priorOutcome='';if($('meetingFocus'))$('meetingFocus').value='Standard';if($('v333BuilderCompany'))$('v333BuilderCompany').value='';if($('v334StrategicCategory'))$('v334StrategicCategory').value='';if($('rmLogOptional'))$('rmLogOptional').open=false;if($('rmLogChecklist'))$('rmLogChecklist').open=false;sync()}
   }
  };wrapped.__rmAeWrapped=true;window.logActivity=wrapped;if($('logBtn'))$('logBtn').onclick=()=>window.logActivity();
 }
 // A resolved LP task is NOT a resolved RM agent follow-up. Read the full
 // activity note; the visible follow-up list truncates that note.
 if(typeof window.confirmMarkHandled==='function'&&!window.confirmMarkHandled.__rmAeWrapped){
  const original=window.confirmMarkHandled;
  const wrapped=async function(id,agentName){
   const note=$('fu-handled-notes-'+id);
   let previous='';
   try{
    const rows=await window.sbFetch('amanda_activities?id=eq.'+encodeURIComponent(id)+'&select=notes&limit=1');
    previous=String(rows?.[0]?.notes||'');
   }catch(e){
    if(typeof window.toast==='function')window.toast('Unable to verify follow-up details. Try again before closing.','error');
    return;
   }
   if(previous.includes('AE FOLLOW-UP OPEN')){
    const input=note?.value?.trim()||'';
    const agentUpdated=/agent\s+(updated|contacted|informed|notified|called)|(?:updated|contacted|informed|notified|called|spoke with|followed up with)\s+(?:the\s+)?agent/i.test(input);
    const satisfaction=/(?:agent\s+(?:confirmed|satisfied|happy|all good)|confirmed\s+(?:with\s+)?(?:the\s+)?agent|agent\s+understands|agent\s+is\s+aware|agent\s+acknowledged)/i.test(input);
    const lpNeeded=previous.includes('LP action and verification needed');
    const lpVerified=!lpNeeded||/(?:LP\s+(?:confirmed|completed|handled|resolved)|verified\s+(?:with\s+)?(?:the\s+)?LP)/i.test(input);
    if(!agentUpdated||!satisfaction||!lpVerified){
     if(typeof window.toast==='function')window.toast('Keep open until LP action is verified (if needed), agent is updated, and agent confirms the outcome. Record these in the notes.','error');
     return;
    }
   }
   return original.apply(this,arguments);
  };wrapped.__rmAeWrapped=true;window.confirmMarkHandled=wrapped;
 }

}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install);else install();
})();
