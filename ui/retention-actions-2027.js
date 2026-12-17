(function(root){
'use strict';
const groups={
'Connected':{'Relationship going well':['relationship_touchpoint','recognition','growth'],'Business slowed':['business_planning','business_resources'],'Other lender':['preferences','director_review'],'Concern expressed':['resolve_concern','director_review'],'Growth opportunity':['business_planning','introduction','business_resources'],'Personal circumstances':['defer','personal_touchpoint'],'Interested in meeting':['business_planning','break_bread','team_meeting']},
'Unable to connect':{'No answer':['outreach','preferred_channel'],'Voicemail left':['outreach','preferred_channel'],'Message sent':['outreach'],'Repeated unsuccessful attempts':['director_review','nurture']},
'Meeting or engagement':{'Business planning completed':['commitment','resources','progress_review'],'Break bread completed':['commitment','relationship_touchpoint'],'Team meeting completed':['resources','introduction'],'Introduction completed':['relationship_touchpoint'],'Education or event engagement':['resources','growth']},
'Relationship status changed':{'Exclusive other lender':['director_review','nurture'],'Reduced production':['nurture','defer'],'Retired or left industry':['classification_review'],'Requested no outreach':['suppress_outreach'],'Relationship re-established':['post_recovery','monitor_referrals']}
};
const labels={relationship_touchpoint:'Plan purposeful relationship outreach',recognition:'Recognize an accomplishment',growth:'Explore growth opportunity',business_planning:'Arrange business planning',business_resources:'Identify business development resources',preferences:'Understand lender preferences',director_review:'Request Director review',resolve_concern:'Resolve documented concern',introduction:'Coordinate warm introduction',defer:'Defer outreach until agreed date',personal_touchpoint:'Plan appropriate personal touchpoint',break_bread:'Arrange coffee or lunch',team_meeting:'Arrange Realtor team meeting',outreach:'Schedule purposeful outreach',preferred_channel:'Use preferred communication channel',nurture:'Establish long-term nurture plan',commitment:'Fulfill agreed commitment',resources:'Deliver requested resources',progress_review:'Review progress toward agreed goals',classification_review:'Review portfolio classification',suppress_outreach:'Stop outreach and update preferences',post_recovery:'Establish 30-day recovery reinforcement plan',monitor_referrals:'Monitor verified referral activity',custom:'Other specific action'};
function recommendations(group,outcome){return (groups[group]?.[outcome]||[]).map(id=>({id,label:labels[id]}));}
function prepare({agentId,activityId,group,outcome,feedback='',actions=[],risk}){
 if(!agentId||!activityId||!groups[group]?.[outcome])throw Error('Valid agent, activity and outcome required');
 if(!Array.isArray(actions))throw Error('Actions must be an array');
 if(!actions.length)throw Error('A specific next action is required');
 const allowed=new Set([...groups[group][outcome],'custom','director_review']);
 if(outcome==='Requested no outreach'&&(actions.length!==1||actions[0].id!=='suppress_outreach'))throw Error('Honor outreach suppression');
 const keys=new Set();
 const tasks=actions.map(a=>{
 if(!allowed.has(a.id)||!a.ownerId||!String(a.detail||'').trim()||!/^\d{4}-\d{2}-\d{2}$/.test(a.due||'')||!Number.isFinite(Date.parse(a.due))||new Date(a.due).toISOString().slice(0,10)!==a.due)throw Error('Each action requires valid type, owner, detail and due date');
 if(!a.actionKey||keys.has(a.actionKey))throw Error('Each action requires a unique stable key');keys.add(a.actionKey);
 return {agentId,activityId,idempotencyKey:activityId+':'+a.actionKey,type:a.id,title:labels[a.id],ownerId:a.ownerId,detail:a.detail.trim(),due:a.due,status:'open'};
 });
 if(risk==='emergency'&&outcome!=='Requested no outreach'&&!tasks.some(t=>t.type==='director_review'))throw Error('Emergency recovery requires Director review');
 return {agentId,activityId,group,outcome,feedback:String(feedback).trim(),tasks,requiresSuppression:outcome==='Requested no outreach',meaningfulContact:group==='Connected'||group==='Meeting or engagement'};
}
root.RMRetentionActions2027=Object.freeze({groups,labels,recommendations,prepare});
})(globalThis);
