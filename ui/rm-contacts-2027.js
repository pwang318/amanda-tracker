/* RM 2027 — Contacts directory inside Realtor Relationships.
   Same filters, rows, selection, bulk delete, export and address import as the old Contacts screen.
   The data load (loadContacts) and the edit / add-agent / duplicate pop-ups stay shared in index.html. */
(function(root){
'use strict';
const INNER="\n<div style=\"display:flex;justify-content:space-between;align-items:center;margin-bottom:14px\">\n<div></div>\n<div style=\"display:flex;gap:8px;align-items:center;flex-wrap:wrap\">\n<span style=\"font-size:11.5px;color:#315B40;background:#EDF7F0;border:1px solid #CFE4D7;border-radius:999px;padding:5px 9px;font-weight:700\">Shared directory</span>\n<button onclick=\"openAddAgentModal()\" style=\"padding:8px 14px;background:var(--brand);color:#fff;border:none;border-radius:var(--radius-sm);font-size:12px;font-weight:600;cursor:pointer;font-family:inherit;white-space:nowrap\">+ Add relationship</button>\n</div>\n</div>\n\n<div style=\"display:flex;gap:10px;margin-bottom:14px;flex-wrap:wrap\">\n<input id=\"contactsSearch\" oninput=\"filterContacts()\" placeholder=\"Find a contact by name, phone or email…\" style=\"flex:1;min-width:180px;padding:9px 11px;border:0.5px solid #D9D3C7;border-radius:8px;font-size:13px;font-family:inherit;color:#1a1a2e;outline:none\" type=\"text\"/>\n<select id=\"contactsFilter\" onchange=\"filterContacts()\" style=\"padding:8px 11px;border:0.5px solid var(--border);border-radius:8px;font-size:12px;font-family:inherit;color:var(--text-2);background:var(--surface);\">\n<option value=\"active\">Active agents</option>\n<option value=\"inactive\">Inactive agents</option>\n<option value=\"all\">All agents</option>\n<option value=\"tier-Channel\">Channel</option>\n<option value=\"tier-A\">A-tier</option>\n<option value=\"tier-B\">B-tier</option>\n<option value=\"tier-C\">C-tier</option>\n<option value=\"notier\">No tier set</option>\n<option value=\"rm-nyny\">RM owner: Nyny</option>\n<option value=\"rm-amanda\">RM owner: Amanda</option>\n<option value=\"rm-unassigned\">RM owner: Unassigned</option>\n<option value=\"bday\">Has birthday</option>\n\n</select>\n</div>\n<details class=\"rm-compact-disclosure\" id=\"rmContactManage\"><summary>Filters, export &amp; bulk management</summary><div class=\"rmV468SelectionToolbar\"><label class=\"rmV468SelectAll\"><input id=\"rmV468SelectAllShown\" type=\"checkbox\" onchange=\"rmV468SelectShown(this.checked)\"/><span>Select all shown</span></label><span id=\"rmV468SelectionCount\" aria-live=\"polite\">0 selected</span><button class=\"btn-sm\" type=\"button\" onclick=\"rmV468ClearSelection()\">Clear selection</button><button class=\"btn-sm danger\" id=\"rmV468DeleteSelectedBtn\" type=\"button\" onclick=\"rmV468DeleteSelected()\" disabled>Permanently delete selected</button></div>\n</details><div id=\"contactsDupeBanner\"></div>\n<div id=\"contacts-list\"><div class=\"no-data\">Loading contacts...</div></div>\n";
function html(){
  return '<details class="card rm27ct" id="rm27Contacts"'+(root.__rm27OpenContacts||kept.open?' open':'')+'><summary><h3>Contacts</h3><span class="muted">Shared directory · edit, export and clean up</span></summary><div class="rm27ct-body">'+INNER+'</div></details>';
}
const CONTACT_SORTS=[['first','Agent name (A–Z)'],['first-desc','Agent name (Z–A)'],['last','Last name (A–Z)'],['last-desc','Last name (Z–A)'],['tier','Tier (Channel to C)'],['lp','Loan Partner (A–Z)'],['rm','Relationship owner (A–Z)']];
const CONTACT_SORT_KEY='rm_relationship_contacts_sort_v1';
const validContactSort=v=>CONTACT_SORTS.some(([key])=>key===v)?v:'first';
function readContactSort(){try{return validContactSort(localStorage.getItem(CONTACT_SORT_KEY))}catch(e){return 'first'}}
const kept={open:false,values:{rmContactSort:readContactSort()}};
function sortContactRows(rows,sort,label,lookup){
  const mode=validContactSort(sort),text=(a,b,desc=false)=>{
    a=String(a||'').trim();b=String(b||'').trim();
    if(!a||!b)return a?-1:b?1:0;
    return (desc?-1:1)*a.localeCompare(b,'en-US',{sensitivity:'base',numeric:true});
  };
  const last=c=>{const raw=String(c.display_name||c.agent_name||'');return raw.includes(',')?raw.split(',')[0].trim():label(c).replace(/\s+(?:Jr\.?|Sr\.?|II|III|IV|V)$/i,'').trim().split(/\s+/).at(-1)||'';};
  const tier=c=>({channel:0,a:1,b:2,c:3})[String(c.tier||'').trim().toLowerCase()]??4;
  const ownership=mode==='lp'||mode==='rm'?new Map(rows.map(c=>[c,lookup(c)||{}])):null;
  const own=c=>{const v=ownership.get(c)[mode];return /^(none|unassigned)$/i.test(String(v||'').trim())?'':v;};
  return rows.slice().sort((a,b)=>{
    const byName=text(label(a),label(b))||text(a.agent_name,b.agent_name);
    if(mode==='first-desc')return text(label(a),label(b),true)||byName;
    if(mode==='last'||mode==='last-desc')return text(last(a),last(b),mode==='last-desc')||byName;
    if(mode==='tier')return tier(a)-tier(b)||byName;
    if(mode==='lp'||mode==='rm')return text(own(a),own(b))||byName;
    return byName;
  });
}
const KEEP=['contactsSearch','contactsFilter','rm470Missing','rmContactLpFilter','rmContactSort'];
async function paint(){
  const box=document.getElementById('rm27Contacts');if(!box||!box.open)return;
  if(typeof root.rmV467MountImport==='function')root.rmV467MountImport();
  if(root.__rm27ContactMountTools)root.__rm27ContactMountTools();
  KEEP.forEach(id=>{const el=document.getElementById(id);if(el&&kept.values[id]!=null&&el.value!==kept.values[id]){if(el.tagName==='SELECT'&&![...el.options].some(o=>o.value===kept.values[id]))el.append(new Option(kept.values[id],kept.values[id]));el.value=kept.values[id];}});
  if(root.rmContactLoadState!=='ready'&&typeof root.loadContacts==='function'){try{await root.loadContacts();}catch(e){}}
  else root.filterContacts();
  if(root.rmV468SyncSelection)root.rmV468SyncSelection();
}
function bind(){
  const box=document.getElementById('rm27Contacts');if(!box||box.dataset.bound)return;box.dataset.bound='1';
  box.addEventListener('toggle',()=>{kept.open=box.open;if(box.open)paint();});
  const remember=e=>{if(e.target&&KEEP.includes(e.target.id)){kept.values[e.target.id]=e.target.value;if(e.target.id==='rmContactSort'){try{localStorage.setItem(CONTACT_SORT_KEY,validContactSort(e.target.value))}catch(_){} }}};
  box.addEventListener('input',remember);box.addEventListener('change',remember);
  if(box.open)paint();
}
function finishOpen(){
  const box=document.getElementById('rm27Contacts');if(!box)return false;box.open=true;kept.open=true;bind();
  paint().then(()=>{const p=root.__rm27OpenContacts;root.__rm27OpenContacts=null;const q=document.getElementById('contactsSearch');
    if(p&&p.q!=null&&q){q.value=p.q;kept.values.contactsSearch=p.q;root.filterContacts();q.focus();}box.scrollIntoView({block:'start',behavior:'smooth'});});
  return true;
}
function open(query){
  root.__rm27OpenContacts={q:query==null?null:String(query)};
  if(root.RM2027&&typeof root.RM2027.go==='function')root.RM2027.go('portfolio');else finishOpen();
}
const baseRender=(function(){
function renderContacts(list){
  const el=document.getElementById("contacts-list");
  if(!el)return;
  if(!list.length){el.innerHTML='<div class="no-data">No contacts found.</div>';return;}
  el.innerHTML=list.map(c=>{
    const shownName=(c.display_name&&c.display_name.trim())?c.display_name.trim():resolvedDisplayName(c.agent_name);
    if(c._activityOnly){
      const initials=(shownName||"?").split(" ").map(w=>w[0]).slice(0,2).join("").toUpperCase();
      const safeName=encodeURIComponent(String(c.agent_name||''));
      const safePhone=encodeURIComponent(String(c.phone||''));
      const safeEmail=encodeURIComponent(String(c.email||''));
      const safeBrokerage=encodeURIComponent(String(c.brokerage||''));
      const o=getAgentOwnership(c.agent_name);
      return '<div class="contact-row" style="border-color:#E7CC82;background:#FFFCF3">'+
        '<div class="contact-avatar">'+initials+'</div>'+
        '<div class="contact-info">'+
          '<div class="contact-name" style="display:flex;align-items:center;gap:7px">'+escHtml(shownName)+' <span style="font-size:11.5px;font-weight:800;padding:3px 7px;border-radius:999px;background:#FFF2D6;color:#8A5A00">NEEDS CONTACT PROFILE</span></div>'+
          '<div style="font-size:11.5px;color:var(--text-3);margin-top:3px"><strong style="color:var(--brand)">RM:</strong> '+escHtml(o.rm||"Unassigned")+' &nbsp;·&nbsp; '+escHtml(c._contactSource||"Activity history")+'</div>'+
          (c.brokerage?'<div style="font-size:11.5px;color:var(--text-3);margin-top:2px">'+escHtml(c.brokerage)+'</div>':'')+
          '<div class="contact-meta">'+(c.phone?'<span>'+escHtml(c.phone)+'</span>':'<span style="color:#A56A00">No saved phone</span>')+(c.email?'<span>'+escHtml(c.email)+'</span>':'')+'</div>'+
        '</div>'+
        '<div style="display:flex;gap:5px;align-items:center;flex-shrink:0;flex-wrap:wrap;justify-content:flex-end">'+
          '<button class="btn-sm" onclick="openContactModal(decodeURIComponent(\''+safeName+'\'),decodeURIComponent(\''+safePhone+'\'),decodeURIComponent(\''+safeEmail+'\'),decodeURIComponent(\''+safeBrokerage+'\'))" style="background:var(--brand);color:#fff;border-color:var(--brand)">Create contact</button>'+
        '</div></div>';
    }
    const initials=(shownName||"?").split(" ").map(w=>w[0]).slice(0,2).join("").toUpperCase();
    const hasBday=c.birthday?true:false;
    const sn=(c.agent_name||"").replace(/"/g,"&quot;");
    return'<div class="contact-row">'+
      '<div class="contact-avatar">'+initials+'</div>'+
      '<div class="contact-info">'+
        '<div class="contact-name" style="display:flex;align-items:center;gap:7px;flex-wrap:wrap">'+escHtml(shownName)+tierBadge(c.tier)+(c._affiliation?"<small>"+escHtml(c._affiliation)+"</small>":"")+(c.lp_outreach_status==="nurture"?"<small>Nurture</small>":"")+(typeof rmSmartContactStageBadge==='function'?rmSmartContactStageBadge(c):'')+'</div>'+
        (function(){const o=getAgentOwnership(c.agent_name);return '<div style="font-size:11.5px;color:var(--text-3);margin-top:2px"><strong style="color:var(--brand)">RM:</strong> '+escHtml(o.rm||"Unassigned")+' &nbsp;·&nbsp; <strong style="color:var(--text-2)">LP:</strong> '+escHtml((o.lp&&o.lp!=="Unassigned")?o.lp:"Unassigned")+'</div>';})()+
        (c.brokerage?'<div style="font-size:11.5px;color:var(--text-3);margin-top:2px">'+escHtml(c.brokerage)+'</div>':'')+
        '<div class="contact-meta">'+
          (c.phone?'<span>'+phoneCallLink(c.agent_name,c.phone)+'</span>':'<span style="color:#A83A3A">No phone</span>')+
          (c.email?'<span>'+escHtml(c.email)+'</span>':'')+
          (String(c.relationship_type||'').toLowerCase()==='strategic_partner'?'':(c.birthday?'<span class="contact-bday">'+formatBirthdayDisplay(c.birthday)+'</span>':'<span style="color:#A83A3A">No birthday</span>'))+
        '</div>'+
      '</div>'+
      '<div style="display:flex;gap:5px;align-items:center;flex-shrink:0;flex-wrap:wrap;justify-content:flex-end">'+
        (c.relationship_status==="inactive"?('<button class="btn-sm" onclick="rmV456ReactivateContact(encodeURIComponent(\''+String(c.agent_name||"").replace(/\'/g,"%27")+'\'),this)" title="Move this contact back to active">Reactivate</button>'):'')+
        ((c.relationship_status!=="inactive"&&c.do_not_contact!==true)?('<button class="btn-sm" data-name="'+c.agent_name.replace(/"/g,'&quot;')+'" onclick="quickLogBuddyAsk(this)" title="Log that you asked this agent for a buddy introduction">Asked buddy</button>'+
        '<button class="btn-sm" data-name="'+c.agent_name.replace(/"/g,'&quot;')+'" onclick="quickLogBuddyIntro(this)" title="Log an actual buddy introduction received from this agent">Intro received</button>'):'')+
        '<button class="btn-sm" onclick="openPortfolioNotes(this)" data-name="'+c.agent_name.replace(/"/g,'&quot;')+'" title="Open Portfolio Review / Partner Health notes">Portfolio notes</button>'+
        '<button class="btn-sm" onclick="openContactsEdit(this)" data-name="'+c.agent_name.replace(/"/g,'&quot;')+'">Contact</button>'+
      '</div>'+
    '</div>';
  }).join("");
}
return renderContacts;})();

(function(){
  'use strict';
  var selected=new Set();
  function el(id){return document.getElementById(id);}
  
  function visibleRows(){return Array.from(document.querySelectorAll('#contacts-list .contact-row'));}
  function sync(){
    var count=el('rmV468SelectionCount'),button=el('rmV468DeleteSelectedBtn'),master=el('rmV468SelectAllShown');
    var recordCount=(allContacts||[]).filter(function(c){return c&&!c._activityOnly&&selected.has(String(c.agent_name||''));}).length;
    if(count)count.textContent=recordCount+' selected';
    if(button)button.disabled=selected.size===0;
    var dupeCount=el('rmV468DupeSelectionCount'),dupeButton=el('rmV468DupeDeleteSelectedBtn');if(dupeCount)dupeCount.textContent=selected.size+' selected';if(dupeButton)dupeButton.disabled=selected.size===0;
    Array.from(document.querySelectorAll('[data-profile-name]')).forEach(function(box){box.checked=selected.has(String(box.dataset.profileName||''));});
    if(master){var boxes=visibleRows().map(function(row){return row.querySelector('.rmV468RowSelect');}).filter(function(box){return box&&!box.disabled;});var checked=boxes.filter(function(box){return box.checked;}).length;master.checked=boxes.length>0&&checked===boxes.length;master.indeterminate=checked>0&&checked<boxes.length;}
  }
  window.rmV468SyncSelection=sync;
  function renderWithSelection(list){
    var original=window.rmV468OriginalRenderContacts;
    if(typeof original==='function')original(list);
    visibleRows().forEach(function(row,index){
      var contact=(list||[])[index],wrap=document.createElement('label'),box=document.createElement('input');
      if(!contact)return;
      var profileName=String(contact.agent_name||'');
      wrap.className='rmV468RowSelectWrap';wrap.title=contact._activityOnly?'No saved contact profile to delete':(profileName?'Select '+(contact.display_name||profileName):'No contact name available');
      box.type='checkbox';box.className='rmV468RowSelect';box.dataset.profileName=profileName;box.checked=!!profileName&&selected.has(profileName);box.disabled=!!contact._activityOnly||!profileName;
      box.addEventListener('change',function(){var name=String(box.dataset.profileName||'');if(!name)return;if(box.checked)selected.add(name);else selected.delete(name);sync();});
      wrap.appendChild(box);row.insertBefore(wrap,row.firstChild);
    });
    sync();
  }
  window.rmV468OriginalRenderContacts=baseRender;
  window.renderContacts=renderWithSelection;
  window.filterContacts=function(){
    var query=el('contactsSearch'),field=el('contactsFilter');
    var ownership=typeof window.getAgentOwnership==='function'?window.getAgentOwnership:function(){return{};};
    var list=window.rmV468FilterContacts(allContacts||[],activityOnlyContacts||[],el('rm470Missing')&&el('rm470Missing').value==='profile'?'history-only':(field&&field.value||'active'),query&&query.value||'',ownership);
    window.renderContacts(list);
  };
  window.rmV468SelectShown=function(checked){visibleRows().forEach(function(row){var box=row.querySelector('.rmV468RowSelect');if(!box||box.disabled)return;box.checked=!!checked;var name=String(box.dataset.profileName||'');if(!name)return;if(checked)selected.add(name);else selected.delete(name);});sync();};
  window.rmV468ClearSelection=function(){selected.clear();visibleRows().forEach(function(row){var box=row.querySelector('.rmV468RowSelect');if(box)box.checked=false;});Array.from(document.querySelectorAll('[data-profile-name]')).forEach(function(box){box.checked=false;});sync();};
  window.rmV468ToggleProfile=function(name,checked){name=String(name||'');if(!name)return;if(checked)selected.add(name);else selected.delete(name);sync();};
  window.rmV468SelectDuplicateProfiles=function(checked){var counts=new Map();(allContacts||[]).forEach(function(c){var key=typeof agentMatchKey==='function'?agentMatchKey(c.agent_name):String(c.agent_name||'').trim().toLowerCase();if(key)counts.set(key,(counts.get(key)||0)+1);});(allContacts||[]).forEach(function(c){var key=typeof agentMatchKey==='function'?agentMatchKey(c.agent_name):String(c.agent_name||'').trim().toLowerCase(),name=String(c&&c.agent_name||'');if(!key||counts.get(key)<2||!name||c._activityOnly)return;if(checked)selected.add(name);else selected.delete(name);});sync();};
  async function removeSelectedProfiles(names){
    var selectedNames=Array.from(new Set((names||[]).map(function(name){return String(name||'');}).filter(Boolean)));
    var profiles=(allContacts||[]).filter(function(c){return c&&!c._activityOnly&&selectedNames.includes(String(c.agent_name||''));});
    if(!profiles.length){if(typeof toast==='function')toast('This is an activity-history entry, not a saved contact profile. Use Agent History to review it.','warning',6000);return;}
    var counts=new Map();profiles.forEach(function(c){var name=String(c.agent_name||'');counts.set(name,(counts.get(name)||0)+1);});
    var total=profiles.length,preview=Array.from(counts.entries()).slice(0,8).map(function(entry){return '• '+entry[0]+(entry[1]>1?' ('+entry[1]+' profile rows)':'');}).join('\n');
    var more=counts.size>8?'\n…plus '+(counts.size-8)+' more names.':'';
    if(!window.confirm('Permanently delete '+total+' selected contact profile row'+(total===1?'':'s')+'?\n\n'+preview+more+'\n\nMatching contact rows will be removed from both trackers. Activity history stays. Power BI imports will not restore deleted contacts.'))return;
    var buttons=[el('rmV468DeleteSelectedBtn'),el('rmV468DupeDeleteSelectedBtn')].filter(Boolean);
    buttons.forEach(function(button){button.disabled=true;button.textContent='Deleting…';});
    var deleted=0,failed=[];
    try{
      for(var i=0;i<selectedNames.length;i++){
        var name=selectedNames[i];
        try{
          await window.sbFetch('agent_profiles?agent_name=eq.'+encodeURIComponent(name),{method:'PATCH',prefer:'return=representation',body:JSON.stringify({relationship_status:'inactive',display_name:HIDDEN_PROFILE_MARKER})});
          const remaining=await window.sbFetch('agent_profiles?select=agent_name,relationship_status,display_name&agent_name=eq.'+encodeURIComponent(name)+'&limit=5000');
          if(!Array.isArray(remaining)||!remaining.length||remaining.some(r=>r.relationship_status!=='inactive'||r.display_name!==HIDDEN_PROFILE_MARKER))failed.push({name:name});
          else{
            const key=agentMatchKey(name);
            const siblings=await window.sbFetch('agent_profiles?select=agent_name,relationship_status,display_name&limit=5000');
            if(!Array.isArray(siblings))throw Error('Could not verify remaining contact aliases');
            if(!siblings.some(r=>agentMatchKey(r.agent_name)===key&&r.relationship_status!=='inactive'&&r.display_name!==HIDDEN_PROFILE_MARKER))await removeAgentAcrossSharedTrackers(name);
            deleted+=counts.get(name)||1;selected.delete(name);if((typeof editingContactOriginalName!=='undefined'&&editingContactOriginalName===name)||(typeof editingContactName!=='undefined'&&editingContactName===name)){if(typeof closeContactModal==='function')closeContactModal();}}
        }catch(error){failed.push({name:name,error:error});}
      }
      await window.loadContacts();if(typeof window.initAutocomplete==='function')window.initAutocomplete();
      if(el('dupeCleanupModal')&&el('dupeCleanupModal').classList.contains('open'))renderDupeCleanupList();
      var message=deleted+' profile row'+(deleted===1?'':'s')+' permanently deleted; history kept.';
      if(failed.length)message+=' '+failed.length+' name'+(failed.length===1?'':'s')+' failed — still selected for retry.';
      if(typeof window.toast==='function')window.toast(message,failed.length?'error':'success',6000);
    }catch(error){if(typeof window.toast==='function')window.toast('Delete failed: '+String(error&&error.message||error),'error',6000);}
    finally{buttons.forEach(function(button){button.textContent='Permanently delete selected';});sync();}
  }
  window.rmV468DeleteSelected=function(){removeSelectedProfiles(Array.from(selected));};
  window.rmV468DeleteCurrentProfile=function(){var name=(typeof editingContactOriginalName!=='undefined'&&editingContactOriginalName)|| (typeof editingContactName!=='undefined'&&editingContactName);if(!name)return;var key=typeof agentMatchKey==='function'?agentMatchKey(name):String(name).trim().toLowerCase();var matches=(allContacts||[]).filter(function(c){var candidate=typeof agentMatchKey==='function'?agentMatchKey(c.agent_name):String(c.agent_name||'').trim().toLowerCase();return candidate===key;});if(matches.length>1){if(typeof window.toast==='function')window.toast('More than one profile uses this name. Select the correct row in duplicate review.','error',6000);if(typeof openDupeCleanupModal==='function')openDupeCleanupModal();return;}if(matches.length===1&&matches[0].agent_name){removeSelectedProfiles([matches[0].agent_name]);return;}if(typeof toast==='function')toast('No saved profile found. Activity history is preserved separately.','warning',6000);};
  if(window.document.readyState==='loading')window.document.addEventListener('DOMContentLoaded',sync,{once:true});else sync();
})();


(function(){
 'use strict';
 const $=id=>document.getElementById(id);
 const fields=[['email','Email'],['phone','Phone'],['birthday','Birthday'],['address','Home address']];
 let current=[],base=[],lastRenderSignature=null;
 function missing(c){return fields.filter(([key])=>!String(c[key]||'').trim()).map(([key])=>key);}
 function csvCell(value){let s=String(value==null?'':value);if(/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}
 
 function matches(c,key){const m=missing(c);return !key||(key==='any'?m.length>0:key==='complete'?m.length===0:key==='profile'?!!c._activityOnly:m.includes(key));}
 const previousRender=window.renderContacts;
 window.renderContacts=function(list){
   if(window.rmContactLoadState!=='ready'){
     if($('contacts-list'))$('contacts-list').innerHTML='<div class="no-data">'+(window.rmContactLoadState==='error'?'Unable to load contacts. Refresh to retry.':'Loading contacts…')+'</div>';
     if($('rm470Summary'))$('rm470Summary').textContent=window.rmContactLoadState==='error'?'Contacts could not be loaded.':'Loading your saved contacts…';
     return;
   }
   base=(list||[]).filter(c=>c.display_name!==HIDDEN_PROFILE_MARKER);
   const need=$('rm470Missing')?.value||'';
   const lp=$('rmContactLpFilter')?.value||'';
   const label=c=>window.rmFormatPartnerName?.(c.display_name||c.agent_name)||String(c.display_name||c.agent_name||'');
   const owner=c=>typeof getAgentOwnership==='function'?String(getAgentOwnership(c.agent_name)?.lp||'Unassigned'):'Unassigned';
   const lpSelect=$('rmContactLpFilter');if(lpSelect){const values=[...new Set((allContacts||[]).map(owner))].sort();if(JSON.stringify([...lpSelect.options].map(o=>o.value))!==JSON.stringify(['',...values])){lpSelect.replaceChildren(new Option('All LPs',''),...values.map(v=>new Option(v,v)));lpSelect.value=lp;}}
   current=base.filter(c=>matches(c,need)&&(!lp||owner(c)===lp));
   const sort=validContactSort($('rmContactSort')?.value||kept.values.rmContactSort);current=sortContactRows(current,sort,label,c=>typeof getAgentOwnership==='function'?getAgentOwnership(c.agent_name):{});
   const signature=JSON.stringify([current,base.map(c=>[c.agent_name,missing(c)]),current.map(c=>[owner(c),getAgentOwnership(c.agent_name)?.rm]),lp,need,sort]);
   if(lastRenderSignature===signature&&$('contacts-list')?.querySelector('.contact-row,.no-data'))return;
   previousRender(current);
   lastRenderSignature=signature;
   const counts=fields.map(([key,label])=>label+': '+base.filter(c=>missing(c).includes(key)).length).join(' · ');
   if($('rm470Summary'))$('rm470Summary').textContent=current.length+' contacts'+(current.length!==base.length?' of '+base.length:'');if($('rm470MissingSummary'))$('rm470MissingSummary').textContent='Missing '+counts;
   document.querySelectorAll('#contacts-list .contact-row').forEach((row,i)=>{
     const c=current[i],info=row.querySelector('.contact-info');if(!c||!info)return;
     const extra=document.createElement('details');extra.className='rm-contact-extra';const extraTitle=document.createElement('summary');extraTitle.textContent='Contact details';extra.append(extraTitle);const address=document.createElement('div');address.className='rm470-address';address.textContent=c.address?'Home: '+c.address:'Home address missing';extra.appendChild(address);const absent=missing(c);if(absent.length){const msg=document.createElement('div');msg.className='rm470-help';msg.textContent='Missing: '+absent.join(', ');extra.append(msg);}info.append(extra);
     const edit=Array.from(row.querySelectorAll('button')).find(b=>b.textContent.trim()==='Contact');if(edit)edit.textContent='Edit contact';
     const actions=edit?.parentElement||row;actions.classList.add('rm-contact-actions');
     const history=document.createElement('button');history.className='btn-sm rm-contact-primary';history.textContent='View history';history.onclick=()=>window.rm352Search(c.agent_name,true);actions.prepend(history);
     if(!c._activityOnly){const meeting=document.createElement('button');meeting.className='btn-sm';meeting.textContent='Log meeting';meeting.onclick=()=>window.rm470StartMeeting(c.agent_name);actions.appendChild(meeting);
       const more=document.createElement('details');more.className='rm-contact-more';const label=document.createElement('summary');label.textContent='More';more.append(label);const options=document.createElement('div');options.className='rm-contact-more-actions';more.append(options);const advanced=[...actions.querySelectorAll('button')].filter(b=>['Asked buddy','Intro received','Portfolio notes'].includes(b.textContent.trim()));advanced.forEach(b=>options.append(b));if(advanced.length)actions.append(more);
     }
   });
 };
 async function exportRows(scope){
   const buttons=Array.from(document.querySelectorAll('#rm470Tools [data-export]'));
   buttons.forEach(b=>b.disabled=true);
   try{
     // Fetch profiles directly so an unrelated dashboard/roster load error cannot block the export.
     const profiles=await rm470LoadAllProfiles();
     const stored=(profiles||[]).filter(c=>c && c.agent_name && c.display_name!==HIDDEN_PROFILE_MARKER);
     const enriched=new Map((allContacts||[]).filter(Boolean).map(c=>[String(c.agent_name||'').trim().toLowerCase(),c]));
     const rowsAll=stored.map(c=>Object.assign({},c,enriched.get(String(c.agent_name).trim().toLowerCase())||{},{
       agent_name:c.agent_name,display_name:c.display_name||'',
       phone:c.phone||enriched.get(String(c.agent_name).trim().toLowerCase())?.phone||'',
       email:c.email||enriched.get(String(c.agent_name).trim().toLowerCase())?.email||''
     }));
     // The saved-contact export always includes inactive contacts as well.
     let rows=rowsAll;
     if(scope!=='all'){
       const shown=new Set((current||[]).map(c=>String(c.agent_name||'').trim().toLowerCase()));
       rows=rowsAll.filter(c=>shown.has(String(c.agent_name||'').trim().toLowerCase()));
     }
     if(scope==='selected'){
       const selected=new Set(Array.from(document.querySelectorAll('#contacts-list .rmV468RowSelect:checked')).map(b=>String(b.dataset.profileName||'').trim().toLowerCase()));
       rows=rows.filter(c=>selected.has(String(c.agent_name||'').trim().toLowerCase()));
     }
     if(!rows.length)throw Error('No saved contacts match this export. Try Export all saved contacts.');
     const header=['Agent Name','Phone Number','Email Address','Brokerage / Team','Tier','RM Owner','LP Owner','Status','Birthday','Home Address'];
     const data=rows.map(c=>{
       let o={};try{if(typeof getAgentOwnership==='function')o=getAgentOwnership(c.agent_name)||{};}catch(_){}
       return [c.display_name||c.agent_name,c.phone||'',c.email||'',c.brokerage||c.team||'',c.tier||'',o.rm||'',o.lp||'',c.relationship_status||'',c.birthday||'',c.address||''];
     });
     const csv='\uFEFF'+[header,...data].map(r=>r.map(csvCell).join(',')).join('\r\n');
     const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));
     const link=document.createElement('a');link.href=url;link.download='RM-Agent-Contacts-'+scope+'-'+new Date().toISOString().slice(0,10)+'.csv';
     document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
     toast(rows.length+' agent contacts exported with phone numbers and emails.','success',6000);
   }catch(err){
     console.error('RM contact export failed',err);
     toast('Contact export failed: '+String(err?.message||err),'error',8000);
   }finally{buttons.forEach(b=>b.disabled=false);}
 }
 function mountTools(){
   const list=$('contacts-list');if(!list||$('rm470Tools'))return false;
   const tools=document.createElement('div');tools.id='rm470Tools';tools.className='rm470-tools';
   tools.innerHTML='<label>Contact details <select id="rm470Missing" aria-label="Filter missing contact details"><option value="">All details</option><option value="any">Missing any detail</option><option value="email">Missing email</option><option value="phone">Missing phone</option><option value="birthday">Missing birthday</option><option value="address">Missing home address</option><option value="complete">Complete contact details</option><option value="profile">Needs saved contact profile</option></select></label><button type="button" data-export="filtered">Export filtered contacts</button><button type="button" data-export="all">Export all saved contacts</button><button type="button" data-export="selected">Export selected shown</button>';
   const sort=document.createElement('select');sort.id='rmContactSort';sort.setAttribute('aria-label','Sort contacts');sort.style.cssText='padding:8px 11px;border:0.5px solid var(--border);border-radius:8px;font-size:12px;font-family:inherit;color:var(--text-2);background:var(--surface);max-width:100%';sort.append(...CONTACT_SORTS.map(([value,label])=>new Option(label,value)));sort.value=validContactSort(kept.values.rmContactSort);sort.onchange=()=>filterContacts();const sortLabel=document.createElement('label');sortLabel.style.cssText='display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12px';sortLabel.append('Sort by ',sort);
   const lp=document.createElement('select');lp.id='rmContactLpFilter';lp.setAttribute('aria-label','Filter assigned LP');lp.append(new Option('All LPs',''));lp.onchange=()=>filterContacts();const query=$('contactsFilter')?.parentElement;if(query)query.append(lp,sortLabel);else tools.prepend(lp,sortLabel);
   const manage=$('rmContactManage');if(manage)manage.append(tools);else list.parentNode.insertBefore(tools,$('contactsDupeBanner'));
   const help=document.createElement('div');help.className='rm470-help';help.textContent='Power BI is updated in the LP Tracker. Exports include saved contact details. Delete removes contacts from future imports.';tools.after(help);const missingSummary=document.createElement('p');missingSummary.id='rm470MissingSummary';missingSummary.className='rm470-help';help.after(missingSummary);
   const summary=document.createElement('div');summary.id='rm470Summary';summary.setAttribute('aria-live','polite');list.before(summary);
   $('rm470Missing').onchange=()=>{if(typeof rmV468ClearSelection==='function')rmV468ClearSelection();filterContacts();};
   tools.querySelectorAll('[data-export]').forEach(b=>b.onclick=()=>exportRows(b.dataset.export));
   return true;
 }
 root.__rm27ContactMountTools=mountTools;
})();
root.RM27Contacts={html,bind,paint,open,finishOpen,state:kept,_test:{sortContactRows}};
})(window);
