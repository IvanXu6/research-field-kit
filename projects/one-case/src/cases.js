'use strict';
// Finite alternatives only. A question is never promoted to a test without an answer.
const CaseKit = (function (engine) {
  function check(ok,message) { if (!ok) throw new Error(message); }
  function text(x,where,empty=false) {
    check(typeof x==='string' && (empty || x.length) && x.length<=2048,
      where+' 应为'+(empty?'':'非空')+'字符串，最多 2048 个字符。请用引号保留前导零。');
    return x;
  }
  function pairs(items,where,limit=500) {
    check(Array.isArray(items)&&items.length>0&&items.length<=limit,where+' 要有 1 到 '+limit+' 对输入和结果。');
    const map=new Map();
    items.forEach((pair,i)=>{
      const part=where+'['+i+']';
      check(Array.isArray(pair)&&pair.length===2,part+' 须为 [输入, 结果]。');
      const x=text(pair[0],part),y=text(pair[1],part,true);
      check(!map.has(x),part+' 的输入重复。每个输入只保留一个结果。');
      map.set(x,y);
    });
    return map;
  }
  function read(data) {
    check(data&&typeof data==='object','请提供包含 examples 的 JSON 对象。');
    const known=pairs(data.examples,'examples');
    const pool=data.pool===undefined?[]:data.pool;
    check(Array.isArray(pool)&&pool.length<=100,'pool 须为最多 100 条输入的数组。');
    const unknown=new Set();
    for(const x of pool) {
      text(x,'pool');
      check(!known.has(x)&&!unknown.has(x),'pool 中有重复或已经确认的输入。');
      unknown.add(x);
    }
    const clean={examples:Array.from(known),pool:Array.from(unknown)};
    if (data.drafts!==undefined) {
      check(Array.isArray(data.drafts)&&data.drafts.length>=1&&data.drafts.length<=24,
        'drafts 应包含 1 到 24 份结果。');
      const names=new Set();
      clean.drafts=data.drafts.map((r,i)=>{
        check(r && typeof r==='object','每份结果都需要 name 和 cases。');
        const name=text(r.name,'drafts.name');
        check(!names.has(name),'drafts.name 重复。');
        names.add(name);
        const map=pairs(r.cases,'drafts['+i+'].cases',600);
        const keys=[...known.keys(),...pool];
        check(map.size===keys.length&&keys.every(v=>map.has(v)),
          '每份结果须正好覆盖所有示范和待选输入。');
        return {name,cases:Array.from(map)};
      });
    }
    return clean;
  }
  function candidates(data) {
    let choices;
    if (data.drafts) {
      choices=data.drafts.map(d=>{
        const map=new Map(d.cases);
        return {name:d.name,fn:x=>map.get(x)};
      });
    } else {
      choices=engine.fit(...data.examples[0]);
    }
    const keep=choices.filter(r=>data.examples.every(([x,y])=>engine.run(r,x)===y)
      &&data.pool.every(x=>engine.run(r,x)!==null));
    return data.drafts?keep:engine.unique(keep,data.pool,4);
  }
  function ask(raw) {
    const data=read(raw);
    const rules=candidates(data);
    const index=engine.choose(rules,data.pool,'first');
    const base={mode:data.drafts?'drafts':'synthesis',known:data.examples.length,
      remaining:data.pool.length,considered:rules.map(r=>r.name)};
    if(index<0)return {...base,status:!data.pool.length?'done':rules.length?'no_disagreement':'no_match',
      input:null,options:[]};
    const input=data.pool[index];
    const values=new Map();
    for(const r of rules){
      const value=engine.run(r,input);
      if(!values.has(value))values.set(value,[]);
      values.get(value).push(r.name);
    }
    return {...base,status:'ask',input,options:Array.from(values,([value,by])=>({value,by}))};
  }
  function keep(raw,x,y) {
    const data=read(raw);
    check(data.pool.includes(x),'只可确认 pool 中的输入。要改动旧答案，请先检查原文件。');
    text(y,'预期结果',true);
    data.examples.push([x,y]);
    data.pool=data.pool.filter(v=>v!==x);
    return read(data);
  }
  function verify(raw,results) {
    const data=read(raw);
    const map=pairs(results,'results',600);
    const errors=[];
    for(const [x,y] of data.examples) {
      if(!map.has(x)||map.get(x)!==y)
        errors.push({input:x,expected:y,actual:map.has(x)?map.get(x):null});
    }
    return {status:errors.length?'fail':'pass',checked:data.examples.length,errors};
  }
  function testCode(examples) {
    const safe=JSON.stringify(read({examples}).examples,null,2)
      .replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
    return [
      "'use strict';",
      "// Run only with your own trusted, synchronous CommonJS transform.",
      "const path=require('node:path');",
      "const transform=require(process.argv[2]?path.resolve(process.argv[2]):'./transform.cjs');",
      "if(typeof transform!=='function')throw Error('Expected module.exports = input => output');",
      "const examples="+safe+";",
      "let failed=0;",
      "for (const [input,expected] of examples) {",
      "  const actual=transform(input);",
      "  if(actual!==expected) {",
      "    failed++;",
      "    console.error(JSON.stringify({input,expected,actual:typeof actual==='string'?actual:null,type:typeof actual}));",
      "  }",
      "}",
      "console.log((failed?'FAIL':'PASS')+' '+(examples.length-failed)+'/'+examples.length);",
      "if(failed)process.exitCode=1;",
      ""
    ].join('\n');
  }
  return {read,ask,keep,verify,candidates,testCode};
})(typeof module!=='undefined'?require('./engine.js'):Probe);
if(typeof module!=='undefined')module.exports=CaseKit;
