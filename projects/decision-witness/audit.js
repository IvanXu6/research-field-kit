'use strict'
const $=s=>document.getElementById(s)
const tags={reviewed:'原约定',late_one:'推迟一分',swapped:'改到九十',repacked:'重打包'}
const order=Object.keys(tags)
const samples={
 pick:['input,'+order.join(','),...routingDemo.results.reviewed.map((_,i)=>[i,...order.map(k=>routingDemo.results[k][i])].join(','))].join('\n'),
 answers:pairedExample
}
const drafts={...samples}
let mode,report,serial=0
function el(tag,text){const o=document.createElement(tag);if(text!==undefined)o.textContent=text;return o}
function table(labels,rows,showDiff){
 const t=el('table'),head=t.createTHead().insertRow(),body=t.createTBody()
 labels.forEach(s=>{const h=el('th',s);h.scope='col';head.append(h)})
 for(const row of rows){
  const line=body.insertRow()
  row.forEach((s,i)=>{
   const cell=line.insertCell()
   cell.textContent=s===''?'（空字符串）':s
   if(showDiff&&i>1&&s!==row[1])cell.className='outlier'
  })
 }
 return t
}
function download(name,type,text){
 const url=URL.createObjectURL(new Blob([text],{type})),a=el('a')
 a.href=url;a.download=name;document.body.append(a);a.click();a.remove()
 setTimeout(()=>URL.revokeObjectURL(url),5000)
}
function renderPick(){
 const result=Witness.separate($('csv').value)
 const names=result.versions
 const sample=$('csv').value===samples.pick
 const lab=s=>sample?tags[s]:s
 $('summary').textContent=result.minimum?'最少复查 '+result.minimum+' 个输入':'现有输入分不出版本'
 $('takeaway').textContent=sample?'第 20 分钟，晚转一分钟和改成 90 分钟都还在等待。再看第 21 分钟，两个改动才分得开。':names.length+' 个版本，'+result.inputs+' 个输入。表中各列按原顺序列出，浅橙色表示不同于第一列输出。'
 $('grid').append(table(['输入',...names.map(lab)],result.selected.map(r=>[r.input,...r.outputs.map(s=>sample?(s==='bot'?'机器人':'人工'):s)]),true))
 if(result.indistinguishable.length){
  const pairs=result.indistinguishable.map(r=>r.map(lab).join(' 与 ')).join('，')
  $('next').append(el('p',pairs+' 在这些输入上都一样。换一批数据仍可能不同。'))
 }
 if(result.minimum){
  const f=el('form'),label=el('label','按已核准的版本生成 Python 测试'),select=el('select'),save=el('button','保存测试')
  select.id='approved';label.htmlFor=select.id;save.type='button';save.id='python';save.disabled=true
  const prompt=el('option','请选择正确版本');prompt.value='';select.append(prompt)
  for(const name of names){const it=el('option',lab(name));it.value=name;select.append(it)}
  select.onchange=()=>{save.disabled=!select.value}
  save.onclick=()=>download('check.py','text/plain',Witness.asTest(result,select.value))
  f.append(label,select,save)
  $('next').append(f,el('p',sample?'放在 examples 目录运行 python check.py。':'测试会调用 solution.py 里的 transform，输入和返回值均为字符串。'))
 }
 return result
}
function renderAudit(){
 const result=Witness.comparePredictions($('csv').value),s=result.overall
 const a=s.before,b=s.after, delta=b.correct-a.correct
 const signed=n=>(n>0?'+':'')+n
 $('summary').textContent='正确提示从 '+a.correct+' 次变为 '+b.correct+' 次'
 $('takeaway').textContent='共 '+s.n+' 次。新答对 '+s.gain+' 次，丢掉 '+s.loss+' 次。在两版首选都对的记录里，仅改变是否展示，就让正确提示净变化 '+signed(s.net_same_pair)+' 次。'
 $('grid').append(table(['实际表现','原版','新版','变化'],[
  ['首选正确',a.first,b.first],['展示给用户',a.shown,b.shown],['展示且正确',a.correct,b.correct],
  ['展示但错误',a.wrong,b.wrong],['保持沉默',s.n-a.shown,s.n-b.shown]
 ].map(r=>[...r,signed(r[2]-r[1])]),false))
 $('next').append(el('p','首选来自展示之前的完整记录。只保存了最后回答时，无法判断模型原本想选什么。'))
 const details=el('details'),box=el('div')
 details.append(el('summary','按 '+result.groups.length+' 组查看新增与丢失'))
 box.append(table(['组别','记录','新答对','丢掉','错指变化'],result.groups.map(x=>[x.group,x.n,x.gain,x.loss,signed(x.after.wrong-x.before.wrong)])))
 details.append(box);$('next').append(details)
 return result
}
function invalidate(){
 report=null;$('summary').textContent='等你重新对照';$('json').disabled=true
 $('takeaway').textContent='';$('grid').replaceChildren();$('next').replaceChildren();$('error').textContent=''
}
function run(){
 serial++;invalidate();drafts[mode]=$('csv').value
 try{
  report=mode==='pick'?renderPick():renderAudit()
  $('json').disabled=false
 }catch(e){$('error').textContent=e.message;$('summary').textContent='请检查输入'}
}
function page(){
 mode=location.hash==='#answers'?'answers':'pick'
 const pick=mode==='pick'
 $('versions').setAttribute('aria-current',pick?'page':'false')
 $('answers').setAttribute('aria-current',pick?'false':'page')
 $('headline').textContent=pick?'测哪几行，能分清所有版本？':'是答对得更多，还是更愿意回答？'
 document.title='接棒 · '+$('headline').textContent
 $('intro').textContent=pick?'同一批输入交给几个版本，找出最少的几行，让原本有差异的版本仍能互相区分。':'把模型最想给的答案与用户实际收到的提示分开，检查每一处新增、丢失和错答。'
 $('format').textContent=pick?'第一列写 input，后面放 2 至 7 个不同版本的名称。每行输入唯一。按原始文字比较。':'每行写输入编号、组名、正确答案、原版首选、原版是否展示、新版首选和新版是否展示。展示填 1，沉默填 0。按示例表头填写。'
 $('csv').value=drafts[mode];$('example').href=pick?'examples/variants.csv':'examples/predictions.csv'
 run()
}
$('csv').oninput=()=>{serial++;drafts[mode]=$('csv').value;invalidate()}
$('file').onchange=async()=>{
 const f=$('file').files[0],now=++serial
 if(!f)return
 $('file').value='';invalidate()
 try{
  if(f.size>4000000)throw Error('文件过大，请选 4 MB 以内的 CSV。')
  const text=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer())
  if(serial===now){$('csv').value=text;run()}
 }catch(e){if(serial===now)$('error').textContent=e.message}
}
$('loadSample').onclick=()=>{$('csv').value=samples[mode];run()}
$('run').onclick=run
$('json').onclick=()=>{if(report)download(mode+'.json','application/json',JSON.stringify(report,null,2))}
window.addEventListener('hashchange',page)
page()
