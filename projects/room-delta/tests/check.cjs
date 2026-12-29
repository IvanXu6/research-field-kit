'use strict'
const test=require('node:test'), assert=require('node:assert/strict')
const path=require('node:path'),fs=require('node:fs')
const {diff}=require('../delta.js')
const csv=n=>path.join(__dirname,'../examples/'+n+'.csv')
const source=n=>fs.readFileSync(csv(n),'utf8').trimEnd()
const a=source('approved'),b=source('more'), compare=n=>diff(a,source(n))
test('PO-42 is the only changed order despite the reshuffle',()=>{
 const result=compare('more')
 assert.deepEqual(result.totals,{orders:3,review:1,unchanged:2,check:0})
 assert.deepEqual(result.orders.map(o=>[o.id,o.net]),[['PO-41',0],['PO-42',1],['PO-43',0]])
})
test('zero net change still needs a new room allocation',()=>{
 const c=compare('offset').orders[2]
 assert.equal(c.net,0); assert.equal(c.offset,true)
 assert.deepEqual(c.rows.map(r=>r.delta),[-1,1])
})
test('missing is unknown, zero is explicit',()=>{
 const absent=compare('missing').orders[1],zero=diff(a,b.replace(',3\n',',0\n')).orders[1]
 assert.equal(absent.net,null);assert.equal(absent.status,'check')
 assert.equal(zero.net,-2);assert.equal(zero.status,'review')
})
test('changed room and changed item require identity review',()=>{
 assert.equal(compare('moved').orders[1].rows[0].state,'identity')
 assert.equal(diff(a,b.replace('Wall light','Exit sign')).orders[1].net,null)
})
test('new ID remains unallocated even with identical values',()=>{
 const d=diff(a,b.replace('01,A','11,A'))
 assert.equal(d.unassigned[0].id,'11');assert.equal(d.lines.unresolved,1)
})
test('leading zeros, embedded commas and quotes are preserved',()=>{
 const q=t=>t.replaceAll('Wall light','"Lamp, 8"""')
 const r=diff('\ufeff'+q(a),q(b).replaceAll('\n','\r\n')).orders[0].rows[0]
 assert.equal(r.left.item,'Lamp, 8"');assert.equal(r.right.id,'01')
})
test('one unresolved row takes priority without hiding confirmed changes',()=>{
 const o=diff(a,b.replace('03,C','08,C').replace('04,D,Desk lamp,1','04,D,Desk lamp,4')).orders[2]
 assert.equal(o.status,'check');assert.equal(o.net,null);assert.equal(o.rows[1].delta,3)
})
test('quantities of different items are never pooled',()=>{
 const r=diff(a.replace('PO-42','PO-43'),b).orders[1]
 assert.equal(r.status,'review');assert.equal(r.net,null)
})
test('reject malformed input, duplicate IDs, bad UTF-8 and invalid quantities',()=>{
 for(const wrong of ['\n',b+'\n02,B,lamp,44',b.replace('Wall','"Wall'),b.replace('Wall','Wa"ll'),b.replace('room_id','ID'),b+'\n05,E,"bad"x,9',...['-1','1.2','01e3','', '2147483647'].map(q=>b.replace('light,3','light,'+q))])assert.throws(()=>diff(a,wrong))
 const f=require('node:os').tmpdir(),tmp=fs.mkdtempSync(path.join(f,'room-test-'))
 const file=path.join(tmp,'invalid.csv')
 try{fs.writeFileSync(file,Buffer.from([0xff,0xfe]))
  const z=require('node:child_process').spawnSync(process.execPath,[path.join(__dirname,'../bin/room-delta.cjs'),csv('approved'),file])
  assert.equal(z.status,2)} finally {fs.unlinkSync(file);fs.rmdirSync(tmp)}
})
function* permute(t){
 if(!t.length){yield [];return}
 for(let i=0;i<t.length;i++)for(const tail of permute([...t.slice(0,i),...t.slice(i+1)]))yield [t[i],...tail]
}
test('all 1,872 row permutations across four fixtures produce invariant reports',()=>{
 const [head,...old]=a.split('\n')
 let count=0
 for(const n of ['more','offset','missing','moved']){
  const [target,...rows]=source(n).split('\n'),expected=compare(n)
  for(const x of permute(old))for(const y of permute(rows)){
   assert.deepEqual(diff([head,...x].join('\n'),[target,...y].join('\n')),expected)
   count++
  }
 }
 assert.equal(count,1872)
})
test('CLI and library agree, --check distinguishes invalid from changed and unchanged',()=>{
 const {spawnSync}=require('node:child_process')
 const exe=path.join(__dirname,'../bin/room-delta.cjs')
 const run=(...args)=>spawnSync(process.execPath,[exe,...args],{encoding:'utf8'})
 for(const n of ['more','offset','missing','moved']){
  const z=run(csv('approved'),csv(n),'--check')
  assert.equal(z.status,1);assert.deepEqual(JSON.parse(z.stdout),compare(n))
 }
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'room-compare-')),fixed=path.join(dir,'same.csv')
 try{
  fs.writeFileSync(fixed,b.replace('light,3','light,2'))
  assert.equal(run(csv('approved'),fixed,'--check').status,0)
 }finally{fs.unlinkSync(fixed);fs.rmdirSync(dir)}
 assert.equal(run(csv('more'),csv('approved'),'--check').status,2)
})
