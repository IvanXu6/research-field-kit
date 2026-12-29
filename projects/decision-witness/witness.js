'use strict'
/* One solver for browser & CLI. A bit represents a pair of version columns. */
;(function(api){
 if(typeof module==='object'&&module.exports)module.exports=api
 else globalThis.Witness=api
})((()=>{
 const {parseRows}=typeof module==='object'?require('./compare.js'):globalThis
 function table(text){
  const [header,...rows]=parseRows(text)
  if(!header||!rows.length||rows.length>15000)throw Error('需要表头和 1 到 15000 条记录。')
  if(header.some(x=>!x.trim()||/[\u0000-\u001f]/.test(x))||new Set(header).size!==header.length)throw Error('列名必须非空且不重复。')
  const seen=new Set()
  rows.forEach((r,i)=>{
   if(r.length!==header.length||!r[0])throw Error('第 '+(i+1)+' 条数据缺少编号，或列数不符。')
   if(seen.has(r[0]))throw Error('每个输入只能有一行。请把批次和条件写入编号。')
   seen.add(r[0])
  })
  return {header,rows}
 }
 function separate(text){
  const {header,rows}=table(text)
  if(header[0]!=='input'||header.length<3||header.length>8) throw Error('第一列应为 input，后面跟 2 至 7 个版本。')
  const pairs=[]
  for(let i=1;i<header.length;i++)for(let j=i+1;j<header.length;j++)pairs.push([i,j])
  let goal=0
  const masks=new Map()
  for(let n=0;n<rows.length;n++){
   const row=rows[n]
   let bits=0
   pairs.forEach(([i,j],k)=>{if(row[i]!==row[j])bits|=1<<k})
   if(bits&&!masks.has(bits))masks.set(bits,n)
   goal|=bits
  }
  const candidates=[...masks]
  const cache=new Map([[0,[]]])
  function best(need){
   if(cache.has(need))return cache.get(need)
   let answer=null
   const must=need&-need
   for(const [set,index] of candidates){
    if(!(set&must))continue
    if((need&~set)===0){answer=[index];break}
    const tail=best(need&~set)
    if(!answer||tail.length+1<answer.length)answer=[index,...tail]
   }
   cache.set(need,answer)
   return answer
  }
  const chosen=best(goal).sort((a,b)=>a-b)
  return {
   inputs:rows.length,versions:header.slice(1),minimum:chosen.length,
   selected:chosen.map(i=>({input:rows[i][0],outputs:rows[i].slice(1)})),
   indistinguishable:pairs.filter((_,i)=>!(goal&(1<<i))).map(([a,b])=>[header[a],header[b]])
  }
 }
 function comparePredictions(text){
  const {header,rows}=table(text)
  if(header.join(',')!=='input,group,truth,before,show_before,after,show_after'||header.length!==7)
    throw Error('请使用表头 input,group,truth,before,show_before,after,show_after。')
  const blank=()=>({n:0,before:{shown:0,correct:0,wrong:0,first:0},after:{shown:0,correct:0,wrong:0,first:0},
    gain:0,loss:0,both_first:0,net_same_pair:0,net_other:0})
  const overall=blank(),groups=new Map(),disagreements=[]
  for(const [i,row] of rows.entries()){
   const [key,group,truth,b,bg,a,ag]=row
   if(!truth.trim()||!group.trim()||!b.trim()||!a.trim()||!['0','1'].includes(ag)||!['0','1'].includes(bg))
    throw Error('第 '+(i+1)+' 条要提供组名、真值、两个首选和是否展示的 0 或 1。')
   if(!groups.has(group))groups.set(group,blank())
   const db=Number(b===truth),da=Number(a===truth),diff=da*Number(ag)-db*Number(bg)
   for(const log of [overall,groups.get(group)]){
    log.n++
    for(const [arm,correct,gate] of [['before',db,+bg],['after',da,+ag]]){
     log[arm].shown+=gate
     log[arm].correct+=correct*gate
     log[arm].wrong+=(1-correct)*gate
     log[arm].first+=correct
    }
    log.gain+=Number(diff===1);log.loss+=Number(diff===-1)
    log.both_first+=db*da
    log.net_same_pair+=db*da*diff
    log.net_other+=(1-db*da)*diff
   }
   if(diff!==0||a!==b||ag!==bg)disagreements.push({input:key,group,truth,before:b,show_before:+bg,after:a,show_after:+ag,delta:diff})
  }
  return {overall,groups:[...groups].map(([group,s])=>({group,...s})),disagreements}
 }
 function asTest(suite,expected){
  const idx=suite.versions.indexOf(expected)
  if(idx<0)throw Error('请指定你已核准的版本列名。')
  if(!suite.selected.length)throw Error('没有可区分输入，无法写出有效回归例。')
  const q=x=>JSON.stringify(x).replace(/[^\x20-\x7e]/gu,c=>'\\U'+c.codePointAt(0).toString(16).padStart(8,'0'))
  return ['from solution import transform','','cases = [',
   ...suite.selected.map(r=>'    ('+q(r.input)+', '+q(r.outputs[idx])+'),'),
   ']','for value, expected in cases:','    actual = transform(value)','    if actual != expected:',
   '        raise AssertionError((value, expected, actual))','print("PASS", len(cases))',''].join('\n')
 }
 return {separate,comparePredictions,asTest}
})())
