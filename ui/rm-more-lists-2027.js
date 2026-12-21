/* RM 2027 — lists that only the old Today board used to show, moved into Today's Work.
   The calendar "not confirmed" alert sits at the top of Today's Work (it hides itself when there is nothing to fix).
   "More lists" holds Never converted (zero closes), this week's buddy-intro count and birthdays.
   The existing elements are moved, not copied, so the same loaders keep filling them. */
(function(root){
'use strict';
let more=null,cal=null;
function make(){
  if(more)return more;
  const d=document.createElement('details');d.className='card rm27ml';d.id='rm27MoreLists';
  d.innerHTML='<summary><h3>More lists</h3><span class="muted">Zero-close Realtors, buddy intros and birthdays</span></summary><div class="rm27ml-body" id="rm27MoreBody"><div class="card" id="rm27BuddyBday"><div class="card-title">Buddy intros and birthdays</div></div></div>';
  d.addEventListener('toggle',()=>{if(d.open)refresh();});
  more=d;return d;
}
function adopt(){
  const body=more&&more.querySelector('#rm27MoreBody');if(!body)return;
  const zero=document.getElementById('zeroProductionCard');if(zero&&!body.contains(zero))body.insertBefore(zero,body.firstChild);
  const bb=more.querySelector('#rm27BuddyBday');
  ['buddyAskTrigger','bdayAlertList'].forEach(id=>{const e=document.getElementById(id);if(e&&!bb.contains(e))bb.appendChild(e);});
}
function refresh(){
  try{if(typeof root.loadZeroProduction==='function')root.loadZeroProduction();}catch(e){}
  try{if(typeof root.loadBirthdayAlerts==='function')root.loadBirthdayAlerts();}catch(e){}
  try{if(typeof root.loadWeek==='function')root.loadWeek();}catch(e){}
}
function calHtml(){return '<div id="rm27CalSlot"></div>';}
function html(){return '<div id="rm27MoreSlot"></div>';}
function attach(){
  const cs=document.getElementById('rm27CalSlot');if(!cal)cal=document.getElementById('v181CalendarUrgent');
  if(cs&&cal)cs.replaceWith(cal);else if(cs)cs.remove();
  const ms=document.getElementById('rm27MoreSlot');if(!ms)return;
  const n=make();adopt();ms.replaceWith(n);adopt();
  if(n.open)refresh();
  try{if(typeof root.v181LoadCalendarUrgent==='function')root.v181LoadCalendarUrgent();}catch(e){}
}
root.RM27MoreLists={html,calHtml,attach,refresh};
})(window);
