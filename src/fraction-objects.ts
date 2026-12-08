export const fractionObjects={
 pizza:{label:'披萨',whole:'整张披萨',shape:'circle',fill:'#ffda8d',selected:'#ffc66d',edge:'#bd7135',decor:'pizza',caption:'拖动披萨块 · 认识分数'},
 cake:{label:'蛋糕',whole:'整块蛋糕',shape:'circle',fill:'#ffe4ef',selected:'#f5a8c5',edge:'#c67d9f',decor:'cake',caption:'分享蛋糕 · 探索平均分'},
 chocolate:{label:'巧克力',whole:'整板巧克力',shape:'rectangle',fill:'#9c6757',selected:'#754a40',edge:'#593c35',decor:'chocolate',caption:'拆分巧克力 · 认识部分与整体'},
 paper:{label:'纸片',whole:'整张纸片',shape:'rectangle',fill:'#c9dffa',selected:'#8ab9ef',edge:'#6588bc',decor:'paper',caption:'折分纸片 · 观察等份'},
 circle:{label:'圆片',whole:'整个圆片',shape:'circle',fill:'#ded7ff',selected:'#9a89e9',edge:'#7764bd',decor:'plain',caption:'操作等分圆片 · 认识分数'}
} as const;
export type FractionObject=keyof typeof fractionObjects;
export function fractionObjectKey(text:string):FractionObject|null{if(/蛋糕|cake/i.test(text))return 'cake';if(/披萨|比萨|pizza/i.test(text))return 'pizza';if(/巧克力|chocolate/i.test(text))return 'chocolate';if(/纸片|纸条|折纸/.test(text))return 'paper';if(/圆片|圆形等分|饼图/.test(text))return 'circle';return null}
export function fractionObject(widget:any,context=''){const key=fractionObjectKey(context)||(Object.hasOwn(fractionObjects,widget?.food)?widget.food:fractionObjectKey(String(widget?.title||'')))||'pizza';return {key,...fractionObjects[key as FractionObject]}}
export function fractionCoverArtwork(widget:any,context:string,revision:number){
 const o=fractionObject(widget,context),count=2+revision%3;let art='';
 if(o.shape==='rectangle')for(let i=0;i<8;i++)art+=`<rect x="${520+i%4*48}" y="${126+Math.floor(i/4)*60}" width="45" height="56" rx="5" fill="${i<count?o.selected:o.fill}" stroke="${o.edge}" stroke-width="2"/>`;
 else{art='<circle cx="617" cy="188" r="99" fill="white" opacity=".85"/>';for(let i=0;i<8;i++){const a=-Math.PI/2+i*Math.PI/4,b=a+Math.PI/4;art+=`<path d="M617 188L${617+84*Math.cos(a)} ${188+84*Math.sin(a)}A84 84 0 0 1 ${617+84*Math.cos(b)} ${188+84*Math.sin(b)}Z" fill="${i<count?o.selected:o.fill}" stroke="${o.edge}" stroke-width="3"/>`;}if(o.decor==='cake')art+='<g fill="white" stroke="#d084a3"><circle cx="617" cy="188" r="17"/><circle cx="588" cy="157" r="9"/><circle cx="647" cy="158" r="9"/><circle cx="586" cy="214" r="9"/><circle cx="652" cy="212" r="9"/></g><path d="m611 153 6-14 6 14z" fill="#db5e85"/>';if(o.decor==='pizza')art+='<g fill="#d75c42"><circle cx="588" cy="157" r="6"/><circle cx="647" cy="158" r="6"/><circle cx="586" cy="214" r="6"/><circle cx="652" cy="212" r="6"/></g>';}
 return art+`<text x="617" y="310" text-anchor="middle" font-family="system-ui,sans-serif" font-size="20" fill="${o.edge}">${count}/8 ${o.label}</text>`;
}
