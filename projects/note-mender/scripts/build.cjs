'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const read=n=>fs.readFileSync(path.join(root,n),'utf8').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const model=process.argv.slice(2).includes('--model');
if(model && hash(fs.readFileSync(path.join(root,'assets/bge-zh.js')))!=='c4d8bddcffd526a999c89d98f803f05128e4ea2f18e86c77626573bf3c0a66df'){
  throw Error('Unexpected model bytes. See THIRD_PARTY.md');
}
function output(name,source,pairs){
  let html=read(source);
  for(const [key,content] of pairs){
    if(!html.includes(key)) throw Error('Unknown marker '+key);
    html=html.replace(key,()=>content);
  }
  for (const match of html.matchAll(/<script>([\s\S]*?)<\/script>/gi)) new (require('node:vm').Script)(match[1],{filename:name});
  fs.writeFileSync(path.join(root,name),html);
  console.log(name,hash(html));
}
const sample=file=>JSON.stringify(JSON.parse(read('src/'+file))).replaceAll('<','\\u003C');
output('index.html','src/compare.html',[
  ['/* APP_CSS */',read('src/compare.css')],['/* ENGINE_JS */',read('src/notes.js')],
  ['/* SAMPLE_JSON */[]',sample('demo.json')],['/* PHOTO_CASE */{}',sample('attachment.json')],
  ['/* UI_JS */',read('src/compare.js')]
]);
const policy="default-src 'none'; script-src 'self' file: 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src 'unsafe-inline'; worker-src blob:; img-src blob: data:; connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'";
const libs=['src/zip','src/encoder','src/locate','src/portable','src/samples'];
// npm installs the UMD file. Keep the dependency outside the generated page.
const tags=['<script src="node_modules/markdown-it/dist/browser/markdown-it.umd.min.js"></script>',
            '<script>globalThis.WITH_BGE='+model+';</script>'];
for(const name of libs){
  const js=read(name+'.js');
  if(/<\/script/i.test(js))throw Error(name);
  tags.push('<script>\n'+js+'\n</script>');
}
output('repair.html','src/repair.html',[
  ['<!--META-->','<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+policy+'">'],
  ['/*STYLE*/',read('src/repair.css')],['<!--LIB-->',tags.join('\n')],
  ['/*APP*/',['ui.inc','render.inc','progress.inc','repair'].map(name=>read('src/'+name+'.js')).join('\n')]
]);
