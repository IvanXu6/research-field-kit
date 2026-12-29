'use strict'
// A quantity revision can be attributed to an order only when the original line, room and item agree.
;(function(init){
 const api=init()
 if(typeof module==='object' && module.exports)module.exports=api
 else globalThis.RoomDelta=api
})(function(){
 function parse(source,approved){
  const raw=source.replace(/^\ufeff/,'').replace(/\r\n?/g,'\n')
  if(raw.length>1000000)throw Error('Use a CSV with at most one million characters.')
  const lines=[]
  let token='',row=[],quote=false,closed=false
  function push(){row.push(token.trim());closed=false;token=''}
  for(const c of raw+'\n'){
   if(quote){if(c==='"'){quote=false;closed=true}else token+=c}
   else if(c==='"'&&closed){token+='"';quote=true;closed=false}
   else if(c==='"'&&token===''){quote=true}
   else if(c===',')push()
   else if(c==='\n'){
    if(row.length||closed||token.trim()){push();lines.push(row);row=[]}
    else token=''
   }else if(closed)throw Error('A field contains an unexpected quotation mark.')
   else if(c==='"')throw Error('Quote the entire field, doubling any quotation mark inside it.')
   else token+=c
  }
  if(quote)throw Error('Close the quotation marks in your CSV.')
  const fields=['line_id','room_id','item','quantity']
  if(approved)fields.push('order_id')
  const header=lines.shift()
  if(!header||header.length!==fields.length||header.some((t,i)=>t!==fields[i]))throw Error('Expected column names: '+fields.join(','))
  if(!lines.length||lines.length>5000)throw Error('Supply 1 to 5,000 records in each schedule.')
  const out=new Map()
  for(const [i,cells] of lines.entries()){
   const [id,room,item,q,order]=cells
   if(cells.length!==fields.length||cells.some(s=>!s||s.length>140||/[\x00-\x1f\x7f]/.test(s)))throw Error('Check the fields in record '+(i+1)+'. Use single-line values of 1–140 characters.')
   if(out.has(id))throw Error('Duplicate line ID '+id+' in record '+(i+1)+'. Keep one ID per line.')
   if(!/^\d{1,8}$/.test(q))throw Error('Line '+id+' needs a whole quantity from 0 to 99999999.')
   out.set(id,{id,room,item,quantity:Number(q),...(approved?{order}:{})})
  }
  return out
 }
 function read(text,approved){
  try{return parse(text,approved)}catch(e){throw Error((approved?'Approved':'Revised')+' schedule. '+e.message)}
 }
 function diff(a,b){
  const old=read(a,true),now=read(b,false)
  const orders=new Map(),unassigned=[]
  let changed=0,unresolved=0,same=0
  for(const [id,left] of old){
   const right=now.get(id)||null
   const state=!right?'missing':left.room!==right.room||left.item!==right.item?'identity':
     left.quantity===right.quantity?'same':'quantity'
   const delta=['same','quantity'].includes(state)?right.quantity-left.quantity:null
   if(state==='quantity')changed++
   else if(state==='same')same++
   else unresolved++
   if(!orders.has(left.order))orders.set(left.order,{id:left.order,rows:[]})
   orders.get(left.order).rows.push({left,right,state,delta})
  }
  for(const [id,right] of now)if(!old.has(id))unassigned.push(right)
  const byID=(a,b)=>a.id<b.id?-1:a.id===b.id?0:1
  const grouped=[...orders.values()].sort(byID)
  for(const o of grouped){
   o.rows.sort((a,b)=>byID(a.left,b.left))
   const gap=o.rows.some(r=>r.delta===null),change=o.rows.some(r=>r.delta!==null&&r.delta!==0)
   o.status=gap?'check':change?'review':'same'
   const unit=new Set(o.rows.map(r=>r.left.item)).size===1
   o.net=gap||!unit?null:o.rows.reduce((s,r)=>s+r.delta,0)
   o.offset=o.status==='review'&&o.net===0
  }
  const count=state=>grouped.filter(o=>o.status===state).length
  return {schema:'room-delta/1',lines:{approved:old.size,revised:now.size,changed,same,unresolved,added:unassigned.length},
   totals:{orders:orders.size,review:count('review'),unchanged:count('same'),check:count('check')},
   orders:grouped,unassigned:unassigned.sort(byID)}
 }
 return {diff}
})
