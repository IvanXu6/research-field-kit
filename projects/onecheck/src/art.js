(function(g){
'use strict';
const ns='http://www.w3.org/2000/svg';
const strokes={
 arrow:'M4 12h15 M13 6l6 6-6 6',back:'M20 12H5m6-6-6 6 6 6',down:'M6 9l6 6 6-6',up:'M6 15l6-6 6 6',right:'M9 6l6 6-6 6',
 help:'M9 9a3 3 0 1 1 4.7 2.5c-1 .7-1.7 1-1.7 2.5m0 3h.01 M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0Z',
 check:'M4.5 12.5l4.5 4.5 10-10',box:'M9 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-6 M9 11l4 4 8-10',
 swap:'M4 8h15m-4-4 4 4-4 4M20 16H5m4 4-4-4 4-4',x:'M6 6l12 12M6 18 18 6',edit:'M13 6l5 5M4 20l4-1 13-13-5-5L3 14l-1 7 2-1z',
 lock:'M7 10V7a5 5 0 1 1 10 0v3M5 10h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zM12 14v3',
 roster:'M3 5h2m4 0h12M3 12h2m4 0h12M3 19h2m4 0h12',
 play:'M7 4l12 8-12 8V4Z',reset:'M3 4v6h6M3 10a9 9 0 1 1 2 9',
 download:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',copy:'M5 16H3V3h13v2M8 8h13v13H8Z',folder:'M2 6V4h8l2 3h10v13H2V6ZM2 10h20',
 eye:'M2 12c4-6.5 7-8 10-8s6 1.5 10 8c-4 6.5-7 8-10 8S6 18.5 2 12zM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0z',
 spark:'M12 2c0 6-4 10-10 10 6 0 10 4 10 10 0-6 4-10 10-10C16 12 12 8 12 2ZM19 2v4m-2-2h4',minus:'M5 12h14',plus:'M5 12h14M12 5v14',
 info:'M12 11v6m0-10h.01M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0Z',
 mail:'M3 5h18v14H3zM3 6l9 7 9-7',list:'M6 3h12v18H6zM9 8h6m-6 4h6m-6 4h4'
};
function icon(k){
 const a=document.createElementNS(ns,'svg');
 for(const [n,v] of Object.entries({viewBox:'0 0 24 24','aria-hidden':'true',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round',class:'i'}))a.setAttribute(n,v);
 const p=document.createElementNS(ns,'path');p.setAttribute('d',strokes[k]);a.append(p);return a;
}
function portrait(index){
 const i=index%7;
 const fill=['#b9d9fa','#f9d78c','#87cbbb','#fbc4af','#b9d5ad','#e8c1d9','#d6c49e'][i];
 const hi=['#ff7545','#27707c','#f8b12c','#5345ac','#2169d1','#3a7b65','#d26f4e'][i];
 const skin=['#ffc38c','#f6ae77','#b97354','#ffd0a3','#ffcdb5','#d38f67','#ffbc90'][i];
 const hair=['#282e47','#3c2a28','#352c37','#5b362c','#352631','#252636','#704833'][i];
 const styles=[
 'M14 29Q7 13 21 10C24 3 42 6 42 13Q54 12 50 28L44 28 39 19Q29 26 18 22L17 29Z',
 'M13 28Q9 12 23 9T43 13Q54 15 49 32L45 26 42 18Q31 24 17 24L15 30Z',
 'M12 28Q5 23 11 18C8 10 17 8 21 9Q26 2 33 8Q42 3 46 13Q55 15 50 24L47 31 44 28 42 20Q34 24 26 20Q20 23 17 21L15 30Z',
 'M12 31Q5 15 19 10C23 3 44 6 48 15L51 31 45 30Q41 22 40 16Q35 25 17 22L15 32Z',
 'M12 32L11 21Q10 6 33 7Q53 6 52 31L46 31 43 20 37 19 36 24 33 20 18 20 16 32Z',
 'M13 30L11 18 17 16 14 10 23 11 27 5 32 9 38 6 42 12Q53 11 49 29L45 28 43 19Q28 23 17 22L16 31Z',
 'M10 32C4 10 25 5 30 8Q50 4 52 23L48 32 45 25 40 18Q29 26 17 24L16 32Z'
 ];
 // Constant SVG primitives only. Names never become markup or file paths.
 const a=document.createElementNS(ns,'svg');a.setAttribute('viewBox','0 0 64 64');a.setAttribute('aria-hidden','true');a.setAttribute('class','avatar');
 const path=(d,c)=>{let p=document.createElementNS(ns,'path');p.setAttribute('d',d);p.setAttribute('fill',c);a.append(p);return p;};
 const dot=(x,y,r,c)=>{let p=document.createElementNS(ns,'circle');for(const [k,v] of Object.entries({cx:x,cy:y,r,fill:c}))p.setAttribute(k,v);a.append(p);};
 const line=(d,c,w=1.7)=>{const p=path(d,'none');p.setAttribute('stroke',c);p.setAttribute('stroke-width',w);p.setAttribute('stroke-linecap','round');};
 dot(32,32,32,fill);
 if(i===3||i===4||i===6)path('M11 23Q8 34 6 43Q30 56 55 44Q51 29 51 23Z',hair);
 path('M4 66Q10 47 27 47L39 47Q57 50 62 66Z',hi);
 path('M24 45v6Q31 58 40 51V42Z',skin);
 dot(15,32,4,skin);dot(49,32,4,skin);
 path('M15 25Q14 10 32 10T49 27L47 37Q46 46 33 49Q18 48 16 38Z',skin);
 if(i===1)dot(41,10,8,hair);
 path(styles[i],hair);
 dot(25,30,1.56,hair);dot(39,30,1.56,hair);
 line('M31 31l-1 3 2 1',hair,1.1);
 line(i===4?'M27 39q4 2 8-1':'M28 39q4 4 8 0',hair,1.35);
 if(i===1||i===5){line('M18 27q8-2 12 1v4q-1 5-6 4t-6-9Zm12 2h4m0 0v3q1 5 6 4t6-9q-8-2-12 1Z',hair,1.4);}
 if(i===0){path('M12 19Q16 1 32 6T48 21Z','#3158c4');path('M10 19Q35 15 54 23L48 24 10 22Z','#193c9d');}
 if(i===4){dot(16,37,2,'#fff4c8');dot(48,37,2,'#fff4c8');}
 if(i===2||i===6)line('M21 52Q32 63 43 52','#fff5de',2.5);
 return a;
}
g.Art={icon,portrait};
})(globalThis);