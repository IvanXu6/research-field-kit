'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const read=name=>fs.readFileSync(path.join(root,name),'utf8').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const model=process.argv.slice(2).includes('--model');
if(model && hash(fs.readFileSync(path.join(root,'assets/bge-zh.js')))!=='c4d8bddcffd526a999c89d98f803f05128e4ea2f18e86c77626573bf3c0a66df'){
  throw Error('Unexpected model bytes. See THIRD_PARTY.md');
}
const libs=['src/zip','src/encoder','src/head','src/route','src/intent','src/policy','src/engine',
            'src/verify','src/signup','src/pack','src/art','src/render','src/app'];
const samples=JSON.stringify(JSON.parse(read('src/prototypes.json'))).replaceAll('<','\\u003c');
const tags=['<script>globalThis.WITH_BGE='+model+';globalThis.OneCheckSamples='+samples+';</script>'];
for(const lib of libs){
  const js=read(lib+'.js');
  if(/<\/script/i.test(js)) throw Error('Unexpected tag in '+lib);
  tags.push('<script>\n'+js+'\n</script>');
}
const out=read('src/index.html').replace('/*SKIN*/',()=>read('src/style.css')).replace('<!--LIBS-->',()=>tags.join('\n'));
fs.writeFileSync(path.join(root,'index.html'),out);
console.log('index.html',hash(out),'local BGE',model);
