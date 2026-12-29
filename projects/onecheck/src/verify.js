/* Pure verifier shared by the page, exported cases, Node.js and browser adapters. */
(function (root) {
'use strict';

function check(expected, actual, requireSubmission = false) {
  const byId = new Map(expected.rules.map(rule => [rule.id, rule]));
  const issues = [], cases = [], seen = new Set(), missingSubmissions = [];
  const partial = expected.decision === 'open';
  let submitted = 0;
  const error = message => ({
    passed: false, status: 'FAIL', partial, issues: [message], cases: [],
    submitted: 0, missingSubmissions: [], required: requireSubmission
  });
  if (!actual || !Array.isArray(actual.cases) || actual.cases.length > 24)
    return error('回传需要 cases 数组，最多 24 例。');

  for (const row of actual.cases) {
    if (!row || typeof row.id !== 'string' || !byId.has(row.id)) {
      issues.push('回传包含未知的用例编号。'); continue;
    }
    if (seen.has(row.id)) { issues.push('重复用例 '+row.id+'。'); continue; }
    seen.add(row.id);
    const rule = byId.get(row.id);
    const universe = new Set([...rule.must, ...rule.never, ...rule.undecided]);

    function inspect(ids, field) {
      if (!Array.isArray(ids) || ids.length > 500 ||
          !ids.every(x => typeof x === 'string' && x.length && x.length <= 72)) {
        issues.push(row.id+' 的 '+field+' 需要字符串编号数组。');
        return null;
      }
      const set = new Set(ids);
      const missing = rule.must.filter(x => !set.has(x));
      const extra = [...set].filter(x => !universe.has(x) || rule.never.includes(x));
      const repeat = [...new Set(ids.filter((x,i) => ids.indexOf(x) !== i))];
      const pending = rule.undecided.filter(x => set.has(x));
      return {missing, extra, repeat, pending, count:ids.length,
              ok:missing.length+extra.length+repeat.length === 0};
    }

    const front = inspect(row.ids,'ids');
    const hasBack = Object.hasOwn(row,'submitted');
    const back = hasBack ? inspect(row.submitted,'submitted') : null;
    if (back) submitted++;
    if (!hasBack) missingSubmissions.push(row.id);
    // Even when either product choice is allowed, the chosen people may not change in transit.
    let drift = null;
    if (front && back) {
      const a = new Set(row.ids), b = new Set(row.submitted);
      const lost = [...a].filter(id => !b.has(id)), gained = [...b].filter(id => !a.has(id));
      if (lost.length || gained.length) drift = {lost, gained};
    }
    cases.push({id:row.id,front,back,drift,
      ok:!!front?.ok && (!hasBack || !!back?.ok) && !drift && (!requireSubmission || hasBack)});
  }
  for (const id of byId.keys()) if (!seen.has(id)) issues.push('缺少用例 '+id+'。');
  const invalid = issues.length || cases.length !== byId.size ||
     cases.some(t => !t.front?.ok || (t.back && !t.back.ok) || t.drift);
  const incomplete = requireSubmission && missingSubmissions.length > 0;
  const status = invalid ? 'FAIL' : incomplete ? 'INCOMPLETE' : partial ? 'PARTIAL' : 'PASS';
  if (incomplete) issues.push('没有提交名单，无法核对接收方。涉及 '+missingSubmissions.join('、')+'。');
  return {passed:!invalid && !incomplete,status,partial,issues,cases,submitted,
          missingSubmissions,required:requireSubmission};
}

function localCheck(check) {
  const fs = require('node:fs'), path = require('node:path');
  function read(file) {
    const limit = 512 * 1024;
    let data;
    if (file === '-') {
      const buf=Buffer.alloc(16384), chunks=[];
      for (let n, total=0; (n=fs.readSync(0,buf,0,buf.length,null))>0;) {
        total+=n; if (total>limit) throw Error('输入超过 512 KB。');
        chunks.push(Buffer.from(buf.subarray(0,n)));
      }
      data=Buffer.concat(chunks);
    } else {
      const st=fs.statSync(file);
      if (!st.isFile() || st.size>limit) throw Error('请用 512 KB 内的 JSON 文件。');
      data=fs.readFileSync(file);
    }
    return JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(data));
  }
  try {
    const [file,option,...rest]=process.argv.slice(2);
    if (!file || rest.length || (option && option!=='--view-only'))
      throw Error('用法  node check.cjs actual.json [--view-only]');
    const expected=read(path.join(__dirname,'expected.json'));
    const report=check(expected,read(file),option!=='--view-only');
    console.log(JSON.stringify(report,null,2));
    process.exitCode=report.passed?0:report.status==='INCOMPLETE'?3:1;
  } catch (e) {
    console.error('ERROR',String(e.message).slice(0,160));
    process.exitCode=2;
  }
}
const script=()=>"'use strict';\n"+check.toString()+"\n"+localCheck.toString()+"\nlocalCheck(check);\n";
const api={check,script};
if (typeof module!=='undefined' && module.exports) module.exports=api;
else root.Check=api;
})(globalThis);
