/* RM 2027 guided outreach: outcomes, purpose-driven recommendations and the save payload.
 * The payload is persisted atomically by public.rm2027_save_outreach (one transaction,
 * idempotent client_key). Each recommended action maps to a real workflow there. */
(function(root){
  'use strict';
  const STRATEGIES=Object.freeze(['Reconnect','Help grow their business','Listen and resolve','Strengthen team connection','Leadership intervention','Long-term nurture']);
  const OUTCOMES=Object.freeze({
    'Connected':['Relationship going well','Business has slowed','Working with another lender','Concern or frustration expressed','Growth opportunity identified','Personal circumstances','Interested in meeting','Other feedback'],
    'Unable to connect':['No answer','Voicemail left','Email or text sent','Repeated unsuccessful attempts'],
    'Meeting or engagement':['Business planning completed','Break bread completed','Team meeting completed','New Realtor meeting completed','Strategic partner meeting completed','Introduction completed','Education or event engagement'],
    'Relationship status changed':['Working exclusively with another lender','Reduced production or part-time','Retired or left industry','Requested no further outreach','Relationship re-established','Already working with another NFM loan officer','Covered through their team lead']
  });
  const REASONS=Object.freeze(['Market slowdown','Personal circumstances','Working with another lender','Service concerns','Communication concerns','Lack of engagement','Team or ownership transition','Reduced production or part-time status','Retirement or career change','Unknown']);
  // type -> what really happens on save (see rm2027_save_outreach)
  const ACTION_TYPES=Object.freeze({
    business_planning:{strategy:'Help grow their business',effect:'Updates business planning to Invited and creates a scheduling task',days:3},
    break_bread:{strategy:'Strengthen team connection',effect:'Creates a relationship meeting task',days:7},
    team_meeting:{strategy:'Strengthen team connection',effect:'Creates a team meeting task',days:10},
    director_review:{strategy:'Leadership intervention',effect:'Adds to Director Hub priorities (owner: Nyny)',days:2,owner:'Nyny'},
    introduction:{strategy:'Strengthen team connection',effect:'Creates an assigned introduction task',days:5},
    resolve_concern:{strategy:'Listen and resolve',effect:'Opens a resolution item with an owner and deadline',days:2},
    resources:{strategy:'Help grow their business',effect:'Creates an outstanding commitment',days:3},
    outreach:{strategy:'Reconnect',effect:'Adds to the future worklist on the due date',days:5},
    nurture:{strategy:'Long-term nurture',effect:'Updates the outreach cadence',days:60},
    monitor_referrals:{strategy:'Long-term nurture',effect:'Completes itself when their next referral arrives',days:30},
    suppress_outreach:{strategy:'Long-term nurture',effect:'Saves do-not-contact and cancels open outreach tasks',days:0},
    with_nfm:{strategy:'Strengthen team connection',effect:'Takes them off your outreach list. Nothing goes to Nyny.',days:0},
    team_covered:{strategy:'Strengthen team connection',effect:'Pauses routine outreach until this date',days:90},
    classification_review:{strategy:'Long-term nurture',effect:'Creates a portfolio classification review',days:2,owner:'Nyny'},
    post_recovery:{strategy:'Strengthen team connection',effect:'Creates the 30-day reinforcement plan (days 7, 14 and 30)',days:7},
    growth:{strategy:'Help grow their business',effect:'Creates a growth task',days:7},
    personal_touch:{strategy:'Strengthen team connection',effect:'Creates a personal touchpoint task',days:7},
    custom:{strategy:null,effect:'Creates a task',days:3}
  });
  const R=(type,title,detail)=>({type,title,detail});
  const RECS=Object.freeze({
    'Business has slowed':[R('business_planning','Arrange business planning','Offer a planning session to set 2027 goals'),R('growth','Understand current business challenges','Ask what has changed in their pipeline and market'),R('resources','Identify business development resources','Share resources that match their goals'),R('growth','Invite to relevant education','Invite to the next class or event that fits'),R('growth','Explore appropriate marketing opportunities','Review co-marketing options that fit their goals')],
    'Working with another lender':[R('growth','Understand lender preferences','Learn what the other lender provides that they value'),R('growth','Identify relationship gaps','Document where our service fell short'),R('director_review','Request Director outreach','Ask Nyny to reach out leader-to-leader'),R('monitor_referrals','Explore future partnership opportunities','Watch for the next verified referral')],
    'Working exclusively with another lender':[R('director_review','Request Director outreach','Ask Nyny to decide the long-term strategy'),R('nurture','Move to long-term nurture','Reduce cadence; stay visible without pressure')],
    'Concern or frustration expressed':[R('resolve_concern','Document the concern and assign a resolution owner','Describe the concern and who will fix it'),R('director_review','Escalate when appropriate','Ask Nyny to review'),R('outreach','Confirm resolution with the Realtor','Close the loop once resolved')],
    'Relationship going well':[R('growth','Identify growth opportunities','Ask about upcoming listings and buyers'),R('personal_touch','Recognize a meaningful accomplishment','Acknowledge a recent win'),R('team_meeting','Strengthen team connection','Offer a team or office meeting'),R('break_bread','Plan purposeful relationship engagement','Coffee or lunch with an agenda')],
    'Growth opportunity identified':[R('growth','Advance the growth opportunity','Document the opportunity and the next step'),R('business_planning','Arrange business planning','Turn the opportunity into a plan'),R('introduction','Coordinate an LP introduction','Introduce the right Loan Partner')],
    'Personal circumstances':[R('personal_touch','Offer an appropriate personal touchpoint','Send a thoughtful note'),R('nurture','Adjust outreach timing','Give them space; set the next date'),R('outreach','Respect the agent\'s preferences','Use their preferred channel and timing')],
    'Interested in meeting':[R('break_bread','Schedule the meeting','Confirm date, place and purpose'),R('business_planning','Arrange business planning','Use the meeting for 2027 planning')],
    'Other feedback':[R('outreach','Advance agreed commitments','Follow up on what was discussed'),R('resources','Deliver requested resources','Send what they asked for')],
    'No answer':[R('outreach','Schedule another purposeful outreach attempt','Try a different time with a clear reason to talk'),R('outreach','Use the preferred communication channel','Text or email if they prefer')],
    'Voicemail left':[R('outreach','Schedule another purposeful outreach attempt','Follow up with a specific reason'),R('outreach','Use the preferred communication channel','Send a short text referencing the voicemail')],
    'Email or text sent':[R('outreach','Schedule another purposeful outreach attempt','Call if there is no reply')],
    'Repeated unsuccessful attempts':[R('outreach','Review previous attempts and change approach','Try a new channel or time'),R('director_review','Request Director review','Ask Nyny whether to change strategy')],
    'Business planning completed':[R('resources','Advance agreed commitments','Deliver what was promised in the plan'),R('outreach','Review progress toward business goals','Set a progress conversation')],
    'Break bread completed':[R('outreach','Advance agreed commitments','Follow up on what was discussed'),R('business_planning','Arrange business planning','Turn momentum into a plan')],
    'Team meeting completed':[R('outreach','Advance agreed commitments','Follow up with the team'),R('introduction','Coordinate an LP introduction','Connect agents with the right Loan Partner')],
    'New Realtor meeting completed':[R('introduction','Coordinate an LP introduction','Assign and introduce the Loan Partner'),R('outreach','Strengthen the new partnership','Second conversation within two weeks')],
    'Strategic partner meeting completed':[R('outreach','Advance agreed commitments','Follow up on agreed next steps')],
    'Introduction completed':[R('outreach','Confirm the introduction landed','Ask both sides how it went')],
    'Education or event engagement':[R('outreach','Advance agreed commitments','Follow up on what they learned'),R('growth','Identify business growth opportunities','Ask what they want to apply')],
    'Reduced production or part-time':[R('nurture','Move to long-term nurture','Lower cadence that fits their schedule'),R('classification_review','Portfolio classification review','Review tier and coverage')],
    'Retired or left industry':[R('classification_review','Portfolio classification review','Review tier and coverage')],
    'Requested no further outreach':[R('suppress_outreach','Stop outreach and record the preference','Realtor asked for no further outreach')],
    'Already working with another NFM loan officer':[R('with_nfm','Take them off the outreach list','They already work with an NFM loan officer')],
    'Covered through their team lead':[R('team_covered','Touch base through their team lead','Their team lead is our main contact')],
    'Relationship re-established':[R('post_recovery','Create the 30-day reinforcement plan','Reinforce the renewed partnership'),R('monitor_referrals','Monitor referral activity','Watch for their next referral')]
  });
  function addBusinessDays(iso,n){const d=new Date(iso+'T12:00:00Z');let i=0;while(i<n){d.setUTCDate(d.getUTCDate()+1);const w=d.getUTCDay();if(w&&w<6)i++;}return d.toISOString().slice(0,10);}
  function recommend({outcome,risk,employee='Amanda',today}){
    const t=today||new Date().toISOString().slice(0,10);
    const list=(RECS[outcome]||[]).map((r,i)=>{const meta=ACTION_TYPES[r.type]||ACTION_TYPES.custom;
      return {key:'r'+i,type:r.type,strategy:meta.strategy,title:r.title,detail:r.detail,owner:meta.owner||employee,
        due:meta.days>=30?addBusinessDays(t,Math.round(meta.days*5/7)):addBusinessDays(t,Math.max(meta.days,0)),effect:meta.effect};});
    if((risk==='emergency'||risk==='critical')&&!list.some(a=>a.type==='director_review')&&OUTCOMES['Connected'].includes(outcome))
      list.push({key:'rd',type:'director_review',strategy:'Leadership intervention',title:'Request Director review of the recovery strategy',detail:'Relationship is '+risk+'; Director visibility required',owner:'Nyny',due:addBusinessDays(t,1),effect:ACTION_TYPES.director_review.effect});
    return list;
  }
  function isMeaningful(group,outcome){return group==='Connected'||group==='Meeting or engagement'||outcome==='Relationship re-established';}
  function validate(p){
    const e=[];
    if(!p.agent_name)e.push('Choose an agent');
    if(!OUTCOMES[p.group]||!OUTCOMES[p.group].includes(p.outcome))e.push('Choose what happened');
    if(!Array.isArray(p.actions)||!p.actions.length)e.push('Add at least one next action');
    (p.actions||[]).forEach((a,i)=>{if(!String(a.title||'').trim()||!String(a.detail||'').trim()||!String(a.owner||'').trim()||!/^\d{4}-\d{2}-\d{2}$/.test(a.due||''))e.push('Action '+(i+1)+' needs an action, details, owner and due date');});
    return e;
  }
  function payload(o){
    const key=o.client_key||('rm27-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10));
    return {client_key:key,agent_name:o.agent_name,group:o.group,outcome:o.outcome,learned:o.learned||'',reason:o.reason||'',strategy:o.strategy||'',
      employee:o.employee||'Amanda',act_date:o.act_date||'',act_type:o.act_type||'',risk:o.risk||'',days:o.days==null?'':String(o.days),
      goals:o.goals||'',growth:o.growth||'',commitments:o.commitments||'',leader:o.leader||'',participants:o.participants||'',
      completes_action_id:o.completes_action_id||'',
      actions:(o.actions||[]).map((a,i)=>({key:a.key||('c'+i),type:a.type||'custom',strategy:a.strategy||'',title:String(a.title||'').trim(),detail:String(a.detail||'').trim(),owner:String(a.owner||'').trim(),due:a.due,cadence_days:a.cadence_days||''}))};
  }
  root.RMRetentionActions2027=Object.freeze({STRATEGIES,OUTCOMES,REASONS,ACTION_TYPES,RECS,recommend,isMeaningful,validate,payload,addBusinessDays});
  if(typeof module!=='undefined'&&module.exports)module.exports=root.RMRetentionActions2027;
})(typeof globalThis==='object'?globalThis:window);
