/* The animation and captions share a clock. The director only receives these
   labelled lines. Position, title, character design and layout do not enter it. */
export const stories = [
  {
    id:'train', title:'末班车', location:'雨夜 · 车厢', cast:['小猫','企鹅'], faces:['cat','penguin'],
    rows:[
      ['L',2650,'我把明天的票退了。'],
      ['R',950,'嗯。'],
      ['L',2450,'还把房子租了三年。'],
      ['R',950,'真的？'],
      ['L',2700,'以后可以每天来接你了。',1],
      ['R',2250,'那我有个坏消息。'],
      ['R',2750,'我也辞了这趟夜班。',1],
      ['L',2900,'那……明天睡到几点？'],
      ['R',2300,'等雨停吧。'],
    ]
  },
  {
    id:'radio', title:'八月的雪', location:'深夜 · 山顶电台', cast:['狐狸','白熊'], faces:['fox','bear'],
    rows:[
      ['R',2700,'昨晚，电台收到了一封信。'],
      ['L',950,'对。'],
      ['R',2750,'落款是二十年后的今天。'],
      ['L',950,'嗯？'],
      ['R',2850,'信里说，再过几秒就会下雪。',1],
      ['L',2150,'可现在才八月啊！'],
      ['R',2100,'别眨眼。'],
      ['L',2450,'……'],
      ['L',2900,'信上说了明天的事吗？'],
      ['R',3150,'说了。明天我们还在这儿。',1],
    ]
  },
  {
    id:'kiosk', title:'搬走那天', location:'黄昏 · 旧书店', cast:['企鹅','狐狸'], faces:['penguin','fox'],
    rows:[
      ['L',2550,'架子已经搬空了。'],
      ['R',950,'嗯。'],
      ['L',2600,'门口那盆薄荷，归你。'],
      ['L',2800,'以后，我就不回来了。'],
      ['R',950,'嗯。'],
      ['L',2650,'你没什么想说的吗？'],
      ['R',2250,'我想说……',1],
      ['R',2250,'箱子往里挪挪。'],
      ['R',2750,'副驾驶要坐人。',1],
      ['L',2200,'好！'],
    ]
  },
];
export function unpack(story) {
  let t = 0;
  const lines = story.rows.map(([side, duration, text, moment]) => {
    const start = t;
    t += duration;
    return {side,start,end:t,text,moment:!!moment};
  });
  return {...story, lines, duration:t};
}
export const builtins = stories.map(unpack);
export function atLine(lines, ms){
  let i=0,j=lines.length;
  while(i+1<j){
    const k=(i+j)>>1;
    if(lines[k].start<=ms) i=k; else j=k;
  }
  return i;
}
export function nameOf(story, side) {
  return side==='W'?'双人':story.cast[side==='R'?1:0];
}

