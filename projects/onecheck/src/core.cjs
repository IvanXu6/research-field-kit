'use strict';
const {isDeepStrictEqual} = require('node:util');
const Scene = require('./engine.js');
const Verify = require('./verify.js');
const {collect} = require('./adapter.js');
const Policy = require('./policy.js');

const topicList = Object.keys(Scene.specs);
const yes = (condition, message) => { if (!condition) throw Error(message); };
const exactKeys = (obj,allowed,context) => {
  yes(obj && typeof obj==='object' && !Array.isArray(obj),context+' 需要对象。');
  const bad=Object.keys(obj).filter(k=>!allowed.includes(k));
  yes(!bad.length,context+' 有不支持的字段。可用字段为 '+allowed.join(', ')+'。');
};

function suggest(sentence) {
  yes(typeof sentence==='string' && sentence.trim() && sentence.length<=300,'需求长度为 1 至 300 字符。');
  const r=Policy.route(sentence,null), s=Scene.specs[r.k];
  return {
    topic:s?r.k:null,
    question:s?s.question:r.reason,
    options:s?{A:s.A,B:s.B}:null,
    proposed:s?r.choice:null,
    decision:'open',
    method:'local-rules',
    supported:topicList
  };
}

function create(input) {
  exactKeys(input,['rows','topic','decision','pageSize','page','previousCount'],'场景');
  const {topic,decision='open',pageSize,page=1,previousCount}=input;
  yes(topicList.includes(topic),'请选一个动作 '+topicList.join(', ')+'。');
  yes(['A','B','open'].includes(decision),'decision 只能是 A、B 或 open。');
  yes(Array.isArray(input.rows) && input.rows.length && input.rows.length<=60,'需要 1 至 60 条记录。');
  const seen=new Set();
  const data=input.rows.map((row,i)=>{
    exactKeys(row,['id','match','locked'],'第 '+(i+1)+' 行');
    const {id,match=true,locked=false}=row;
    yes(typeof id==='string' && id.length>=1 && id.length<=72 && id===id.trim() &&
        !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(id),'请给每行一个非空、无控制符的稳定字符串 ID。');
    yes(!seen.has(id),'行 ID 重复，不能按编号追踪。');
    yes(typeof match==='boolean' && typeof locked==='boolean','match 和 locked 必须为布尔值。');
    seen.add(id);
    return {id,name:id,match,locked};
  });
  yes(Number.isInteger(pageSize) && pageSize>=1 && pageSize<=60,'pageSize 为 1 至 60 的整数。');
  yes(Number.isInteger(page) && page>=1,'page 必须是正整数。');
  if (Object.hasOwn(input,'page')) yes(topic==='scope','只有 scope 能指定 page，其他动作自行安排初始页。');
  if (Object.hasOwn(input,'previousCount')) {
    yes(['turn','stack','uncheck','export'].includes(topic),'本次动作不接受 previousCount。');
    yes(Number.isInteger(previousCount) && previousCount>0,'previousCount 必须是正整数。');
  }
  const m=Scene.model(topic,data,pageSize,page,{previousCount});
  yes(topic!=='scope' || m.page===page,'page 超出了筛选后的页数。');
  yes(m.valid,m.note||'当前名单不足以区分 A 和 B。');
  return Scene.contract(m,decision);
}

// Do not silently weaken constraints by accepting a stale or edited expected.json.
function validate(request, expected) {
  const init=request?.cases?.[0]?.initial, topic=request?.topic;
  yes(request?.schema==='onecheck/1' && expected?.schema==='onecheck/1' &&
      init && Array.isArray(init.rows) && Array.isArray(init.checked),'缺少有效的 onecheck/1 输入。');
  const spec={topic,decision:request.decision,rows:init.rows,pageSize:init.pageSize};
  if (topic==='scope') spec.page=init.page;
  if (['turn','stack','uncheck','export'].includes(topic)) {
    const source=init.rows.filter(x=>x.match);
    const pool=topic==='export'?source:source.slice(0,init.pageSize);
    spec.previousCount=pool.filter(x=>init.checked.includes(x.id)).length;
  }
  const fresh=create(spec);
  yes(isDeepStrictEqual(fresh.req,request) && isDeepStrictEqual(fresh.expected,expected),
      '用例、选择和规则不一致。请用同一次生成的 request.json 与 expected.json。');
  return fresh;
}

function evaluate(contract,actual,{viewOnly=false}={}) {
  const {req,expected}=contract;
  validate(req,expected);
  const result=Verify.check(expected,actual,!viewOnly);
  return {
    topic:req.topic,decision:req.decision,measure:req.measure,
    scope:viewOnly?'view':'view-and-submit',
    message:{
      PASS:viewOnly?'界面结果满足已选规则。':'勾选或导出符合规则，提交名单与之相同。',
      PARTIAL:'共同要求通过。'+Scene.specs[req.topic].other+'仍未决定。',
      FAIL:'至少有一条例子或回传字段不符合约定。',
      INCOMPLETE:'缺少提交名单。不能凭界面结果认定提交正确。'
    }[result.status],
    ...result,
    coverage:{requested:req.cases.length,returned:result.cases.length,submitted:result.submitted}
  };
}
module.exports={create,suggest,validate,collect,evaluate,topics:Scene.specs};
