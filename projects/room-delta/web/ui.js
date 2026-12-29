'use strict'
;(()=>{
const $=id=>document.getElementById(id)
const create=(tag,txt,cls)=>{
 const node=document.createElement(tag)
 if(txt!==undefined)node.textContent=txt
 if(cls)node.className=cls
 return node
}
let report,hide=false,caseName='more',draft=false
let attempts={old:0,now:0},pending=new Set(),readErrors={}
const signed=n=>n>0?'+'+n:n<0?'−'+Math.abs(n):'0'
const examples={
 more:['Recheck PO-42.','Room B now needs three wall lights instead of two. The rows moved, but the other three rooms still match.','Line 02 · Check one extra wall light for B.'],
 offset:['Same total, different rooms.','PO-43 still covers four desk lamps. Room C needs one fewer and D needs one more.','Lines 03 and 04 · Check where the four lamps go.'],
 missing:['Did B drop out?','The revised schedule has no entry for line 02. Room B could be out of scope, or the row could be missing from this file.','PO-42 · Confirm the omission before treating it as zero.'],
 moved:['Is B2 the same room?','Line 02 still lists two wall lights. The room changed from B to B2, so we need to confirm where the lights belong.','PO-42 · Check the room reference with the author.']
}
const states={quantity:'Quantity changed',identity:'Confirm identity',missing:'Missing line',same:'Matches'}
function draw(){
 const plan=$('plan')
 if(!caseName){$('drawing').hidden=true;return}
 $('drawing').hidden=false
 const rows=report.orders.flatMap(o=>o.rows)
 const el=(name,atts,t)=>{
  const e=document.createElementNS('http://www.w3.org/2000/svg',name)
  for(const [k,v] of Object.entries(atts))e.setAttribute(k,String(v))
  if(t!==undefined)e.textContent=t
  plan.append(e);return e
 }
 plan.replaceChildren()
 const style='middle'
 for(const [i,r] of rows.entries()){
  const x=i%2?224:20,y=i>=2?154:18,active=r.state!=='same'
  el('rect',{x,y,width:204,height:136,class:active?'hot':'room'})
  let start=x+102,heading=y+(i<2?30:61)
  const label=r.state==='identity'?r.left.room+' → '+r.right.room:r.left.room
  el('text',{x:start,y:heading,'text-anchor':style,class:active?'attn':''},'Room '+label)
  el('text',{x:start,y:heading+24,'text-anchor':style,class:'code'},r.left.item)
  const count=r.left.quantity+' → '+(r.right?.quantity??'?')
  el('text',{x:start,y:heading+55,'text-anchor':style,class:'number'+(active?' attn':'')},count)
 }
 el('path',{d:'M20 18H428V290H20ZM224 18V290M20 154H152M193 154H256M297 154H428',class:'wall'})
 el('path',{d:'M152 154V113A41 41 0 0 1 193 154M297 154V195A41 41 0 0 1 256 154',class:'swing'})
 el('path',{d:'M8 18H14M8 290H14M11 18V290M20 6V12M428 6V12M20 9H428',class:'swing'})
}
function note(t,el,content){const s=create('span');s.append(create('span',t,'label'),document.createTextNode(content));el.append(s)}
function summary(){
 const {lines:l,totals:n}=report
 $('scope').textContent=caseName?'Four-room example':'Your schedules'
 $('counter').textContent=(n.review+n.check)+' of '+n.orders+' orders flagged'+(l.added?' · '+l.added+' unassigned':'')
 let h,b,d
 if(caseName)[h,b,d]=examples[caseName]
 else{
  const total=n.check+n.review
  h=total===1?'Check '+report.orders.find(o=>o.status!=='same').id+'.':
     total>1?'Check '+total+' orders.':l.added?'Review new lines.':'All approved lines match.'
  b=[l.changed+' quantity changes',l.unresolved+' missing or relabelled lines',l.added+' new lines without orders'].join(' · ')+'.'
  d=l.unresolved?'Confirm the line and room references before using the revised counts.':
    l.added?'Assign new lines to orders separately.':
    n.review?'Check the room allocation even if the total is unchanged.':'The comparison covers the fields in these files. Check that the schedules cover the same scope.'
 }
 $('main').textContent=h;$('brief').textContent=b;$('decision').textContent=d
 $('board').classList.toggle('user',!caseName)
 for(const button of $('samples').children)button.setAttribute('aria-pressed',String(button.dataset.case===caseName))
 draw()
}
function display(){
 const out=$('orders');out.replaceChildren()
 $('filter').textContent=hide?'Show unchanged':'Hide unchanged'
 $('filter').setAttribute('aria-pressed',String(hide))
 const order={check:0,review:1,same:2}
 const sorted=report.orders.slice().sort((a,b)=>order[a.status]-order[b.status])
 function details(o,body){
  if(body.dataset.ready)return
  body.dataset.ready='1'
  for(const r of o.rows){
   const row=create('div',undefined,'row')
   const left=create('b','Line '+r.left.id)
   left.append(create('span',states[r.state],'label'));row.append(left)
   const msg=q=>q?q.room+' · '+q.item+' × '+q.quantity:'Absent from this file'
   note('Approved',row,msg(r.left));note('Revised',row,msg(r.right));body.append(row)
  }
 }
 for(const o of sorted){
  if(hide&&o.status==='same')continue
  const part=create('details',undefined,o.status)
  const s=create('summary')
  const status=o.offset?'Reallocate':o.status==='same'?'No change':o.status==='review'?'Check quantity':'Check mapping'
  const rooms=[...new Set(o.rows.map(r=>r.left.room))]
  const roomlist=(rooms.length===1?'Room ':'Rooms ')+rooms.slice(0,4).join(', ')+(rooms.length>4?' +'+(rooms.length-4):'')
  s.append(create('strong',o.id),create('span',roomlist),create('span',status),create('span',o.net===null?'See lines':o.offset?'Net 0':signed(o.net)))
  const body=create('div')
  part.append(s,body)
  if(o.status!=='same'&&out.childElementCount<2){details(o,body);part.open=true}
  part.addEventListener('toggle',()=>{if(part.open)details(o,body)})
  out.append(part)
 }
 const extra=$('extra');extra.replaceChildren()
 if(report.unassigned.length){
  extra.append(create('strong','New lines with no approved order'))
  for(const r of report.unassigned)extra.append(create('div','Line '+r.id+' · Room '+r.room+' · '+r.item+' × '+r.quantity))
 }
 $('blank').hidden=!!(out.children.length||report.unassigned.length)
}
function example(c){
 caseName=c;report=RoomDelta.diff(fixtures.approved,fixtures[c]);hide=false
 if(!draft){$('old').value=fixtures.approved;$('now').value=fixtures[c]}
 summary();display()
}
for(const b of $('samples').children)b.onclick=()=>example(b.dataset.case)
$('custom').onclick=()=>{$('editor').showModal();$('old').focus()}
$('filter').onclick=()=>{hide=!hide;display()}
function updateForm(){
 $('err').textContent=Object.values(readErrors).filter(Boolean).join(' ')
 $('run').disabled=pending.size>0||!!$('err').textContent
}
for(const id of ['old','now']){
 const area=$(id),file=$(id+'File')
 area.oninput=()=>{attempts[id]++;file.value='';draft=true;pending.delete(id);delete readErrors[id];updateForm()}
 file.onchange=async()=>{
  const f=file.files[0];if(!f)return
  draft=true;const seq=++attempts[id]
  pending.add(id);delete readErrors[id];updateForm()
  try{
   if(f.size>4000000)throw Error('Use a CSV under 4 MB.')
   const text=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer())
   if(seq===attempts[id])area.value=text
  }catch(e){if(seq===attempts[id])readErrors[id]=(id==='old'?'Approved':'Revision')+' file. '+e.message}
  finally{if(seq===attempts[id]){pending.delete(id);updateForm()}}
 }
}
$('run').onclick=()=>{
 try{
  report=RoomDelta.diff($('old').value,$('now').value)
  hide=false;draft=true;caseName=null;$('err').textContent='';$('editor').close();summary();display()
 }catch(e){$('err').textContent=e.message}
}
$('save').onclick=()=>{
 const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)+'\n'],{type:'application/json'}))
 const a=create('a');a.href=url;a.download='room-delta-report.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000)
}
example('more')
})()
