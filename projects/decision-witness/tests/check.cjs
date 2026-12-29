'use strict'
const {test}=require('node:test'),a=require('node:assert/strict')
const path=require('node:path'),fs=require('node:fs'),os=require('node:os')
const {spawnSync}=require('node:child_process')
const {separate,asTest,comparePredictions}=require('../witness.js')
const {readPairs,scriptFor}=require('../compare.js')
const sample=s=>fs.readFileSync(path.join(__dirname,'..','examples',s+'.csv'),'utf8')
const h='input,group,truth,before,show_before,after,show_after\n'
test('four releases with one indistinguishable pair',()=>{
 const s=separate(sample('variants'))
 a.deepEqual(s.selected.map(r=>r.input),['20','21'])
 a.deepEqual(s.indistinguishable,[['reviewed','repacked']])
 a.throws(()=>asTest(s,''))
})
test('quoted fields, embedded newlines and Unicode',()=>{
 a.deepEqual(readPairs('\ufeffinput,before,after\r\n"a,\r\nb","x""z",☁️\r\n'),[['a,\nb','x"z','☁️']])
 for(const value of ['input,before,after\na,x,t\na,x,t','input,before,after\na,x,"t','input,before,after\n,x,t','input|before|after\na,x,t'])a.throws(()=>readPairs(value))
})
test('identical versions yield no false test',()=>{
 const s=separate('input,a,b\nx,2,2')
 a.equal(s.minimum,0);a.throws(()=>asTest(s,'a'))
})
test('literal special column names and limits',()=>{
 a.equal(separate('input,constructor,__proto__\nx,a,b').minimum,1)
 for(const t of ['input,a,a\nx,p,p','input,a,b,c,d,e,f,g,h\nx,1,2,3,4,5,6,7,8','input,a,b\nx,1,2\nx,3,4'])a.throws(()=>separate(t))
})
test('open-ended counterexample where choosing first disagreement fails',()=>{
 const r=separate('input,a,b,c\nx,1,2,2\ny,1,2,3')
 a.equal(r.minimum,1);a.equal(r.selected[0].input,'y')
})
test('solver agrees with exhaustive enumeration on 300 seeded matrices',()=>{
 let seed=44029
 function draw(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed*n/4294967296)}
 for(let k=0;k<300;k++){
  const nv=draw(6)+2, nr=draw(7)+1
  const data=Array.from({length:nr},()=>Array.from({length:nv},()=>draw(4)))
  const versions=Array.from({length:nv},(_,i)=>'v'+i)
  const csv=['input,'+versions,...data.map((r,j)=>j+','+r)].join('\n')
  const by=idx=>new Set(versions.map((_,i)=>idx.map(j=>data[j][i]).join('|'))).size
  const all=data.map((r,i)=>i),target=by(all),res=separate(csv)
  let shortest=nr
  for(let mask=0;mask<(1<<nr);mask++){
   const rows=all.filter(i=>mask&(1<<i))
   if(rows.length<shortest&&by(rows)===target)shortest=rows.length
  }
  a.equal(res.minimum,shortest)
  a.equal(by(res.selected.map(r=>Number(r.input))),target)
 }
})
test('paired decomposition includes harmful switches',()=>{
 const r=comparePredictions(sample('predictions')),s=r.overall
 a.deepEqual([s.before.first,s.after.first,s.before.correct,s.after.correct,s.gain,s.loss,s.net_same_pair],[6,6,3,6,4,1,3])
 for(const x of [s,...r.groups]){
  a.equal(x.after.correct-x.before.correct,x.gain-x.loss)
  a.equal(x.gain-x.loss,x.net_same_pair+x.net_other)
 }
})
test('incomplete predictions fail explicitly',()=>{
 for(const v of ['i,k,A,,0,B,1','i,k,A,A,2,B,0','i,k,A,A,0,B,true','i,,A,B,1,B,1'])a.throws(()=>comparePredictions(h+v))
})
test('CLI and library agree',()=>{
 const bin=path.join(__dirname,'../bin/witness.cjs'),f=path.join(__dirname,'../examples/variants.csv')
 const res=spawnSync(process.execPath,[bin,'pick',f],{encoding:'utf8'})
 a.equal(res.status,0);a.deepEqual(JSON.parse(res.stdout),separate(sample('variants')))
 a.equal(spawnSync(process.execPath,[bin,'test',f]).status,2)
})
test('optional Python execution of generated examples',t=>{
 const cmd=process.env.PYTHON||'python'
 if(spawnSync(cmd,['--version']).status!==0)return t.skip('Install Python 3 to run this check')
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'witness-'))
 try{
  const run=code=>spawnSync(cmd,['-B','-X','utf8','-c',code],{cwd:dir,encoding:'utf8'})
  const s=separate(sample('variants'))
  fs.writeFileSync(path.join(dir,'solution.py'),'def transform(v): return "human" if int(v) >= 20 else "bot"\n')
  a.equal(run(asTest(s,'reviewed')).status,0)
  a.notEqual(run(asTest(s,'late_one')).status,0)
  fs.writeFileSync(path.join(dir,'solution.py'),'def transform(v): return v\n')
  const text='猫😺\n"; raise AssertionError(1) #'
  a.equal(run(scriptFor([text,text,'x'],1,false)).status,0)
  a.equal(run(asTest({versions:['v'],selected:[{input:text,outputs:[text]}]},'v')).status,0)
 }finally{for(const f of fs.readdirSync(dir))if(f==='solution.py')fs.unlinkSync(path.join(dir,f));fs.rmdirSync(dir)}
})
