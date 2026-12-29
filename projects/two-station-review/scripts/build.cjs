'use strict';
const path=require('node:path'),fs=require('node:fs');
const base=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(base,'src',f),'utf8').replace(/\r\n/g,'\n');
const js=['dsp','input','sample','review','plot','ui'].map(f=>read(f+'.js')).join('\n');
if(/<\/script/i.test(js))throw Error('Unsafe end tag in source');
const page=read('page.html').replace('/*CSS*/',()=>read('style.css')).replace('/*JS*/',()=>js);
fs.writeFileSync(path.join(base,'index.html'),page);
console.log('Built offline index.html');
