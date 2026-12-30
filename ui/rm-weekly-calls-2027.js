(function(){
  const DAY=86400000;
  const norm=s=>String(s||'').trim().toLowerCase().replace(/\s+/g,' ');
  const meta=(s,k)=>{const m=String(s||'').match(new RegExp('\\['+k+':([^\\]]*)\\]','i'));return m?String(m[1]||'').trim():''};
  function isStrategic(p){return String(p&&p.relationship_type||'').toLowerCase()==='strategic_partner'}
  function ownerFor(name,rows){const k=norm(name),m=(rows||[]).filter(r=>r&&norm(r.agent_name)===k);const n=m.find(r=>norm(r.rm)==='nyny'),a=m.find(r=>norm(r.rm)==='amanda');return n?'Nyny':a?'Amanda':(m[0]&&m[0].rm)||''}
  const OWNER_CONFIRM_TYPE='Relationship Ownership Confirmation';
  function latestOwnerConfirmation(name,rows){
    const k=norm(name),match=(rows||[]).filter(r=>r&&norm(r.agent_name)===k&&r.act_type===OWNER_CONFIRM_TYPE).sort((a,b)=>Date.parse(b.created_at||b.act_date||0)-Date.parse(a.created_at||a.act_date||0))[0];
    const outcome=norm(match&&match.outcome);
    return outcome==='nyny confirmed'?'Nyny':outcome==='amanda confirmed'?'Amanda':'';
  }
  function weeklyAgentEligible(p,owners,currentDay){
    if(!p||!p.agent_name)return false;
    const tier=String(p.tier||p.powerbi_level||'').trim().toUpperCase();
    if(tier!=='C')return false;
    const recent=[p.latest_lead_date,p.latest_close_date].some(value=>{
      const d=String(value||'').slice(0,10),age=(Date.parse(currentDay+'T12:00:00Z')-Date.parse(d+'T12:00:00Z'))/DAY;
      return Number.isFinite(age)&&age>=0&&age<=89;
    });
    if(!recent)return false;
    if(/^(builder|builder_rep|builder rep|title|title_rep|title rep)$/i.test(String(p.relationship_type||'')))return false;
    const k=norm(p.agent_name);
    if((owners||[]).some(o=>norm(o.agent_name)===k&&(o.rm==='__REMOVED__'||o.lp==='__REMOVED__')))return false;
    if(p.do_not_contact===true||String(p.display_name||'').trim()==='__HIDDEN__'||/^__/.test(norm(p.agent_name))||/^(inactive|deleted|archived|removed)$/i.test(p.relationship_status||''))return false;
    if(isStrategic(p)||(typeof wp18StrategicNynyMatch==='function'&&wp18StrategicNynyMatch(p.agent_name,p)))return false;
    // Weekly ownership review must include eligible Nyny-owned C agents so they can
    // be reassigned inline. Keep every other shared routing exclusion intact.
    const reviewOwners=(owners||[]).filter(o=>!(norm(o.agent_name)===k&&norm(o.rm)==='nyny'));
    if(typeof v155AmandaRelationshipAllowed==='function')return v155AmandaRelationshipAllowed(p.agent_name,p,tier,reviewOwners);
    return true;
  }
  window.rmV267WeeklyAgentEligible=weeklyAgentEligible;
  function shouldShowOwnershipReview(p,owners,confirmations,currentDay){
    if(!weeklyAgentEligible(p,owners,currentDay))return false;
    const owner=ownerFor(p.agent_name,owners||[]),confirmed=latestOwnerConfirmation(p.agent_name,confirmations||[]);
    return !(norm(owner)==='nyny'&&confirmed==='Nyny');
  }
  window.rmV267LatestOwnerConfirmation=latestOwnerConfirmation;
  window.rmV267ShouldShowOwnershipReview=shouldShowOwnershipReview;
  function weekStart(value){const ny=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),d=new Date((value||ny)+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);return d.toISOString().slice(0,10)}
  async function allRows(query){const rows=[];for(let offset=0;;offset+=1000){const page=await sbFetch(query+'&limit=1000&offset='+offset);if(!Array.isArray(page))throw new Error('Could not read the complete call list');rows.push(...page);if(page.length<1000)return rows}}
  async function fetchState(){
    const todayStr=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()), currentDay=typeof today==='function'?today():todayStr,week=weekStart(currentDay);
    const [profiles,owners,acts,tx,ownershipConfirmations,onHold]=await Promise.all([
      allRows('agent_profiles?select=*&order=agent_name.asc'),
      allRows('agent_assignments?select=*&order=agent_name.asc'),
      allRows('amanda_activities?select=*&act_date=gte.'+week+'&act_date=lte.'+currentDay+'&order=created_at.desc,id.desc'),
      allRows('amanda_activities?act_type=eq.Tuesday%20Call%20Plan%20Snapshot&select=agent_name,notes,created_at&order=created_at.desc,id.desc'),
      allRows('amanda_activities?act_type=eq.Relationship%20Ownership%20Confirmation&select=*&order=created_at.desc,id.desc'),
      sbFetch('rpc/rm2027_on_hold').catch(()=>[]) // waiting to hear whether they are ours
    ]);
    if(typeof rmRefreshActiveContractBuyerAgents==='function')await rmRefreshActiveContractBuyerAgents().catch(()=>null);
    const contracts=new Set();
    // Use the latest published transaction snapshot until a newer snapshot replaces it.
    ['LP_HEADER','RM_HEADER'].forEach(lane=>{
      const head=tx.find(a=>meta(a.notes,'TUE_PLAN_LANE')===lane);if(!head)return;
      const batch=meta(head.notes,'TUE_PLAN_BATCH');
      tx.filter(a=>meta(a.notes,'TUE_PLAN_BATCH')===batch).forEach(a=>{
        if(meta(a.notes,'TUE_PLAN_LANE')==='RM_LISTING'&&a.agent_name)contracts.add(norm(a.agent_name));
        ['BUYER_AGENT','LISTING_AGENT','TXN_LISTING_AGENT'].forEach(key=>{const name=meta(a.notes,key);if(name)contracts.add(norm(name))});
      });
    });
    const by=new Map();profiles.forEach(p=>{const k=norm(p.agent_name);if(k&&!by.has(k))by.set(k,p)});
    owners.forEach(o=>{const k=norm(o.agent_name);if(k&&!by.has(k))by.set(k,{agent_name:o.agent_name})});
    const isWeeklyCall=a=>{
      if(!/^(Agent Talk-to|Active Agent Talk-to|Realtor Calls?|Weekly Realtor Call|Market Update)$/i.test(String(a.act_type||'').trim()))return false;
      if(typeof getRmAttendees==='function'&&!getRmAttendees(a).includes('Amanda'))return false;
      if(/^(Text|Email)$/i.test(meta(a.notes,'CHANNEL'))||(/^(text|email)/i.test(String(a.outcome||''))))return false;
      return !/cancel|not completed/i.test(String(a.outcome||''));
    };
    const rows=[];let activeContracts=0;
    const held=new Set((Array.isArray(onHold)?onHold:[]).map(h=>h.agent_key)),plain=n=>String(n||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
    by.forEach((p,k)=>{
      if(held.has(plain(p.agent_name)))return;
      if(!shouldShowOwnershipReview(p,owners,ownershipConfirmations,currentDay))return;
      if(contracts.has(k)){activeContracts++;return;}
      const logs=acts.filter(a=>norm(a.agent_name)===k&&String(a.act_date||'')>=week&&String(a.act_date||'')<=currentDay&&isWeeklyCall(a));
      const connected=logs.some(a=>/positive|connected|answered|spoke|talked|reached|meaningful/i.test(a.outcome||'')&&!/not connected|no answer|voicemail|not reached/i.test(a.outcome||''));
      const relationshipOwner=ownerFor(p.agent_name,owners);
      rows.push({name:p.agent_name,owner:norm(relationshipOwner)==='nyny'?'Nyny':'Amanda',phone:p.phone||'',tier:p.tier||'',due:!logs.length,connectionDue:!connected,waiting:false,connected,attempts:logs.length,lastCall:logs[0]||null});
    });
    rows.sort((a,b)=>Number(b.due)-Number(a.due)||a.name.localeCompare(b.name));
    const topic=acts.find(a=>a.act_type==='Weekly Realtor Topic');
    return {rows,week,activeContracts,tracked:rows.length+activeContracts,topic:topic?topic.notes:'',snapshotAvailable:tx.some(a=>/^(LP_HEADER|RM_HEADER)$/.test(meta(a.notes,'TUE_PLAN_LANE')))};
  }
  window.rmV267GetWeeklyCallState=fetchState;
})();
