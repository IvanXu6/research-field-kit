'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const {spawnSync}=require('node:child_process');
const api=require('../src/core.cjs');
const Pack=require('../src/pack.js');
const page=require('../examples/dispatch.json'),stack=require('../examples/undecided.json');
const root=path.resolve(__dirname,'..');
const adapter=async file=>(await import('../examples/'+file+'.mjs')).default;
const copy=x=>structuredClone(x);

test('actions, policies, open outcomes and independent grid implementation',async()=>{
  const stable=await adapter('stable');
  for(const topic of Object.keys(api.topics)){
    for(const decision of ['A','B','open']){
      const p=api.create({...page,topic,decision});
      assert.equal(p.req.cases.length,topic==='export'?4:3);
      const a=await api.collect(p.req,stable);
      assert.equal(api.evaluate(p,a).status,{A:'PASS',B:'FAIL',open:'PARTIAL'}[decision],topic+decision);
      const artifacts=Pack.files(p);
      assert.equal(api.evaluate(p,JSON.parse(artifacts['demo/pass.json'])).passed,true,topic+decision);
      assert.equal(api.evaluate(p,JSON.parse(artifacts['demo/fail.json'])).passed,false,topic+decision);
      for(const side of ['left','right']){
        const trial=copy(p[side]);
        for(const z of trial.cases)z.submitted=[...z.ids].reverse();
        assert.equal(api.evaluate(p,trial).passed,decision==='open'||decision===(side==='left'?'A':'B'));
      }
    }
  }
});

test('same count, wrong members on submission; report new and lost IDs',async()=>{
  const p=api.create(page),r=api.evaluate(p,await api.collect(p.req,await adapter('position')));
  assert.equal(r.status,'FAIL');
  assert.equal(r.cases[0].front.ok,true);
  assert.equal(r.cases[0].front.count,r.cases[0].back.count);
  assert.deepEqual(r.cases[0].drift,{lost:['P-41','P-65'],gained:['P-27','P-11']});
});

test('do not fix a preference even if the title appears explicit',()=>{
  assert.equal(api.suggest('全选只勾本页').decision,'open');
  assert.equal(api.suggest('更换表头复选框的颜色').topic,null);
  assert.equal(api.create(stack).req.decision,'open');
});

test('open allows both full answers and rejects a partial second page or drift between two plausible answers',async()=>{
  const p=api.create(stack);
  const a=await api.collect(p.req,await adapter('stable'));
  const b=await api.collect(p.req,await adapter('replace'));
  assert.equal(api.evaluate(p,a).status,'PARTIAL');
  assert.equal(api.evaluate(p,b).status,'PARTIAL');
  const mixed=copy(a);
  mixed.cases[0].submitted=b.cases[0].submitted;
  const bad=api.evaluate(p,mixed);
  assert.equal(bad.status,'FAIL');
  assert.ok(bad.cases[0].back.ok && bad.cases[0].front.ok);
  assert.deepEqual(bad.cases[0].drift.lost,['J-42','J-13']);
  b.cases[0].ids.pop();
  b.cases[0].submitted.pop();
  assert.equal(api.evaluate(p,b).status,'FAIL');
});

test('missing evidence cannot pass by default, missing cases remain failures',async()=>{
  const p=api.create(page);
  const x=await api.collect(p.req,await adapter('screen-only'));
  assert.equal(api.evaluate(p,x).status,'INCOMPLETE');
  assert.equal(api.evaluate(p,x,{viewOnly:true}).status,'PASS');
  x.cases.pop();
  assert.equal(api.evaluate(p,x).status,'FAIL');
});

test('unknown, repeated, invalid and absent entries fail safely',async()=>{
  const p=api.create(page);
  const original=await api.collect(p.req,await adapter('stable'));
  for(const mutate of [
    x=>x.cases[0].ids.push('NO-SUCH-ID'),
    x=>x.cases[0].submitted.push('P-65'),
    x=>x.cases[0].submitted=null,
    x=>x.cases[1].ids=[100],
    x=>x.cases.push(x.cases[0]),
    x=>x.cases[1].id='elsewhere'
  ]){
    const x=copy(original);mutate(x);
    assert.equal(api.evaluate(p,x).status,'FAIL');
  }
  const t=copy(p);t.expected.rules[0].must=[];
  assert.throws(()=>api.evaluate(t,original),/不一致/);
  for(const patch of [{rows:[{id:'Q'},{id:'Q'}]},{page:10},{rows:[{id:'X'}]},
                       {decision:'a'},{previousCount:2},{pageSize:0},{topic:'delete'}])
    assert.throws(()=>api.create({...page,...patch}));
});

test('adapter receives cloned inputs only; new identifiers and Unicode are preserved',async()=>{
  const spec={topic:'scope',pageSize:1,decision:'A',rows:[{id:'X7-水'} ,{id:'K99'}]};
  const p=api.create(spec);
  const actual=await api.collect(p.req,async input=>{
    assert.deepEqual(Object.keys(input).sort(),['action','initial']);
    const row=input.initial.rows.shift();
    return {ids:[row.id],submitted:[row.id],private:'never export'};
  });
  assert.equal(p.req.cases[0].initial.rows.length,2);
  assert.deepEqual(actual.cases[0],{id:'this-list',ids:['X7-水'],submitted:['X7-水']});
});

test('CLI exit codes, immutability, exported standalone checker, mismatched contracts',t=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'onecheck-'));
  t.after(()=>fs.rmSync(tmp,{force:true,recursive:true}));
  const launch=(code,...argv)=>{
    const run=spawnSync(process.execPath,argv,{encoding:'utf8',cwd:root});
    assert.equal(run.status,code,JSON.stringify({args:argv,err:run.stderr,out:run.stdout.slice(0,180)}));
    return JSON.parse(code===2?run.stderr:run.stdout);
  };
  const cli=(code,...args)=>launch(code,'onecheck.cjs',...args);
  const dir=path.join(tmp,'验收 A');
  cli(0,'create','examples/dispatch.json','--out',dir);
  cli(2,'create','examples/undecided.json','--out',dir);
  for(const [name,code] of [['position',1],['stable',0],['screen-only',3]]){
    const dest=path.join(tmp,name);
    const report=cli(code,'run',dir,'examples/'+name+'.mjs','--out',dest);
    const result=path.join(dest,'actual.json');
    assert.equal(cli(code,'check',dir,result).status,report.status);
    assert.equal(launch(code,path.join(dir,'check.cjs'),result).status,report.status);
    assert.equal(JSON.parse(fs.readFileSync(path.join(dest,'report.json'))).status,report.status);
    if(code===3)assert.equal(cli(0,'check',dir,result,'--view-only').status,'PASS');
  }
  fs.writeFileSync(path.join(dir,'expected.json'),'{"schema":"onecheck/1","rules":[]}');
  cli(2,'check',dir,path.join(tmp,'stable','actual.json'));
});

test('export writer keeps UTF-8 names, bytes, CRC and directory offsets',()=>{
  const {store}=require('../src/zip.js');
  const name='图/01.md',body=Buffer.from('123456789'),bytes=Buffer.from(store({[name]:body}));
  const n=Buffer.byteLength(name);
  const dir=30+n+body.length;
  assert.equal(bytes.readUInt32LE(0),0x04034b50);
  assert.equal(bytes.readUInt16LE(6),0x800);
  assert.equal(bytes.readUInt32LE(14),0xcbf43926);
  assert.equal(bytes.subarray(30,30+n).toString(),name);
  assert.deepEqual(bytes.subarray(30+n,dir),body);
  assert.equal(bytes.readUInt32LE(dir),0x02014b50);
  assert.equal(bytes.readUInt32LE(bytes.length-6),dir);
  assert.deepEqual(Buffer.from(store({[name]:body})),bytes);
  assert.throws(()=>store({'../outside':body}),/path/);
  assert.throws(()=>store({'A':body,'a':body}),/path/);
});

test('the optional topic classifier fits only synthetic prompts and reuses its weights',async()=>{
  const head=require('../src/head.js');
  const terms=new Map(head.labels.flatMap((label,k)=>head.examples[label].map(x=>[x,k])));
  let count=0;
  const vector=k=>{const x=new Float32Array(512);x[k]=1;return x;};
  const embed=async texts=>texts.map(t=>{
    count++;
    assert.ok(terms.has(t));
    return vector(terms.get(t));
  });
  await Promise.all([head.prepare(embed),head.prepare(embed)]);
  await head.prepare(embed);
  assert.equal(count,head.labels.reduce((n,k)=>n+head.examples[k].length,0));
  for(const [k,expected] of head.labels.entries()){
    const got=require('../src/route.js').classify('list',vector(k),'neural');
    assert.equal(got.neural,expected);
  }
});
