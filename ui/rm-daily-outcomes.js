(function(){
'use strict';
// One outcome definition for Amanda's Today and Director daily review.
const dailyOutcomeRows=(rows,kind)=>{
 const seen=new Set();
 return (rows||[]).filter(a=>{
  if(!a)return false;
  const type=String(a.act_type||'').trim(),outcome=String(a.outcome||'').trim(),notes=String(a.notes||'');
  const name=String(a.agent_name||'').trim().toLowerCase().replace(/[^a-z0-9]+/g,'');
  if(!name||/^__/.test(String(a.agent_name||'')))return false;
  if(kind==='live'){
   if(/^(CTC Call|Under Contract Call|Loan Client Contact|Listing Agent Update|Buyer Agent Update|Transaction Update|New Contract|Clear to Close|Tuesday.*Update|New Contract Call)$/i.test(type))return false;
   if(/no answer|no response|voicemail|left vm|not reached|attempted|scheduled|booked/i.test(outcome))return false;
   if(/📱|✉/.test(notes.slice(0,8)))return false;
   if(typeof window.rmActivitySignals!=='function'||!window.rmActivitySignals(a).liveCall)return false;
  }else if(kind==='new'||kind==='bread'||kind==='held'){
   if(!(kind==='new'?/^New Realtor Meeting$/i:kind==='bread'?/^Break Breads?$/i:/^(New Realtor Meeting|Business Planning|Break Breads?|Team Meeting|Strategic Partner Meeting|Partner Meeting|Retention Meeting|Channel Meeting|Team \/ Office Presentation)$/i).test(type))return false;
   if(!/^(meeting held|positive|held|completed meeting)$/i.test(outcome))return false;
  }else return false;
  const key=[String(a.act_date||'').slice(0,10),name,kind==='held'?type.toLowerCase().replace(/^break breads$/,'break bread'):kind].join('|');
  if(seen.has(key))return false;seen.add(key);return true;
 });
};
window.rmDailyOutcomeRows=dailyOutcomeRows;
})();
