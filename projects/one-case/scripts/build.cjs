'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,'src',f),'utf8').replace(/\r\n/g,'\n');
const demos=[
 "const Lab=makeLab(Probe,[x=>x,x=>String(Math.round(Number(x))),",
 "  x=>Number(x).toLocaleString('en-US'),x=>x.slice(-3)],",
 "  {example:['732','732'],pool:['158','419','4821','6832']});"
].join('\n');
const source=[read('engine.js'),read('cases.js'),read('lab.js'),demos,read('ui.js')].join('\n');
if(/<\/script/i.test(source))throw Error('Unsafe script end');
const page=read('shell.html').replace('/* STYLE */',()=>read('style.css')).replace('/* SCRIPT */',()=>source);
fs.writeFileSync(path.join(root,'index.html'),page,'utf8');
console.log('Built index.html');
