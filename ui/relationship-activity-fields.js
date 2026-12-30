/* One compact native log form. Existing save, history, follow-up and ownership rules remain authoritative. */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const isMeeting=()=>/^(New Realtor Meeting|Business Planning|Break Breads?|Team Meeting|Partner Meeting|Strategic Partner Meeting|Channel Meeting|Team \/ Office Presentation|Retention Meeting)$/.test($('activityType')?.value||'');
const isHeld=()=>isMeeting()&&/^(Meeting Held|Positive)$/.test($('activityOutcome')?.value||'');
const style=document.createElement('style');style.textContent=`
#view-log > .card:has(#logNormalFields){max-width:710px!important;margin:0 auto!important;padding:18px!important;box-sizing:border-box!important}
#view-log #logNormalFields{max-width:660px;margin:0 auto}
#view-log #rmSimpleLog{display:grid;gap:9px}
#view-log #rmSimpleLog .form-row{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));margin:0!important;gap:10px!important}
#view-log #rmSimpleLog .rmLogThree{grid-template-columns:repeat(3,minmax(0,1fr))!important}
#view-log #rmSimpleLog .field{margin:0!important;min-width:0}
#view-log #rmSimpleLog .field>label{font-size:12px!important;text-transform:none!important;letter-spacing:0!important;color:#41364c!important;margin-bottom:5px!important}
#view-log #rmSimpleLog input:not([type=checkbox]),#view-log #rmSimpleLog select,#view-log #rmSimpleLog textarea{box-sizing:border-box;min-height:40px;font-size:14px!important;width:100%}
#view-log #activityNotes{min-height:72px!important;height:auto!important}
#view-log #rmLogHeading{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:0}
#view-log #rmLogHeading strong{font-size:18px;color:#29213d}
#view-log #rmLogHeading button{font-size:12px}
#view-log #rmSimpleLog #rmLogOptional:not([open]){display:none!important}
#view-log #rmSimpleLog #rmLogOptional[open]{display:block!important;position:fixed!important;inset:0!important;width:min(94vw,480px)!important;max-width:480px!important;max-height:85dvh!important;overflow:auto!important;margin:auto!important;padding:18px!important;border:1px solid #e0d9ea!important;border-radius:12px!important;background:white!important;box-shadow:0 16px 50px #221a3d38!important;color:#30243d!important;box-sizing:border-box!important}
#view-log #rmSimpleLog #rmLogOptional::backdrop{background:#17213966}
#view-log #rmLogOptional .rmLogDialogHead{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px}
#view-log #rmLogOptional .rmLogDialogHead strong{font-size:16px}
#view-log #rmLogOptional .form-row{display:grid!important;grid-template-columns:1fr 1fr;gap:9px!important;margin-bottom:10px!important}
#view-log #rmLogOptional #v333MeetingLane{padding:0!important;border:0!important;background:transparent!important;margin:0 0 10px!important}
#view-log #rmLogOptional #v333MeetingLane>div:not(#v333BuilderCompanyWrap){display:none!important}
#view-log #rmLogOptional #rmLogPartnerKindField{margin-bottom:10px!important}
#view-log #rmLogOptional #rmLogChecklist{border-top:1px solid #eee9f3;padding-top:10px;margin-top:10px}
#view-log #rmLogOptional #rmLogChecklist summary,#view-log #rmFastLog summary{font-size:12px;font-weight:650;color:#62468a;cursor:pointer}
#view-log #rmLogOptional #rmLogChecklist[open]>summary{margin-bottom:8px}
#view-log #rmLogFooter{display:flex;align-items:center;justify-content:space-between;gap:9px;margin-top:3px}
#view-log #rmLogMore{border:1px solid #ddd4e8;background:#fff;color:#62468a;border-radius:7px;padding:9px 12px;font-size:12px;cursor:pointer;white-space:nowrap}
#view-log #rmLogFooter #logBtn{width:auto!important;min-width:150px!important;max-width:none!important;margin:0!important;min-height:42px!important;padding:10px 18px!important}
#view-log #rmLogOptional #rmLogDone{border:0;background:#60448b;color:#fff;border-radius:7px;padding:8px 14px;font-weight:650;cursor:pointer}

#view-log #rmSimpleLog #intakeBlock{border:0!important;padding:0!important;background:transparent!important;margin:0!important}
#view-log #rmSimpleLog #intakeBlock .intake-block-title,#view-log #rmSimpleLog #intakeBlock .v161-first-meeting-standard{display:none!important}
#view-log #rmSimpleLog #v333MeetingLaneHint,#view-log #rmSimpleLog #v332StrategicMeetingGuide,#view-log #rmSimpleLog #playbookHelperBox{display:none!important}
#view-log #rmSimpleLog #activityWordCount,#view-log #rmSimpleLog #notesReqHint{display:none!important}
#view-log #rmSimpleLog #followup-hint{display:none}
#view-log #rmSimpleLog [hidden]{display:none!important}
#view-log #rmSimpleLog #rmAeLog:has(#rmAeOwnerField[hidden]){display:none}
#view-log #rmSimpleLog .rmLogFollowup{display:grid;grid-template-columns:1fr 1fr;gap:10px}
#view-log #rmSimpleLog .rmLogFollowup #followupRow{display:block!important}
#view-log #rmSimpleLog #rmLogFollowCheck{display:flex;gap:7px;align-items:center;font-size:13px;font-weight:600;color:#4d3a69}
#view-log #rmSimpleLog #rmLogFollowCheck input{width:auto!important;margin:0}
#view-log #rmFastLog{max-width:710px;margin:10px auto!important;padding:10px 14px!important}
#view-log #rmFastLog[open] summary{margin-bottom:10px}
#view-log #rmFastLog .rmFastStatus:empty{display:none}
#view-log #rmFastLog h3,#view-log #rmFastLog p{display:none}

#view-log #rmSimpleLog #rmAeFollowFields textarea{height:56px;min-height:56px}

@media(max-width:600px){#view-log #rmSimpleLog .form-row,#view-log #rmSimpleLog .rmLogFollowup{display:grid!important;grid-template-columns:1fr!important;gap:9px!important}#view-log #rmSimpleLog .rmLogThree{grid-template-columns:repeat(2,minmax(0,1fr))!important}#view-log #rmSimpleLog .rmLogThree>.field:first-child{grid-column:1/-1}#view-log #rmSimpleLog{gap:9px}#view-log > .card:has(#logNormalFields){padding:12px!important}#view-log #rmLogFooter #logBtn{flex:1!important}#view-log #rmLogOptional .form-row{grid-template-columns:1fr!important}}
`;document.head.append(style);
const field=id=>$(id)?.closest('.field');
function make(tag,id,html=''){const e=document.createElement(tag);if(id)e.id=id;if(html)e.innerHTML=html;return e}
let manualFollow=false, priorOutcome='',priorType='';
// "Positive" and "Meeting Held" both meant the meeting happened. A meeting now offers Held only, anything else offers Talked only.
const spare={};
function oneOutcome(){
 const sel=$('activityOutcome'),drop=isMeeting()?'Positive':'Meeting Held',keep=isMeeting()?'Meeting Held':'Positive',was=sel.value;
 const has=v=>[...sel.options].find(o=>o.value===v);
 if(!has(keep)&&spare[keep])sel.insertBefore(spare[keep],sel.options[1]||null);
 const gone=has(drop);if(gone){spare[drop]=gone;gone.remove();}
 if(was===drop)sel.value=keep;
}
function sync(){
 const form=$('rmSimpleLog');if(!form)return;oneOutcome();
 const outcome=$('activityOutcome').value,type=$('activityType').value,meeting=isMeeting(),held=isHeld(),booked=outcome==='Meeting Scheduled',required=outcome==='Requires follow-up';
 const typeChanged=type!==priorType,previousHeld=/^(Meeting Held|Positive)$/.test(priorOutcome),changed=typeChanged||outcome!==priorOutcome;if(changed){manualFollow=false;priorType=type;priorOutcome=outcome;}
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
 $('activityNotes').placeholder=booked?'Optional: location or meeting purpose':held?'Feedback, opportunities, next step…':'What happened? Feedback, opportunity or next step…';
 if(typeChanged||meeting&&held!==previousHeld){$('activityContactMethod').value=meeting&&held?'In Person':'Call';}
 $('rmLogPartnerKindField').hidden=!(type==='New Realtor Meeting'||type==='Strategic Partner Meeting');
 // Booking is a date only by default; the optional owner is retained in the dialog.
 const ownerField=field('activityNextStepOwner');
 if(booked){$('rmLogBookedOwner').append(ownerField);$('rmLogBookedOwner').hidden=false;}
 else{$('rmLogFollowFields').append(ownerField);$('rmLogBookedOwner').hidden=true;}
 $('rmLogOptional').setAttribute('aria-label','Optional activity details');

}
function mount(){
 const form=$('logNormalFields'),log=$('view-log');if(!form||!log||$('rmSimpleLog'))return;
 const staticGuide=$('rmAeStaticLog'),fast=$('rmFastLog'),card=form.closest('.card');
 const wrapper=make('div','rmSimpleLog');
 // Reuse original controls (including all event listeners and database validation).
 $('activityOutcome').querySelector('option[value=""]').textContent='Choose outcome';
 for(const [value,label] of [['Positive','Talked or done'],['Meeting Held','Held'],['Meeting Scheduled','Booked']]){const opt=[...$('activityOutcome').options].find(o=>o.value===value);if(opt){opt.value=value;opt.textContent=label}}
 const name=field('agentInput'),type=field('activityType'),date=field('activityDate'),outcome=field('activityOutcome'),notes=field('activityNotes'),method=field('activityContactMethod');
 const select=$('activityType'),common=make('optgroup');common.label='Common activities';
 const commonTypes=[['Agent Talk-to','Partner conversation'],['New Realtor Meeting','New Realtor meeting'],['Break Breads','Break Bread'],['Cold Calls','Prospecting call'],['New Agent Follow-up','New partner follow-up'],['Business Planning','Business planning']];
 const currentType=select.value;for(const [value,label] of commonTypes){const opt=[...select.options].find(o=>o.value===value);if(opt){opt.value=value;opt.textContent=label;common.append(opt)}}select.prepend(common);select.value=$('agentInput').value||$('activityOutcome').value?currentType:'Agent Talk-to';for(const group of select.querySelectorAll('optgroup'))if(!group.children.length)group.remove();
 name.querySelector('label').textContent='Partner';type.querySelector('label').textContent='Activity';

 const rm=field('activityRmAmanda'),lp=field('activityLpAttendee'),owner=field('activityNextStepOwner'),focus=$('meetingFocusField'),lane=$('v333MeetingLane'),referred=$('referredByRow'),follow=$('followupRow');
 const heading=form.querySelector('.card-title');heading?.remove();
 const title=make('div','rmLogHeading','<strong>Log activity</strong><button class="btn-sm" type="button" id="rmLogFastOpen">Quick prospecting</button>');
 
 const row=(...children)=>{const e=make('div');e.className='form-row'+(children.length===3?' rmLogThree':'');e.append(...children.filter(Boolean));return e};
 const optional=make('dialog','rmLogOptional','<div class="rmLogDialogHead"><strong>More options</strong><button type="button" id="rmLogDone">Done</button></div>');
 const partnerKind=make('div','rmLogPartnerKindField','<label for="rmLogPartnerKind">Partner type</label><select id="rmLogPartnerKind"><option value="realtor">Realtor</option><option value="builder">Builder / developer</option><option value="title">Title / escrow</option><option value="insurance">Insurance</option><option value="strategic">Other strategic partner</option></select>');partnerKind.className='field';
 const bookedOwner=make('div','rmLogBookedOwner');
 const rmBox=rm.querySelector('div');if(rmBox)rmBox.style.cssText='display:flex;gap:12px;align-items:center;min-height:40px';rm.querySelector('label').textContent='RM involved';lp.querySelector('label').textContent='LP attendee';
 optional.append(row(rm,lp),partnerKind,lane,row(focus),referred,bookedOwner);
 const checklist=make('details','rmLogChecklist','<summary>First meeting checklist</summary>');checklist.append($('intakeBlock'));optional.append(checklist);
 const strategic=$('v332StrategicMeetingGuide');if(strategic)optional.append(strategic);
 const helper=$('playbookHelperBox');if(helper)optional.append(helper);
 const followToggle=make('label','rmLogFollowCheck','<input type="checkbox" id="rmLogFollowToggle"> Add follow-up');
 const followFields=make('div','rmLogFollowFields');followFields.className='rmLogFollowup';
 followFields.append(follow,owner);
 const ae=make('div','rmAeLog');ae.innerHTML='<div class="field" id="rmAeOwnerField"><label for="rmAeOwner">Follow-up type</label><select id="rmAeOwner"><option value="none">Routine check-in</option><option value="rm">Service issue · RM action</option><option value="lp">Service issue · LP action</option></select></div><div id="rmAeFollowFields" hidden class="field"><label for="rmAeNext">Action & agent update plan</label><textarea id="rmAeNext" placeholder="What needs to happen?"></textarea></div>';
 // Move coaching to Resources rather than displaying it in the logging workspace.
 if(staticGuide){const resources=$('view-learn');if(resources){staticGuide.id='rmLearnConversationGuide';staticGuide.querySelector('h3').textContent='Relationship conversation guide';staticGuide.querySelector('details').open=false;resources.append(staticGuide)}else staticGuide.remove()}
 const footer=make('div','rmLogFooter','<button type="button" id="rmLogMore">More options</button>');
 const save=$('logBtn');save.textContent='Save activity';footer.append(save);
 // Keep native warnings, personal notes and offline queue visible.
 const warnings=['offline-queue-badge','dedupWarn','doubleDialWarn'].map(k=>$(k)||form.querySelector('.'+k)).filter(Boolean);wrapper.append(title,...warnings,row(name,type));if($('personalNotesReminder'))wrapper.append($('personalNotesReminder'));wrapper.append(row(outcome,date,method),notes,followToggle,followFields,ae,footer,optional);
 form.prepend(wrapper);
 // Remove empty old layout rows; original controls now live in the compact form.
 for(const e of [...form.children])if(e!==wrapper&&e.classList.contains('form-row')&&!e.querySelector('input,select,textarea,button'))e.remove();
 if(fast&&card){const details=make('details','rmFastLog','<summary>Quick prospecting</summary>');fast.removeAttribute('id');while(fast.firstChild)details.append(fast.firstChild);fast.replaceWith(details);card.after(details);$('rmLogFastOpen').onclick=()=>{details.open=true;details.scrollIntoView({block:'nearest',behavior:'smooth'});$('rmFastAgent')?.focus()}}
 else $('rmLogFastOpen').hidden=true;
 $('rmLogMore').onclick=()=>{
  const category=$('v334StrategicCategory').value||'';
  $('rmLogPartnerKind').value=$('activityType').value!=='Strategic Partner Meeting'?'realtor':/builder|developer/i.test(category)?'builder':/title|escrow/i.test(category)?'title':/insurance/i.test(category)?'insurance':'strategic';
  optional.showModal();
 };
 $('rmLogDone').onclick=()=>optional.close();
 for(const key of ['v234ResumeIntakeChecklist','v244OpenChecklist']){const resume=window[key];if(typeof resume==='function')window[key]=function(){const result=resume.apply(this,arguments);sync();checklist.hidden=false;checklist.open=true;if(!optional.open)optional.showModal();return result;};}
 $('rmLogPartnerKind').onchange=e=>{window.v334SetMeetingLane?.(e.target.value);};
 new MutationObserver(()=>{if(optional.open&&getComputedStyle(log).display==='none')optional.close()}).observe(log,{attributes:true,attributeFilter:['class','style','hidden']});
 optional.addEventListener('click',event=>{if(event.target!==optional)return;const r=optional.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)optional.close()});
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
    if(!$('agentInput')?.value){$('logBtn').textContent='Save activity';manualFollow=false;priorType='';priorOutcome='';if($('meetingFocus'))$('meetingFocus').value='Standard';if($('v333BuilderCompany'))$('v333BuilderCompany').value='';if($('v334StrategicCategory'))$('v334StrategicCategory').value='';if($('rmLogOptional')?.open)$('rmLogOptional').close();if($('rmLogChecklist'))$('rmLogChecklist').open=false;sync()}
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
