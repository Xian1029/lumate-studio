// For the limited linear-expression sorting activity, derive basket bounds
// from the actual terms rather than trusting model-written running totals.
// Other subjects keep their declared parameter contract unchanged.
export type LinearTerm={coefficient:number;letter:string;display:string};
export function isLikeTermSorting(prompt:string):boolean{return /同类项|同类型|字母一样|字母部分相同/.test(prompt)&&/篮子|分类|归类/.test(prompt)}
export function linearTerms(prompt:string):LinearTerm[]|null{
 const candidates=prompt.match(/[\dA-Za-z+\-−–—.\s]+/g)||[];
 const source=candidates.map(x=>x.trim()).filter(x=>/\d\s*[A-Za-z]/.test(x)&&/[+\-−–—]/.test(x)).sort((a,b)=>b.length-a.length)[0];
 if(!source)return null;
 const expression=source.replace(/[−–—]/g,'-').replace(/\s+/g,'');
 const parts=expression.match(/[+-]?(?:(?:\d+(?:\.\d+)?|\.\d+))?[A-Za-z]?/g)?.filter(Boolean)||[];
 if(parts.join('')!==expression||parts.length<2||!parts.some(x=>/[A-Za-z]/.test(x)))return null;
 const terms=parts.map(part=>{const sign=part.startsWith('-')?-1:1,body=part.replace(/^[+-]/,''),letter=body.match(/[A-Za-z]$/)?.[0]||'',digits=letter?body.slice(0,-1):body;return {coefficient:sign*(digits?Number(digits):1),letter:letter.toLowerCase(),display:part}});
 return terms.every(t=>Number.isFinite(t.coefficient))?terms:null;
}
export function normalizeLikeTermPlan(prompt:string,plan:any):void{
 const modules=Array.isArray(plan?.modules)?plan.modules:plan?.runtime?.modules;
 const tasks=Array.isArray(plan?.board?.tasks)?plan.board.tasks:plan?.tasks;
 if(!isLikeTermSorting(prompt)||!plan?.parameters||!Array.isArray(modules))return;
 const terms=linearTerms(prompt);if(!terms)return;
 const termList=terms.map(x=>x.display).join('、');
 for(const module of modules){
  if(typeof module?.interaction!=='string')continue;
  module.interaction=module.interaction.replace(/[一二三四五六七八九1-9]个(?=(?:可拖拽的)?代数项卡片)/g,terms.length+'个');
  const required=`学生必须能逐一操作原式全部${terms.length}个项：${termList}。`;
  if(!module.interaction.includes(required))module.interaction+=' '+required;
 }
 const groups=new Map<string,LinearTerm[]>();for(const term of terms){const key=term.letter||'const';groups.set(key,[...(groups.get(key)||[]),term]);}
 for(const [group,items] of groups){
  const negative=items.filter(x=>x.coefficient<0).reduce((n,x)=>n+x.coefficient,0),positive=items.filter(x=>x.coefficient>0).reduce((n,x)=>n+x.coefficient,0);
  for(const [suffix,min,max] of [['Sum',negative,positive],['Count',0,items.length]] as const){
   const key=group+suffix,parameter=plan.parameters[key];if(!parameter)continue;
   plan.parameters[key]={...parameter,min,max,default:0};
   for(const task of tasks||[]){const ready=task?.ready?.[key];if(!ready)continue;ready.min=Math.max(min,ready.min);ready.max=Math.min(max,ready.max);if(ready.min>ready.max)throw Error(`任务 ${task.id||''} 要求不可达到的 ${key} 状态`);}
  }
  for(const task of tasks||[]){
   if(task?.kind==='number'&&task.value?.var===group+'Sum')task.explanation=`${group==='const'?'常数项':group+' 项'}包含 ${items.map(x=>x.display).join('、')}；先把项放入对应篮子，再将已放入项的${group==='const'?'数值':'系数'}相加。`;
  }
 }
}
export function dynamicFixedParameterIssues(plan:any):string[]{
 const interactions:string[]=(plan?.modules||plan?.runtime?.modules||[]).map((m:any)=>String(m?.interaction||''));
 return Object.entries(plan?.parameters||{}).flatMap(([key,p]:[string,any])=>{
  if(p?.min!==p?.max||/目标|固定|参照/.test(p?.label||''))return [];
  return interactions.some(text=>new RegExp(`(?:更新|改变|调整|增加|减少|累加|移动)[^。；]{0,80}\\b${key}\\b|\\b${key}\\b[^。；]{0,40}(?:更新|改变|调整|增加|减少|累加)`).test(text))?[`参数 ${key} 被声明为固定值，却要求学生操作后更新；应从真实操作推导完整最小值、最大值和初值`]:[];
 });
}
