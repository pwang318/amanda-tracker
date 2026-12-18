// Minimal PostgREST emulator over the local production-replica Postgres, for browser tests.
const {Pool}=require('pg');
const pool=new Pool({host:'/tmp',port:5433,user:'postgres',database:'rm'});
const qi=s=>'"'+String(s).replace(/"/g,'""')+'"';
let tables=null;
async function known(){if(!tables){const r=await pool.query("select table_name from information_schema.tables where table_schema='public'");tables=new Set(r.rows.map(x=>x.table_name));}return tables;}
function cond(col,expr,vals){
  const m=/^(not\.)?(eq|neq|gt|gte|lt|lte|ilike|like|is|in)\.(.*)$/s.exec(expr);if(!m)return null;
  const [,neg,op,raw]=m;let sql;
  if(op==='is'){sql=qi(col)+' is '+(raw==='null'?'null':raw==='true'?'true':'false');}
  else if(op==='in'){const items=raw.replace(/^\(|\)$/g,'').split(',').map(x=>x.replace(/^"|"$/g,''));const ph=items.map(v=>{vals.push(v);return '$'+vals.length;});sql=qi(col)+'::text in ('+ph.join(',')+')';}
  else{vals.push(op.endsWith('like')?raw.replace(/\*/g,'%'):raw);const o={eq:'=',neq:'<>',gt:'>',gte:'>=',lt:'<',lte:'<=',ilike:'ilike',like:'like'}[op];sql=qi(col)+'::text '+o+' $'+vals.length;if(['gt','gte','lt','lte'].includes(op))sql=qi(col)+' '+o+' $'+vals.length;}
  return neg?'not ('+sql+')':sql;
}
async function handle(method,url,body,headers){
  const u=new URL(url);const path=u.pathname.replace(/^\/rest\/v1\//,'');
  if(path.startsWith('rpc/')){
    const fn=path.slice(4);const args=body?JSON.parse(body):{};
    const exists=await pool.query("select pronargs from pg_proc where proname=$1",[fn]);
    if(!exists.rows.length)return {status:200,body:'[]'};
    try{
      if(fn==='rm2027_agent_signals'){const r=await pool.query('select * from public.rm2027_agent_signals()');return {status:200,body:JSON.stringify(r.rows)};}
      const keys=Object.keys(args);const r=await pool.query('select public.'+qi(fn)+'('+keys.map((k,i)=>k+'=>$'+(i+1)).join(',')+') as r',keys.map(k=>typeof args[k]==='object'?JSON.stringify(args[k]):args[k]));
      return {status:200,body:JSON.stringify(r.rows[0].r)};
    }catch(e){return {status:400,body:JSON.stringify({message:e.message,code:e.code})};}
  }
  const t=decodeURIComponent(path);const tb=await known();
  if(!tb.has(t)){return {status:method==='GET'?200:201,body:'[]'};}
  if(method!=='GET'){return {status:201,body:'[]'};} // legacy writes are not exercised here
  const vals=[],where=[];let select='*',order='',limit='',offset='';
  for(const [k,v] of u.searchParams){
    if(k==='select'){if(/\(/.test(v))return {status:200,body:'[]'};select=v.split(',').map(c=>c.trim()==='*'?'*':qi(c.trim().split(':')[0])).join(',');}
    else if(k==='order'){order=' order by '+v.split(',').map(o=>{const [c,d,n]=o.split('.');return qi(c)+(d==='desc'?' desc':' asc')+(n==='nullslast'?' nulls last':n==='nullsfirst'?' nulls first':'');}).join(',');}
    else if(k==='limit')limit=' limit '+parseInt(v);
    else if(k==='offset')offset=' offset '+parseInt(v);
    else if(k==='or'||k==='and'){return {status:200,body:'[]'};}
    else{const c=cond(k,v,vals);if(c===null)return {status:200,body:'[]'};where.push(c);}
  }
  const range=headers.range||headers.Range;if(range){const [a,b]=range.split('-').map(Number);offset=' offset '+a;limit=' limit '+(b-a+1);}
  try{const r=await pool.query('select '+select+' from public.'+qi(t)+(where.length?' where '+where.join(' and '):'')+order+limit+offset,vals);return {status:200,body:JSON.stringify(r.rows)};}
  catch(e){return {status:400,body:JSON.stringify({message:e.message})};}
}
module.exports={handle,pool};
