/* Cut-paper puppets. Each character has separate silhouette, collar, features
   and acting controls. Coordinates are relative to the bridge of the nose. */
export function drawCast(ctx,tools,kind,left,t,pose) {
  const {path:p,s,l,o,r,local,g,ink}=tools,c=ctx;
  const {sin,cos,max,min,abs,PI}=Math;
  const {talk,wow,lid,smile,look,dip,hush,tear,drop}=pose;
  const cat=kind==='cat',fox=kind==='fox',bear=kind==='bear',bird=kind==='penguin';
  const fur=cat?'#ffdda1':fox?'#e36a32':bear?'#f3e6c8':'#233955';
  const light=cat?'#fff0c7':fox?'#fff0c5':bear?'#fff5da':'#fff0c7';
  const deep=cat?'#f0a457':fox?'#ab3c32':bear?'#d9936c':'#13253f';
  const coat=cat?'#216361':fox?'#99394c':bear?'#367e85':'#a84730';
  const seam=cat?'#133e46':fox?'#602f48':bear?'#284755':'#712f30';
  const trim=cat?'#efb86b':fox?'#ea965e':bear?'#d2c782':'#fdac50';
  const scarf=cat?'#dc4832':fox?'#e9a93a':bear?'#255065':'#238e8b';
  const border=cat?'#672e2b':fox?'#6c2e2f':bear?'#52313a':'#201e2d';
  const silk=cat?'#ff8344':fox?'#ffda6a':bear?'#4d9393':'#5bc0ad';
  const scallop=cat?'#b02e2b':fox?'#b35128':bear?'#152d42':'#135061';
  const breath=sin(t*2.7+(left?0:1.1));
  const x=left?428:1172;
  const eyeScale=.14+.86*lid;
  const keep = min(1,max(0,smile));
  const bounce=sin(t*4+(left?1:3))*2+dip*6;
  const phase=sin(t*2.2+.5);
  local(x,449+breath*2.2+bounce,0,left?1:-1,1);
  // Overcoat, piping, lapels and two visible paws.
  p('M-222 326 Q-236 191 -161 117 Q-122 75 -36 70 L104 88 Q165 117 184 177 Q215 256 193 345Z',coat,ink,9);
  p('M-207 309 Q-220 219 -174 183 Q-180 269 -99 284 L-56 222 L-45 333Z',seam);
  p('M-149 121 L-85 201 L-114 221 L-13 333 L-43 148Z',seam,ink,6);
  p('M140 127 L156 204 L113 219 L105 231 L32 306 L63 147Z',seam,ink,6);
  s('M-182 159 Q-228 215 -214 296 M170 156 Q189 194 195 235',trim,5);
  s('M-133 177 L-79 222 L-82 230 L-47 268',trim,3);
  for(const j of [0,1]){
    o(-14+j*7,232+41*j,12,12,trim,ink,4);
    l(-18+j*7,228+41*j,-11+j*7,236+41*j,seam,3);
  }
  local(-104,146,.05+sin(t*2.3)*.035);
  p('M-18 -23 Q4 -27 57 8 L43 133 L9 118 L-21 138 L-29 81Z',scallop,ink,6);
  p('M-10 -12 Q0 -13 50 19 L36 109 L13 99 L-17 113Z',scarf);
  s('M-16 49 L37 76 M-18 64 L35 90',silk,6);
  c.restore();
  // Character-specific turning axis.
  local(0,-3-wow*14+talk*4+hush*14,.026*phase+(cat?.052:-.034)-wow*.081+dip*.045+hush*.086);
  // Neck wrap behind the face.
  p('M-164 56 Q-85 27 117 32 Q177 46 153 139 Q83 218 -134 169 Q-180 153 -164 56Z',scarf,ink,8);
  p('M-142 116 Q-40 159 142 96 L144 137 Q77 193 -109 168Z',scallop);
  s('M-147 126 Q-54 175 74 151 M-86 166 Q-6 191 109 153',silk,6);
  if(cat||fox){
    leftEar();rightEar();
  }
  if(bear){
    for(const side of [-1,1]){
      o(side*139,-134,62,61,'#fff1cf',ink,8);o(side*139,-132,39,38,'#d48269',border,5);
    }
  }
  if(!bird){
    const shape=fox?
      'M-167 -63 Q-144 -156 -16 -162 C109 -168 160 -110 172 -48 L184 -18 L210 -7 L178 20 L198 41 L146 60 C133 108 75 133 22 135 Q-85 141 -157 77 L-202 73 L-188 45 L-213 32 L-188 9 L-216 -18 L-181 -21Z':
      'M-180 -42 C-172 -145 -88 -167 4 -167 C109 -167 161 -119 169 -35 C173 -6 192 6 186 42 C173 120 78 139 1 136 C-97 136 -188 103 -191 26 Q-194 1 -180 -42Z';
    const outline=p(shape,g(-151,137,light,fur,deep),border,8);
    c.save();c.clip(outline);
    if(cat){
      p('M-203 -46 Q-160 -64 -118 -39 C-63 -11 -16 -41 9 -89 Q40 -138 97 -159 L-52 -211 L-162 -173Z','#e1843f');
      p('M-138 -173 Q-126 -96 -95 -96 Q-76 -106 -94 -168 M-72 -186 Q-70 -115 -44 -106 Q-27 -106 -14 -170','#bd5830');
      p('M-190 -20 Q-145 -4 -130 12 Q-140 25 -198 12 M-196 32 Q-138 35 -118 57 Q-155 65 -205 55','#cf7336');
      p('M148 -89 Q126 -66 165 -43 L190 -87','#e99049');
      p('M-216 27 Q-176 123 -69 94 Q-42 142 57 130 Q132 143 201 24 L188 132 L-218 205Z','#b3572b68');
      p('M-103 105 Q-82 35 21 53 Q99 29 151 87 Q109 153 -15 146 Q-59 139 -103 105Z',light);
    }else if(fox){
      p('M-231 1 Q-116 -32 24 59 Q118 -27 213 -20 L202 149 L-209 169Z',light);
      p('M-205 -160 Q-175 -67 -77 -31 Q-144 -87 -24 -196Z','#ff9750');
      p('M31 -183 Q84 -105 79 -82 Q135 -88 166 -144Z','#c64c28');
      p('M-83 -155 Q-51 -86 -48 -67 Q-6 -105 -4 -159Z','#c74629');
    }else{
      o(34,61,103,66,'#fff6da');
      p('M-198 -9 Q-176 91 -69 108 Q33 157 168 66 L149 147 H-178Z','#c16a4f52');
      s('M-113 -122 Q-51 -169 9 -151','#fff4d5',11);
    }
    c.restore();
    s(shape,border,7);
    if(cat||fox){
      s('M-123 -128 Q-90 -154 -44 -156','#ffdfa0',5);
      s('M54 -154 Q98 -140 117 -122','#ffefbf',7);
      p('M-9 -163 Q-6 -177 7 -186 L25 -165 Q44 -177 56 -172 L49 -155',fur,border,6);
    }
  }else{
    const shape='M-188 -17 Q-202 -159 -19 -181 C102 -194 168 -124 173 -34 Q179 -4 178 42 Q171 128 22 143 Q-109 146 -166 85 Q-187 51 -188 -17Z';
    p(shape,g(-164,125,'#394f69',fur,deep),ink,9);
    p('M-123 -32 C-111 -112 -12 -113 31 -65 C81 -122 150 -85 153 -26 L162 27 C164 89 104 124 29 132 Q-94 130 -126 58 Q-146 36 -123 -32Z',light,'#172638',5);
    s('M-158 -12 Q-165 17 -139 37','#5e7891',7);
    cap();
  }
  // Cheeks. The little striped patches follow the tilt, not the camera.
  for(const k of [-1,1]){
    const u=k===-1?-80:131;
    const y=fox?35:45;
    o(u,y,35,17,fox?'#f3946290':'#eb745b97');
    for(let j=-1;j<2;j++)l(u+j*12-4,y-6,u+j*12+1,y+5,'#b953448e',3.6);
  }
  const eyes=cat?[-42,108]:bird?[-35,108]:fox?[-52,112]:[-40,111];
  for(const [n,u] of eyes.entries()){
    const y=-4+(n?-.5:0)-wow*2+9*hush;
    if(lid<.14||keep>.92&&wow<.35){
      s('M'+(u-16)+' '+y+' q16 '+(keep>.92?-19:7)+' 34 0',ink,6);
    }else{
      const forward=look*7;
      const w=cat?18:bird?16:16;
      o(u,y,w+wow*6,eyeScale*(25+wow*8),ink);
      o(u+1+forward*.5,y+6,11,eyeScale*14,'#594036');
      o(u+1+forward*.5,y-1,11,eyeScale*19,'#211d28');
      o(u+7+forward*.5,y-10*eyeScale,5.6,5.8*eyeScale,'#fff5cd');
      o(u-4+forward*.5,y+10*eyeScale,2.8,2.8*eyeScale,'#ffe5ac');
    }
    const brow=y-44-wow*11+(n===0?-4:0);
    local(u,brow,(n?1:-1)*(.13-.15*wow+hush*.32));
    s('M-15 1 Q-2 -8 14 -3',bird?'#513338':border,6);
    c.restore();
  }
  if(tear>.001){
    c.save();c.globalAlpha=tear;
    local(-57,18+drop*58,-.12,1,.84+drop*.5);
    p('M0 -1 C-4 12 -14 17 -13 26 Q-12 40 1 40 Q15 37 14 25 Q14 15 0 -1Z','#92d2e7cc','#47616d',2.6);
    o(-5,24,3.5,7,'#fff7df');o(3,33,4,2,'#fff4dc');c.restore();
    s('M95 22 Q109 29 126 20','#b2dff1',5);o(115,24,3,2,'#fff7e1');
    c.restore();
  }
  if(bird){
    local(46,36,0);
    p('M-29 -1 Q-6 57 38 6 L28 -8 L-29 -9Z','#e36826',ink,5);
    if(talk>.04||wow>.26){
      o(7,10,23,4+talk*17+wow*6,'#6c2e30',ink,4);
      o(10,14,11,2+talk*6,'#f17d4d');
    }
    p('M-36 -2 Q-11 -26 21 -18 Q43 -11 45 -1 Q7 17 -36 -2Z','#ffae32',ink,5);
    s('M-16 -10 Q-2 -16 12 -11','#ffe385',4);c.restore();
  }else{
    const nose=cat?'#ae6043':ink;
    local(43,40,0);
    if(fox||bear){
      p('M-26 -16 Q-26 -32 4 -30 Q32 -30 29 -16 Q20 3 4 4 Q-17 2 -26 -16Z',nose,ink,4);
      o(-8,-22,9,4,'#ffe3ae87');
    }else p('M-12 -12 Q2 -17 18 -11 Q18 -3 4 2 Q-8 0 -12 -12Z',nose,border,4);
    l(4,2,4,12,border,4);
    if(talk>.1||wow>.33){
      const size=talk*18+wow*6;
      o(5,16,11+talk*10+wow,7+size,'#59252a',border,5);
      o(5,18+size*.63,7+talk*7,4+size*.29,'#ef8b65');
    }else{
      if(hush>.4)s('M-18 17 Q1 5 27 19',border,4.5);
      else s('M-22 10 Q-9 23 4 10 Q19 '+(21+10*keep)+' 30 '+(9-5*keep),border,4.5);
    }
    c.restore();
    if(cat||fox) {
      for(let i=0;i<3;i++){
        const u=cat?-131:-158,d=cat?37:29;
        l(u,d+14*i,u-77,d-16+31*i,border,3.4);
        l(159,d+10*i,209,d-12+i*24,border,3);
      }
    }
  }
  if(bear||fox&&left){
    for(const j of [-1,1]){
      const u=j>0?175:-173;
      r(u-19,-65,46,106,'#293044',22,ink,6);
      r(u-13,-54,28,87,'#dc803e',13,ink,4);
      s('M'+(u-6)+' -42 v52','#ffc86c',4);
    }
    s('M-180 -52 Q-180 -206 -5 -192 Q155 -191 183 -65',ink,22);
    s('M-182 -62 Q-169 -211 -4 -193 Q159 -183 182 -61','#526181',10);
  }
  c.restore();
  // Sleeve and mitten in front of the coat.
  local(121,259-7*wow+4*breath,.1);
  o(0,-4,71,38,seam,ink,7,-.1);
  if(bird) p('M-92 8 Q-89 -56 -13 -39 Q20 -21 36 16 Q-16 45 -92 8Z',fur,ink,6);
  else{
    p('M-85 11 Q-83 -28 -44 -36 Q-3 -46 22 9 Q-4 42 -85 11Z',light,border,6);
    s('M-57 -19 Q-44 -11 -47 6 M-37 -21 Q-24 -15 -24 6',deep,4);
  }
  c.restore();c.restore();
  function leftEar(){
    local(-126,-91,-.02+.024*sin(t*3)+wow*.08,fox?1.05:1);
    p('M-54 56 Q-89 -47 -58 -132 Q-44 -156 49 -51 L-9 18Z',fox?'#4e2b32':fur,border,8);
    p('M-48 -2 Q-58 -50 -49 -93 Q-32 -93 6 -39Z',fox?'#e88652':'#df8061',border,4);
    s('M-48 -83 L-31 -42','#ffb776',6);c.restore();
  }
  function rightEar(){
    local(111,-94,.03-.03*cos(t*2)-wow*.13);
    p('M-66 -46 Q-22 -118 39 -133 Q67 -108 54 35 L-33 16Z',fox?'#512d31':fur,border,8);
    p('M-20 -45 Q-1 -76 26 -94 Q44 -63 34 -6Z',fox?'#e38950':'#df8061',border,4);
    c.restore();
  }
  function cap(){
    local(-11,-92,.06);
    o(-44,-135,39,36,'#e6752f',ink,7);
    for(let j=0;j<12;j++){
      const x=-44+cos(j*PI/6)*32,y=-135+sin(j*PI/6)*28;
      l(x,y,x+cos(j*PI/6)*8,y+sin(j*PI/6)*8,'#f6a432',8);
    }
    p('M-179 20 Q-173 -112 -39 -122 Q121 -131 163 -11 L177 25Z',g(-122,14,'#ffcd60','#ef8730'),ink,8);
    for(let j=-5;j<6;j++){
      const x=j*30;
      s('M'+x+' 0 Q'+(.71*x-9)+' -94 '+(.41*x-17)+' -110','#c8613184',5);
    }
    p('M-196 7 Q-196 -13 -174 -23 Q-23 -66 164 -29 Q191 -25 191 -7 L189 28 Q186 45 165 42 Q4 7 -172 49 Q-204 46 -196 7Z','#ffb83e',ink,7);
    for(let j=-8;j<9;j++){
      const x=j*21,y=(x+10)**2/1530-36;
      l(x,y+6,x+1,y+52,'#d06935',5);l(x+7,y+7,x+7,y+42,'#ffe282',3);
    }
    local(-104,6,-.13);r(-26,-21,53,44,'#ffedbd',7,'#713b2c',4);
    p('M0 -13 L5 -4 L16 -4 L7 3 L9 13 L0 8 L-10 13 L-7 3 L-16 -4 L-5 -4Z','#c44d2d');c.restore();c.restore();
  }
}

