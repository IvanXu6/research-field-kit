'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const V=require('../src/vault.cjs'),M=require('../src/mend.cjs');
const {parse}=require('../mend.cjs');
const folder=path.resolve(__dirname,'../examples/vault');
const pair=()=>V.compare(path.join(folder,'bay - copy.md'),path.join(folder,'bay.md'),folder);
const pic={bytes:fs.readFileSync(path.join(folder,'../tide.png')),name:'tide.png'};
const place=[{id:'F1',option:1}];
test('scan finds copies and leaves bare names unresolved',()=>{
  const report=V.scan(folder);
  assert.equal(report.files,9);
  assert.ok(report.groups.some(g=>g.paths.includes('bay.md')&&g.paths.includes('bay - copy.md')));
  assert.equal(report.ambiguousCount,1);
});
test('identical guide text can lead to two different schedules',()=>{
  const f=key=>path.join(folder,key,'guide.md');
  const {preview:p}=V.compare(f('east'),f('west'),folder);
  assert.equal(p.oldOnlyLines,0);
  assert.equal(p.changedLinks[0].comparison,'differentSection');
  assert.equal(V.compare(f('east'),f('west')).preview.changedLinks[0].comparison,'unverified');
});
test('restore tide after section move, leave retired gate out',()=>{
  const {old,now}=pair(),plan=M.plan(old,now);
  assert.deepEqual(plan.figures.map(f=>f.candidates[0].between),[[13,15],[5,7]]);
  assert.match(plan.figures[1].nearby.join(''),/东门/);
  const {raw,files,receipt}=M.render(old,now,plan,{place,skip:['F2'],assets:{F1:pic},originals:{F1:pic}});
  assert.deepEqual(receipt.records.map(r=>r.action),['insert','skip']);
  assert.equal(receipt.records[0].proof,'bytes-equal');
  assert.deepEqual([...files.keys()],['figures-restored/01-tide.png']);
  assert.equal(raw.replace('![[figures-restored/01-tide.png|480]]\n\n',''),now);
  assert.doesNotMatch(raw,/西门/);
});
test('no silent acceptance, no hidden asset reads, no duplicate choice',()=>{
  const {old,now}=pair(),plan=M.plan(old,now);
  assert.throws(()=>M.render(old,now,plan),/place/);
  assert.throws(()=>M.render(old,now,plan,{place}),/asset/);
  assert.throws(()=>M.render(old,now,plan,{place,skip:['F1'],linksOnly:true}),/重复/);
  const held=M.render(old,now,plan,{skip:['F2']});
  assert.equal(held.raw,now);
  assert.equal(held.receipt.records[0].action,'hold');
  const linked=M.render(old,now,plan,{place,linksOnly:true});
  assert.equal(linked.receipt.records[0].proof,'link-only-unverified');
});
test('both snapshots and the plan are checked before export',()=>{
  const {old,now}=pair(),p=M.plan(old,now);
  const attempt=(a,b,c)=>M.render(a,b,c,{place,linksOnly:true});
  assert.throws(()=>attempt(old+'x',now,p),/变动/);
  assert.throws(()=>attempt(old,now+'x',p),/变动/);
  p.figures[0].candidates[0].between=[1,2];
  assert.throws(()=>attempt(old,now,p),/变动/);
});
test('wrong old picture fails even with same name',()=>{
  const {old,now}=pair(),p=M.plan(old,now);
  const diff={...pic,bytes:pic.bytes.subarray(0,pic.bytes.length-1)};
  assert.throws(()=>M.render(old,now,p,{place,assets:{F1:pic},originals:{F1:diff}}),/字节/);
});
const before='Records show the depth was 83 metres.';
const after='Later, the crew returned to the harbour.';
const text=before+'\n\n'+after;
const photo=before+'\n\n![probe](probe.jpg)\n\n'+after;
test('same image already present or renamed in place, do not duplicate',()=>{
  for(const [next,reason] of [[photo,'present'],[photo.replace('probe.jpg','new.jpeg'),'possiblyPresent']]) {
    const p=M.plan(photo,next);
    assert.equal(p.figures[0].status,reason);
    assert.throws(()=>M.render(photo,next,p,{place,linksOnly:true}),/不适合/);
  }
});
test('changed depth and an unrelated chapter both require manual inspection',()=>{
  for(const next of [text.replace('83','89'),'The forest was still.\n\nA moth landed by the sign.']){
    const plan=M.plan(photo,next);
    assert.notEqual(plan.figures[0].status,'ready');
    assert.throws(()=>M.render(photo,next,plan,{place,linksOnly:true}),/不适合/);
  }
});
test('repeated context needs a human decision about which instance',()=>{
  const now='## A\n\n'+text+'\n\n## B\n\n'+text;
  const plan=M.plan(photo,now);
  assert.equal(plan.figures[0].status,'tie');
  assert.throws(()=>M.render(photo,now,plan),/place/);
  const second=M.render(photo,now,plan,{place:[{id:'F1',option:2}],linksOnly:true});
  assert.equal(second.raw,now.replace('## B\n\n'+text,'## B\n\n'+photo));
});
test('preserve CRLF and BOM, ignore code examples, decline parent path',()=>{
  const windows=s=>'\ufeff'+s.replaceAll('\n','\r\n');
  const a=windows(photo),b=windows(text);
  assert.equal(M.render(a,b,M.plan(a,b),{place,linksOnly:true}).raw,a);
  assert.equal(M.plan('~~~md\n'+photo+'\n~~~',text).figures.length,0);
  const parent=photo.replace('probe.jpg','../probe.jpg');
  assert.throws(()=>M.render(parent,text,M.plan(parent,text),{place,linksOnly:true}),/上级/);
});
test('bad flags or repeated destinations fail early',()=>{
  assert.throws(()=>parse(['review','a','b','--delete','a']),/未知/);
  assert.throws(()=>parse(['apply','a','b','p','--asset','F1=x','--asset','F1=y']),/文件/);
  assert.throws(()=>parse(['scan','a','--out',folder]),/已存在/);
});

test('optional stable field pairs supplement the general list without exposing field values',t=>{
  const vault=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'note-key-'));
  t.after(()=>fs.rmSync(vault,{recursive:true,force:true}));
  function add(filename,value,body) {
    const to=path.join(vault,filename);
    fs.mkdirSync(path.dirname(to),{recursive:true});
    fs.writeFileSync(to,'---\nrecord_id: '+value+'\n---\n'+body+'\n',{flag:'wx'});
  }
  add('winter.md','"case-a7"','![[old/missing.png]]');
  add('spring.md','case-a7','New text.');
  add('a/test.md','cross','One.');
  add('b/page.md','cross','Two.');
  for(const k of [1,2,3])add('n'+k+'.md','three',String(k));
  add('bad.md','value\nrecord_id: other','Duplicate key.');
  add('unmatched.md','single','One only.');
  const base=V.scan(vault);
  assert.equal(base.groups.length,0);
  assert.ok(!base.fieldPairs);
  const report=V.scan(vault,'record_id');
  const r=report.fieldPairs;
  assert.equal(r.pairs.length,1);
  assert.deepEqual(r.pairs[0],{paths:['spring.md','winter.md'],wikiOnlyBySide:[[],['old/missing.png']]});
  assert.equal(r.singletons,1);
  assert.equal(r.withheld.length,2);
  assert.deepEqual(r.unreadable,['bad.md']);
  assert.equal(JSON.stringify(r).includes('case-a7'),false);
  assert.throws(()=>V.scan(vault,'key.*'),/pair-key/);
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
