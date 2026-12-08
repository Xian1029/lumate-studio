import {coursewareMath} from './courseware-math.js';
import {fractionFood,fractionFoodCourse,wantsFractionFood} from './pizza-course.js';
import {temperatureCourse} from './temperature-course.js';
import {needsComposition} from './creation-capabilities.js';
import {animationSchema,validateAnimation,animationDraft,animationProtocol,wantsAnimation,type TeachingAnimation} from './animation-engine.js';
import {conceptLabCatalog,conceptLabDraft,conceptLabModels,type ConceptLabModel} from './concept-lab.js';
// A bounded arithmetic expression protocol. Never evaluate source code from users/models.
export type Expr=number|{var:string}|{op:'add'|'sub'|'mul'|'div'|'abs'|'min'|'max'|'triangle_angle_a'|'triangle_angle_b'|'triangle_angle_c'|'triangle_max'|'triangle_sum';args:Expr[]};
export type GraphicWidget={id:string;kind:'pizza_fraction'|'thermometer'|'number_line'|'number_line_pair'|'tokens'|'value_card'|'note'|'series_circuit'|'concept_lab';title:string;variable?:string;leftVariable?:string;rightVariable?:string;divisor?:number;value?:Expr;baseline?:Expr;object?:'apple'|'star'|'block';food?:'pizza'|'cake'|'chocolate'|'paper'|'circle';unit?:string;text?:string;min?:number;max?:number;orientation?:'horizontal';model?:ConceptLabModel};
export type GraphicTask={id:string;prompt:string;kind:'sign'|'number'|'compare'|'choice';value:Expr;right?:Expr;requireSign?:'positive'|'negative'|'zero';target?:{min:number;max:number};choices?:string[];answer?:string;explanation?:string;ready?:Record<string,{min:number;max:number}>;displayPair?:{left:number;right:number;leftLabel:string;rightLabel:string}};
export type GraphicBoard={version:1;steps?:{title:string;text:string;widgets:string[];tasks:string[]}[];animation?:TeachingAnimation;widgets:GraphicWidget[];tasks:GraphicTask[]};
const id={type:'string',pattern:'^[A-Za-z][A-Za-z0-9_]{0,29}$'};
export const graphicExpressionSchema={anyOf:[{type:'number',minimum:-10000,maximum:10000},{type:'object',required:['var'],additionalProperties:false,properties:{var:id}},{type:'object',required:['op','args'],additionalProperties:false,properties:{op:{enum:['add','sub','mul','div','abs','min','max','triangle_angle_a','triangle_angle_b','triangle_angle_c','triangle_max','triangle_sum']},args:{type:'array',minItems:1,maxItems:6,items:{$ref:'#/$defs/graphicExpression'}}}}]};
export const graphicBoardSchema={type:'object',required:['version','widgets','tasks'],additionalProperties:false,properties:{steps:{type:'array',minItems:1,maxItems:8,items:{type:'object',required:['title','text','widgets','tasks'],additionalProperties:false,properties:{title:{type:'string',minLength:1,maxLength:80},text:{type:'string',maxLength:300},widgets:{type:'array',minItems:1,maxItems:8,items:{type:'string'}},tasks:{type:'array',minItems:1,maxItems:8,items:{type:'string'}}}}},version:{const:1},animation:animationSchema,widgets:{type:'array',minItems:1,maxItems:8,items:{type:'object',required:['id','kind','title'],additionalProperties:false,properties:{id,kind:{enum:['pizza_fraction','thermometer','number_line','number_line_pair','tokens','value_card','note','series_circuit','concept_lab']},title:{type:'string',minLength:1,maxLength:80},variable:id,leftVariable:id,rightVariable:id,divisor:{const:10},value:{$ref:'#/$defs/graphicExpression'},baseline:{$ref:'#/$defs/graphicExpression'},object:{enum:['apple','star','block']},food:{enum:['pizza','cake','chocolate','paper','circle']},model:{enum:conceptLabModels},unit:{type:'string',maxLength:12},text:{type:'string',maxLength:300},min:{type:'number',minimum:-1000,maximum:1000},max:{type:'number',minimum:-1000,maximum:1000},orientation:{enum:['horizontal']}}}},tasks:{type:'array',minItems:1,maxItems:8,items:{type:'object',required:['id','prompt','kind','value'],additionalProperties:false,properties:{id,prompt:{type:'string',minLength:2,maxLength:200},kind:{enum:['sign','number','compare','choice']},choices:{type:'array',minItems:2,maxItems:5,uniqueItems:true,items:{type:'string',minLength:1,maxLength:120}},answer:{type:'string',minLength:1,maxLength:120},explanation:{type:'string',minLength:2,maxLength:300},ready:{type:'object',minProperties:1,maxProperties:12,additionalProperties:{type:'object',required:['min','max'],additionalProperties:false,properties:{min:{type:'number'},max:{type:'number'}}}},displayPair:{type:'object',required:['left','right','leftLabel','rightLabel'],additionalProperties:false,properties:{left:{type:'integer',minimum:-100,maximum:100},right:{type:'integer',minimum:-100,maximum:100},leftLabel:{type:'string',minLength:1,maxLength:12},rightLabel:{type:'string',minLength:1,maxLength:12}}},value:{$ref:'#/$defs/graphicExpression'},right:{$ref:'#/$defs/graphicExpression'},requireSign:{enum:['positive','negative','zero']},target:{type:'object',required:['min','max'],additionalProperties:false,properties:{min:{type:'number',minimum:-1000000,maximum:1000000},max:{type:'number',minimum:-1000000,maximum:1000000}}}}}}}};
export function signOf(value:number){return value>0?'positive':value<0?'negative':'zero'}
function rationalLabelValue(label:string){const clean=label.replace(/[−－]/g,'-').trim(),match=clean.match(/^(-?\d+)\/(\d+)$/);if(match){const denominator=Number(match[2]);return denominator?Number(match[1])/denominator:NaN}return /^-?\d+(?:\.\d+)?$/.test(clean)?Number(clean):NaN}
export function evalExpr(expr:Expr,parameters:Record<string,number>,depth=0):number{
 if(depth>6)throw Error('表达式嵌套过深');
 let value:number;
 if(typeof expr==='number')value=expr;
 else if(expr&&'var' in expr){if(!Object.hasOwn(parameters,expr.var))throw Error('引用了不存在的变量');value=parameters[expr.var]!}
 else if(expr&&'op' in expr){if(expr.args.length!==(expr.op.startsWith('triangle_')?6:expr.op==='abs'?1:2))throw Error('表达式参数数量不正确');const args=expr.args.map(x=>evalExpr(x,parameters,depth+1)),a=args[0]!,b=args[1]!;if(expr.op.startsWith('triangle_')){const triangle=coursewareMath().triangle([[args[0]!,args[1]!],[args[2]!,args[3]!],[args[4]!,args[5]!]]);if(!triangle)throw Error('三点共线，不能计算三角形内角');value=expr.op==='triangle_sum'?triangle.sum:expr.op==='triangle_max'?Math.max(...triangle.angles):triangle.angles[expr.op==='triangle_angle_a'?0:expr.op==='triangle_angle_b'?1:2]!}else switch(expr.op){case 'add':value=a+b;break;case 'sub':value=a-b;break;case 'mul':value=a*b;break;case 'div':if(b===0)throw Error('除数不能为0');value=a/b;break;case 'abs':value=Math.abs(a);break;case 'min':value=Math.min(a,b);break;case 'max':value=Math.max(a,b);break;default:throw Error('不支持的运算')}}else throw Error('无效表达式');
 if(!Number.isFinite(value)||Math.abs(value)>1000000)throw Error('表达式结果超出范围');return value;
}
type Parameter={min:number;max:number;default:number;unit?:string};
function rangeOf(e:Expr,p:Record<string,Parameter>):[number,number]{
 if(typeof e==='number')return [e,e];if('var' in e){const r=p[e.var];if(!r)throw Error('不存在的变量');return [r.min,r.max]}
 if(e.op.startsWith('triangle_')){if(e.args.length!==6)throw Error('三角形计算需要三个顶点的六个坐标');e.args.forEach(x=>rangeOf(x,p));return [0,180]}
 const [a,b]=e.args.map(x=>rangeOf(x,p));let result:[number,number];switch(e.op){case 'add':result=[a![0]+b![0],a![1]+b![1]];break;case 'sub':result=[a![0]-b![1],a![1]-b![0]];break;case 'mul':{const values=[a![0]*b![0],a![0]*b![1],a![1]*b![0],a![1]*b![1]];result=[Math.min(...values),Math.max(...values)];break}case 'div':{if(b![0]<=0&&b![1]>=0)throw Error('除数范围不能包含0');const values=[a![0]/b![0],a![0]/b![1],a![1]/b![0],a![1]/b![1]];result=[Math.min(...values),Math.max(...values)];break}case 'abs':result=[a![0]<=0&&a![1]>=0?0:Math.min(Math.abs(a![0]),Math.abs(a![1])),Math.max(Math.abs(a![0]),Math.abs(a![1]))];break;case 'min':result=[Math.min(a![0],b![0]),Math.min(a![1],b![1])];break;case 'max':result=[Math.max(a![0],b![0]),Math.max(a![1],b![1])];break;default:throw Error('无效运算')}
 if(result.some(x=>!Number.isFinite(x)||Math.abs(x)>1000000))throw Error('参数边界会使计算超出安全范围');return result;
}

export function graphicParameterIssue(parameters:any,code:boolean):string|null{
 if(!parameters||typeof parameters!=='object'||Array.isArray(parameters))return '参数表缺失或格式错误';
 const keys=Object.keys(parameters);
 if(!keys.length||keys.length>(code?12:8))return `参数数量须为1–${code?12:8}个，当前为${keys.length}个`;
 for(const [key,p] of Object.entries(parameters) as [string,any][]){
  if(!/^[A-Za-z][A-Za-z0-9_]{0,29}$/.test(key)||['__proto__','constructor','prototype','answer','taskId','task','prediction','eventKey'].includes(key))return `参数 ${key} 的变量名无效：须以英文字母开头，仅含字母、数字和下划线，长度不超过30`;
  if(!p||typeof p!=='object'||![p.min,p.max,p.default].every(code?Number.isFinite:Number.isInteger))return `参数 ${key} 的 min、max、default 必须是${code?'有限数字':'整数'}`;
  if(p.min< -1000||p.max>1000)return `参数 ${key} 超出安全范围 -1000 至 1000`;
  if(p.min>p.max)return `参数 ${key} 的 min 不能大于 max`;
  if(p.default<p.min||p.default>p.max)return `参数 ${key} 的 default 必须位于 min 与 max 之间`;
 }
 return null;
}
export function validateGraphic(def:any):string|null{
 try{
  const code=!!def.courseware||def.constraints?.runtime==='sandbox',parameterIssue=graphicParameterIssue(def.parameters,code);if(parameterIssue)throw Error(parameterIssue);const keys=Object.keys(def.parameters);
  const board=def.board as GraphicBoard;if(!board||board.version!==1)throw Error('缺少图形布局');if(board.animation)validateAnimation(board.animation,def.parameters);
  for(const step of board.steps||[])if(step.widgets.some(id=>!board.widgets.some(w=>w.id===id))||step.tasks.some(id=>!board.tasks.some(t=>t.id===id)))throw Error('学习步骤引用了不存在的图形或任务');
  if(new Set(board.widgets.map(w=>w.id)).size!==board.widgets.length||new Set(board.tasks.map(t=>t.id)).size!==board.tasks.length)throw Error('图形和任务 ID 不能重复');
  const defaults=Object.fromEntries(keys.map(k=>[k,def.parameters[k].default]));let nodes=0,checkParameters=def.parameters as Record<string,Parameter>,checkDefaults=defaults;
  const check=(x:Expr,depth=0)=>{if(++nodes>150||depth>6)throw Error('表达式复杂度超出范围');if(typeof x==='object'&&x&&'var' in x&&!keys.includes(x.var))throw Error('引用了不存在的变量');if(typeof x==='object'&&x&&'op' in x){if(x.op.startsWith('triangle_')&&!code)throw Error('坐标三角形算式仅用于自由互动课件');x.args.forEach(v=>check(v,depth+1));}evalExpr(x,checkDefaults);rangeOf(x,checkParameters)};
  for(const w of board.widgets){if(w.kind==='pizza_fraction'){const count=def.parameters[w.leftVariable!],parts=def.parameters[w.rightVariable!],food=w.food==='cake'?'蛋糕':'披萨';if(!count||!parts||w.leftVariable===w.rightVariable||count.min<0||count.max>12||parts.min<1||parts.max>12)throw Error(`${food}等分组件需要0–12的取出块数和1–12的等份数变量`);continue}if(w.kind==='series_circuit'){for(const key of ['voltage','resistance1','resistance2']){const p=def.parameters[key];if(!p||p.min<1||p.max>100)throw Error('串联图形需要1–100范围内的voltage/resistance1/resistance2变量')}continue}if(w.kind==='concept_lab'){const p=def.parameters[w.variable!];if(!w.model||!conceptLabCatalog[w.model]||!p||p.min!==0||p.max!==3||p.default!==0)throw Error('跨学科观察模型需要0–3的阶段变量和受支持模型');continue}if(w.kind==='note'){if(!w.text)throw Error('说明卡缺少文字');continue}
   if(w.kind==='number_line_pair'){const left=def.parameters[w.leftVariable!],right=def.parameters[w.rightVariable!];if(!left||!right||w.leftVariable===w.rightVariable||w.divisor!==10||w.min!==-10||w.max!==10||left.min< -100||left.max>100||right.min< -100||right.max>100)throw Error('双球数轴的变量或刻度无效');continue}
   if(w.kind==='thermometer'||w.kind==='tokens'){const p=def.parameters[w.variable!];if(!p||p.min===p.max)throw Error('可操作图形需要有效变量');if(w.kind==='tokens'&&(p.min<0||p.max>20))throw Error('物品实际数量须为 0–20，负数用相对变化表示');if(w.kind==='tokens'){if(w.baseline===undefined)throw Error('物品演示需要参照数量');check(w.baseline);const range=rangeOf(w.baseline,def.parameters);if(range[0]<0||range[1]>20)throw Error('物品参照数量须为0–20')}}
   else{if(w.value===undefined)throw Error('图形缺少数值绑定');check(w.value);if(w.kind==='number_line'&&(!Number.isFinite(w.min)||!Number.isFinite(w.max)||w.min!>=w.max!))throw Error('数轴范围无效');if(w.variable&&(!def.parameters[w.variable]||typeof w.value!=='object'||!('var' in w.value)||w.value.var!==w.variable))throw Error('数轴拖动变量须与显示值一致')}
  }
  for(const task of board.tasks){checkParameters=structuredClone(def.parameters);checkDefaults={...defaults};if(task.ready){if(!code)throw Error('作答前置条件仅用于自由互动课件');for(const [key,bounds]of Object.entries(task.ready)){const base=checkParameters[key];if(!base||!Number.isFinite(bounds.min)||!Number.isFinite(bounds.max)||bounds.min>bounds.max||bounds.min<base.min||bounds.max>base.max)throw Error('任务作答条件超出模型范围');checkParameters[key]={...base,min:bounds.min,max:bounds.max};checkDefaults[key]=Math.min(bounds.max,Math.max(bounds.min,base.default));}}check(task.value);if(task.kind==='choice'){if(!task.choices?.includes(task.answer!)||!task.explanation)throw Error('观察判断任务缺少选项、答案或解析');const key=typeof task.value==='object'&&task.value&&'var' in task.value?task.value.var:null;const lab=board.widgets.find(w=>w.kind==='concept_lab'&&w.variable===key);if(!code&&(!board.animation||key!==board.animation.variable)&&!lab)throw Error('观察判断任务须绑定动画进度或跨学科模型阶段');}
    if(task.displayPair){const pair=board.widgets.find(w=>w.kind==='number_line_pair');if(!pair||task.kind!=='choice'||!Number.isInteger(task.displayPair.left)||!Number.isInteger(task.displayPair.right)||task.displayPair.left< -100||task.displayPair.left>100||task.displayPair.right< -100||task.displayPair.right>100||!Number.isFinite(rationalLabelValue(task.displayPair.leftLabel))||!Number.isFinite(rationalLabelValue(task.displayPair.rightLabel))||Math.abs(rationalLabelValue(task.displayPair.leftLabel)*10-task.displayPair.left)>1e-8||Math.abs(rationalLabelValue(task.displayPair.rightLabel)*10-task.displayPair.right)>1e-8||task.answer!==(task.displayPair.left<task.displayPair.right?'＜':task.displayPair.left>task.displayPair.right?'＞':'＝'))throw Error('有理数练习的显示值、位置或答案不一致')}
    if(!code&&(task.target||task.requireSign)){const used=new Set<string>();const collect=(e:Expr)=>{if(typeof e==='object')if('var'in e)used.add(e.var);else e.args.forEach(collect)};collect(task.value);const names=[...used],total=names.reduce((n,k)=>n*(def.parameters[k].max-def.parameters[k].min+1),1);let attempts=0;
      const search=(i:number,values:Record<string,number>):boolean=>{if(attempts>=4096)return false;if(i===names.length){attempts++;const v=evalExpr(task.value,values);return (!task.target||v>=task.target.min&&v<=task.target.max)&&(!task.requireSign||signOf(v)===task.requireSign)}const k=names[i]!,r=def.parameters[k];const candidates=total<=4096?Array.from({length:r.max-r.min+1},(_,j)=>r.min+j):[...new Set([r.default,r.min,r.max,0,1,-1,Math.floor((r.min+r.max)/2)])].filter(x=>x>=r.min&&x<=r.max);return candidates.some(v=>search(i+1,{...values,[k]:v}))};
      if(!search(0,{}))throw Error('无法验证任务目标可达到，请调整目标区间或简化变量范围');
    }
const [lo,hi]=rangeOf(task.value,checkParameters);if(task.target&&(task.target.min>task.target.max||task.target.min<lo||task.target.max>hi))throw Error('任务目标须在可操作范围内');if(task.target&&(task.requireSign==='positive'&&task.target.max<=0||task.requireSign==='negative'&&task.target.min>=0||task.requireSign==='zero'&&(task.target.min>0||task.target.max<0)))throw Error('目标区间与正负状态矛盾');if(task.requireSign==='positive'&&hi<=0||task.requireSign==='negative'&&lo>=0||task.requireSign==='zero'&&(lo>0||hi<0))throw Error('任务目标在当前参数范围内无法达到');if(task.kind==='compare'){if(task.right===undefined)throw Error('比较任务缺少右侧数值');check(task.right)}}
  return null;
 }catch(e){return e instanceof Error?e.message:'图形结构无效'}
}
export function graphicParameters(def:any,payload:Record<string,unknown>):Record<string,number>{
 const out:Record<string,number>={};for(const [key,p] of Object.entries(def.parameters) as [string,Parameter][]){const value=payload[key];if(!(def.courseware?Number.isFinite(value):Number.isInteger(value))||Number(value)<p.min||Number(value)>p.max)throw Error('图形参数超出课件范围');out[key]=Number(value)}for(const w of def.board.widgets)if(w.kind==='pizza_fraction'&&out[w.leftVariable]!>out[w.rightVariable]!)throw Error(`取出的${w.food==='cake'?'蛋糕':'披萨'}不能超过整块的等份数`);return out;
}
export function numberLinePairDraft(prompt:string){
 const duration=Number(prompt.match(/(?:约|时长|动画大约多长)[^\d]{0,10}(\d+)\s*秒/)?.[1]||12),end=Math.max(4,Math.min(60,duration));
 const at1=Math.max(1,Math.floor(end/3)),at2=Math.max(at1+1,Math.floor(end*2/3));
 const frames=(start:number,finish:number,y:number)=>[{at:0,x:start,y},{at:at1,x:start,y},{at:at2,x:finish,y},{at:end,x:finish,y}];
 const objects=[
  {id:'axis',shape:'number_line',label:'',color:'#7566E8',frames:[{at:0,x:50,y:55,scale:1.7},{at:end,x:50,y:55,scale:1.7}]},
  {id:'left_ball',shape:'circle',label:'左侧数字',color:'#FF8B8B',frames:frames(38,32,49)},
  {id:'right_ball',shape:'circle',label:'右侧数字',color:'#75B9F2',frames:frames(62,70,61)},
  {id:'relation',shape:'arrow',label:'',color:'#FFD17C',frames:[{at:0,x:50,y:38,opacity:0,scale:.5},{at:at1,x:50,y:38,opacity:0,scale:.5},{at:at2,x:50,y:38,opacity:1,scale:.8},{at:end,x:50,y:38,opacity:1,scale:.8}]}
 ];
 const pairs=[[-30,20,'−3','2','＜'],[-50,-20,'−5','−2','＜'],[0,-5,'0','−1/2','＞'],[5,5,'1/2','0.5','＝'],[15,14,'3/2','1.4','＞']] as const;
 const tasks:GraphicTask[]=[{id:'free_compare',kind:'compare',prompt:'拖动红蓝两个数字小球，再判断左侧数字与右侧数字的大小关系',value:{var:'leftValue'},right:{var:'rightValue'}},...pairs.map(([left,right,leftLabel,rightLabel,answer],i)=>({id:'rational_pair_'+(i+1),kind:'choice' as const,prompt:`观察数轴：${leftLabel} 与 ${rightLabel} 之间应填哪个符号？`,value:{var:'time'},target:{min:at2,max:end},choices:['＞','＜','＝'],answer,explanation:left===right?'两种写法表示数轴上同一个位置，所以相等。':`${leftLabel} 位于 ${rightLabel} ${left<right?'左':'右'}侧；数轴上越靠右的数越大。`,displayPair:{left,right,leftLabel,rightLabel}}))];
 return {parameters:{leftValue:{min:-100,max:100,default:-30},rightValue:{min:-100,max:100,default:20},time:{min:0,max:end,default:0,unit:'秒'}},board:{version:1,animation:{variable:'time',duration:end,objects,stages:[{at:0,title:'把两个数放上数轴',text:'0 在中心，左边是负数，右边是正数。红蓝数字球分别表示两个有理数。'},{at:at1,title:'拖动并观察位置',text:'移动数字球，观察数值和左右位置；越靠右的数越大。'},{at:at2,title:'比一比并解释',text:'连线提示两个数字的位置关系。负数、0、正数、分数和小数都可以比较；1/2与0.5落在同一位置。'}]},widgets:[{id:'pair_axis',kind:'number_line_pair',title:'拖动数字小球，比一比',leftVariable:'leftValue',rightVariable:'rightValue',divisor:10,min:-10,max:10},{id:'pair_hint',kind:'note',title:'怎样探索',text:'先自由拖动两个数字球，再从预设题库随机抽题。分数按等值位置显示；拖动使用十分之一刻度。'}],tasks} as GraphicBoard};
}
export const wantsPairedNumberLine=(prompt:string)=>/数轴/.test(prompt)&&/两个.{0,12}(?:小球|数字|有理数)|两.{0,8}(?:个|颗).{0,8}(?:小球|数字)/.test(prompt)&&/拖动|拖拽|移动/.test(prompt);
export const wantsRationalArithmetic=(prompt:string)=>/有理数.{0,12}(?:加法|减法|相加|运算)|同号两数|异号两数|减法转化为加法/.test(prompt);
export function rationalArithmeticDraft(){
 const sum:Expr={op:'add',args:[{var:'start'},{var:'change'}]};
 const exercises:[string,string,Expr][]=[
 ['dive','潜水员从海平面下3米继续下潜5米，最终位置是多少米？',{op:'add',args:[-3,-5]}],
 ['rise','先上升7米再下降4米，相对原位置变化多少米？',{op:'add',args:[7,-4]}],
 ['opposites','计算 (-6)+6，观察相反数相加的结果',{op:'add',args:[-6,6]}],
 ['zero','计算 (-5)+0，观察加0后的变化',{op:'add',args:[-5,0]}],
 ['laws','利用交换律、结合律计算 (-12)+7+12',{op:'add',args:[{op:'add',args:[-12,12]},7]}],
 ['subtract','海平面以上2米与以下9米相差多少米？计算 2-(-9)=2+9',{op:'sub',args:[2,-9]}]
 ];
 return {parameters:{start:{min:-20,max:20,default:-3,unit:'米'},change:{min:-20,max:20,default:-5,unit:'米'}},board:{version:1,widgets:[
 {id:'start_position',kind:'number_line',title:'第一步：起始位置（相对0）',value:{var:'start'},variable:'start',min:-40,max:40},
 {id:'movement',kind:'number_line',title:'第二步：有向变化，正数向右、负数向左',value:{var:'change'},variable:'change',min:-40,max:40},
 {id:'destination',kind:'number_line',title:'第三步：起始位置 + 有向变化 = 终点',value:sum,min:-40,max:40},
 {id:'sum',kind:'value_card',title:'运算结果',value:sum,unit:'米'},
 {id:'rule',kind:'note',title:'观察与验证运算法则',text:'同号相加：符号不变，绝对值相加。异号相加：绝对值相减，取绝对值较大的数的符号；相反数相加为0。加0不变。交换、结合加数时和不变。减去一个数等于加上它的相反数。先拖动前两条数轴，再观察终点并完成计算。'}
 ],tasks:[{id:'explore_sum',kind:'number',prompt:'自由调整起始位置和有向变化，读取终点并提交当前运算结果',value:sum},...exercises.map(([id,prompt,value])=>({id,kind:'number' as const,prompt,value}))]} as GraphicBoard};
}
export function graphicDraft(prompt:string){
 if(wantsFractionFood(prompt))return fractionFoodCourse(fractionFood(prompt)) as {parameters:Record<string,Parameter>;board:GraphicBoard};
 if(prompt.startsWith('【互动课件】')){const lab=conceptLabDraft(prompt);if(lab)return lab as {parameters:Record<string,Parameter>;board:GraphicBoard};}
 if(prompt.startsWith('【互动课件】')&&/温度计/.test(prompt)&&/正数|负数|正负数/.test(prompt)&&!wantsAnimation(prompt)&&!/苹果|温度范围|初始温度/.test(prompt))return temperatureCourse() as {parameters:Record<string,Parameter>;board:GraphicBoard};
 if(wantsRationalArithmetic(prompt))return rationalArithmeticDraft();
 if(wantsPairedNumberLine(prompt))return numberLinePairDraft(prompt);
 if(wantsAnimation(prompt)||needsComposition(prompt))return animationDraft(prompt);
 const temp=/温度|temperature/i.test(prompt),tokens=/苹果|搬|移入|移出|物品|星星|方块/.test(prompt),widgets:GraphicWidget[]=[],tasks:GraphicTask[]=[];const parameters:Record<string,Parameter>={};
 let value:Expr={var:'number'};
 if(temp){const range=[...prompt.matchAll(/温度范围\s*(-?\d+)\s*(?:至|到|~|～)\s*(-?\d+)/g)].at(-1),start=prompt.match(/初始温度\s*(-?\d+)/);parameters.temperature={min:range?Number(range[1]):-20,max:range?Number(range[2]):20,default:start?Number(start[1]):0,unit:'℃'};value={var:'temperature'};widgets.push({id:'temperature_view',kind:'thermometer',title:'让温度跨过 0℃',variable:'temperature',unit:'℃'})}
 if(tokens){const baseline=Number(prompt.match(/(?:原有|初始数量|参照数量)\s*(\d+)/)?.[1]||5),max=Number(prompt.match(/最多\s*(\d+)/)?.[1]||10);parameters.stock={min:0,max,default:baseline,unit:'个'};parameters.reference={min:baseline,max:baseline,default:baseline,unit:'个'};value={op:'sub',args:[{var:'stock'},{var:'reference'}]};widgets.push({id:'object_board',kind:'tokens',title:'搬动物品，看相对变化',variable:'stock',baseline:{var:'reference'},object:/星星/.test(prompt)?'star':/方块/.test(prompt)?'block':'apple'},{id:'change_value',kind:'value_card',title:'比原来增加或减少',value,unit:'个'})}
 if(!temp&&!tokens){parameters.number={min:-10,max:10,default:0};widgets.push({id:'number_value',kind:'value_card',title:'观察当前数值',value})}
 widgets.push({id:'number_axis',kind:'number_line',title:tokens?'相对变化的数轴':'正负数与 0 的数轴',value,min:temp&&!tokens?-20:-10,max:temp&&!tokens?20:10,...(!tokens?{variable:temp?'temperature':'number'}:{})},{id:'explanation',kind:'note',title:'找到你的参照点',text:tokens?'原有数量作为参照，搬入表示增加，搬出表示减少，回到原有数量时变化为 0。苹果实际数量不会为负。':'0 是正数和负数的分界点，0 既不是正数也不是负数；相对 0 观察当前数值。'});
 for(const [sign,label] of [['positive','正数'],['negative','负数'],['zero','0']] as const)tasks.push({id:sign,prompt:`调整${tokens?'相对数量变化':temp?'温度':'数值'}为${label}，再判断属于哪一类`,kind:'sign',value,requireSign:sign});
 if(temp&&tokens)tasks.push({id:'temperature_sign',prompt:'观察温度计，判断当前温度数值属于哪一类',kind:'sign',value:{var:'temperature'}});
 return {parameters,board:{version:1,widgets,tasks} as GraphicBoard};
}
export const graphicProtocol={
 animation:animationProtocol,
 description:'组合图形协议：可组合数学操作、物理/化学/生物观察模型和跨学科教学动画。禁止用问答替代明确的图形需求，也不能把内部组件名暴露给学生。',
 widgets:['pizza_fraction(leftVariable:取出块数0..12,rightVariable:等份数1..12,food:pizza|cake)：圆形等分食物支持拖到盘子、拖回和点击取放；food 必须与原始创意中的披萨或蛋糕一致，取出数不得超过等份数','concept_lab(model,variable)：受控观察模型，model 可为 '+conceptLabModels.join('|')+'，variable 必须是范围0–3、默认0的阶段变量；按当前主题选择模型，不能用不相关模型替代','series_circuit 使用voltage(V)、resistance1(Ω)、resistance2(Ω)三个1–100整数参数，实时显示I=U/(R1+R2)、U1=I*R1、U2=I*R2，支持各处电流相等与分压对比','thermometer(variable,unit)','number_line(value,min,max,variable?仅value直接引用该变量时可拖动)','number_line_pair(leftVariable,rightVariable,divisor:10,min:-10,max:10) 双球共用数轴，变量使用十分之一刻度','tokens(variable,baseline,object=apple|star|block)','value_card(value,unit)','note(text)'],
 expression:'value/baseline/right 是数字、{var:"变量键"} 或 {op:"add|sub|mul|div|abs|min|max",args:[表达式,表达式]}；abs 仅一个参数。禁止 JS 或字符串公式。',
 variables:'使用根 parameters 数值对象，每个变量含 min,max,default，可选 unit；1–8 个变量，整数范围 -1000..1000；物品数量仅 0..20，不得为负。物品示例用 stock-reference 表示正负变化，reference 可固定为初始数量。',
 tasks:'board.tasks 1–8 项，每项 id,prompt,kind(sign|number|compare),value；compare 增加 right；可选 requireSign(positive|negative|zero) 要求先达到相应状态。target:{min,max} 可限定目标闭区间，不能超出可操作范围。任务须说明对象、参照、范围、目标、提交内容与完成条件，不能只写自由探索。sign 答案由服务端按 value 正负判定，不是写死问题。',
 steps:'可选board.steps:[{title,text,widgets:[组件id],tasks:[任务id]}]组织循序渐进的探索，每步只呈现相关组件和任务；所有引用必须存在。若已确认方案有steps，生成时必须保留步骤结构。',
 bounds:'board={version:1,widgets:[{id,kind,title,...}],tasks:[...]}；widgets 最多8个，建议先使用2–4个，保持简洁；number_line必须有min<max；图形与任务均可绑定不同变量或安全算式。'
};
