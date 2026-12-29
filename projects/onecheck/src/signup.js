/* Small standalone registration feature. It never receives the expected answers.
   The client and the preflight lookup intentionally have different row order. */
(function(g){
'use strict';
function signup(cases,mode,reference){
 if(!['page','matches'].includes(mode)||!['id','position'].includes(reference))throw Error('选 page 或 matches，再选 id 或 position。');
 function clickHeader(view){
   let seen=0;
   const selected=[];
   for(const r of view.rows){
     if(!r.match)continue;
     const pageNo=Math.floor(seen++/view.pageSize)+1;
     if(r.locked)continue;
     if(mode==='matches'||pageNo===view.page)selected.push(r.id);
   }
   return selected;
 }
 function preview(view,selected){
   // One registration has been moved to the end of the queue since the page was rendered.
   const client=view.rows.filter(x=>x.match&&!x.locked).map(x=>x.id);
   const server=client.slice(1).concat(client.slice(0,1));
   if(reference==='id'){
     const submitted=new Set(selected);
     return server.filter(id=>submitted.has(id));
   }
   // Reproduce a stale row-position defect without sending a message.
   const slots=selected.map(id=>client.indexOf(id));
   return slots.map(n=>server[n]);
 }
 return {cases:cases.map(c=>{
   if(c.action!=='selectHeader'||c.initial.checked.length)throw Error('这个示例只演示无已选项时点表头全选。');
   const ids=clickHeader(c.initial);
   return {id:c.id,ids,submitted:preview(c.initial,ids)};
 })};
}
function main(run){
 const fs=require('node:fs'),path=require('node:path');
 try{
  const request=JSON.parse(fs.readFileSync(path.join(__dirname,'..','request.json'),'utf8').replace(/^\uFEFF/,''));
  if(!request||!Array.isArray(request.cases))throw Error('找不到用例。');
  const result=run(request.cases,process.argv[2],process.argv[3]);
  process.stdout.write(JSON.stringify(result)+'\n');
 }catch(e){
  console.error('用法  node demo/signup.cjs page id');
  console.error(e.message);process.exitCode=2;
 }
}
const script=()=>"'use strict';\n"+signup.toString()+"\n"+main.toString()+"\nmain(signup);\n";
const api={run:signup,script};if(typeof module!=='undefined'&&module.exports)module.exports=api;else g.Booking=api;
})(globalThis);