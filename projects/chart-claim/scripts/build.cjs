'use strict';
// Only first-party code, generated phrases and synthetic data are embedded here.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const read=n=>fs.readFileSync(path.join(root,n),'utf8').replace(/\r\n/g,'\n');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
function verify(){
  const weights=JSON.parse(read('src/weights.json'));
  if(hash(read('scripts/scope-data.txt'))!==weights.training_sha256)throw Error('Run node scripts/train.cjs to rebuild the scope model.');
}
const encode=s=>JSON.stringify(s).replaceAll('<','\\u003c');
function build(){
  verify();
  const modules=['logic','table','office-runtime','book','office','scope','words','draw','reason','view','bring','generated','take'];
  const data='globalThis.TEXT_SCOPE='+encode(JSON.parse(read('src/weights.json')))+';\nglobalThis.CASES='+encode(require('./examples.cjs'))+';';
  const scripts=[data,...modules.map(k=>read('src/'+k+'.js'))].map(x=>{
    if(/<\/script/i.test(x))throw Error('Unexpected end tag in inline source');
    return '<script>\n'+x+'\n</script>';
  }).join('\n');
  return read('src/page.html').replace('/*STYLE*/',()=>read('src/base.css')).replace('<!--ENGINE-->',()=>scripts);
}
if(require.main===module){
 const out=build();fs.writeFileSync(path.join(root,'index.html'),out);console.log('index.html',Buffer.byteLength(out),hash(out));
}
module.exports={build,verify};

