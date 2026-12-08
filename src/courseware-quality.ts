import type {CoursewareDesign} from './courseware-runtime.js';

export type FailureKind='transport'|'unsafe'|'syntax'|'runtime'|'interaction'|'visual'|'plan'|'unknown';
export type Recovery='stop'|'repair'|'regenerate';

export function classifyCoursewareFailure(error:unknown):FailureKind{
 const message=error instanceof Error?error.message:String(error);
 if(/连接|超时|模型响应|AI Key|中转服务|fetch failed|aborted|限流/.test(message))return 'transport';
 if(/工作器之外|不允许|外链|脚本标签|安全|constructor|eval\b/.test(message))return 'unsafe';
 if(/JSON|结构无效|字段缺失|语法错误|编号|输出被截断/.test(message))return 'syntax';
 if(/数值参数超出边界/.test(message))return 'interaction';
 // Browser assertions append "运行错误：" even when the runtime error is empty.
 // Treat an absent visual result as an interaction failure so a focused repair
 // can fix the target/action instead of discarding the entire module.
 const runtimeDetail=message.match(/运行错误：\s*(.+)$/)?.[1]?.trim();
 if(runtimeDetail||/运行超过|状态超出|更新过于频繁|Worker|worker/.test(message))return 'runtime';
 if(/溢出|重叠|裁切|画布|可读性|对比度/.test(message))return 'visual';
 if(/任务|方案|参数键|表达式|知识点|题干/.test(message))return 'plan';
 if(/交互|操作|控件|状态|读数|画面|图形|拖动|断言/.test(message))return 'interaction';
 return 'unknown';
}

export function recoveryDecision(error:unknown,previous:FailureKind[]=[]):Recovery{
 const kind=classifyCoursewareFailure(error);
 if(kind==='transport'||previous.length>=3)return 'stop';
 if(previous.includes(kind)||kind==='syntax'||kind==='runtime')return 'regenerate';
 if(kind==='unsafe')return 'repair';
 return 'repair';
}

function variables(expression:any):string[]{
 if(!expression||typeof expression!=='object')return [];
 if(typeof expression.var==='string')return [expression.var];
 return Array.isArray(expression.args)?expression.args.flatMap(variables):[];
}

/** Operation requirements come from the creator's words, never model-authored checks. */
export function interactionIntent(prompt:string){
 const withoutSlider=prompt.replace(/(?:拖动|拖拽|拖曳)[^\n；。，]{0,24}?(?:滑块|滑动条|进度条)|(?:数值)?(?:滑块|滑动条|进度条)/gi,'');
 return {objectDrag:/(拖拽|拖动|拖曳|拖入|拖到|拖放|drag)/i.test(withoutSlider)};
}

/** A code-independent implementation brief built from the saved teaching plan. */
export function executionBrief(prompt:string,module:CoursewareDesign['modules'][number],parameters:Record<string,any>,tasks:any[]){
 const state=Object.entries(parameters).map(([key,bounds])=>({key,min:bounds.min,max:bounds.max,initial:bounds.default,label:bounds.label||key}));
 const assessments=tasks.map(task=>({id:task.id,prompt:task.prompt,reads:[...new Set([...variables(task.value),...variables(task.right)])],ready:task.ready||null}));
 return {
  originalRequest:prompt,
  learningGoal:module.goal,
  learnerAction:module.interaction,
  observableEffect:module.observable,
  requiredInteraction:interactionIntent(prompt),
  state,
  assessments,
  implementationRules:[
   '只有一份可信状态；用户操作先更新状态，再从同一状态重新计算图形、读数、反馈和控件值。',
   '每个可调数值参数展示一个可见的data-state-value="参数键"读数；它必须直接来自Studio.state，不能维护独立副本。',
   '主要模型容器标记data-model；至少一次真实操作后，其可见图形或样式随状态改变，不能只改文字。',
   '初始值、上下界、重置、重复操作和组合操作都从状态推导；学生任务只使用已声明参数。',
   '代码仅在隔离工作器运行：只使用Studio.state/set/update/render/on与普通JavaScript，不访问document、window、DOM、网络或外部库。若要求拖动对象，在SVG目标上使用data-drag并注册Studio.on("drag")；检查由平台独立执行，模型checks只是补充。'
  ]
 };
}

export function qualitySummary(attempts:{kind:'initial'|'repair'|'regenerate';durationMs:number;passed:boolean;failure?:FailureKind}[]){
 const first=attempts[0];return {firstPass:!!first?.passed,finalPass:!!attempts.at(-1)?.passed,repairCount:attempts.filter(a=>a.kind!=='initial').length,durationMs:attempts.reduce((sum,a)=>sum+a.durationMs,0),failures:attempts.flatMap(a=>a.failure?[a.failure]:[])};
}

export function aggregateQualityEvents(events:any[]){
 const phases=['generate','edit'] as const;
 return Object.fromEntries(phases.map(phase=>{
  const runs=events.filter(event=>event?.event==='courseware_quality'&&event.phase===phase&&typeof event.finalPass==='boolean');
  const mean=(field:'repairCount'|'durationMs')=>runs.length?Number((runs.reduce((sum,event)=>sum+Number(event[field]||0),0)/runs.length).toFixed(field==='repairCount'?2:0)):null;
  return [phase,{observed:runs.length,firstPassRate:runs.length?Number((runs.filter(event=>event.firstPass).length/runs.length).toFixed(3)):null,finalPassRate:runs.length?Number((runs.filter(event=>event.finalPass).length/runs.length).toFixed(3)):null,averageRepairCount:mean('repairCount'),averageDurationMs:mean('durationMs')}];
 }));
}
