'use strict'
const $=id=>document.getElementById(id)
const nav=[...document.querySelectorAll('[data-k]')],demoTitle=$('title').textContent,demoIntro=$('intro').textContent
let current,rows=[],answer=1,noticeTimer,lastID,loading=0
function message(v){$('notice').textContent=v;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('notice').textContent='',3500)}
function select(key,input){
  current=key
  const demo=key!=='custom'
  rows=demo?routingDemo.results.reviewed.map((r,i)=>[String(i),r,routingDemo.results[key][i]]):input
  answer=1
  nav.forEach(b=>b.setAttribute('aria-pressed',b.dataset.k===key))
  $('custom').setAttribute('aria-pressed',!demo)
  $('title').textContent=demo?demoTitle:'哪一行值得留下？'
  $('intro').textContent=demo?demoIntro:'按 CSV 原顺序拖动查看。选择你需要的结果，保存一段能重跑的 Python 测试。'
  $('qlabel').textContent=demo?'工单已等待':'当前输入'
  $('hint').textContent=demo?'保存到 examples 目录，运行 python check.py。':'示例调用 solution.py 中的 transform 函数，输入输出按字符串处理。'
  $('legend').innerHTML=demo?'<span><i></i>机器人处理</span><span><i></i>转给人工</span>':'<span><i></i>结果相同</span><span><i></i>结果不同</span>'
  $('range').max=rows.length-1
  $('range').value=demo?35:0
  $('minMark').textContent=demo?'0':'第 1 行'
  $('maxMark').textContent=demo?'120':'第 '+rows.length+' 行'
  $('range').disabled=rows.length===1
  $('first').disabled=!rows.some(r=>r[1]!==r[2])
  $('first').textContent=$('first').disabled?'这些输入的结果一致':'找第一处分歧 →'
  lastID=null
  paint()
}
function paint(){
  const i=Number($('range').value),r=rows[i],match=r[1]===r[2],demo=current!=='custom'
  const value=v=>demo?(v==='human'?'转给人工':'机器人处理'):v===''?'（空字符串）':v
  for(const k of [1,2]){
    const c=$('t'+k),ctx=c.getContext('2d'),step=c.width/rows.length
    ctx.clearRect(0,0,c.width,c.height)
    rows.forEach((row,j)=>{
      const changed=demo?row[k]==='human':row[1]!==row[2]
      ctx.fillStyle=changed?'#ed8156':'#139080';ctx.fillRect(j*step,4,step+1,56)
    })
    const x=Math.min(c.width-3,Math.max(3,(i+.5)*step))
    ctx.fillStyle='white';ctx.fillRect(x-6,0,12,64)
    ctx.fillStyle='#162e2c';ctx.fillRect(x-3,0,6,64)
  }
  $('selected').textContent=r[0]+(demo?' 分钟':'')
  $('range').setAttribute('aria-valuetext',$('selected').textContent)
  $('bValue').textContent=value(r[1]);$('aValue').textContent=value(r[2])
  $('summary').textContent=match?(demo?'这个时间看不出两版的区别。':'这一行的两版输出一致。'):(demo?'同一张工单，去向不同。':'同一个输入，两次输出不同。')
  if(lastID!==i)answer=1
  lastID=i
  $('b').setAttribute('aria-pressed',answer===1);$('a').setAttribute('aria-pressed',answer===2)
  $('code').textContent=scriptFor(r,answer,demo)
  $('notice').textContent=''
}
nav.forEach(b=>b.onclick=()=>select(b.dataset.k))
$('first').onclick=()=>{const i=rows.findIndex(r=>r[1]!==r[2]);if(i>=0){$('range').value=i;paint();$('range').focus()}}
$('range').oninput=paint
$('b').onclick=()=>{answer=1;paint()}
$('a').onclick=()=>{answer=2;paint()}
$('custom').onclick=()=>{$('error').textContent='';$('load').showModal()}
$('file').onchange=async function(){
  const token=++loading
  try{
    const f=this.files[0]
    if(!f)return
    if(f.size>4e6)throw Error('文件超过 4 MB，请分成小份再试。')
    $('apply').disabled=true
    const s=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer())
    if(token!==loading)return
    readPairs(s);$('csv').value=s;$('error').textContent=''
  }catch(e){$('error').textContent=e.message}
  finally{if(token===loading){$('apply').disabled=false;this.value=''}}
}
$('load').onclose=()=>{loading++;$('apply').disabled=false;$('file').value=''}
$('apply').onclick=()=>{try{select('custom',readPairs($('csv').value));$('load').close();$('range').focus()}catch(e){$('error').textContent=e.message}}
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText($('code').textContent);message('已复制')}catch{const r=document.createRange();r.selectNodeContents($('code'));getSelection().removeAllRanges();getSelection().addRange(r);message('已选中，请复制')}}
$('save').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([$('code').textContent],{type:'text/plain;charset=utf-8'}));a.download='check.py';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1800)}
select('swapped')
