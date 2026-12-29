'use strict';
// Fictional measurements created for this exercise. Every series has a unit and a row key.
const make=(id,metric,a,b,keys,va,vb,claim,props={})=>{
  if(keys.length!==va.length||keys.length!==vb.length)throw Error(id);
  return {id,metric,a,b,claim,kind:'line',unit:'项',source:metric+' · 虚构练习',credit:'虚构示例',places:2,which:1,
   rows:keys.map((key,i)=>({key,a:String(va[i]),b:String(vb[i])})),...props};
};
const pct=v=>v.map(x=>x+'%');
const light=['清晨','阴天','室内','傍晚','雨天','逆光','夜间','侧光'];
module.exports=[
 make('light','识别准确率','新模型','基线',light,
  pct([94,96,93,95,96,91,99,97]),pct([89,92,90,92,93,94,92,91]),
  '新模型的准确率每一项都高于基线，平均准确率也更高。',
  {title:'只改前半句',short:'有一次反转',modes:['前 5 项','全部 8 项'],first:5,better:1,
   note:'这是虚构的成像实验。前五种光线下新模型都更高。补齐八种后，逆光是例外。两列都是相同单位的百分数。'}),
 make('latency','应答时间（毫秒）','新版','旧版',['小图','中图','大图','全景'],[17,33,52,107],[21,38,65,107],
  '新版的耗时每一项都低于旧版。',{title:'平手能算快吗',short:'严格比较与允许并列',kind:'bar',better:-1,
   modes:['前三项','四项'],first:3,places:1,note:'这是虚构的设备测试。全景模式两边都是 107 毫秒。“低于”和“不高于”对这项有不同要求。'}),
 make('digits','样本通过率','版本甲','版本乙',['样机一','样机二','样机三','样机四'],pct([92.64,95.62,93.84,98.77]),pct([91.21,94.58,93.76,96.32]),
  '版本甲每一项都高于版本乙。',{title:'屏幕上看似相同',short:'一位小数遮住差异',better:1,
   modes:['前两项','四项'],first:2,places:1,note:'这是虚构的校验结果。样机三的两个数四舍五入都显示 93.8%，调到两位就能看出差距。'}),
 make('average','重复运行得分','轻量版','标准版',['1','2','3','4','5','6'],[94,93,94,95,92,72],[92,91,91,93,91,91],
  '轻量版每次得分都高于标准版，平均得分也更高。',{title:'赢了五次，均值却低',short:'两处都要改',unit:'次',scopeNoun:'',better:1,
   modes:['前 5 次','全部 6 次'],first:5,places:1,note:'这些练习分数专为展示多数与平均的区别而写。最后一次下降足以改变均值的方向。'})
];
