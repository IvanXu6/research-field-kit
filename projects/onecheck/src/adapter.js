/* Give a trusted local adapter just one input at a time. No decision or expected list. */
(function (root) {
'use strict';
async function collect(request, exercise) {
  if (request?.schema !== 'onecheck/1' || !Array.isArray(request.cases) ||
      !request.cases.length || request.cases.length > 24)
    throw Error('需要这次验收包的 request.json。');
  if (typeof exercise !== 'function') throw Error('适配器须导出一个函数。');
  const cases=[];
  for (const {id, initial, action} of request.cases) {
    const data=await exercise({initial:structuredClone(initial),action});
    if (!data || typeof data !== 'object' || !Array.isArray(data.ids))
      throw Error(id+' 缺少实际勾选或导出的 ids。');
    // Copy before resetting the component. Keep duplicates, never dedupe or sort for the runner.
    const row={id,ids:structuredClone(data.ids)};
    if (Object.hasOwn(data,'submitted')) {
      if (!Array.isArray(data.submitted)) throw Error(id+' 的 submitted 需要数组。');
      row.submitted=structuredClone(data.submitted);
    }
    for (const list of [row.ids,row.submitted]) {
      if (list && (list.length>500 || !list.every(x=>typeof x==='string' && x.length>0 && x.length<=72)))
        throw Error(id+' 的编号须为 1 至 72 字符的字符串，每例最多 500 条。');
    }
    cases.push(row);
  }
  return {cases};
}
const api={collect};
if (typeof module!=='undefined' && module.exports) module.exports=api;
else root.OneCheck=api;
})(globalThis);
