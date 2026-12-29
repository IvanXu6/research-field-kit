'use strict';
// Create new, fictional fixtures from scripts/examples.cjs. No template presentations or network.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),here=path.join(root,'samples');
const runtime=require('../src/office-runtime.js');
const {escapeCSV}=require('../src/table.js');
const fixBook=require('../src/generated.js');
const {verify}=require('./build.cjs');
const cases=require('./examples.cjs');
async function stable(zip){
  for(const entry of Object.values(zip.files)){
    if(entry.name==='docProps/core.xml'){
      const v=(await entry.async('string')).replace(/(<dcterms:(?:modified|created)\b[^>]*>)[^<]*/g,'$12000-01-01T00:00:00Z')
        .replace(/(<(?:dc:creator|cp:lastModifiedBy)\b[^>]*>)[^<]*/g,'$1');
      zip.file(entry.name,v);
    }
  }
  for(const it of Object.values(zip.files))it.date=new Date('2000-01-01T00:00:00Z');
  return zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'});
}
async function create(){
  verify();
  const {JSZip}=await runtime.input();
  const PptxGenJS=await runtime.writer();
  const p=new PptxGenJS(),d=cases[0];
  p.layout='LAYOUT_WIDE';p.author='';p.company='';p.title='逆光识别测试（虚构）';p.subject='练习样稿';
  const s=p.addSlide(),fmt='0.00%';s.background={color:'FAFBF8'};
  const text=(str,y,size,col,bold=false)=>s.addText(str,{fontFace:'Microsoft YaHei',fontSize:size,x:.69,y,w:12,h:.51,color:col,bold,margin:0});
  text('不同光线下的识别准确率',.45,26,'19433C',true);
  text(d.claim,1.13,18,'283D36');
  const series=['a','b'].map(k=>({name:d[k],labels:d.rows.map(v=>v.key),values:d.rows.map(v=>Number(v[k].replace('%',''))/100)}));
  s.addChart(p.ChartType.line,series,{x:.65,y:1.88,w:11.98,h:4.6,showLegend:true,legendPos:'t',showValue:false,
    lineSize:2.5,lineSmooth:false,lineDataSymbol:'circle',lineDataSymbolSize:6,chartColors:['05796B','7164B5'],
    valAxisLabelFormatCode:fmt,dataLabelFormatCode:fmt,valAxisMinVal:.85,valAxisMaxVal:1,
    valAxisMajorUnit:.05,valGridLine:{color:'DFE8E2',size:.8}});
  text('练习用的虚构数据。用两条线分别核对“每一项”和“平均”。',6.74,12,'536B66');
  const generated=await fixBook(await p.write({outputType:'arraybuffer',compression:true}),fmt);
  const deck=await JSZip.loadAsync(generated);
  const key=Object.keys(deck.files).find(n=>/embeddings\/.+\.xlsx$/.test(n));
  const source=await JSZip.loadAsync(await deck.file(key).async('nodebuffer'));
  const good=await stable(source);deck.file(key,good);
  const files={'light.xlsx':good,'review.pptx':await stable(deck)};
  const sheet='xl/worksheets/sheet1.xml';
  const orig=await source.file(sheet).async('string');
  const altered=orig.replace(/(<c r="B7"[^>]*><v>)[^<]*(<\/v>)/,(_,a,b)=>a+'0.99'+b);
  if(orig===altered)throw Error('Sample cell B7 not found');
  source.file(sheet,altered);
  deck.file(key,await stable(source));
  files['conflict.pptx']=await stable(deck);
  for(const demo of cases){
    files[demo.id+'.csv']=Buffer.from('\uFEFF'+[['条件',demo.a,demo.b],...demo.rows.map(v=>[v.key,v.a,v.b])]
     .map(c=>c.map(escapeCSV).join(',')).join('\n')+'\n','utf8');
  }
  return files;
}
if(require.main===module)create().then(files=>{
  fs.mkdirSync(here,{recursive:true});
  for(const [key,bytes] of Object.entries(files)){
    const out=path.join(here,key);
    if(fs.existsSync(out)) {
      if(!fs.readFileSync(out).equals(bytes))throw Error('Sample exists with different contents, move it aside before setup: '+key);
    }else fs.writeFileSync(out,bytes,{flag:'wx'});
    console.log(key,bytes.length);
  }
}).catch(e=>{console.error(e.message,e.stack?.split('\n').slice(-4).join('\n').slice(-560));process.exitCode=1});
module.exports={create};
