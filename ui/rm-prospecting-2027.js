/* RM 2027 — Prospect list inside Today's Work (under the Prospecting card).
   Same call list, prospect upload, stats, add/edit form and full prospect directory as the old Prospecting screen.
   The section is one element that is moved into place after each Today's Work repaint, so a half-typed prospect,
   the open/closed state and the list survive the 5-minute refresh. The prospect logic stays shared in index.html. */
(function(root){
'use strict';
const INNER="\n<div class=\"rm-page-heading rm-prospect-title\"><div><p>Follow up first, then call new agents.</p></div><button class=\"btn-sm\" onclick=\"toggleAddForm(true)\">+ Add prospect</button></div>\n<div class=\"pipe-stats\">\n<div class=\"ps-card\"><div class=\"ps-num\" id=\"ps-total\">—</div><div class=\"ps-label\">Active prospects</div></div>\n<div class=\"ps-card\"><div class=\"ps-num\" id=\"ps-due\">—</div><div class=\"ps-label\">Follow-ups due</div></div>\n<div class=\"ps-card\"><div class=\"ps-num\" id=\"ps-dnc\">—</div><div class=\"ps-label\">Do not contact</div></div>\n<div class=\"ps-card\"><div class=\"ps-num\" id=\"ps-nfm\">—</div><div class=\"ps-label\">Already w/ NFM</div></div>\n</div>\n<div class=\"add-form\" id=\"addProspectForm\" style=\"display:none\">\n<h4 id=\"addFormTitle\">Add new prospect</h4>\n<div class=\"form-row\">\n<div class=\"field\"><label>Name</label><input id=\"np-name\" placeholder=\"Full name\" type=\"text\"/></div>\n<div class=\"field\"><label>Phone</label><input id=\"np-phone\" placeholder=\"Phone number\" type=\"tel\"/></div>\n</div>\n<div class=\"form-row\">\n<div class=\"field\"><label>Brokerage <span class=\"v261-optional\">optional</span></label><input id=\"np-brokerage\" placeholder=\"Company / Brokerage\" type=\"text\"/></div>\n<div class=\"field\"><label>Email <span class=\"v261-optional\">optional</span></label><input id=\"np-email\" placeholder=\"Email address\" type=\"email\"/></div>\n</div>\n<details class=\"v261-prospect-more\" id=\"npMoreDetails\">\n<summary>More details / change call-list status</summary>\n<div class=\"form-row\" style=\"margin-top:10px\">\n<div class=\"field\"><label>Status</label><select id=\"np-status\"><option value=\"Requires follow-up\">Active prospect</option><option value=\"Meeting Scheduled\">Meeting scheduled</option><option disabled=\"\" value=\"Converted\">Meeting held / converted (system)</option><option value=\"Excluded\">Not a prospect / exclude from call list</option><option value=\"DNC\">Do Not Contact</option><option value=\"NFM\">Already with NFM Team</option></select></div>\n<div class=\"field\"><label>Follow-up date</label><input id=\"np-followup\" type=\"date\"/></div>\n</div>\n<div class=\"form-row one\"><div class=\"field\"><label>Notes</label><textarea id=\"np-notes\" placeholder=\"Optional context, prior touch, or next step...\"></textarea></div></div>\n</details>\n<div class=\"v261-prospect-actions\">\n<button class=\"btn-primary\" id=\"saveProspectBtn\" onclick=\"saveProspect()\">Save prospect</button>\n<button class=\"btn-sm\" onclick=\"toggleAddForm(false)\">Cancel</button>\n</div>\n</div>\n<details class=\"card rm-compact-disclosure\" id=\"rmProspectDirectory\"><summary>All prospects &amp; status</summary><div style=\"display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:10px\">\n<input id=\"pipelineSearch\" oninput=\"filterPipeline()\" placeholder=\"Search by name or brokerage...\" style=\"flex:1;min-width:160px;padding:8px 11px;border:0.5px solid var(--border);border-radius:8px;font-size:12px;font-family:inherit;color:var(--text-1);background:var(--surface);outline:none\" type=\"text\"/>\n<div style=\"display:flex;gap:8px;flex-wrap:wrap\">\n<select id=\"pipelineFilter\" onchange=\"filterPipeline()\" style=\"padding:7px 11px;border:0.5px solid var(--border);border-radius:8px;font-size:12px;font-family:inherit;color:var(--text-2);background:var(--surface);\">\n<option value=\"all\">All statuses</option>\n<option value=\"Requires follow-up\">Requires Follow-up</option>\n<option value=\"Meeting Scheduled\">Meeting Scheduled</option>\n<option value=\"Converted\">Meeting Held / Converted</option>\n<option value=\"Excluded\">Not a prospect</option>\n<option value=\"DNC\">Do Not Contact</option>\n<option value=\"NFM\">Already w/ NFM</option>\n</select>\n<button class=\"btn-primary\" onclick=\"toggleAddForm(true)\" style=\"padding:7px 14px;font-size:12px\">+ Add prospect</button>\n</div>\n</div>\n<div id=\"prospectList\"><div class=\"no-data\">Loading...</div></div>\n</details>\n";
let node=null,pending=null;
function make(){
  if(node)return node;
  const t=document.createElement('div');
  t.innerHTML='<details class="card rm27pp" id="rm27ProspectList"><summary><h3>Prospect list</h3><span class="muted">Call list, prospect upload and every prospect</span></summary><div class="rm27pp-body" id="rm27ProspectBody">'+INNER+'</div></details>';
  node=t.firstElementChild;
  node.addEventListener('toggle',()=>{if(node.open)paint();});
  return node;
}
function html(){return '<div id="rm27ProspectSlot"></div>';}
let loading=null;
function paint(){
  if(!node||!node.isConnected||!node.open)return Promise.resolve();
  if(!loading)loading=Promise.resolve(typeof root.loadPipeline==='function'?root.loadPipeline():null).catch(e=>console.warn('Prospect list load failed',e)).finally(()=>{loading=null;});
  return loading;
}
function attach(){
  const slot=document.getElementById('rm27ProspectSlot');if(!slot)return false;
  const n=make();slot.replaceWith(n);
  if(pending){const p=pending;pending=null;n.open=true;paint().then(()=>{const target=p==='form'?document.getElementById('addProspectForm'):p==='calls'?document.getElementById('rmNewAgentCallList'):n;(target&&target.offsetParent?target:n).scrollIntoView({block:'start',behavior:'smooth'});});}
  else if(n.open)paint();
  return true;
}
function open(where){
  pending=where||'list';
  if(root.RM2027&&typeof root.RM2027.go==='function')root.RM2027.go('today');else attach();
}
/* A started prospect (form shown with something typed, or focus inside) holds off the background repaint. */
function busy(){
  if(!node||!node.isConnected)return false;
  if(node.contains(document.activeElement))return true;
  const f=document.getElementById('addProspectForm');
  return !!f&&f.style.display!=='none'&&[...f.querySelectorAll('input,textarea')].some(x=>String(x.value||'').trim());
}
root.RM27Prospecting={html,attach,open,paint,busy};
})(window);
