/* RM 2027 Log service — Phase 2 of retiring the old layer.
 * The rules for saving an activity, moved out of the old page code into one place with no form/DOM
 * dependency, so any screen (the Log form today, the six-section drawers next) saves the same way.
 * Ported line-for-line from the old logActivity(): same checks, same messages, same record, same follow-on
 * updates (old follow-ups cleared, open flag closed, contact cadence, strategic/meeting profile bridges,
 * prospect converted after a New Realtor Meeting, onboarding checklist pending/complete, offline queue).
 * Shared helpers still provided by the page are called through window until Phase 4 moves them here.
 *
 * RM27Log.save(entry, ui) → {ok, saved, queued, message, level, id, isNewRealtorMeeting, intakeComplete}
 *   entry: {agent, type, date, outcome, followupDate, contactMethod, notes, referredBy, rmAttendees:[…],
 *           owner, meetingFocus, company, category, lp, nextStepOwner, intakeStates}
 *   ui:    {confirm(msg)→bool, gate:'full'|'quick'}  */
(function(root){
'use strict';

const call=(k,...a)=>typeof root[k]==='function'?root[k](...a):undefined;
const countWords=s=>typeof root.countWords==='function'?root.countWords(s):String(s||'').trim().split(/\s+/).filter(Boolean).length;
// Top-level const/let in the page's scripts are shared by name but are not window properties.
const G={get DIRECTOR_LEADERSHIP_TYPES(){return typeof DIRECTOR_LEADERSHIP_TYPES!=='undefined'?DIRECTOR_LEADERSHIP_TYPES:[];},get NOTES_REQUIRED_TYPES(){return typeof NOTES_REQUIRED_TYPES!=='undefined'?NOTES_REQUIRED_TYPES:[];},get NOTES_MANDATORY_NO_MIN(){return typeof NOTES_MANDATORY_NO_MIN!=='undefined'?NOTES_MANDATORY_NO_MIN:[];},get MIN_NOTE_WORDS(){return typeof MIN_NOTE_WORDS!=='undefined'?MIN_NOTE_WORDS:10;},get COMPLETE_TAG(){return typeof COMPLETE_TAG!=='undefined'?COMPLETE_TAG:'';},get amandaDisplayNames(){return typeof amandaDisplayNames!=='undefined'?amandaDisplayNames:{};},get agentNames(){return typeof agentNames!=='undefined'?agentNames:[];}};
const list=k=>Array.isArray(G[k])?G[k]:[];
const fail=(message)=>({ok:false,saved:false,message,level:'error'});

async function save(e,ui){
  ui=ui||{};const confirmFn=ui.confirm||(m=>root.confirm(m));
  let agentName=String(e.agent||'').trim();const activityType=e.type,date=e.date,outcome=e.outcome;
  const followupDate=e.followupDate||null,contactMethod=e.contactMethod||'Call';
  if(list('DIRECTOR_LEADERSHIP_TYPES').indexOf(activityType)>=0&&!agentName)agentName='RM Team';
  let notes=String(e.notes||'').trim()||null;const rawNotes=String(e.notes||'').trim();
  const referredBy=String(e.referredBy||'').trim();
  if(referredBy&&(activityType==='Cold Calls'||activityType==='New Realtor Meeting'))notes='🌾 Referred by: '+referredBy+(notes?' — '+notes:'');
  const MIN=G.MIN_NOTE_WORDS;
  if(!agentName)return fail('Please enter an agent name.');
  if(!date)return fail('Please select a date.');
  if(!outcome)return fail('Outcome is required before saving.');
  if(outcome==='Requires follow-up'&&!followupDate)return fail("Set a follow-up date when outcome is 'Requires follow-up'.");
  if(activityType==='New Realtor Meeting'&&/^(Meeting Held|Positive)$/i.test(outcome)&&!rawNotes)return fail('Add a brief note about the meeting.');
  if(outcome==='Meeting Scheduled'&&!followupDate)return fail('Add the date it’s scheduled for so the tracker records the meeting.');
  if(outcome==='Needs manager attention'&&countWords(notes)<MIN)return fail("Explain what's being escalated — minimum "+MIN+' words.');
  if(outcome!=='Meeting Scheduled'&&list('NOTES_REQUIRED_TYPES').indexOf(activityType)>=0&&countWords(notes)<MIN)return fail(activityType+' needs detailed notes — minimum '+MIN+' words.');
  if(list('NOTES_MANDATORY_NO_MIN').indexOf(activityType)>=0&&countWords(notes)<1&&!(root.RM27Notes&&root.RM27Notes.coldMiss(activityType,outcome)))return fail(activityType+' needs a note before saving: why you reached out and what happens next.');
  const rmAttendees=(e.rmAttendees||[]).filter(x=>x==='Amanda'||x==='Nyny');
  if(!rmAttendees.length)return fail('Select at least one RM involved.');
  const thin=rmAttendees.includes('Amanda')&&root.RM27Notes&&root.RM27Notes.check({act_type:activityType,act_date:date,outcome,notes,follow_up_date:followupDate});if(thin)return fail(thin);
  const activityOwner=rmAttendees.length===1?rmAttendees[0]:(e.owner||rmAttendees[0]);
  const meetingFocus=e.meetingFocus||'',meetingCompany=String(e.company||'').trim(),meetingCategory=String(e.category||'').trim();
  const lpAttendee=String(e.lp||'').trim(),nextStepOwner=String(e.nextStepOwner||'').trim();
  if((followupDate||outcome==='Requires follow-up'||outcome==='Meeting Scheduled')&&!nextStepOwner)return fail('Choose who owns the next step before saving.');
  try{
    const resolved=await root.findAgentProfileByName(agentName);
    if(resolved.ambiguous)return fail('More than one contact matches. Open the correct profile from Contacts before logging.');
    if(resolved.exact)agentName=resolved.exact.agent_name;
  }catch(err){
    if(!call('isNetworkFailure',err))return fail('Could not verify the contact. Please retry before saving.');
    const dn=G.amandaDisplayNames||{};const aliases=Object.keys(dn).filter(k=>String(dn[k]||'').trim().toLowerCase()===agentName.toLowerCase());
    if(aliases.length>1)return fail('Multiple contacts match this name. Reconnect before saving.');
    if(aliases.length===1)agentName=(G.agentNames||[]).find(n=>n.toLowerCase()===aliases[0])||aliases[0];
  }
  if(root._rmFullGateBusy)return {ok:false,saved:false,silent:true};
  root._rmFullGateBusy=true;let gateOk=false;
  try{gateOk=await root.wp37GatePartnerTouch(agentName,activityType,outcome,activityOwner,ui.gate||'full');}finally{root._rmFullGateBusy=false;}
  if(!gateOk)return {ok:false,saved:false,silent:true,gated:true};
  const methodEmoji={Call:'☎️',Text:'📱',Email:'✉️','In Person':'🤝'}[contactMethod]||'☎️';
  if(notes)notes=methodEmoji+' '+notes;else if(contactMethod!=='Call')notes=methodEmoji;
  // “New build” in the note is kept as a tag so it can be shown and counted.
  const nb=root.RM27Parse&&rawNotes?root.RM27Parse.newBuild(rawNotes):null;if(nb&&!/\[NEW_BUILD:/.test(notes||''))notes=(notes||'')+' [NEW_BUILD:'+nb+']';
  notes=root.appendRmMeta(notes,activityOwner,meetingFocus,'',rmAttendees,lpAttendee?[lpAttendee]:[],nextStepOwner);
  const isStrategicPartnerMeeting=activityType==='Strategic Partner Meeting'||meetingFocus==='Builder / Developer';
  const isNewRealtorMeeting=activityType==='New Realtor Meeting'&&!isStrategicPartnerMeeting&&root.rmConfirmedHeldOutcome(outcome);
  const intakeStates=isNewRealtorMeeting?(e.intakeStates||{}):null;
  let intakeComplete=isNewRealtorMeeting?root.allIntakeDone(intakeStates):true;
  if(isNewRealtorMeeting)root._rmLastMeetingProfileMissing=[];
  try{
    const existing=await root.sbFetch('amanda_activities?agent_name=ilike.'+encodeURIComponent(agentName)+'&act_type=eq.'+encodeURIComponent(activityType)+'&act_date=eq.'+date+'&limit=1');
    // A meeting that is already logged is refused by the database, with the reason. Everything else asks first.
    if(existing.length>0&&!/^(break breads?|business planning|team meeting|new realtor meeting|strategic partner meeting)$/i.test(activityType)&&!confirmFn('⚠️ '+activityType+' is already logged for '+agentName+' on '+date+'.\n\nIf this is the SAME meeting, cancel and edit the existing record to add RM/LP attendees instead of creating a duplicate.\n\nLog a separate activity anyway?'))return {ok:false,saved:false,silent:true,cancelled:true};
  }catch(err){console.warn('Duplicate check failed (non-critical):',err);}
  let finalNotes=notes;
  if(isNewRealtorMeeting)finalNotes=intakeComplete?(notes?G.COMPLETE_TAG+'\n\n'+notes:G.COMPLETE_TAG):root.buildPendingNotes(intakeStates,notes);
  let saved=false,insertedRow=null;
  try{
    const inserted=await root.sbFetch('amanda_activities',{method:'POST',body:JSON.stringify({agent_name:agentName,act_type:activityType,act_date:date,outcome,follow_up_date:followupDate,notes:finalNotes})});
    saved=true;insertedRow=inserted&&inserted[0]?inserted[0]:null;
    await root.clearOldFollowups(agentName,insertedRow&&insertedRow.id);
    await root.completeActiveFlagAfterActivity(agentName);
    await root.rmSmartUpdateNurtureCadence(agentName,outcome,date,followupDate);
    if(isStrategicPartnerMeeting&&typeof root.rmSmartEnsureStrategicProfile==='function'){
      try{await root.rmSmartEnsureStrategicProfile(agentName,{category:meetingCategory||(meetingFocus==='Builder / Developer'?'Builder / Developer':'Other'),brokerage:meetingCompany,meetingDate:(outcome==='Meeting Scheduled'?followupDate:date),held:root.rmConfirmedHeldOutcome(outcome),lp:lpAttendee});}
      catch(err){console.warn('v332 strategic profile bridge',err);call('toast','Meeting saved, but the strategic relationship profile still needs attention.','warning',4500);}
    }
    if(outcome==='Meeting Scheduled'&&!isStrategicPartnerMeeting&&typeof root.rmSmartPromoteScheduledProspect==='function'){
      try{await root.rmSmartPromoteScheduledProspect(agentName,{meetingDate:followupDate,source:'Log Activity',activityType,activityOwner,lp:lpAttendee});}
      catch(err){console.warn('v330 scheduled-meeting profile bridge',err);call('toast','Activity saved, but the contact profile still needs attention.','warning',4500);}
    }
    if(isNewRealtorMeeting){
      try{const prospectRows=await root.sbFetch('outreach_prospects?agent_name=ilike.'+encodeURIComponent(agentName)+'&select=id,status&limit=50').catch(()=>[]);
        for(const pr of (prospectRows||[]))await root.sbFetch('outreach_prospects?id=eq.'+encodeURIComponent(pr.id),{method:'PATCH',prefer:'return=minimal',body:JSON.stringify({status:'Converted',follow_up_date:null})}).catch(()=>{});
      }catch(err){console.warn('Could not convert prospect lifecycle after New Realtor Meeting:',err);}
      if(typeof root.rmSmartPromoteHeldMeeting==='function'){
        try{await root.rmSmartPromoteHeldMeeting(agentName,{meetingDate:date,activityOwner,lp:lpAttendee});}
        catch(err){console.warn('v330 held-meeting profile bridge',err);root._rmLastMeetingProfileMissing=['contact profile'];}
      }
      if(intakeComplete&&typeof root.rmSmartRequireMeetingProfile==='function'){
        let profileReady=false;
        try{profileReady=await root.rmSmartRequireMeetingProfile(agentName,{activityOwner});}
        catch(err){console.warn('Meeting activity saved; profile verification failed after the primary save:',err);root._rmLastMeetingProfileMissing=['contact profile'];}
        if(!profileReady){intakeComplete=false;if(intakeStates)intakeStates.intakeContactConfirm=false;finalNotes=root.buildPendingNotes(intakeStates,notes);
          if(insertedRow&&insertedRow.id)await root.sbFetch('amanda_activities?id=eq.'+encodeURIComponent(insertedRow.id),{method:'PATCH',prefer:'return=minimal',body:JSON.stringify({notes:finalNotes,edited_at:new Date().toISOString()})}).catch(err=>console.warn('Could not mark saved meeting checklist pending:',err));}
      }
    }
    const pc=s=>typeof root.properCase==='function'?root.properCase(s):s;let message,level='success';
    if(isNewRealtorMeeting){const needs=!intakeComplete||((root._rmLastMeetingProfileMissing||[]).length>0);message='Meeting saved for '+pc(agentName)+(needs?'. Contact details or checklist items still need attention.':'.');level=needs?'warning':'success';}
    else if(outcome==='Meeting Scheduled')message='YES! Meeting booked with '+pc(agentName)+'! Go get them!';
    else message='Logged successfully';
    return {ok:true,saved:true,id:insertedRow&&insertedRow.id,agent:agentName,message,level,isNewRealtorMeeting,intakeComplete,outcome};
  }catch(err){
    const msg=err.message||'Unknown error';console.error('Log error:',err);
    if(saved)return {ok:false,saved:true,partial:true,level:'warning',message:'Activity saved. A follow-up update or refresh failed. Do not save again; check Activity Feed and refresh.'};
    if(call('isNetworkFailure',err)&&!isNewRealtorMeeting){root.queueOffline(agentName,activityType,date,outcome,finalNotes,followupDate);return {ok:true,saved:false,queued:true,level:'success',message:'No connection — saved offline, will sync automatically ✓'};}
    if(msg.includes('permission')||msg.includes('policy')||msg.includes('RLS'))return {ok:false,saved:false,level:'error',banner:'Write permission denied – check RLS policy on amanda_activities table',message:'Save failed: Permission denied (RLS policy).'};
    if(msg.includes('401')||msg.includes('403'))return {ok:false,saved:false,level:'error',banner:'Authentication failed – may need to whitelist Supabase domain',message:'Save failed: Auth error. Contact IT.'};
    return {ok:false,saved:false,level:'error',message:(err.code==='23514'||/already (logged|saved)|this call to the note|can’t be saved as/.test(msg)?'Not saved: ':'Save failed: ')+msg};
  }
}
root.RM27Log={save};
})(window);
