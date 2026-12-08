import {isDeepStrictEqual as equal} from 'node:util';
import {evalExpr,graphicParameters} from './graphic-engine.js';

/** Derive the edit scope from the same checklist the creator sees; labels aren't goals. */
export function editContract(instruction:string){
 const field=(label:string)=>instruction.match(new RegExp('(?:^|\\n)'+label+'[：:]\\s*([^\\n]*)'))?.[1]?.trim();
 const goal=field('目标')||instruction;
 const target=field('修改对象')||'整个课件';
 return {category:field('修改类别')||'',target,goal,acceptance:field('验收标准')||'',taskId:target.startsWith('task:')?target.slice(5):null};
}
const rules=(t:any)=>{const {id,prompt,explanation,...rest}=t;return rest};
const canonical=(v:any):any=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
export const wordingOnlyEdit=(goal:string)=>/只.*(?:文案|措辞|题干|错别字)|(?:润色|改写|修正).*(?:题干|文案|措辞)/.test(goal);
export const preserveTaskRules=(goal:string)=>/(?:保留|保持|维持|不改|不修改).{0,18}(?:题型|答案|评分|评价规则|计算|作答条件)/.test(goal);
export const requiresTaskRuleChange=(goal:string)=>{const requested=goal.replace(/(?:保留|保持|维持|不改|不修改)[^，。；;\n]{0,24}(?:题型|答案|选项|任务类型|评价规则|评分|计算|作答条件)/g,'');return /(?:修改|改变|调整|更新|重设|改成|改为|替换|增加|删|移除).{0,14}(?:答案|选项|题型|任务类型|评价规则|评分|计算)|(?:答案|选项|题型|任务类型|评价规则|评分|计算).{0,12}(?:修改|改变|调整|更新|重设|改成|改为|替换)|分数(?:描述|作答|表示|问答)/.test(requested)};
// Names, ordering and wording must not masquerade as an evaluator change.
export const taskRuleSet=(tasks:any[]=[])=>tasks.map(t=>JSON.stringify(canonical(rules(t)))).sort();
function probes(def:any,other:any){
 const base=Object.fromEntries(Object.entries(def.parameters).map(([k,v]:any)=>[k,v.default]));
 const values=[base];
 for(const [k,p] of Object.entries(def.parameters) as [string,any][]){
  const q=other.parameters?.[k];
  for(const n of [...new Set([p.min,p.max,p.default,0,1,2,3,Math.floor((p.min+p.max)/2),q?.default])])
   if(Number.isInteger(n)&&n>=p.min&&n<=p.max)values.push({...base,[k]:n});
 }
 return values.slice(0,64).filter(p=>{try{graphicParameters(def,p);return true}catch{return false}});
}
function outcome(t:any,def:any,p:any){
 try{const params=graphicParameters(def,p),v=evalExpr(t.value,params);
  const expected=t.kind==='number'?v:t.kind==='choice'?t.answer:t.kind==='compare'?(v>evalExpr(t.right,params)?'大于':v<evalExpr(t.right,params)?'小于':'等于'):v>0?'正数':v<0?'负数':'0';
  return {kind:t.kind,expected,choices:t.choices,target:t.target,ready:t.ready,requireSign:t.requireSign,displayPair:t.displayPair};
 }catch{return {invalid:true}}
}
export function verifyTaskEdit(before:any,after:any,instruction:string){
 const contract=editContract(instruction),{goal,taskId}=contract;
 if(before.type!=='interactive'||after.type!=='interactive')return contract;
 const oldTasks=before.definition.board.tasks,newTasks=after.definition.board.tasks;
 if(contract.target.startsWith('module:')&&before.definition.courseware&&after.definition.courseware){
  const id=contract.target.slice(7),prior=before.definition.courseware.modules,next=after.definition.courseware.modules;
  if(!prior.some((m:any)=>m.id===id)||!next.some((m:any)=>m.id===id))throw Error('所选互动页面不存在');
  if(!equal(prior.filter((m:any)=>m.id!==id),next.filter((m:any)=>m.id!==id)))throw Error('页面修改影响了未选择的页面，未保存新版本');
  if(!equal(oldTasks,newTasks))throw Error('页面修改不能同时替换平台学习任务，请单独选择学习任务后修改');
  return contract;
 }
 if(taskId){
  if(!oldTasks.some((t:any)=>t.id===taskId))throw Error('要修改的任务不存在，请刷新作品后重新选择。');
  if(!newTasks.some((t:any)=>t.id===taskId)&&!/取消|删除|移除/.test(goal))throw Error('修改遗漏了所选任务，未保存新版本。');
  if(!equal(oldTasks.filter((t:any)=>t.id!==taskId),newTasks.filter((t:any)=>t.id!==taskId)))throw Error('修改超出了所选任务范围，其他任务已发生变化，未保存新版本。');
 }
 const a=taskId?oldTasks.filter((t:any)=>t.id===taskId):oldTasks,b=taskId?newTasks.filter((t:any)=>t.id===taskId):newTasks;
 if(requestsFractionAnswer(goal)){
  const usable=b.some((t:any)=>t.kind==='number'&&probes(after.definition,before.definition).some(p=>{try{const v=evalExpr(t.value,graphicParameters(after.definition,p));return Math.abs(v-Math.round(v))>1e-8}catch{return false}}));
  if(!usable)throw Error('要求分数作答，但实际任务仍只能得到整数或没有可操作的分数状态，未保存新版本。');
 }
 const requiredKind=/(?:改成|改为|换成|换为).{0,6}选择题/.test(goal)?'choice':/(?:改成|改为|换成|换为).{0,6}(?:数值题|数字填空)/.test(goal)?'number':null;
 if(requiredKind&&!b.some((t:any)=>t.kind===requiredKind))throw Error('任务没有生成所要求的作答类型，未保存新版本。');
 const wantsLogic=requiresTaskRuleChange(goal);
 const wordingOnly=wordingOnlyEdit(goal);
 if(wordingOnly&&!equal(taskRuleSet(a),taskRuleSet(b)))throw Error('仅修正文案不能改变原有评分规则，未保存新版本');
 if(preserveTaskRules(goal)&&!wantsLogic&&!equal(taskRuleSet(a),taskRuleSet(b)))throw Error('要求保留评分规则，但任务题型、答案或作答条件已变化，未保存新版本');
 if(wantsLogic&&!wordingOnly){
  if(equal(taskRuleSet(a),taskRuleSet(b)))throw Error('本次只修改了任务文案或编号，答案计算与评价规则未变化，未创建新版本。');
  const samples=[...probes(before.definition,after.definition),...probes(after.definition,before.definition)];
  const signature=(ts:any[],def:any)=>ts.map(t=>JSON.stringify(samples.map(p=>outcome(t,def,p)))).sort();
  if(equal(signature(a,before.definition),signature(b,after.definition)))throw Error('任务表达式虽然变化，但试算结果与原版本一致，未满足题型或评价修改目标。');
 }
 return contract;
}

export const requestsFractionAnswer=(instruction:string)=>/分数(?:描述|作答|答案|表示|问答|任务)|(?:填写|输入|提交|回答|增加|添加|加入|改成|改为|要有|支持).{0,12}分数/.test(instruction);
