/* Read-through shared relationship history. Never fetches the private Director store. */
(function(root){
'use strict';
const node=(tag,text)=>{const x=document.createElement(tag);if(text!=null)x.textContent=String(text);return x};
function visible(events,role,query,excluded=[]){
 const ids=new Set(excluded),q=String(query||'').toLowerCase().trim();
 return events.filter(x=>!ids.has(x.id)&&(role==='All'||x.role===role)&&(!q||[x.date,x.author,x.type,x.sentiment,x.category,clean(x.summary),clean(x.intelligence),clean(x.recommendation),clean(x.action),x.action_owner,clean(x.resolution)].filter(Boolean).join(' ').toLowerCase().includes(q))).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))||String(a.id).localeCompare(String(b.id)));
}
async function load(name){
 if(typeof SB_URL==='undefined'||typeof SB_KEY==='undefined')throw Error('Shared service unavailable');
 const r=await fetch(SB_URL+'/rest/v1/rpc/relationship_history',{method:'POST',cache:'no-store',headers:{apikey:SB_KEY,Authorization:'Bearer '+SB_KEY,'Content-Type':'application/json'},body:JSON.stringify({search_name:name})});
 if(!r.ok)throw Error('History request failed');
 return r.json();
}

// Presentation only: retain saved notes and internal transaction metadata unchanged.
function clean(value){
 const raw=String(value||"");
 const metadata=/\[(?:TXN_[A-Z0-9_]+|TUE_[A-Z0-9_]+|TUESDAY_LISTING|TUESDAY_EXECUTOR|FUNDED_[A-Z0-9_]+|POWERBI_[A-Z0-9_]+|PROSPECT_[A-Z0-9_]+|RM_OWNER|RM_ATTENDEES|LP_ATTENDEES?|ACTIVITY_OWNER|RELATIONSHIP_OWNER|RELATIONSHIP_OPP|NEXT_STEP_OWNER|UPDATE_KIND|CLASS_KEY|MATCH_KEY|OWNERSHIP_CONFIRMED|NOT_A_PROSPECT|EXCLUSION_REASON|MEETING_AGENTS|MEETING_GROUP|CONVERSION_MEETING|CAL_CONFIRMED|AUTO_AT_RISK|NEWBUILD_TOUCH_V143|NEWBUILD_MANAGER_NOTE_V1)(?::[^\]\r\n]*)?\]/gi;
 const out=raw.replace(/\u2063{3}[\s\S]*?\u2064{3}/g,'').replace(metadata,'').replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g,'').replace(/[ \t]{2,}/g,' ').replace(/^[ \t]+|[ \t]+$/gm,'').trim();
 return /\[TXN_/i.test(raw)?out.split(/\s*\|\s*/).filter(Boolean).join("\n"):out;
}
function humanDate(value){
 const m=String(value||"").match(/^(\d{4})-(\d{2})-(\d{2})/);
 return m?new Date(+m[1],+m[2]-1,+m[3]).toLocaleDateString("en-US",{month:"numeric",day:"numeric",year:"2-digit"}):value||"Date not recorded";
}
// Format visible dates without changing the source notes or inventing a missing year.
function formatNoteDates(value,recordDate){
 const months=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
 const recorded=String(recordDate||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);
 const valid=(y,m,d)=>{const dt=new Date(Date.UTC(y,m-1,d));return dt.getUTCFullYear()===y&&dt.getUTCMonth()===m-1&&dt.getUTCDate()===d};
 return String(value||'').replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g,(all,y,m,d)=>valid(+y,+m,+d)?humanDate(all):all)
 .replace(/\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?\b/gi,(all,month,day,year)=>{
  const m=months.indexOf(month.toLowerCase().slice(0,3))+1,d=+day;
  const y=year||(recorded&&+recorded[2]===m&&+recorded[3]===d?recorded[1]:null);
  if(!valid(y?+y:2000,m,d))return all;
  return m+'/'+d+(y?'/'+String(y).slice(-2):'');
 });
}
// Use a stored, dated note; never manufacture today's date or infer a new contact.
function latestDatedNote(events){
 return visible(events,'All','').find(x=>/^\d{4}-\d{2}-\d{2}$/.test(String(x.date||''))&&clean(x.summary))||null;
}
// What to show as "where things stand": the newest real note. Mass emails only count when there is nothing else recent.
function tidyNote(value){
 return clean(value).replace(/INTAKE PENDING\s*\{[^}]*\}/gi,'').replace(/\[(?:RX|RM|AUTO|TB)_[^\]]*\]/g,'').replace(/^\s*\[[^\]\n]{2,60}\]\s*/,'').replace(/^[^\p{L}\p{N}"'(]+/u,'')
  .replace(/^RM assignment:[^.|]*[.|]\s*/i,'').replace(/\s*\|\s*Assignment reason:[\s\S]*$/i,'').replace(/\s+\|\s+/g,'\n').replace(/^[^\p{L}\p{N}"'(]+/u,'')
  .replace(/^TT\b\s*-?\s*/i,'Talked to them: ').replace(/^LM\b/i,'Left a message').trim();
}
// The saved next step, in plain sentences. Older reviews keep it as a list with a suggested review date, which is left out here.
function nextStep(x){
 const s=reviewSections('',clean(x.recommendation||''));
 return (s.actions||[s.next]).slice(0,3).join(' ').replace(/\s*\n\s*/g,' ').trim();
}
function currentNote(events){
 const all=visible(events||[],'All','').filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(String(x.date||''))&&tidyNote(x.summary)&&!/^duplicate\b/i.test(tidyNote(x.summary)));
 const real=all.filter(x=>!/holiday outreach|email outreach/i.test(x.type||''));
 const top=!real.length||(all[0]&&(Date.parse(all[0].date)-Date.parse(real[0].date))/864e5>45)?all:real;
 if(!top.length)return null;
 const x=top.filter(y=>y.date===top[0].date).sort((a,b)=>tidyNote(b.summary).length-tidyNote(a.summary).length)[0];
 return {date:x.date,role:x.role||'Team',text:tidyNote(x.summary),next:nextStep(x)};
}
// Saved profile text: undated facts always show; a dated paragraph moves to "Earlier notes" once it is two weeks old.
function splitBackground(text,today){
 const now=[],earlier=[];
 for(const part of String(text||'').split(/\n(?=\s*\n|\s*\d{1,2}\/\d{1,2}\/\d{2,4}\b|\s*\d{4}-\d{2}-\d{2}\b)/).map(x=>x.trim()).filter(Boolean)){
  const iso=part.match(/^(\d{4})-(\d{2})-(\d{2})\b/),us=part.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})\b/);
  const day=iso?Date.UTC(+iso[1],+iso[2]-1,+iso[3]):us?Date.UTC(+us[3]<100?2000+ +us[3]:+us[3],+us[1]-1,+us[2]):null;
  (day!=null&&(Date.parse(today)-day)/864e5>=14?earlier:now).push(part);
 }
 return {now,earlier};
}
function renderStanding(host,events,profile){
 const today=new Date().toLocaleDateString('en-CA',{timeZone:'America/New_York'});
 if(!host)return;
 let note=currentNote(events);const bg=splitBackground(profile?.personal_notes,today),wasOpen=!!host.querySelector('details')?.open;
 // An update written on the profile is the fuller version until a newer note arrives.
 const own=bg.now.findIndex(x=>/^\d{4}-\d{2}-\d{2} update:/.test(x));
 if(own>=0){const t=bg.now[own],d=t.slice(0,10);if(!note||d>=note.date)note={date:d,text:t.slice(18).trim(),next:note&&note.date===d?note.next:''};bg.now.splice(own,1)}
 host.replaceChildren();
 const head=t=>{const x=node('div',t);x.style.cssText='font-size:13px;font-weight:700;color:#4E3D8A;margin:0 0 3px';return x};
 const body=t=>{const x=node('div',t);x.style.cssText='font-size:13px;color:var(--text-1);line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere;margin-bottom:8px';return x};
 if(note)host.append(head('Where things stand · '+humanDate(note.date)),body(formatNoteDates(note.text,note.date)));
 if(note&&note.next)host.append(head('What happens next'),body(formatNoteDates(note.next,note.date)));
 const p=profile||{},n=(v,w)=>v+' '+w+(+v===1?'':'s');
 if(p.powerbi_last_seen_at&&p.total_leads_past_year!=null)host.append(body('Past 12 months: '+n(p.total_leads_past_year,'lead')+', '+n(p.closes_past_year||0,'closing')+(p.latest_lead_date?' · last lead '+humanDate(p.latest_lead_date):'')+' · Power BI '+humanDate(p.powerbi_last_seen_at)));
 const keep=bg.now.filter(x=>!note||!x.includes(note.text));
 if(keep.length)host.append(head('Good to know'),body(formatNoteDates(keep.join('\n'))));
 if(bg.earlier.length){const d=node('details'),q=node('summary','Earlier notes ('+bg.earlier.length+')');q.style.cssText='cursor:pointer;font-size:13px;font-weight:600;color:#4E3D8A;padding:6px 0';d.open=wasOpen;d.append(q,body(formatNoteDates(bg.earlier.join('\n\n'))));host.append(d)}
 host.hidden=!host.childNodes.length;
}
function latestNoteLabel(events){
 const x=latestDatedNote(events);
 if(!x)return "Latest relationship note: no dated note recorded";
 return "Latest relationship note: "+humanDate(x.date)+" · "+(x.role||"Team")+(/portfolio review/i.test(x.type||"")?" (portfolio review, no new contact)":"");
}
function styled(tag,text,cls){const x=node(tag,text);x.className=cls;return x}
// Structured review content stays compatible with older plain-text notes.
function reviewSections(intelligence,recommendation){
 let production=String(intelligence||""),next=String(recommendation||"");
 const growthMatch=production.match(/(?:^|\n)\s*Growth opportunity:\s*([^\n]+)/i);
 const conversationMatch=next.match(/(?:^|\n)\s*Conversation focus:\s*([^\n]+)/i);
 const suggested=next.match(/(?:^|\n)\s*Suggested relationship review:\s*(\d{4}-\d{2}-\d{2})\.?/i);
 if(growthMatch)production=production.replace(growthMatch[0],"").trim();
 if(conversationMatch)next=next.replace(conversationMatch[0],"").trim();
 if(suggested)next=next.replace(suggested[0],"").trim();
 const lines=next.split("\n").filter(l=>l.trim());
 const actions=lines.length&&lines.every(l=>/^\s*-\s+/.test(l))?lines.map(l=>l.replace(/^\s*-\s+/,"").trim()):null;
 return {production,growth:growthMatch?.[1]||"",conversation:conversationMatch?.[1]||"",next,actions,suggested:suggested?.[1]||""};
}

// Parse only the known Power BI review format. Keep every unmatched qualifier.
function productionSnapshot(value,recordDate){
 const raw=String(value||'').trim();
 const match=raw.match(/^Power BI \(([^)]+),\s*rolling 12 months\):\s*([\d,]+) leads?\s*·\s*([\d,]+) closings?\s*·\s*Level (Channel|Builder|A|B|C)\.\s*/i);
 if(!match)return null;
 let remainder=raw.slice(match[0].length);
 const takeDate=label=>{
  const pattern=new RegExp('\\b'+label+':\\s*(\\d{1,2}/\\d{1,2}/\\d{2,4}|\\d{4}-\\d{2}-\\d{2}|[A-Za-z]+\\s+\\d{1,2}(?:,\\s*\\d{4})?)\\.(?:\\s*|$)','i');
  const found=remainder.match(pattern);if(!found)return '';
  remainder=remainder.replace(pattern,' ').trim();
  return formatNoteDates(found[1],recordDate);
 };
 const lastLead=takeDate('Last lead'),lastClosing=takeDate('Last closing');
 return {reportDate:formatNoteDates(match[1],recordDate),leads:match[2],closings:match[3],level:match[4],lastLead,lastClosing,context:formatNoteDates(remainder.trim(),recordDate)};
}
function renderProduction(value,recordDate){
 if(!String(value||'').trim())return null;
 const snapshot=productionSnapshot(value,recordDate),section=styled('section',null,'production-snapshot');
 if(!document.getElementById('production-snapshot-style')){
  const css=node('style',productionStyles);css.id='production-snapshot-style';document.head.append(css);
 }
 const heading=styled('div',null,'production-heading');heading.append(node('h4','Production at a glance'));
 section.append(heading);
 if(!snapshot){section.append(styled('p',formatNoteDates(value,recordDate),'production-context'));return section}
 const level=styled('span','Level '+snapshot.level,'production-level');level.dataset.level=snapshot.level;level.title='Level as reported in this review';heading.append(level);
 section.append(styled('div','Power BI · Rolling 12 months · '+snapshot.reportDate,'production-source'));
 const grid=styled('div',null,'production-grid');
 for(const [label,total,dateLabel,date] of [['Referred leads',snapshot.leads,'Last lead',snapshot.lastLead],[/confirm.*fund/i.test(snapshot.context)?'Reported closings':'Closings',snapshot.closings,'Last closing',snapshot.lastClosing]]){
  const tile=styled('div',null,'production-tile');
  tile.append(styled('div',label,'production-label'),styled('strong',total,'production-number'),styled('div',dateLabel+': '+(date||'Not recorded'),'production-date'));grid.append(tile);
 }
 section.append(grid);
 if(snapshot.context)section.append(styled('p',snapshot.context,'production-context'));
 return section;
}

const productionStyles="\n .production-snapshot{min-width:0;margin:12px 0;overflow-wrap:anywhere}\n .production-snapshot .production-heading{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;margin-bottom:4px}\n .production-snapshot .production-heading h4{font-size:13px;font-weight:750;margin:0;text-transform:none;letter-spacing:normal;color:inherit;opacity:1}\n .production-level{font-size:11.5px;font-weight:700;border-radius:5px;padding:3px 7px;background:#e9edf2;color:#41556a;white-space:nowrap}\n .production-level[data-level=\"A\"],.production-level[data-level=\"Channel\"]{background:#e1f2e9;color:#24684e}\n .production-level[data-level=\"B\"]{background:#e5effb;color:#24577a}\n .production-source,.production-date{font-size:11.5px;line-height:1.45;color:inherit;opacity:.8}\n .production-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:8px}\n .production-tile{background:var(--surface-2,#f3f6f9);border:1px solid var(--border,#dce4ec);border-radius:8px;padding:10px;min-width:0}\n .production-label{font-size:12px;font-weight:600;line-height:1.3}\n .production-number{display:block;font-size:25px;font-weight:750;line-height:1.25;margin:3px 0;font-variant-numeric:tabular-nums}\n .production-snapshot .production-context{font-size:12px;line-height:1.55;margin:8px 0 0;white-space:pre-wrap}\n";

function card(x,latest){
 const detail=styled("details",null,"rel-card"+(latest?" rel-latest":""));detail.open=!!latest;
 detail.dataset.noteId=String(x.id);
 const title=styled("summary",null,"rel-summary"),role=styled("span",x.role||"Team","rel-role");role.dataset.role=x.role||"";
 const heading=styled("div",null,"rel-title-wrap"),review=/portfolio review/i.test(x.type||"");
 const author=x.author&&x.author!==x.role&&!/author not recorded/i.test(x.author)?x.author:null;
 heading.append(styled("div",review?"Portfolio review · no new contact":x.type||"Relationship note","rel-title"),styled("div",[humanDate(x.date),author,x.sentiment].filter(Boolean).join(" · "),"rel-meta"));
 title.append(role,heading,styled("span",null,"rel-chevron"));detail.append(title);
 const fields=styled("div",null,"rel-fields");
 const field=(label,value)=>{value=clean(value);if(!value)return;const item=styled("div",null,"rel-field");item.append(node("h4",label),node("p",formatNoteDates(value,x.date)));fields.append(item)};
 const sections=reviewSections(x.intelligence,x.recommendation);
 const production=renderProduction(clean(sections.production),x.date);if(production)fields.append(production);
 field("Relationship focus",clean(sections.growth));
 field("Relationship notes",clean(x.summary)||"No written note");
 if(sections.actions){const item=styled("div",null,"rel-field"),list=styled("ul",null,"rel-action-list");item.append(node("h4","Next steps"),list);for(const action of sections.actions)list.append(node("li",formatNoteDates(clean(action),x.date)));fields.append(item)}
 else field("Next steps",clean(sections.next));
 field("Conversation focus",clean(sections.conversation));
 if(sections.suggested){const next=styled("div",null,"rel-next");next.append(node("small","Suggested next check-in"),node("strong",humanDate(sections.suggested)),node("p","Suggested review date · not a confirmed commitment"));fields.append(next)}
 field("Actual commitment",clean(x.action));field("Owner",x.action_owner);field("Recorded due date",x.due_date?humanDate(x.due_date):null);field("Category",x.category);field("Resolution",clean(x.resolution));
 if(x.status)fields.append(styled("span",review&&x.status==="Complete"&&!x.action?"Review recorded · no new contact":x.status,"rel-status"));
 detail.append(fields);return detail;
}
const styles=`
.shared-rel-history{width:100%;min-width:0;box-sizing:border-box;overflow-wrap:anywhere}
.shared-rel-history .rel-controls{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:10px 0}
.shared-rel-history .rel-controls input{flex:1 1 160px;min-width:0;max-width:100%;padding:9px;border:1px solid #cbd7e1;border-radius:7px;background:var(--surface,#fff);color:inherit}
.shared-rel-history .rel-controls select,.shared-rel-history .rel-controls button{font:inherit;min-height:36px;padding:7px 10px;border:1px solid #cbd7e1;border-radius:7px;color:inherit;background:var(--surface,#fff)}
.shared-rel-history .rel-section-label{font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;margin:17px 0 8px;opacity:.75}
.shared-rel-history .rel-card{background:var(--surface,#fff);border:1px solid #dce4ec;border-radius:10px;margin:0 0 8px;overflow:hidden}
.shared-rel-history .rel-latest{border-color:#9ebed3}
.shared-rel-history .rel-summary{display:flex;align-items:center;gap:10px;padding:12px;cursor:pointer;list-style:none}
.shared-rel-history .rel-summary::-webkit-details-marker{display:none}
.shared-rel-history .rel-title-wrap{flex:1;min-width:0}
.shared-rel-history .rel-title{font-size:13px;line-height:1.4;font-weight:700;overflow-wrap:anywhere}
.shared-rel-history .rel-meta{font-size:11.5px;margin-top:3px;opacity:.75;overflow-wrap:anywhere}
.shared-rel-history .rel-role{font-size:11.5px;padding:4px 7px;border-radius:5px;background:#edf2f6;color:#526478;font-weight:700;white-space:nowrap}
.shared-rel-history .rel-role[data-role="Director"]{background:#e5eff8;color:#24577a}
.shared-rel-history .rel-role[data-role="RM"]{background:#e7f3ed;color:#24684e}
.shared-rel-history .rel-role[data-role="LP"]{background:#f0ebf9;color:#72519b}
.shared-rel-history .rel-chevron{width:7px;height:7px;border-bottom:1.5px solid currentColor;border-right:1.5px solid currentColor;transform:rotate(45deg);flex:none;margin-right:3px}
.shared-rel-history .rel-card[open] .rel-chevron{transform:rotate(225deg)}
.shared-rel-history .rel-fields{padding:0 14px 14px;border-top:1px solid #dce4ec}
.shared-rel-history .rel-field{margin-top:14px}
.shared-rel-history .rel-field h4{margin:0 0 4px;font-size:11.5px;text-transform:uppercase;letter-spacing:.04em;opacity:.78;font-weight:700}
.shared-rel-history .rel-field p{margin:0;font-size:13px;line-height:1.65;white-space:pre-wrap;overflow-wrap:anywhere}
.shared-rel-history .rel-action-list{margin:4px 0 0;padding-left:19px;font-size:13px;line-height:1.65}
.shared-rel-history .rel-action-list li+li{margin-top:4px}
.shared-rel-history .rel-next{margin-top:14px;padding:12px;border:1px solid #cfe0eb;background:#eaf3f9;color:#24577a;border-radius:8px}
.shared-rel-history .rel-next small,.shared-rel-history .rel-next strong{display:block}
.shared-rel-history .rel-next small{font-size:11.5px;text-transform:uppercase;letter-spacing:.05em;font-weight:700}
.shared-rel-history .rel-next strong{font-size:17px;margin-top:3px}
.shared-rel-history .rel-next p{font-size:12px;margin:4px 0 0;color:#435e74}
.shared-rel-history .rel-status{display:inline-block;margin-top:12px;padding:4px 8px;border-radius:6px;background:#eff3f7;color:#415a6c;font-size:11.5px;font-weight:650}
@media(max-width:480px){.shared-rel-history .rel-controls input{flex:1 1 100%}.shared-rel-history .rel-controls select{flex:1}.shared-rel-history .rel-summary{gap:7px;padding:10px}.shared-rel-history .rel-fields{padding:0 11px 11px}}
`;
// Refresh visible profiles only; stop when removed, and recheck on return to tab.
function watch(host,reload,active=()=>true){
 const check=()=>{if(!host.isConnected){stop();return}if(!document.hidden&&active()&&host.getClientRects().length)void reload(true)};
 const timer=setInterval(check,10000);
 const stop=()=>{clearInterval(timer);document.removeEventListener('visibilitychange',check);root.removeEventListener('focus',check)};
 document.addEventListener('visibilitychange',check);root.addEventListener('focus',check);
 return stop;
}
function mount(host,name,opts={}){
 if(!host||!name)return;
 const prior=host.querySelector(':scope > .shared-rel-history');if(prior)prior.remove();
 const section=node('section');section.className='shared-rel-history';section.style.cssText='margin:14px 0;padding:14px;border:1px solid #dce4ec;border-radius:12px;background:var(--surface,#fff);color:inherit;max-width:100%';
 const css=node('style',styles);section.append(css);
 const header=node('h3','Shared relationship history');header.style.cssText='margin:0 0 8px;font-size:15px';
 const controls=node('div');controls.className='rel-controls';
 const search=node('input');search.type='search';search.placeholder='Search notes, feedback, actions';search.setAttribute('aria-label','Search relationship notes');
 const role=node('select');role.setAttribute('aria-label','Filter relationship history by role');for(const value of ['All','Director','RM','LP']){const opt=node('option',value==='All'?'All roles':value);opt.value=value;role.append(opt)}
 const refresh=node('button','Refresh');refresh.type='button';
 controls.append(search,role,refresh);
 const status=node('p');status.setAttribute('role','status');status.style.cssText='font-size:12px;margin:6px 0;color:inherit';
 const results=node('div');section.append(header,controls,status,results);if(opts.before?.parentNode===host)host.insertBefore(section,opts.before);else host.append(section);
 let generation=0,events=[],limit=20,signature=null,busy=false;
 const paint=()=>{
  const rows=visible(events,role.value,search.value,opts.excludeIds||[]);const previous=new Map([...results.querySelectorAll('details[data-note-id]')].map(d=>[d.dataset.noteId,d.open]));results.replaceChildren();status.textContent=rows.length+' matching interactions · Auto-sync on'+(events.length===500?' · latest 500 returned':'');
  if(!rows.length){results.append(node('p','No matching shared notes.'));return;}
  const director=rows.find(x=>x.role==="Director");
  if(director)results.append(styled("h4","Latest Director note","rel-section-label"),card(director,true));
  const remaining=rows.filter(x=>x!==director);
  if(remaining.length){results.append(styled("h4","Activity timeline","rel-section-label"));for(const x of remaining.slice(0,limit))results.append(card(x,false))}
  for(const d of results.querySelectorAll('details[data-note-id]'))if(previous.has(d.dataset.noteId))d.open=previous.get(d.dataset.noteId);
  if(remaining.length>limit){const more=node('button','Show more');more.type='button';more.onclick=()=>{limit+=30;paint()};results.append(more)}
 };
 const updateLatest=message=>{if(opts.latestNoteTarget)opts.latestNoteTarget.textContent=message||latestNoteLabel(events)};
 const reload=async(quiet=false)=>{
  if(busy)return;busy=true;const seq=++generation;
  if(!quiet){status.textContent='Loading shared history…';refresh.disabled=true}
  try{
   const response=await (opts.load||load)(name);
   if(seq!==generation||!section.isConnected)return;
   if(!response?.agent_name){events=[];signature=null;results.replaceChildren();status.textContent='No unique relationship found. Choose the exact saved profile.';updateLatest('Latest relationship note: unavailable');return}
   const next=Array.isArray(response.events)?response.events:[],key=JSON.stringify(next);
   if(key!==signature){events=next;signature=key;updateLatest();paint()}
   else if(!quiet||!status.textContent.includes('Auto-sync on'))status.textContent=visible(events,role.value,search.value,opts.excludeIds||[]).length+' matching interactions · Auto-sync on'+(events.length===500?' · latest 500 returned':'');
   if(opts.onEvents)await opts.onEvents(events);
  }catch(e){if(seq===generation){status.textContent=signature===null?'Shared history unavailable. Refresh to retry.':'Connection interrupted · showing last synced notes; retrying automatically.';if(signature===null)updateLatest('Latest relationship note: unavailable — refresh to retry')}}
  finally{busy=false;refresh.disabled=false}
 };
 role.onchange=search.oninput=()=>{limit=20;paint()};refresh.onclick=()=>reload(false);void reload();watch(section,reload,opts.active);return section;
}

// Conversation coaching uses shared dated notes only. Suggestions never become logged
// outcomes, scorecard credit, or commitments until Amanda saves her actual conversation.
function callPrepModel(events){
 const rows=visible(Array.isArray(events)?events:[],'All','');
 const review=rows.find(x=>x.role==='Director'&&(x.recommendation||x.intelligence))||null;
 const recent=rows.find(x=>x.role!=='Director'&&!/portfolio review/i.test(x.type||'')&&clean(x.summary))||null;
 const sections=reviewSections(review?.intelligence,review?.recommendation);
 return {review,recent,sections,conversation:clean(sections.conversation)||'How is business going right now? Any buyers we can help, or anything our team could do better?'};
}
function installCallPrep(){
 if(typeof document==='undefined')return;
 const css=node('style',`
 .call-prep{box-sizing:border-box;background:var(--surface-2,#f8f6fc);border:1px solid var(--border,#ddd7e8);border-left:3px solid var(--brand,#6954a1);border-radius:9px;margin:10px 0;padding:12px;color:var(--text-1,inherit);font-size:13px;line-height:1.5;overflow-wrap:anywhere}
 .call-prep[hidden]{display:none!important}.call-prep h3{font-size:13px;margin:0 0 4px;font-weight:750}.call-prep p{margin:5px 0}.call-prep .prep-meta{font-size:11.5px;color:var(--text-3,#665e79)}.call-prep .prep-question{background:var(--surface,#fff);padding:9px 11px;border-radius:7px;margin:7px 0}.call-prep .prep-question strong{display:block;font-size:11.5px;margin-bottom:3px;color:var(--brand,#6954a1)}.call-prep details{margin:8px 0 0}.call-prep summary{cursor:pointer;font-weight:650;color:var(--brand,#6954a1)}.call-prep details p{white-space:pre-wrap}.call-prep ul{padding-left:19px;margin:6px 0}.call-prep button{font:inherit;font-size:12px;background:var(--surface,#fff);border:1px solid var(--border,#ddd7e8);border-radius:6px;padding:5px 9px;cursor:pointer;color:inherit}
 `);document.head.append(css);
 for(const [inputId,anchorId] of [['quickLogAgent','quickLogStandardGrid'],['agentInput','agentInput']]){
  const input=document.getElementById(inputId),anchor=document.getElementById(anchorId);
  if(!input||!anchor||document.getElementById('call-prep-'+inputId))continue;
  const target=inputId==='agentInput'?anchor.closest('.form-row'):anchor;if(!target)continue;
  const panel=styled('section',null,'call-prep');panel.id='call-prep-'+inputId;panel.hidden=true;panel.setAttribute('aria-label','Agent conversation prep');target.insertAdjacentElement('afterend',panel);
  let selected='',seq=0,delay,lastLoaded=0,signature='',inFlight=false;
  const line=(host,label,value,date)=>{if(!value)return;const p=node('p');p.append(node('strong',label+' '),document.createTextNode(formatNoteDates(clean(value),date)));host.append(p)};
  function paint(response){
   const {review,recent,sections,conversation}=callPrepModel(response.events);
   const open=!!panel.querySelector('details[open]');panel.replaceChildren();
   panel.append(node('h3','Conversation prep · '+response.agent_name));
   if(review)panel.append(styled('p','Shared portfolio note · '+humanDate(review.date),'prep-meta'));
   const production=renderProduction(clean(sections.production),review?.date);if(production)panel.append(production);
   if(sections.growth)line(panel,'Why reach out:',sections.growth,review?.date);
   else if(!review)panel.append(styled('p','No individual portfolio review recorded. Use the latest shared activity and confirm current needs.','prep-meta'));
   const box=styled('div',null,'prep-question');box.append(node('strong','Suggested conversation starter'),node('div',formatNoteDates(conversation,review?.date)));panel.append(box);
   if(sections.suggested)line(panel,'Suggested check-in:',humanDate(sections.suggested));
   const detail=node('details');detail.open=open;detail.append(node('summary','Read notes & recommended next steps'));
   if(review?.summary)line(detail,'Relationship notes:',review.summary,review.date);
   if(sections.next)line(detail,'Recommended next steps:',sections.next,review?.date);
   if(recent)line(detail,'Latest team activity · '+recent.role+' · '+humanDate(recent.date)+':',recent.summary,recent.date);
   if(!review&&!recent)detail.append(node('p','No previous shared activity is available.'));
   panel.append(detail,styled('p','After the call: record their actual feedback, buyer opportunities and any agreed next step. If nothing is needed, log the outcome without creating a task. If no answer, record the attempt and the next real follow-up.','prep-meta'));
  }
  async function retrieve(name,token,quiet=false){
   if(token!==seq||selected!==name||document.hidden||!input.getClientRects().length||inFlight)return;
   inFlight=true;lastLoaded=Date.now();
   try{
    const response=await load(name);
    if(token!==seq||selected!==name)return;
    if(!response?.agent_name){panel.replaceChildren(node('h3','Conversation prep'),styled('p','Select the exact saved agent to see their shared notes.','prep-meta'));signature='';return}
    const sig=JSON.stringify(callPrepModel(response.events));if(sig!==signature){signature=sig;paint(response)}
   }catch(e){
    if(token!==seq)return;
    if(!signature){panel.replaceChildren(node('h3','Conversation prep'),styled('p','Shared notes unavailable. You can still log your conversation.','prep-meta'));const retry=node('button','Retry');retry.type='button';retry.onclick=()=>retrieve(name,token);panel.append(retry)}
   }finally{inFlight=false;if(token!==seq&&selected.length>=3)retrieve(selected,seq)}
  }
  function check(){
   const name=input.value.trim();
   if(!input.getClientRects().length||document.hidden)return;
   if(name!==selected){
    selected=name;seq++;clearTimeout(delay);signature='';lastLoaded=0;panel.replaceChildren();panel.hidden=name.length<3;
    if(name.length<3)return;
    panel.append(node('h3','Conversation prep'),styled('p','Checking shared relationship notes…','prep-meta'));
    const token=seq;delay=setTimeout(()=>retrieve(name,token),450);
   }else if(name.length>=3&&lastLoaded&&Date.now()-lastLoaded>=10000&&!inFlight)retrieve(name,seq,true);
  }
  input.addEventListener('input',check);input.addEventListener('change',check);
  // Existing worklists and autocomplete assign input.value directly; observe those
  // assignments without changing the legacy save or selection handlers.
  setInterval(check,500);root.addEventListener('focus',()=>{lastLoaded=1;check()});check();
 }
}
if(typeof document!=='undefined'){
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',installCallPrep,{once:true});else installCallPrep();
}
 root.SharedRelationshipHistory={renderStanding,mount,load,visible,watch,cleanNote:clean,humanDate,formatNoteDates,reviewSections,productionSnapshot,renderProduction};
 if(typeof module==='object'&&module.exports)module.exports={currentNote,splitBackground,tidyNote,cleanNote:clean,productionSnapshot,renderProduction,visible,latestDatedNote,latestNoteLabel,reviewSections,humanDate,formatNoteDates,callPrepModel};
})(typeof window!=='undefined'?window:globalThis);


/* All-team partner lookup for the RM tracker. Read-only: never creates work or loads Director-private items. */
(function(root){
'use strict';
if(typeof document==='undefined')return;
const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=String(text);if(cls)n.className=cls;return n};
const showName=value=>{const p=String(value||'').split(',');return p.length===2?p[1].trim()+' '+p[0].trim():String(value||'').trim()};
const key=value=>showName(value).toLowerCase().replace(/\s+/g,' ').trim();
function uniqueIndex(rows,field){const m=new Map();for(const row of rows){const k=key(row[field]);if(!k)continue;m.set(k,m.has(k)?null:row)}return m}
function date(value){const m=String(value||'').match(/^(\d{4})-(\d{2})-(\d{2})/);return m?new Date(+m[1],+m[2]-1,+m[3]).toLocaleDateString('en-US',{month:'numeric',day:'numeric',year:'2-digit'}):'Not recorded'}
async function read(path){
 if(typeof SB_URL==='undefined'||typeof SB_KEY==='undefined')throw Error('Shared service unavailable');
 const r=await fetch(SB_URL+'/rest/v1/'+path,{cache:'no-store',headers:{apikey:SB_KEY,Authorization:'Bearer '+SB_KEY}});
 if(!r.ok)throw Error('Unable to read shared partner data');
 const data=await r.json();if(!Array.isArray(data))throw Error('Unexpected shared response');return data
}
async function pages(path){
 let rows=[],offset=0;while(offset<20000){const batch=await read(path+'&limit=1000&offset='+offset);rows.push(...batch);if(batch.length<1000)return rows;offset+=batch.length}throw Error('Partner data exceeded supported response size')
}
async function roster(){
 const [directory,assignments,profiles,reviews]=await Promise.all([
 pages('partner_directory?select=name,lp,rm,level,archived&archived=eq.false&order=name.asc'),
 pages('agent_assignments?select=agent_name,lp,rm,level&order=agent_name.asc'),
 pages('agent_profiles?select=agent_name,closes_past_year,total_leads_past_year,latest_lead_date,latest_close_date,powerbi_last_seen_at,powerbi_level,relationship_status,display_name,do_not_contact&order=agent_name.asc'),
 pages('relationship_shared_notes?select=agent_name,interaction_date,author,role,interaction_type,summary,intelligence&order=interaction_date.desc,id.desc')
 ]);
 const a=uniqueIndex(assignments,'agent_name'),p=uniqueIndex(profiles,'agent_name'),r=new Map();
 for(const n of reviews){const k=key(n.agent_name);if(!r.has(k))r.set(k,n)}
 const rows=directory.map(d=>{const k=key(d.name),assignment=a.get(k),profile=p.get(k),review=r.get(k);
 return {...d,profile,review,managed:true,searchName:profile?.agent_name||assignment?.agent_name||d.name,lp:assignment?.lp||d.lp,rm:assignment?.rm||d.rm,level:assignment?.level||d.level,conflict:!profile||!assignment,inactive:profile?.relationship_status==='inactive'||profile?.do_not_contact===true||['__HIDDEN__','__ROSTER_DELETE_V42__'].includes(profile?.display_name)}
 }).filter(d=>d.lp!=='__REMOVED__');
 const managedKeys=new Set(directory.map(d=>key(d.name)));
 for(const profile of profiles){
  const k=key(profile.agent_name),assignment=a.get(k);
  if(managedKeys.has(k)||profile.relationship_status==='inactive'||['__HIDDEN__','__ROSTER_DELETE_V42__'].includes(profile.display_name)||assignment?.lp==='__REMOVED__')continue;
  rows.push({name:profile.agent_name,profile,review:r.get(k),managed:false,searchName:profile.agent_name,lp:assignment?.lp||'',rm:assignment?.rm||'',level:profile.powerbi_level||assignment?.level||'',conflict:!p.get(k),inactive:profile.do_not_contact===true});
 }
 return rows.sort((x,y)=>showName(x.name).localeCompare(showName(y.name)));
}
let dialog,rows=[],selected=null,loading=null,refreshTimer=null,signature=null;
function open(){
 if(dialog?.open)return;
 if(!dialog){
  dialog=make('dialog',null,'team-review-dialog');
  dialog.setAttribute('aria-label','All team partners');
  const css=make('style',null);css.textContent=
  '.team-review-dialog{width:min(1120px,96vw);max-height:92vh;padding:0;border:1px solid #d6dce6;border-radius:16px;background:var(--surface,#fff);color:var(--text-1,#17283b);box-shadow:0 18px 64px #18283830}.team-review-dialog::backdrop{background:#15253555}.team-review-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px 20px;border-bottom:1px solid #e0e6ed}.team-review-head h2{font-size:21px;margin:0 0 3px}.team-review-head p,.team-review-caption{font-size:12px;color:#586a7c;margin:0}.team-review-controls{display:flex;gap:8px;flex-wrap:wrap;padding:12px 16px;border-bottom:1px solid #e0e6ed}.team-review-controls input{flex:1 1 190px;min-width:0}.team-review-dialog button,.team-review-dialog input,.team-review-dialog select{font:inherit;font-size:13px;border:1px solid #cbd7e1;color:inherit;background:var(--surface,#fff);border-radius:7px;padding:8px 10px}.team-review-dialog button{cursor:pointer}.team-review-body{display:grid;grid-template-columns:minmax(260px,34%) minmax(0,1fr);min-height:360px;max-height:68vh;overflow:hidden}.team-review-list,.team-review-detail{overflow:auto;min-width:0;padding:12px 14px}.team-review-list{border-right:1px solid #e0e6ed}.team-review-row{display:block;width:100%;text-align:left;margin:0 0 6px;line-height:1.45}.team-review-row[aria-current=true]{background:#e6f1f8;border-color:#95b7cd;color:#153e58}.team-review-row strong{font-size:14px;display:block}.team-review-row small{display:block;font-size:11.5px;color:#556a7b;margin-top:3px}.team-review-metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:10px 0}.team-review-metric{padding:12px;background:#f2f6f9;border:1px solid #dce6ed;border-radius:9px}.team-review-metric strong{font-size:24px;display:block}.team-review-metric small{font-size:12px;color:#506579}.team-review-detail h3{font-size:20px;margin:8px 0}.team-review-back{display:none;margin:0 0 8px}.team-review-status{font-size:12px;padding:8px 16px;margin:0;color:#506579}@media(max-width:680px){.team-review-dialog{width:96vw;max-height:94vh}.team-review-body{display:block;max-height:70vh;overflow:auto}.team-review-list{border:0}.team-review-list,.team-review-detail{overflow:visible}.team-review-dialog[data-selected=true] .team-review-list{display:none}.team-review-dialog:not([data-selected=true]) .team-review-detail{display:none}.team-review-back{display:inline-block}.team-review-head{padding:12px}.team-review-head h2{font-size:18px}}';
  const head=make('header',null,'team-review-head'),title=make('div');title.append(make('h2','All team partners'),make('p','Read-only shared history and Power BI production · ownership stays unchanged.'));
  const close=make('button','Close');close.type='button';close.onclick=()=>dialog.close();head.append(title,close);
  const controls=make('div',null,'team-review-controls'),search=make('input');search.type='search';search.placeholder='Search any partner';search.setAttribute('aria-label','Search all team partners');
  const filter=make('select');filter.setAttribute('aria-label','Filter by relationship owner');for(const [v,l] of [['all','All owners'],['Amanda','Amanda’s partners'],['Nyny','Director’s partners']]){const op=make('option',l);op.value=v;filter.append(op)}
  const scope=make('select');scope.setAttribute('aria-label','Select partner roster');for(const [v,l] of [['all','All saved active contacts'],['directory','Core Team directory only']]){const op=make('option',l);op.value=v;scope.append(op)}
  const refresh=make('button','Refresh');refresh.type='button';controls.append(search,filter,scope,refresh);
  const status=make('p','Loading shared partners…','team-review-status');status.setAttribute('role','status');
  const body=make('div',null,'team-review-body'),list=make('div',null,'team-review-list'),detail=make('div',null,'team-review-detail');body.append(list,detail);
  dialog.append(css,head,controls,status,body);document.body.append(dialog);
  function displayList(){
   const q=search.value.trim().toLowerCase();const f=filter.value;const visible=rows.filter(x=>(scope.value==='all'||x.managed)&&(f==='all'||x.rm===f)&&(!q||[x.name,showName(x.name),x.lp,x.rm].join(' ').toLowerCase().includes(q)));
   list.replaceChildren();status.textContent=visible.length+' of '+rows.length+' listed partners · read-only';
   if(!visible.length){list.append(make('p','No matching partners.'));return}
   for(const d of visible){const b=make('button',null,'team-review-row');b.type='button';b.setAttribute('aria-current',String(selected===d.name));b.append(make('strong',showName(d.name)),make('small',[d.level,d.lp?'LP: '+d.lp:null,d.rm?'RM: '+d.rm:null,d.inactive?'Inactive / restricted profile':null,!d.managed?'Other saved contact':null].filter(Boolean).join(' · ')));
    const p=d.profile,valid=p?.powerbi_last_seen_at&&p.total_leads_past_year!=null&&p.closes_past_year!=null;
    b.append(make('small',valid?p.total_leads_past_year+' leads · '+p.closes_past_year+' closings · '+date(p.powerbi_last_seen_at):'Power BI figures not confirmed'));
    b.append(make('small',d.review?'Latest shared review: '+date(d.review.interaction_date):'No shared review recorded'));b.onclick=()=>select(d);list.append(b)}
  }
  function select(d){
   selected=d.name;dialog.dataset.selected='true';displayList();detail.replaceChildren();detail.scrollTop=0;
   const back=make('button','← All partners','team-review-back');back.type='button';back.onclick=()=>{selected=null;dialog.dataset.selected='false';detail.replaceChildren();displayList()};detail.append(back);
   detail.append(make('h3',showName(d.name)),make('p',[d.level,d.lp?'LP: '+d.lp:null,d.rm?'RM: '+d.rm:null,d.inactive?'Inactive / restricted profile · view only':null,!d.managed?'Other saved contact':null].filter(Boolean).join(' · '),'team-review-caption'));
   const p=d.profile,valid=p?.powerbi_last_seen_at&&p.total_leads_past_year!=null&&p.closes_past_year!=null;
   const metrics=make('div',null,'team-review-metrics');for(const [label,value] of [['Referred leads · past 12 months',valid?p.total_leads_past_year:'—'],['Closings · past 12 months',valid?p.closes_past_year:'—']]){const c=make('div',null,'team-review-metric');c.append(make('small',label),make('strong',value));metrics.append(c)}detail.append(metrics);
   detail.append(make('p',valid?'Power BI last synced '+date(p.powerbi_last_seen_at)+' · Last lead: '+date(p.latest_lead_date)+' · Reported last closing: '+date(p.latest_close_date):'No verified Power BI totals for this profile.','team-review-caption'));
   const latest=make('p','Latest team note: checking…','team-review-caption');detail.append(latest);
   if(d.conflict)detail.append(make('p','Identity/ownership exception: verify the profile before making changes.','team-review-caption'));
   const host=make('div');detail.append(host);root.SharedRelationshipHistory?.mount(host,d.searchName,{latestNoteTarget:latest,active:()=>dialog.open&&selected===d.name});
  }
  async function load(quiet=false){
   if(loading)return loading;
   if(!quiet)status.textContent='Refreshing shared partners…';refresh.disabled=true;
   loading=roster().then(next=>{const sig=JSON.stringify(next);if(sig!==signature){const prior=selected;rows=next;signature=sig;displayList();if(prior){const found=rows.find(x=>x.name===prior);if(found)select(found);else{selected=null;dialog.dataset.selected='false';detail.replaceChildren()}}else detail.replaceChildren(make('p','Select a partner to see the latest note, business performance and shared history.'))}else displayList()}).catch(e=>{status.textContent=rows.length?'Could not refresh. Showing the last available roster.':'Unable to load shared partner data. Select Refresh to try again.'}).finally(()=>{loading=null;refresh.disabled=false});
   return loading;
  }
  search.oninput=filter.onchange=scope.onchange=displayList;refresh.onclick=()=>load(false);dialog.refreshTeam=load;
  dialog.addEventListener('close',()=>{clearInterval(refreshTimer);refreshTimer=null;detail.replaceChildren();selected=null;signature=null;dialog.dataset.selected='false';});
 }
 dialog.showModal();dialog.refreshTeam(false);clearInterval(refreshTimer);refreshTimer=setInterval(()=>{if(dialog.open&&!document.hidden)dialog.refreshTeam(true)},30000);
}
function install(){
 for(const id of ['contactsSearch','historySearch']){
  const input=document.getElementById(id);if(!input||document.getElementById('allTeamReview-'+id))continue;
  const button=make('button','All team partners · shared reviews','btn-sm');button.type='button';button.id='allTeamReview-'+id;button.style.cssText='display:block;margin:8px 0;font-weight:650';button.onclick=open;
  input.parentElement.insertAdjacentElement('beforebegin',button);
 }
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
})(typeof window!=='undefined'?window:globalThis);
