/* Turns what Amanda says or types ("TT Zach Repp, new build client, call him Monday") into a filled-in log.
 * Rules only: nothing is sent anywhere, and nothing is saved until she checks it and taps Save.
 * It never guesses between two agents who could both match; it offers both. */
(function(root){
'use strict';
const norm=s=>String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/['’]s\b/g,'').replace(/['’]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const iso=d=>d.toISOString().slice(0,10);
const at=day=>new Date(day+'T12:00:00Z');
const plus=(day,n)=>{const d=at(day);d.setUTCDate(d.getUTCDate()+n);return iso(d);};
function gap(a,b){ // edit distance, enough for how dictation misspells names
  if(Math.abs(a.length-b.length)>2)return 9;let p=[...Array(b.length+1).keys()];
  for(let i=1;i<=a.length;i++){const c=[i];for(let j=1;j<=b.length;j++)c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));p=c;}return p[b.length];
}
const near=(a,b)=>a===b?1:Math.min(a.length,b.length)>=3&&gap(a,b)<=(Math.max(a.length,b.length)>=7?2:1)&&a[0]===b[0]?.8:0;
// Everyday words that are also names only count when the rest of the name is there too.
const COMMON=new Set('will may mark grant rich art drew hope faith joy grace price young long good best call text today march april june august summer bill case chase dean lane hunter page park rose stone west north day king love may rice wood woods hill bell cook fisher baker the and for with left talked amanda nyny osgood karen gavin said isaak jordan'.split(' '));
function matchAgents(text,agents){
  const words=norm(text).split(' ').filter(Boolean),joined=' '+words.join(' ')+' ',out=[];
  agents.forEach(a=>{
    let best=0;
    [a.name,a.display].filter(Boolean).forEach(full=>{
      const n=norm(full),parts=n.split(' ').filter(x=>x.length>1);if(!parts.length)return;
      const first=parts[0],last=parts[parts.length-1];let s=0;
      if(parts.length>1&&joined.includes(' '+n+' '))s=100;
      else if(parts.length>1){
        for(let i=0;i<words.length;i++){const f=near(words[i],first);if(!f)continue;
          for(let j=i+1;j<Math.min(words.length,i+3);j++){const l=near(words[j],last);if(l)s=Math.max(s,Math.round(90*f*l));}}
      }
      if(!s&&parts.length>1&&!COMMON.has(last)&&last.length>3&&words.includes(last))s=45;
      if(!s&&!COMMON.has(first)&&first.length>2&&words.includes(first))s=30;
      best=Math.max(best,s);
    });
    if(best)out.push({...a,score:best+(a.due?6:0)+(a.mine?3:0)});
  });
  out.sort((x,y)=>y.score-x.score||String(x.display).localeCompare(String(y.display)));
  // Certain only when one agent is clearly ahead: a full name, or the only agent with that first or last name.
  const [a,b]=out,sure=!!a&&(a.score>=55?(!b||a.score-b.score>=12):a.score>=30&&!out.slice(1).some(x=>x.score>=a.score-14));
  return {list:out.slice(0,5),sure:sure?a:null};
}
const NEG=/\b(did ?n[o']?t|didnt|have ?n[o']?t|havent|not|never|no one|nobody|could ?n[o']?t|couldnt|without)\s+(?:\w+\s+)?/;
function outcome(text){
  const t=' '+String(text||'').toLowerCase().replace(/[’]/g,"'").replace(/\s+/g,' ')+' ',has=re=>re.test(t);
  const spokeNeg=new RegExp(NEG.source+'(talk|talked|speak|spoke|reach|reached|connect|connected)\\b').test(t);
  if(!spokeNeg&&has(/\b(had|did|just|at|over|from|grabbed|finished) (?:\w+ ){0,3}(lunch|coffee|breakfast|dinner)\b|\bmet with\b|\bmet (him|her|them|up)\b|\bbroke bread\b|\bbreak bread with\b|\bmeeting went\b|\bbusiness plan(ning)? (is )?(done|complete)/)&&!has(/\b(having|will have|going to|gonna|want(s)? to|set up|schedule[d]?) (?:\w+ ){0,4}(lunch|coffee|breakfast|dinner|meet)/))return 'met';
  if(!spokeNeg&&has(/\b(tt|talked|spoke|chatted|caught up|connected with|great (convo|conversation|call|chat)|good (convo|conversation|call|chat)|(he|she|they) (said|told|mentioned|wants?|asked|called me back|called back|answered|picked up))\b/)&&!has(/\btalked to (his|her|their|the) (voicemail|machine)/))return 'talked';
  if(has(/\b(voice ?mail|vm|lvm|lm|left (?:\w+ ){0,3}(message|msg)|mailbox)\b/))return 'voicemail';
  if(has(/\b(texted|emailed|sent (?:\w+ ){0,3}(text|email|message|note)|shot (?:\w+ ){0,3}(text|email)|messaged)\b/))return 'text';
  if(spokeNeg||has(/\b(no answer|did ?n[o']?t (answer|pick up)|didnt (answer|pick up)|no response|no luck|rang (out|and rang)|never picked up)\b/))return 'none';
  if(has(/\b(update[d]? (him|her|them)|let (him|her|them) know|gave (?:\w+ ){0,2}(an )?update)\b/))return 'talked';
  return null;
}
function detail(text,how){
  const t=' '+String(text||'').toLowerCase()+' ',has=re=>re.test(t);
  if(how==='met')return has(/business plan/)?'Business planning completed':has(/new (realtor|agent)|first (meeting|time)/)?'New Realtor meeting completed':has(/\bteam\b|\boffice\b/)?'Team meeting completed':'Break bread completed';
  if(how!=='talked')return null;
  if(has(/\b(frustrat|upset|complain|unhappy|annoyed|mad about|dropped the ball|not happy)/))return 'Concern or frustration expressed';
  if(has(/\b(another|other|different|using their|in-?house|builder'?s?) lender\b/))return 'Working with another lender';
  if(has(/\b(lunch|coffee|breakfast|dinner|get together|grab (a )?(drink|bite)|(set up|schedule|book|get|put) (?:\w+ ){0,4}(meeting|calendar)|wants? to meet|meet up|sit down)\b/))return 'Interested in meeting';
  if(has(/\b(slow|slowed|quiet|dead|no buyers|nothing going on|not much going on)\b/))return 'Business has slowed';
  if(has(/\b(new buyer|new listing|has a (buyer|listing|client)|have a (buyer|listing|client)|sending (me|us|over)|pre-?approv|referr?al|new client|open house)\b/))return 'Growth opportunity identified';
  if(has(/\b(sick|surgery|baby|pregnan|passed away|funeral|divorce|travel|vacation|family (stuff|emergency)|part[- ]?time)\b/))return 'Personal circumstances';
  if(has(/\b(great|good|awesome|amazing|loves? us|doing well|going well|happy)\b/))return 'Relationship going well';
  return 'Other feedback';
}
// YES or NO only when she says so; otherwise null so the form asks.
function newBuild(text){
  const t=String(text||'').toLowerCase().replace(/[’]/g,"'"),nb='(?:new[- ]?(?:build|builds|construction)|newbuild|newly built|spec home)';
  if(new RegExp("\\b(?:not|isn'?t|isnt|no|wasn'?t)\\b(?: \\w+){0,2} "+nb+"\\b|\\bresale\\b|\\bexisting home\\b").test(t))return 'NO';
  return new RegExp('\\b'+nb+'\\b').test(t)?'YES':null;
}
const DAYS=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'],MON=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
const NUM={a:1,an:1,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,ten:10,couple:2};
const work=day=>{const w=at(day).getUTCDay();return w===6?plus(day,2):w===0?plus(day,1):day;};
function followUp(text,today){
  const t=' '+String(text||'').toLowerCase().replace(/[’]/g,"'")+' ';let m;
  if(/\btomorrow\b/.test(t))return work(plus(today,1));
  if((m=/\bin (?:about )?(\d{1,2}|a|an|one|two|three|four|five|six|seven|ten)(?: couple)?(?: of)? (day|week|month)s?\b/.exec(t))){
    const n=/in a couple/.test(m[0])?2:NUM[m[1]]||Number(m[1]);if(n>0)return work(plus(today,n*(m[2]==='day'?1:m[2]==='week'?7:30)));}
  if((m=/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/.exec(t)))return dated(+m[1],+m[2],today);
  if((m=new RegExp('\\b('+MON.join('|')+')[a-z]*\\.? (\\d{1,2})(?:st|nd|rd|th)?\\b').exec(t)))return dated(MON.indexOf(m[1])+1,+m[2],today);
  const re=new RegExp('\\b(last |this past |on |next |this )?('+DAYS.join('|')+')\\b','g');
  while((m=re.exec(t))){if(/last|past/.test(m[1]||''))continue;const w=at(today).getUTCDay();let n=(DAYS.indexOf(m[2])-w+7)%7||7;if(/next/.test(m[1]||'')&&n<7&&DAYS.indexOf(m[2])>w)n+=7;return plus(today,n);}
  if(/\bnext week\b/.test(t)){const w=at(today).getUTCDay();return plus(today,(8-w)%7||7);}
  return null;
}
function dated(mo,d,today){
  if(mo<1||mo>12||d<1||d>31)return null;let y=+today.slice(0,4);const mk=()=>y+'-'+String(mo).padStart(2,'0')+'-'+String(d).padStart(2,'0');
  if(iso(at(mk()))!==mk())return null;if(mk()<today)y++;return mk()>plus(today,300)?null:mk();
}
const happened=(text,today)=>/\byesterday\b/i.test(text)?plus(today,-1):today;
function parse(text,ctx){
  const today=ctx.today,m=matchAgents(text,ctx.agents||[]),how=outcome(text);
  return {agents:m.list,agent:m.sure,how,detail:detail(text,how),newBuild:newBuild(text),follow:followUp(text,today),date:happened(text,today)};
}
// Speech results arrive in pieces; some Android phones repeat the whole sentence in every piece.
function joinSpeech(pieces){
  let out='';pieces.forEach(p=>{p=String(p||'').trim();if(!p)return;const a=out.toLowerCase(),b=p.toLowerCase();if(b.startsWith(a))out=p;else if(!a.endsWith(b))out+=' '+p;});return out.trim();
}
const api={parse,matchAgents,outcome,detail,newBuild,followUp,joinSpeech,norm};
root.RM27Parse=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis==='object'?globalThis:window);
