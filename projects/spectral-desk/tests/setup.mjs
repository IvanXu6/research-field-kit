// Exercise the plain HTML entry with no network and no automatic downloads.
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {runBrowser} from './chrome.mjs';
import standard from '../reference/observer.js';
const root=fileURLToPath(new URL('../',import.meta.url));
const csv=path.join(root,'reference',standard.filename);
const checks=[];
function check(label,v){assert.ok(v,label);checks.push(label);console.log('OK',label)}
await runBrowser(path.join(root,'index.html'),async b=>{
  const {run,size,open,input,click,errors,eventually}=b;
  await size(1366,880);
  await open();
  check('clean entry is a working gray example',await run(()=>task==='gray'&&report().gray.state==='retake'&&!CIEObserver.ready()));
  await click('[data-tab="compare"]');
  check('setup shown without creating a result',await run(()=>!state()&&document.querySelector('#save').disabled));
  await input('#observerFile',path.join(root,'examples','gray.csv'));
  await eventually(()=>run(()=>document.querySelector('#setupError').innerText.includes('SHA-256')),'digest');
  check('unrelated CSV fails closed',await run(()=>!CIEObserver.ready()&&!state()));
  await click('#help');await click('#closeBox');await click('#grayNow');
  check('original gray work remains available',await run(()=>task==='gray'&&report().gray.state==='retake'));
  await size(320,720,true);
  await click('[data-tab="measure"]',.5,.5,true);
  check('setup fits 320px',await run(()=>document.documentElement.scrollWidth<=innerWidth));
  if(fs.existsSync(csv)){
    await input('#observerFile',csv);
    await eventually(()=>run(()=>CIEObserver.ready()&&!!state()),'CIE import');
    check('local file enables the fitted model',await run(()=>task==='measure'&&report().suggestion===3));
    await click('[data-tab="compare"]',.5,.5,true);
    check('one import serves both tools',await run(()=>report().choice===0&&!document.querySelector('#save').disabled));
  }else console.log('Manual success path skipped until CIE is prepared.');
  assert.deepEqual(errors,[]);
  check('no uncaught errors',true);
  console.log(b.version,checks.length+' checks');
});
