/* Suggest a topic and leave the policy decision to the user. */
(function(g,I){
'use strict';
function route(raw,v=null){
 const s=String(raw).trim(),zh=I.hasHan(s);
 const reject=note=>({k:'out',choice:null,reason:note,source:'manual',label:'out',zh});
 const calc=I.run(raw,v);
 if(!s||s.length>300)return calc;
 const control=/置灰|按钮.{0,5}(?:颜色|位置|图标|样式|可见)|筛选项|列筛选|合并行|分组展示|父节点|子项|下拉框|选择器|无法展示|列会出现|性能|导致卡|卡死|浏览器崩|序号|行高|高度不一|焦点|字号|组件样式|全选框.{0,4}(?:状态|显示)|排序|滚动条|快捷键绑定|\btree组件|cell selection|\b(?:issue|error) with cell|styling|truncated|responsive|aria label|css|渲染|未置灰|无法点击/i;
 if(/(?:包含|包括|连|加上|带上|不限|带出).{0,18}(?:筛选外|过滤外|不符合|没匹配|被过滤|未匹配|未命中|已隐藏)|(?:筛选外|不匹配|被过滤|未匹配|未命中).{0,9}(?:也选|也勾|全选|也导)|including (?:the )?(?:unmatched|hidden|filtered[- ]out)/i.test(s)&&!/(?:收窄|缩小|原来|之前|已经勾选|曾经勾选)/.test(s))return reject('这句话涉及筛选外的数据。这里的全选和导出最多覆盖仍然匹配的可选项。');
 if(/(?:全选|取消全选|翻页|切页).{0,25}(?:然后|接着|再|同时|并|后|就|和|，).{0,9}(?:导出|删除|移走|批量删除|下载)|(?:导出|下载).{0,12}同时.{0,12}全选|select all.*(?:and then|and|then) (?:export|delete)/i.test(s))return reject('这句话包含几个动作。先选一个要验的动作，例如全选的范围，或导出时包含哪些人。');
 if(/(?:图标|按钮|控件|复选框|勾选框|选项|表头).{0,10}(?:改名|重命名|文字|文案|位置|颜色|变色|透明|圆的|样式|隐藏按钮)|高亮显示|加载动画|选中的行高亮|背景色|字体颜色|flicker|highlighted|icon color/i.test(s))return reject('这里检查的是成员编号。名字、颜色、位置和高亮需要看界面。');
 if(control.test(s))return reject('这句话涉及控件、布局或特殊行。这里只比较普通名单里哪些记录会被选中或导出。');
 // Do not overrule a later uncheck with an earlier positive select-all.
 if(!I.guard(s.toLowerCase())&&/(?:取消全选|全选.{0,32}(?:再|然后).{0,8}(?:取消|去掉勾)|(?:uncheck|deselect)\s+all|all\s+uncheck)/i.test(s)&&!/(?:导出|export)/i.test(s)){
  let choice=calc.k==='uncheck'?calc.choice:null;
  if(!/[?？]|目前|现状|实际|是否|还是|不能正常|不生效|bug\b|错误|希望改为|为什么|失效|导致|现在会|不允许|希望不要|无法|没法|会把|保不保/i.test(s)){
    const local=/(?:不|不要|别|不能|勿)(?:把)?(?:清空|清除|影响|取消)(?:其他|上一|前一|别|其它)页|保留(?:其他|上|前|别)一?页/.test(s);
    const all=/(?:清空|清除)(?:全部|所有)(?:页|已选|已勾选)|全清空/.test(s);
    if(local&&!all)choice='A';if(all&&!local&&!/(?:不|别|勿|不要)(?:清空|清除|全清)/.test(s))choice='B';
  }else choice=null;
  return {...calc,k:'uncheck',choice,label:'uncheck:'+(choice||'?'),source:'action',reason:''};
 }
 if(calc.k!=='out'&&calc.choice&&/(?:现状|目前|但是|实际|没法|为何|怎么回事|失败|没有|不能正常|[？?]|不应该|不希望|是否|[别勿不]要?全选|not working|does not|incorrectly|cannot|bug\b)/i.test(s)){
  return {...calc,choice:null,label:calc.k+':?'};
 }
 return calc;
}
const api={route};if(typeof module!=='undefined'&&module.exports)module.exports=api;else g.Policy=api;
})(globalThis,typeof module!=='undefined'&&module.exports?require('./intent.js'):globalThis.Intent);