'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createHash}=require('node:crypto');
const {spawnSync}=require('node:child_process');
const E=require('..'),M=require('../app/model.js'),C=E.optics;
const {table,lamps}=require('../scripts/generator.cjs');
const root=path.resolve(__dirname,'..'),cli=path.join(root,'bin/spectral-desk.cjs');
const f=n=>path.join(root,'examples',n+'.csv'),read=n=>fs.readFileSync(f(n),'utf8').replaceAll('\r\n','\n');
const tables=Object.fromEntries(['lamps','materials','calibration','rgb','spots','gray','reading','still','all'].map(k=>[k,read(k)]));
const {calibration,spots,gray,reading}=tables;
const base={lamps:tables.lamps,calibration,rgb:tables.rgb,spots};
const measure=(extra={})=>E.run({format:E.format,task:'measure',tables:{...base,...extra}});
const compare=(extra={},goal='worst')=>E.run({format:E.format,task:'compare',goal,tables:{lamps:tables.lamps,materials:tables.materials,...extra}});
const close=(a,b,e=1e-9)=>Math.abs(a-b)<e;
let count=0;
function ok(label,cond){assert.ok(cond,label);count++;console.log('OK',label)}
function fails(label,fn,re){assert.throws(fn,re);ok(label,true)}
const CIE=require('../reference/observer.js');
const localFile=path.join(root,'reference',CIE.filename);
if(!fs.existsSync(localFile)) {
  ok('gray conflict without CIE', E.run({format:E.format,task:'gray',tables:{gray}}).gray.state==='retake');
  ok('consistent grays without CIE', E.readGray(tables.still).state==='compatible');
  ok('clipped gray without CIE', E.readGray(gray.replace(',120,',',255,')).state==='unusable');
  fails('wrong CIE file rejected',()=>CIE.validate(Buffer.from(gray)),/SHA-256/);
  fails('clear setup error for comparison',()=>compare(),/prepare.cjs/);
  fails('clear setup error for measurement',()=>measure(),/prepare.cjs/);
  const p=spawnSync(process.execPath,[cli,'gray',f('gray'),'--synthetic'],{encoding:'utf8',windowsHide:true});
  ok('CLI usable without CIE',p.status===0&&JSON.parse(p.stdout).gray.state==='retake');
  console.log(count+' offline checks. Full spectrum tests skipped. Prepare CIE and run again.');
  process.exit(0);
}
const hash=createHash('sha256').update(fs.readFileSync(localFile)).digest('hex');
ok('CIE table byte identity',hash==='fa663e3535a7e0763a745993a1f0a192eb0275ac46ad2d1befd7626841e713c1');
const col=[42,-11,27],col2=[58,15,-18],white=[95,100,108];
ok('Lab round trip and symmetry',C.distance(col,C.lab(C.inverse(col,white),white))<1e-9&&C.de(col,col)===0&&close(C.de(col,col2),C.de(col2,col)));
const r=compare(),ra=compare({},'average');
ok('same white can yield different materials',r.candidates.every(c=>c.duv<1e-7)&&r.points[0].individual===0&&r.points[1].individual===1);
ok('whole group trades off average vs maximum',r.choice===0&&ra.choice===1&&close(r.cost[0],5.6180943570));
const ls=lamps(90);
const scaled=compare({lamps:table(['旧','灯二','灯一'],[ls[0],ls[2],ls[1]].map((p,i)=>p.map(x=>x*(i+2))))});
ok('candidate order and brightness invariance',scaled.choice===1&&close(scaled.cost[1],r.cost[0],1e-5));
const same=compare({lamps:table(['旧','A','B'],[ls[0],ls[1],ls[1]])});
ok('do not break a tie automatically',same.choice===null);
ok('perfect gray is unchanged',compare({materials:table(['灰'],[ls[0].map(()=>.4)])}).cost.every(x=>x<1e-10));
const short=text=>text.trim().split('\n').filter((row,i)=>!i||(+row.split(',')[0]>=400&&+row.split(',')[0]<=700)).join('\n');
ok('short band reported',compare({materials:short(tables.materials)}).band==='400-700');
const tsv=compare({lamps:'\uFEFF'+tables.lamps.replaceAll(',','\t')});
ok('BOM and TSV accepted',tsv.cost[0]===r.cost[0]);
fails('non-increasing wavelength',()=>compare({lamps:tables.lamps.replace('\n385,','\n380,')}),/递增/);
fails('invalid reflectance scale',()=>compare({materials:read('invalid')}),/0 到 1/);
fails('unilluminated sample',()=>compare({lamps:table(['原','黑'],[ls[0],ls[1].map(()=>0)])}),/光强/);
fails('unsafe ID',()=>compare({materials:tables.materials.replace('朱红石竹','=f()')}),/名称/);
fails('duplicate ID',()=>compare({materials:tables.materials.replace('朱红石竹','紫罗兰')}),/重复/);
fails('missing field',()=>compare({materials:tables.materials.replace(/^nm/,'unit')}),/首列/);
const q=measure(),a=measure({reading});
ok('query and uncertainty differ',q.points[q.suggestion].id==='松绿'&&q.points[q.uncertain].id==='雾蓝'&&q.points[q.suggestion].wouldSwitch===13);
ok('one measurement flips the estimated choice',q.choice===1&&a.choice===0&&a.priorChoice===1&&close(a.updated.cost[0],4.61024209298));
const truth=compare({materials:tables.all});
ok('measurement belongs to the right ID',close(a.updated.reading[0],truth.points[3].delta[0]));
ok('other positions still estimates',Math.abs(a.updated.cost[1]-truth.cost[1])>1);
ok('two columns in a reading rejected by design',(()=>{try{measure({reading:tables.all})}catch{return true}return false})());
const [head,...sorted]=tables.rgb.trim().split('\n');
ok('calibration matching by ID',measure({rgb:[head,...sorted.reverse()].join('\n')}).cost[0]===q.cost[0]);
fails('unmatched card ID',()=>measure({rgb:tables.rgb.replace('C01','Z01')}),/找不到/);
fails('unmatched spot',()=>measure({reading:reading.replace('松绿','空位')}),/待测/);
fails('a reading cannot silently change the original band',()=>measure({reading:short(reading)}),/精测也需/);
fails('zero-variance calibration',()=>measure({rgb:[head,...sorted.map(l=>l.split(',')[0]+',1,2,3')].join('\n')}),/色卡/);
const poor=measure({spots:'id,r,g,b\n甲,255,0,255\n乙,0,0,0\n'});
ok('out-of-range camera input pauses choice',poor.blocked==='outside'&&poor.choice===null);
ok('single gain contradiction vs compatible',E.readGray(gray).state==='retake'&&E.readGray(tables.still).state==='compatible');
ok('clipped gray rejected',E.readGray(gray.replace(',120,',',255,')).state==='unusable');
ok('gray check supersedes choice',measure({gray}).choice===null&&measure({gray}).action==='retake');
const parts=[[[1,9],[3,8]],[[2,1],[6,7],[4,2]],[[1,5],[2,4]]];
for(const i of [0,1]){
  const all=parts[0].flatMap(u=>parts[1].flatMap(v=>parts[2].map(w=>Math.max(u[i],v[i],w[i],2.5))));
  ok('maximum distribution agrees with full enumeration '+i,close(M.expected(M.distribution(parts,i),2.5),all.reduce((a,b)=>a+b,0)/all.length));
}
const scratch=fs.mkdtempSync(path.join(os.tmpdir(),'spectral-cli-'));
function run(args,code=0){
  const p=spawnSync(process.execPath,[cli,...args],{cwd:scratch,encoding:'utf8',windowsHide:true});
  assert.equal(p.status,code,p.stderr);
  return JSON.parse(code?p.stderr:p.stdout);
}
try{
  const name='灯光 记录.spectral.json';
  const call=['measure',...['lamps','calibration','rgb','spots'].map(f),'--work',name,'--out','a.csv','--synthetic'];
  const raw=run(call);
  const csv=fs.readFileSync(path.join(scratch,'a.csv'),'utf8');
  ok('CLI report plus reusable CSV',raw.choice===1&&raw.synthetic&&csv.includes('松绿')&&csv.includes('雾蓝'));
  const after=run(['resume',name,'--reading',f('reading'),'--out','done.json']);
  ok('saved work continues in fresh directory',after.choice===0&&after.synthetic&&after.updated.id==='松绿');
  ok('existing files protected',run(call,2).error.includes('存在'));
  const failed=run(['compare',f('lamps'),f('invalid'),'--out','error.csv'],2);
  ok('failure emits no fake report',failed.error.includes('0 到 1')&&!fs.existsSync(path.join(scratch,'error.csv')));
  ok('gray command',run(['gray',f('gray')]).gray.state==='retake');
  ok('library and CLI agree',run(['compare',f('lamps'),f('materials'),'--goal','average']).cost[1]===ra.cost[1]);
  ok('version consistent',E.version===require('../package.json').version&&E.version===fs.readFileSync(path.join(root,'VERSION'),'utf8').trim());
}finally{
  if(path.dirname(scratch)===path.resolve(os.tmpdir())&&path.basename(scratch).startsWith('spectral-cli-'))fs.rmSync(scratch,{recursive:true,force:true});
}
console.log(count+' checks');
