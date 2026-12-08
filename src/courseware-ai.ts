import {createHash} from 'node:crypto';
import {coursewareSkills} from './courseware-skills.js';
import {relevantMathModels} from './math-models.js';
import {clockRescueModule} from './courseware-clock.js';
import {pythagorasRescueModule} from './courseware-pythagoras.js';
import {coursewareProtocol,coursewareIssues,prepareCoursewareModule,type CoursewareDesign,type CoursewareModule} from './courseware-runtime.js';
import {verifyCoursewareModule} from './courseware-validation.js';
import {evalExpr,graphicParameterIssue,validateGraphic} from './graphic-engine.js';
import {normalizeLikeTermPlan,dynamicFixedParameterIssues} from './courseware-plan-bounds.js';
import {likeTermsModule} from './courseware-like-terms.js';
import {editContract,preserveTaskRules,requiresTaskRuleChange,verifyTaskEdit,wordingOnlyEdit} from './edit-contract.js';
import {validateCoursewareTask} from './asset-schema.js';
import {modelRequest} from './model-transport.js';
import {classifyCoursewareFailure,executionBrief,interactionIntent,qualitySummary,recoveryDecision,type FailureKind} from './courseware-quality.js';
import type {Plan} from './creation-engine.js';
export type RuntimeHooks={load?:(key:string,hash:string)=>Promise<any>;save?:(key:string,hash:string,state:string,output:any)=>Promise<void>};
function implementationProtocol(prompt:string,spec:CoursewareDesign['modules'][number]){
 const context=[prompt,spec.title,spec.goal,spec.interaction,spec.observable].join(' ');
 return {
  output:coursewareProtocol.output,sdk:coursewareProtocol.sdk,controls:coursewareProtocol.controls,
  checks:coursewareProtocol.checks,teaching:coursewareProtocol.teaching,example:coursewareProtocol.example,
  ...(/拖|匹配|配对|排序|分类/.test(context)?{matching:coursewareProtocol.matching}:{}),
  ...(/拖|匹配|配对|排序|分类/.test(context)?{drag:'拖动实现协议：draw()每次调用Studio.render时，返回包含外层<svg data-surface viewBox="0 0 600 400">、<g data-model>可见主图</g>、<g data-drag="对象id">可拖动对象</g>、<rect data-drop-slot>目标区域</rect>、可信状态读数及重置按钮的完整HTML。Studio.on("drag",回调)只注册一次；仅在phase="end"且x/y落入目标区域时更新一个已在plan.parameters声明的状态，并重画所有元素。x/y是画布坐标，不是参数值；若映射到距离、角度、数量等可信参数，必须按教学量纲换算，再用Math.max(min,Math.min(max,value))约束在plan.parameters的范围内。checks中的x/y使用同一viewBox坐标；每条检查执行后状态保留，第二条不得重复断言第一次的变化。'}:{}),
  ...(/数学|物理|化学|分数|面积|角|电路/.test(context)?{math:coursewareProtocol.math}:{}),
  ...(/三角形|顶点|内角/.test(context)?{geometry:coursewareProtocol.geometry}:{}),
  ...(/铺砖|铺地砖|铺设|覆盖|填充/.test(context)?{tiling:coursewareProtocol.tiling}:{})
 };
}
// A finite literal wrapper is equivalent to the existing numeric expression.
// Normalize only this unambiguous shape; unknown operators still fail validation.
export function normalizeCoursewareExpression(value:any):any{
 if(value&&typeof value==='object'&&!Array.isArray(value)){
  if(Object.keys(value).length===1&&Object.hasOwn(value,'const')&&Number.isFinite(value.const))return value.const;
  if(typeof value.op==='string'&&Array.isArray(value.args)){
   const args=value.args.map(normalizeCoursewareExpression);
   // Only associative operations have an unambiguous multi-operand form.
   // Subtraction, division and geometric operations retain strict arity.
   if(['add','mul','min','max'].includes(value.op)&&args.length>2)return args.slice(1).reduce((left:any,right:any)=>({op:value.op,args:[left,right]}),args[0]);
   return {...value,args};
  }
 }
 return value;
}
export async function coursewareModel(stage:'design'|'generate'|'repair'|'edit',input:any,signal?:AbortSignal){
 const skill=await coursewareSkills(stage,input.subject||input.plan?.subject||'数学'),started=Date.now();
 const contract=input.refineEdit
  ?'当前仅完善修改要求，不生成代码。结合现有课件，把用户要求转为明确可执行的修改说明。只返回{instruction:字符串,acceptance:字符串数组}。保留用户目标、范围与指定对象；补齐状态变化、画面变化、边界与重置行为，不能新增无关功能。必须给出可由真实操作验证的验收条件；区分固定几何区域与可变铺设状态。不得声称已经完成修改。'
  :stage==='design'
  ?'当前阶段仅设计：输出完整方案，根字段为title,description,subject,grade,learningObjectives,knowledgePointIds,parameters,tasks,modules。modules必须为数组，不是单个module。即使修复也返回完整方案，不得只返回差异。任务状态约束必须与题干精确对应：题干明确写某参数的具体数值/状态（如“电压为6V且电阻为3Ω时”），就在ready中将对应参数min和max都固定为该值；ready只能约束题目中确实点名的参数，不能只用trials、操作次数或开关状态代替。若没有必要考查固定值，则把题干改成“根据当前显示的参数/状态……”并按实时参数计算，不能再暗含具体数值。不要把示例数字、任务序号误当成固定状态。保留原教学目标、学科语义和学生真实可操作的互动，不要为通过校验删掉关键概念或改成无关问答。此规则适用于电路、数学、物理及其他主题。'+(Array.isArray(input.validationIssues)&&input.validationIssues.length?'本次是受控修复，必须逐条解决这些校验错误，尤其检查对应任务的prompt、value引用变量及ready固定范围是否一致；不得仅复述错误或只改操作次数。校验错误：'+input.validationIssues.join('；'):'')
  :stage==='repair'
   ?'仅修复当前模块并返回完整模块JSON，保留id、教学目标、变量和已正确的功能。Studio.render会替换挂载容器的全部子内容，draw必须每次输出完整的svg、data-model主图、data-drag目标、data-state-value读数和按钮；只render SVG内部片段会清空原有画面。对于交互断言失败，先判断测试动作是否具备必要前置状态（例如测电流前必须闭合电路开关），在checks中按顺序补齐前置操作，再执行目标参数输入；选择合法且确实会改变目标读数的值。拖动检查的x/y是data-surface坐标，必须指向会触发状态改变的真实目标位置；在phase=end根据该坐标更新可信状态并重新渲染。优先检查直接由状态算式得到的数值读数，避免使用依赖上下文的整句反馈作为断言。若报数值参数越界，先核对操作是否重复累加、初值是否已包含某一项、是否遗漏负号或隐含系数；按原式和实际操作修正代码，不能擅自扩大已确认参数范围。根据状态公式核算expected，确保目标读数在操作前后真实改变；不得只把expected改成操作前已有的读数、改成任意静态文案、删除有效互动或放宽检查来假通过。修复后重新检查整页交互和读数绑定。'+(input.failureKind==='unsafe'?'本次是隔离工作器安全错误：不要访问document/window/DOM，也不能调用elementFromPoint。拖放时直接用Studio.on(\"drag\",({id,x,y,phase})=>{})提供的坐标，与事先定义的目标区域矩形边界比较，更新本页状态后调用draw()；目标区域可见标记data-drop-slot。不要把安全修复变成只点击或静态文案。':'')
  :stage==='edit'&&input.currentTask?'仅返回{task:完整任务}。':stage==='edit'&&input.currentTasks?'仅返回{tasks:完整任务数组}，1至8项。只修改用户要求涉及的任务，其余任务保留原id、题干、表达式和评分条件；若要求删除某任务，只删除该项。每项必须符合{id,prompt,kind,value,ready?,right?,choices?,answer?,explanation?}，value只能引用已声明参数。不要输出HTML、JS或页面代码。':'当前阶段实现一页：只输出{id,title,goal,html,css,js,checks}，所有字段必填；完整返回本页，不输出方案或差异。严格使用input.executionBrief中的教学目标、唯一状态表、真实操作和可观察结果；主模型标记data-model，每个data-input对应的可信参数必须有可见的data-state-value="参数键"纯数值读数，主要图形或样式在操作后必须变化。事件中优先调用Studio.update(状态变更,draw)一次性更新状态和画面，不在不同控件中维护独立副本。checks优先指向由可信状态算式得到的数值读数，避免用“多了/少了”等依赖上下文的整句反馈做断言。'+(input.freshStart?Array.isArray(input.validationIssues)&&input.validationIssues.some((x:string)=>/工作器之外|缺少实际交互|DOM/.test(x))?'此前代码使用浏览器DOM，无法在隔离工作器运行。现在从已确认方案重新编写，不继承此前代码。使用函数draw()拼接SVG/HTML字符串并调用Studio.render；用Studio.on注册真实操作；Studio.state读取、Studio.set更新可信参数。禁止document/window、createElement、getElementById、querySelector、addEventListener与e.target。checks必须指向操作后真正变化的可见读数。':'此前页面的真实操作验收失败。现在从已确认方案重新编写，不继承此前代码或检查值。每条checks先根据默认参数与前置操作计算操作前读数，再选一个会使目标算式变化的合法输入；expected按同一算式计算操作后读数。不要把操作前的读数复制为expected；页面变化和平台上报的参数必须一致。':'');
 if(!process.env.AI_API_KEY&&!process.env.CREATION_SKILLS_URL)throw Error('请管理员先配置 AI 服务，再制作自由互动课件');
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),105000),abort=()=>controller.abort();signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
 try{
  const r=await modelRequest('courseware_'+stage,{temperature:0.25,max_tokens:stage==='design'?4800:8000,response_format:{type:'json_object'},messages:[{role:'system',content:'你是Lumate Studio互动课件设计与实现引擎。只输出一个完整JSON对象。用户原始创意优先，界面中文，教学内容准确。'+skill.instructions+'\n'+contract+(input.refineEdit||stage==='design'||stage==='edit'&&(input.currentTask||input.currentTasks)?'': 'js仅运行在Worker：用Studio.render(htmlString)与Studio.on(event,callback)，不能使用document、window或DOM选择器。优先用Studio.math减少计算代码，初始状态从Studio.state读取。html中的根容器id会保留，render更新其内部；也可render完整同id容器。不要返回代码占位符或嵌套字符串。')},{role:'user',content:JSON.stringify(input)}]},controller.signal);
  if(!r.ok){
   // Keep credentials, provider response bodies and reflected prompts out of UI/logs.
   const body:any=await r.json().catch(()=>null),code=body?.error?.code,param=body?.error?.param;
   const detail=[code,param].filter(x=>typeof x==='string'&&/^[a-zA-Z0-9_.-]{1,60}$/.test(x)).join(' / ');
   throw Error('互动课件模型响应错误 '+r.status+(detail?'（'+detail+'）':'')+'；本次未自动重复调用，请检查模型配置或稍后继续。');
  }
  const d:any=await r.json();if(d.choices?.[0]?.finish_reason==='length')throw Error('本页代码输出被截断，请缩小该页范围再试');
  const raw=d.choices?.[0]?.message?.content;if(typeof raw!=='string'||raw.length>120000)throw Error('互动课件模型返回空内容或内容过大');
  let output:any;try{output=JSON.parse(raw.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,'').replace(/\x60\x60\x60\s*$/,''))}catch{output={invalidJSON:raw,validationError:'完整响应不是合法JSON，请返回一个完整JSON对象，不能拼接两个对象或添加说明'};}
  const metrics={durationMs:Date.now()-started,usage:d.usage||null,skills:skill.names,revision:skill.revision};
  console.info(JSON.stringify({event:'courseware_model',stage,...metrics}));
  return {output,metrics};
 }catch(e){if(controller.signal.aborted&&!signal?.aborted)throw Error('当前互动页面等待 AI 超过105秒，已停止本次调用；已通过的页面保留，可继续创建。');if((e as Error).message==='fetch failed')throw Error('互动课件 AI 服务连接失败，请检查管理员配置后重试；已有方案与页面保留。');throw e;}finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}
}
export async function designCourseware(prompt:string,options:any):Promise<Plan>{
 const pageMatch=prompt.match(/([1-6一二两三四五六])\s*(?:个页面|页)/);const moduleCount=pageMatch?Number(pageMatch[1]!.replace(/[一二两三四五六]/,x=>String(({一:1,二:2,两:2,三:3,四:4,五:5,六:6} as any)[x]))):undefined;
 const designBlueprint='用户描述可能很短。先在方案内部补齐缺失教学设计：按主题选择恰当学段和一个核心学习目标，安排一个可反复操作的主场景、可见结果、重置和1至3个关联学习任务。用户已明确的对象、玩法、数值和内容形式优先保留；未提供的布局、初值、范围、操作步骤和反馈由你给出合理默认，写进description及模块说明，不能要求用户填写技术变量。不要将短描述视为缺少必填协议字段。生成前自行演算默认值、最小值、最大值、空状态、全部完成和重置；操作边界、任务算式及ready必须一致。面积铺砖主题应使用行列或长宽与单位砖边长推导覆盖面积和砖数，保证整齐铺满及空状态有定义。简单描述优先一页、少量可信状态，不增加不必要的任务和参数。先从原始创意建立一条可执行链：操作对象→唯一可信状态变量及其边界→学生真实操作→操作前后可见变化→依据同一状态计算的学习判断。涉及铺设、覆盖、填充、装入、涂色或完成进度时，必须分开定义固定参照区域、可变对象尺寸与已完成状态；初始空状态必须可见，提供部分完成、全部完成与重置操作。对象尺寸变化不得改变参照区域的物理尺寸或显示缩放；SVG视窗应按参照区域最大边界确定，不得按对象尺寸重新自适应。checks覆盖初始、部分、全部和重置，不能把总容量当成已完成数量。每页module.interaction须写明实际控件/拖动对象和状态更新，module.observable须写明可见图形或读数如何随状态变化；任务value/right必须引用这些原始状态变量，不得编造独立的结果变量。参数键用英文字母开头的英文标识，min/max/default均为数字且min≤default≤max。勾股定理的三边正方形面积证明请使用a、b两个正数参数分别表示两条直角边，并说明三个正方形分别贴在对应边上，面积由几何图形和读数共同表达；不能仅显示公式。钟表若只要求分秒，可用totalSeconds累计秒数推导秒针与分针；若明确要求时分秒，至少声明totalSeconds（0–1000）与clockHour（1–12）两个可信状态，设计时针、分针、秒针及对应读数，展示1分=60秒、1时=60分和整点进位。画面、任务与状态须一致。不要仅为了凑题量生成重复或脱离操作的任务。每道题都要考查原始创意对应的知识概念或由操作现象推理出的关系；若学习目标不是计数或算术，不得为了凑题量改考操作次数加减、与任意常数比较；不能把题干已经给出的次数、数值再问一遍；题干、ready状态、评分算式和解析必须对同一真实现象给出一致结论。';
 const input={prompt,...options,...(moduleCount?{requiredModuleCount:moduleCount}:{}),models:relevantMathModels(prompt),designBlueprint,instruction:'协议：'+coursewareProtocol.assessment+'。'+designBlueprint+'只设计方案，不输出HTML、CSS、JS或checks。根字段严格是title,description,subject,grade,learningObjectives,knowledgePointIds,parameters,tasks,modules。modules为1–3页（按用户页数，简单创意用1页），每页只含{id,title,goal,interaction,observable}。参数1–12个，min/max/default有限数值且范围-1000至1000。任务1–4个，每题严格{id,prompt,kind,value,right?,choices?,answer?,explanation?,ready?}，kind只允许number、compare、sign、choice；value必填，为数字、{var:变量键}或{op:add|sub|mul|div|abs|min|max|triangle_angle_a|triangle_angle_b|triangle_angle_c|triangle_max|triangle_sum,args:[...]}。三角形算式args必须为按Ax,Ay,Bx,By,Cx,Cy排序的6个原始坐标表达式，其他双目运算args为2项，abs为1项。compare的right必填，其余题不需要right；不要填null。choice为知识选择，value填0，choices是字符串数组，answer为其中的一个完整字符串，explanation必填。number答案由value计算，不要填answer。不要返回预期答案数值替代计算公式。全部任务围绕学生实际可观察的操作结果。任务算式的除数在可作答状态不能为0。需要先操作的题使用ready:{变量名:{min,max}}，如计数参数范围0至200而任务需有试验数据时ready:{trials:{min:1,max:200}}；其余状态平台显示尚未满足作答条件。零次试验时频率未定义，应显示尚无数据，任务可询问理论概率而非用0作分母。若题干点名具体参数数值/状态，必须用ready把对应参数min=max固定到题目写明的值；如果题目不考特定数值，则明确按当前显示状态提问并使用参数实时计算。绝不能只用操作次数范围约束来替代题干所需数值状态。知识点写中文学科概念名称，不能写组件名、英文编码或physics.xxx形式的内部标识。parameters必须是以英文变量名为键的对象，不是数组。'};
 input.instruction+='经验现象若没有可靠且可演算的学科模型，不能编造精确数值规律；选择可真实演示的性质、关系或定性变化。';
 let {output:v,metrics}=await coursewareModel('design',input);
 const normalize=(raw:any)=>{if(Array.isArray(raw.parameters)){const entries=raw.parameters.map((p:any)=>[p.key||p.id||p.name,{min:p.min,max:p.max,default:p.default,...(typeof p.label==='string'?{label:p.label}:{}),...(p.unit?{unit:p.unit}:{})}]);if(new Set(entries.map((x:any)=>x[0])).size!==entries.length)throw Error('参数键重复');raw.parameters=Object.fromEntries(entries);}else if(raw.parameters&&typeof raw.parameters==='object'){for(const [key,p]of Object.entries(raw.parameters) as [string,any][])raw.parameters[key]={min:p.min,max:p.max,default:p.default,...(typeof p.label==='string'?{label:p.label}:{}),...(p.unit?{unit:p.unit}:{})};}if(Array.isArray(raw.tasks))for(const t of raw.tasks){for(const k of ['right','target','requireSign','choices','answer','explanation','ready'])if(t[k]===null)delete t[k];t.value=normalizeCoursewareExpression(t.value);if(t.right!==undefined)t.right=normalizeCoursewareExpression(t.right);if(t.kind==='choice'){if(t.value===undefined)t.value=0;if(Array.isArray(t.choices))t.choices=t.choices.map(String);if(typeof t.answer==='number')t.answer=t.choices?.includes(String(t.answer))?String(t.answer):t.choices?.[t.answer]??String(t.answer);}}return raw;};
 const validate=(raw:any)=>{
  if(raw.invalidJSON)throw Error(raw.validationError);normalize(raw);normalizeLikeTermPlan(prompt,raw);const issues:string[]=[...dynamicFixedParameterIssues(raw)];
  const parameterIssue=graphicParameterIssue(raw.parameters,true);if(parameterIssue)throw Error(parameterIssue);
  if(!Array.isArray(raw.tasks)||!raw.tasks.length)throw Error('需要1–4个可评价的学习任务');
  if(/时分秒|时、分、秒/.test(prompt)){
   const narrative=(raw.modules||[]).map((m:any)=>[m?.goal,m?.interaction,m?.observable].join(' ')).join(' ');
   if(!/时针/.test(narrative)||!/分针/.test(narrative)||!/秒针/.test(narrative)||!/整点|60分|一小时|1小时|进位/.test(narrative))issues.push('钟表课程要求时分秒：方案必须呈现三根指针、小时读数和整点进位，不能只生成分秒');
   if(!Object.entries(raw.parameters||{}).some(([key,p]:[string,any])=>/^(?:hour|clockHour|currentHour|baseHour)$/i.test(key)||/小时|时针/.test(p?.label||'')))issues.push('钟表课程缺少可信的小时状态变量，不能仅用0–1000的累计秒数表示整小时');
   if(!Object.entries(raw.parameters||{}).some(([key,p]:[string,any])=>/totalSeconds|elapsedSeconds/i.test(key)||/累计秒数/.test(p?.label||'')))issues.push('钟表课程缺少秒针与分针共用的累计秒数变量');
   if(!raw.tasks.some((t:any)=>/时针|小时|整点|1时|一时/.test(t?.prompt||'')))issues.push('钟表时分秒课程的学习任务缺少对“时”及1时=60分的判断');
  }
  const triangle=/三角形/.test(prompt)&&/内角/.test(prompt)&&/拖|顶点/.test(prompt);
  const goalText=[...(raw.learningObjectives||[]),...(raw.knowledgePointIds||[])].join(' ');
  const countIsObjective=/计数|数量|统计|频率|概率|计算|加减|求和|比较数|数值|测量|读数/.test(goalText);
  // A generated objective cannot redefine the user's teaching intent. A model
  // often adds "counting" to its own objectives and then grades only clicks.
  const originalAsksQuantity=/计数|统计|频率|概率|计算|加减|求和|多少|几个|几次|数量|测量|读数|时分秒|钟表|时间|长度|面积|周长|体积|重量|质量|温度|电压|电流|速度|抽样|随机|转盘/.test(prompt);
  for(const t of raw.tasks){
   if(/【[A-Za-z][A-Za-z0-9_]*】|\{[A-Za-z][A-Za-z0-9_]*\}/.test(t.prompt||''))issues.push(t.id+': 题干暴露内部变量占位符；请用自然中文描述当前画面或实时数值，不要让学生看到参数键');
   if(t.kind==='choice'&&typeof t.answer==='string'&&t.answer.length>=2&&(t.prompt||'').includes(t.answer)&&/哪个|哪种|什么|如何|是否|会怎样/.test(t.prompt||''))issues.push(t.id+': 题干直接包含正确选项，学生无需根据操作思考；请保留知识目标并改写提问，避免泄露答案');
   const directCountKey=typeof t.value?.var==='string'?t.value.var:'';
   const directCountLabel=String(raw.parameters?.[directCountKey]?.label||'');
   const isDirectCount=t.kind==='number'&&directCountKey&&(/(?:Count|Times|Trials|Attempts)$/i.test(directCountKey)||/次数|数量|个数|数目/.test(directCountLabel));
   if(!originalAsksQuantity&&isDirectCount)issues.push(t.id+': 原始创意要求理解现象或性质，这道题只让学生复述操作次数；请改为根据操作结果判断知识概念，不要在生成目标中自行增加计数目标');
   if(!originalAsksQuantity&&t.kind==='choice'&&Object.entries(t.ready||{}).some(([key,bounds]:[string,any])=>(/(?:Count|Times|Trials|Attempts)$/i.test(key)||/次数/.test(String(raw.parameters?.[key]?.label||'')))&&bounds?.min===bounds?.max&&bounds?.min>1))issues.push(t.id+': 概念判断不应要求重复操作固定次数才能作答；请在一次真实观察后提问现象或关系');
   if(t.kind==='choice'&&/当|达到|等于/.test(t.prompt||'')&&/\d/.test(t.prompt||'')&&Object.values(t.ready||{}).some((bounds:any)=>Number.isFinite(bounds?.min)&&bounds.min===bounds.max))issues.push(t.id+': 概念选择题不应附带任意固定次数或数值门槛；请直接依据真实操作现象提问，若答案随数值改变则改用可计算任务');
   if(!countIsObjective&&/(?:已|总|累计|当前).{0,8}(?:数量|个数|次数|数目|物品数)|(?:数量|个数|次数|物品数).{0,8}(?:加|减|变成|比\d|大还是小)/.test(t.prompt||'')&&['number','compare'].includes(t.kind))issues.push(t.id+': 学习目标没有计数或算术，任务却只考操作次数或数量运算；请改为考查用户创意中的现象、性质或因果关系，并使用真实可观察的操作作为依据');
   if(t.kind==='number'&&typeof t.value?.var==='string'){
    const fixed=t.ready?.[t.value.var];
    if(fixed&&Number.isFinite(fixed.min)&&fixed.min===fixed.max&&new RegExp('(?:达到|等于|为|经过|累计|有|是)\\s*'+String(fixed.min).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\s*(?:个|次|秒|分钟|块|份|米|度|人|只|项|种|V|A|Ω)?').test(t.prompt||'')&&/多少|几/.test(t.prompt||''))issues.push(t.id+': 题干已经给出并固定了直接读取的答案，不能作为知识点考查；请改问操作后真正需要推理的现象或关系，且题干、评价算式与解释必须一致');
   }
   if(t.kind==='compare'&&t.right===undefined)issues.push(t.id+': 比较任务必须有right数值表达式，不能用符号作right');
   if(!['number','compare','sign','choice'].includes(t.kind)||!t.id||!t.prompt)issues.push('任务格式不完整');
   const serialized=JSON.stringify(t.value)??'';
   if(triangle&&t.kind==='number'&&/内角|角度/.test(t.prompt)&&serialized.includes('"var"')&&!serialized.includes('triangle_'))issues.push(t.id+': 内角数值任务必须从六个原始顶点坐标通过triangle_*算式重新计算，不能使用客户端上传的派生角度');
   if(t.kind==='choice'&&/当前|此时/.test(t.prompt)&&/属于哪|哪一类|是什么类型|比较|大小|关系符号|正数|负数/.test(t.prompt))issues.push(t.id+': 固定答案不能评价随操作改变的分类或比较，请使用compare、sign或可计算读数题');
   if(['number','compare'].includes(t.kind)&&serialized.includes('"var"')&&/(?:停在|拖到|调整到|当.+时|如果.+那么)/.test(t.prompt)&&/[\d−-]/.test(t.prompt)){
    const inputs=[...serialized.matchAll(/"var":"([A-Za-z][A-Za-z0-9_]*)"/g)].map(x=>x[1]!);
    if(inputs.some(k=>!t.ready?.[k]||t.ready[k].min!==t.ready[k].max))issues.push(t.id+': 题干要求特定数值状态，需用ready固定对应输入，或改问当前状态，不能仅限制操作次数');
    if(Object.values(t.ready||{}).some((bounds:any)=>bounds?.min!==bounds?.max))issues.push(t.id+': 题干要求特定状态时，ready不能仍覆盖参数的完整范围；请固定满足题意的状态，或改问当前状态');
   }
   const issue=validateGraphic({constraints:{runtime:'sandbox'},parameters:raw.parameters,board:{version:1,widgets:[{id:'info',kind:'note',title:'互动探索',text:'互动模型'}],tasks:[t]}});
   if(issue)issues.push(t.id+': '+issue);
   if(/钟表|钟面|表盘/.test(prompt)&&/秒针|分针/.test(t.prompt)&&/指向数字几/.test(t.prompt)&&t.kind==='number'){
    const fixed=t.prompt.match(/(\d+)\s*秒/),key=Object.keys(raw.parameters||{}).find(k=>/totalSeconds|elapsedSeconds/i.test(k)||/累计秒数/.test(raw.parameters[k]?.label||''));
    if(fixed&&key){const seconds=Number(fixed[1]),minute=/分针/.test(t.prompt),step=minute?300:5;
     if(seconds%step!==0)issues.push(t.id+': 此时'+(minute?'分针':'秒针')+'位于两个数字之间，不能问“指向数字几”；请改成可计算的累计时间或整刻读数');
     else if(t.ready?.[key]?.min===seconds&&t.ready?.[key]?.max===seconds){try{const actual=evalExpr(t.value,{[key]:seconds}),expected=((seconds/(minute?300:5))%12)||12;if(Math.abs(actual-expected)>1e-8)issues.push(t.id+': 指针位置的算式与表盘读数不一致，应从累计秒数计算')}catch{issues.push(t.id+': 指针位置的算式无法核算')}}
    }
   }
  }
  const pages=prompt.match(/([1-6一二两三四五六])\s*(?:个页面|页)/);
  if(pages&&!/[1-6]\s*[-–至]\s*[1-6]\s*页/.test(prompt)){const count=Number(pages[1]!.replace(/[一二两三四五六]/,x=>String(({一:1,二:2,两:2,三:3,四:4,五:5,六:6} as any)[x])));if(raw.modules?.length!==count)issues.push('用户明确要求'+count+'页，不能增加或减少页面');}
  if(issues.length)throw Error([...new Set(issues)].join('；'));return raw;
 };
 for(let attempt=0;attempt<3;attempt++){
  try{validate(v);break}
  catch(e){if(attempt===2)throw e;const repaired=await coursewareModel('design',{...input,previousOutput:v,validationIssues:[(e as Error).message]});v=repaired.output;metrics={...repaired.metrics,previousAttempt:metrics} as any}
 }
 if(!v||!Array.isArray(v.modules)||v.modules.length<1||v.modules.length>6||!Array.isArray(v.tasks)||!v.tasks.length||!v.parameters)throw Error('教学设计缺少互动页、参数或学习任务');
 for(const m of v.modules)if(!/^[a-z][a-z0-9_]{0,29}$/.test(m.id)||['title','goal','interaction','observable'].some(k=>typeof m[k]!=='string'||!m[k].trim()))throw Error('教学设计的页目标与互动边界不完整');
 const runtime:CoursewareDesign={engine:'sandbox',reason:'按原始创意生成独立互动模型',audience:String(v.grade||options.grade||'小学高年级'),knowledge:v.knowledgePointIds,objectives:v.learningObjectives,style:String(v.style||'清晰、童趣、主题图示突出'),modules:v.modules};
 return {title:String(v.title).slice(0,120),description:String(v.description).slice(0,1000),type:'interactive',subject:v.subject||options.subject||'综合',grade:runtime.audience,difficulty:'基础',knowledgePointIds:v.knowledgePointIds,learningObjectives:v.learningObjectives,creatorPrompt:prompt,parameters:v.parameters,board:{version:1,widgets:[{id:'course_note',kind:'note',title:'互动探索',text:'按页面说明动手操作，再完成下方学习任务。'}],tasks:v.tasks},runtime,interactions:['调整参数','拖动对象','观察变化','提交判断'],tasks:v.tasks.map((t:any)=>t.prompt),taskCount:v.tasks.length,components:['note'],limitations:[],theme:'探索紫',tutorEnabled:options.tutorEnabled!==false,cover:options.cover||{mode:'auto'},runtimeMetrics:[metrics]};
}
export function moduleDuplicatesGradedTasks(candidate:Pick<CoursewareModule,'html'|'js'>){
 const content=String(candidate.html||'')+' '+String(candidate.js||'');
 return /任务\s*[1-8一二三四五六七八]/.test(content)&&/完成[！!]|✅|class=["'](?:done|completed)|task-panel/.test(content);
}
export async function generateCourseware(plan:Plan,signal?:AbortSignal,hooks:RuntimeHooks={}){
 normalizeLikeTermPlan(plan.creatorPrompt||'',plan);
 const fixedIssues=dynamicFixedParameterIssues(plan);if(fixedIssues.length)throw Error(fixedIssues.join('；'));
 const savedPlan=plan;
 // Plans saved before the clock rule was introduced may contain a fractional
 // minute-hand position phrased as an exact dial numeral. Correct that one
 // unambiguous legacy shape before creating the graded asset.
 if(/钟表|钟面|表盘/.test(plan.creatorPrompt||'')){
  const key=Object.keys(plan.parameters||{}).find(k=>/totalSeconds|elapsedSeconds/i.test(k)||/累计秒数/.test((plan.parameters as any)?.[k]?.label||''));
  if(key&&Array.isArray(plan.board?.tasks)){
   const updated=plan.board.tasks.map((task:any)=>{
    const seconds=Number(task.prompt?.match(/(?:累计秒数为|经过)\s*(\d+)\s*秒/)?.[1]);
    if(!Number.isFinite(seconds)||seconds%300===0||task.kind!=='number'||!/分针指向数字几/.test(task.prompt||'')||task.ready?.[key]?.min!==seconds||task.ready?.[key]?.max!==seconds)return task;
    return {...task,prompt:`当累计秒数为${seconds}秒时，分针从12起走过多少小格？（可填小数）`,value:{op:'div',args:[{var:key},60]},explanation:`${seconds}秒=${Number((seconds/60).toFixed(4))}分，分针走过${Number((seconds/60).toFixed(4))}小格。`};
   });
   if(updated.some((task:any,i:number)=>task!==plan.board!.tasks[i]))plan={...plan,board:{...plan.board!,tasks:updated}};
  }
 }
 if(/钟表|钟面|表盘/.test(plan.creatorPrompt||'')&&/时分秒|时、分、秒/.test(plan.creatorPrompt||'')&&plan.board?.tasks&&!plan.board.tasks.some(t=>/时针|小时|整点|1时|一时/.test(t.prompt))&&plan.board.tasks.length<8){
  const ids=new Set(plan.board.tasks.map(t=>t.id));let id='clockHour';for(let i=2;ids.has(id);i++)id='clockHour'+i;
  const hourTask={id,prompt:'分针走完一圈，时针前进多少大格？',kind:'choice' as const,value:0,choices:['1大格','5大格','12大格','60大格'],answer:'1大格',explanation:'分针走完一圈是60分钟，也就是1小时；时针前进一大格。'};
  const tasks=[...plan.board.tasks,hourTask];
  plan={...plan,board:{...plan.board,tasks},tasks:tasks.map(t=>t.prompt),taskCount:tasks.length,learningObjectives:[...new Set([...(plan.learningObjectives||[]),'理解1时=60分，观察时针随分针进位'])],knowledgePointIds:[...new Set([...(plan.knowledgePointIds||[]),'时、分、秒的关系'])]};
 }
 const modules:CoursewareModule[]=[],metrics:any[]=[...(plan.runtimeMetrics||[])];let checks=0;
 for(const spec of plan.runtime!.modules){
  const domain=[spec.title,spec.goal,spec.interaction,spec.observable].join(' '),mathematics={motion:/转盘|轮盘/.test(domain)&&/转动|旋转|抽取|抽样/.test(domain),fraction:/蛋糕|披萨|比萨|圆片|巧克力|纸片/.test(domain)&&/等分|平均分|切|份/.test(domain),lever:/杠杆|力矩/.test(domain)&&/拖|调|力臂|支点/.test(domain),triangle:/三角形/.test(domain)&&/内角/.test(domain)&&/拖|顶点/.test(domain),clock:/时分秒|时、分、秒/.test(plan.creatorPrompt||'')&&/钟表|钟面|表盘/.test(plan.creatorPrompt||''),pythagoras:/勾股/.test(plan.creatorPrompt||'')&&/面积|正方形/.test(plan.creatorPrompt||'')&&/正方形|面积/.test(domain),tiling:/铺砖|铺地砖|砖块铺设/.test(domain+' '+(plan.creatorPrompt||'')),sourceContract:true,objectDrag:interactionIntent(plan.creatorPrompt||spec.interaction).objectDrag,tasks:plan.board?.tasks};
  const brief=executionBrief(plan.creatorPrompt||plan.description,spec,plan.parameters||{},plan.board?.tasks||[]);
  const promptProtocol=implementationProtocol(plan.creatorPrompt||'',spec);
  signal?.throwIfAborted();
  const hash=createHash('sha256').update(JSON.stringify({plan,spec})).digest('hex'),key='module:'+spec.id;
  const algebra=likeTermsModule(plan,spec);
  if(algebra){const verified=await verifyCoursewareModule(algebra,plan.parameters,{...mathematics,sourceContract:false});modules.push(algebra);checks+=verified.checks;await hooks.save?.(key,hash,'passed',{title:spec.title,module:algebra,checks:verified.checks,metrics:[],generator:'linear-like-terms'});continue}
  let cached=await hooks.load?.(key,hash);
  if(!cached&&savedPlan!==plan&&clockRescueModule(plan,spec)){
   const previousHash=createHash('sha256').update(JSON.stringify({plan:savedPlan,spec})).digest('hex');
   cached=await hooks.load?.(key,previousHash);
  }
  if(cached){const candidate=prepareCoursewareModule(cached.module||cached.candidate);if(candidate)try{const verified=await verifyCoursewareModule(candidate,plan.parameters,mathematics);modules.push(candidate);checks+=verified.checks;metrics.push(...(cached.metrics||[]));await hooks.save?.(key,hash,'passed',{title:spec.title,module:candidate,checks:verified.checks,metrics:cached.metrics||[],reused:true});continue}catch{
   const rescue=clockRescueModule(plan,spec)||mathematics.pythagoras&&pythagorasRescueModule(plan,spec);
   if(rescue)try{const verified=await verifyCoursewareModule(rescue,plan.parameters,{...mathematics,sourceContract:false,objectDrag:false});modules.push(rescue);checks+=verified.checks;await hooks.save?.(key,hash,'passed',{title:spec.title,module:rescue,checks:verified.checks,metrics:cached.metrics||[],rescue:'clock'});continue}catch{/* Keep normal generation available if rescue fails. */}
  }}
  await hooks.save?.(key,hash,'generating',{title:spec.title});
  const generationInput={prompt:plan.creatorPrompt,subject:plan.subject,plan:{title:plan.title,description:plan.description,grade:plan.grade,runtime:plan.runtime,parameters:plan.parameters,tasks:plan.board!.tasks},module:spec,executionBrief:brief,math:relevantMathModels(plan.creatorPrompt||''),protocol:promptProtocol,instruction:'只生成当前module，返回完整模块JSON。保持一页一个主场景；js尽量少于5000字符，CSS尽量少于1200字符，使用简洁SVG和1至4条有效检查。不要输出其他模块、参数、任务或重复说明。初始画面必须render；操作同时更新Studio.state和可见画面。'+(brief.requiredInteraction.objectDrag?'必须有data-drag对象与真实拖放结果。SVG或HTML坐标面加data-surface；拖动结束时用Studio.on(\"drag\",({id,x,y,phase})=>{})里的x/y与目标区域预设矩形边界比较，不能调用document.elementFromPoint或任何DOM API；至少一个目标区域标记data-drop-slot。':'')};
  generationInput.instruction+='Studio.render每次替换整个挂载容器的子内容。draw不得只输出SVG内部片段；每次必须输出完整svg及主图、读数、拖动目标和按钮。拖动坐标以data-surface为准，checks中的目标坐标须落在真实目标区域内。若x/y换算为可信参数，必须按参数的min/max先缩放或钳制，绝不能把画布像素差直接作为0–100等有限状态。checks按给定顺序在同一页面执行；同一对象第一次被吸引、放入或选中后，第二条检查不得再假定它未操作。优先给每个主操作一条能改变可信状态的检查，重置检查必须在已有非初始状态后执行。正式学习任务和完成判定由平台单独展示与评价；模块只画实验场景、操作提示和即时现象反馈，不得另画带“任务1/任务2/完成”状态的伪任务面板。';
  const attempts:{kind:'initial'|'repair'|'regenerate';durationMs:number;passed:boolean;failure?:FailureKind}[]=[];
  const reportQuality=()=>console.info(JSON.stringify({event:'courseware_quality',phase:'generate',moduleId:spec.id,...qualitySummary(attempts)}));
  let result:Awaited<ReturnType<typeof coursewareModel>>;
  const modelStarted=Date.now();
  try{result=await coursewareModel('generate',generationInput,signal)}
  catch(error){
   const kind=classifyCoursewareFailure(error);attempts.push({kind:'initial',durationMs:Date.now()-modelStarted,passed:false,failure:kind});
   if(!/输出被截断/.test(String((error as Error).message))){await hooks.save?.(key,hash,'failed',{title:spec.title,error:String((error as Error).message),failureKind:kind,quality:qualitySummary(attempts)});reportQuality();throw error}
   await hooks.save?.(key,hash,'repairing',{title:spec.title,error:'页面代码输出被截断，正在进行一次精简重生成',failureKind:kind,quality:qualitySummary(attempts)});
   try{result=await coursewareModel('generate',{...generationInput,compactOutput:true,instruction:'重新生成同一页的完整模块。上次输出达到上限；仅保留核心教学场景与真实交互，JS不超过4500字符、CSS不超过800字符，html使用短骨架，检查最多3条。不得删掉用户明确的操作或状态联动。'},signal)}
   catch(retryError){const failureKind=classifyCoursewareFailure(retryError);attempts.push({kind:'regenerate',durationMs:Date.now()-modelStarted-attempts[0]!.durationMs,passed:false,failure:failureKind});await hooks.save?.(key,hash,'failed',{title:spec.title,error:String((retryError as Error).message),failureKind,quality:qualitySummary(attempts)});reportQuality();throw retryError}
  }
  const moduleMetrics=[result.metrics];metrics.push(result.metrics);let module=prepareCoursewareModule(result.output.module||result.output);
  const validateCandidate=async(candidate:CoursewareModule)=>{if(!candidate||candidate.id!==spec.id)throw Error('互动页编号与方案不一致');if(moduleDuplicatesGradedTasks(candidate))throw Error('互动页内重复绘制了按操作次数判定完成的任务面板；正式任务由平台独立评价，请保留实验场景和真实现象反馈');return verifyCoursewareModule(candidate,plan.parameters,mathematics)};
  await hooks.save?.(key,hash,'generating',{title:spec.title,candidate:module,metrics:moduleMetrics});
  let attemptStart=Date.now();
  try{const verified=await validateCandidate(module);checks+=verified.checks;attempts.push({kind:attempts.length?'regenerate':'initial',durationMs:result.metrics.durationMs+Date.now()-attemptStart,passed:true});}
  catch(error){
   const firstKind=classifyCoursewareFailure(error);attempts.push({kind:attempts.length?'regenerate':'initial',durationMs:result.metrics.durationMs+Date.now()-attemptStart,passed:false,failure:firstKind});
   await hooks.save?.(key,hash,'repairing',{title:spec.title,candidate:module,error:String((error as Error).message),failureKind:firstKind,metrics:moduleMetrics});
   const visualRescue=mathematics.pythagoras&&/正方形|SVG|三角形|标签|画布|图形|裁切|覆盖/.test(String((error as Error).message))?pythagorasRescueModule(plan,spec):null;
   if(visualRescue){const verified=await verifyCoursewareModule(visualRescue,plan.parameters,{...mathematics,sourceContract:false,objectDrag:false});attempts.push({kind:'regenerate',durationMs:0,passed:true});modules.push(visualRescue);checks+=verified.checks;await hooks.save?.(key,hash,'passed',{title:spec.title,module:visualRescue,checks:verified.checks,metrics:moduleMetrics,quality:qualitySummary(attempts),rescue:'pythagoras-geometry'});reportQuality();continue}
   let repaired=false,lastError=error;
   if(recoveryDecision(error)==='repair'||!!clockRescueModule(plan,spec)){
    attemptStart=Date.now();
    try{result=await coursewareModel('repair',{prompt:plan.creatorPrompt,subject:plan.subject,plan:{parameters:plan.parameters,runtime:plan.runtime},module:spec,executionBrief:brief,instruction:'仅修复当前页面，保留页面id。js必须通过Studio.on注册事件、Studio.render输出HTML；不返回设计方案、模块摘要或代码占位。',previousOutput:module,validationIssues:[(error as Error).message],failureKind:firstKind,protocol:promptProtocol},signal)}
    catch(modelError){const failureKind=classifyCoursewareFailure(modelError);attempts.push({kind:'repair',durationMs:Date.now()-attemptStart,passed:false,failure:failureKind});await hooks.save?.(key,hash,'failed',{title:spec.title,candidate:module,error:String((modelError as Error).message),failureKind,quality:qualitySummary(attempts),metrics:moduleMetrics});reportQuality();throw modelError}
    metrics.push(result.metrics);moduleMetrics.push(result.metrics);module=prepareCoursewareModule(result.output.module||result.output);
    await hooks.save?.(key,hash,'repairing',{title:spec.title,candidate:module,metrics:moduleMetrics});
    try{const verified=await validateCandidate(module);checks+=verified.checks;attempts.push({kind:'repair',durationMs:Date.now()-attemptStart,passed:true});repaired=true;}
    catch(repairError){lastError=repairError;const kind=classifyCoursewareFailure(repairError);attempts.push({kind:'repair',durationMs:Date.now()-attemptStart,passed:false,failure:kind});await hooks.save?.(key,hash,'repairing',{title:spec.title,candidate:module,error:String((repairError as Error).message),failureKind:kind,metrics:moduleMetrics});}
   }
   if(!repaired){
    const rescue=clockRescueModule(plan,spec)||mathematics.pythagoras&&pythagorasRescueModule(plan,spec);
    if(rescue){const verified=await verifyCoursewareModule(rescue,plan.parameters,{...mathematics,sourceContract:false,objectDrag:false});module=rescue;checks+=verified.checks;attempts.push({kind:'regenerate',durationMs:0,passed:true});await hooks.save?.(key,hash,'repairing',{title:spec.title,candidate:module,metrics:moduleMetrics,rescue:'known-safe'});}
    else{
     const history=attempts.flatMap(a=>a.failure?[a.failure]:[]);
     if(recoveryDecision(lastError,history)==='stop'){await hooks.save?.(key,hash,'failed',{title:spec.title,candidate:module,error:String((lastError as Error).message),failureKind:classifyCoursewareFailure(lastError),quality:qualitySummary(attempts),metrics:moduleMetrics});reportQuality();throw lastError}
     attemptStart=Date.now();
     await hooks.save?.(key,hash,'repairing',{title:spec.title,error:String((lastError as Error).message),failureKind:classifyCoursewareFailure(lastError),metrics:moduleMetrics,freshStart:true});
     try{result=await coursewareModel('generate',{prompt:plan.creatorPrompt,subject:plan.subject,plan:{title:plan.title,description:plan.description,grade:plan.grade,runtime:plan.runtime,parameters:plan.parameters,tasks:plan.board!.tasks},module:spec,executionBrief:brief,math:relevantMathModels(plan.creatorPrompt||''),protocol:promptProtocol,freshStart:true,validationIssues:[(lastError as Error).message],instruction:'从确认方案重新生成当前页面。旧代码被隔离工作器拒绝，请只使用Studio SDK与字符串SVG。'},signal)}
     catch(modelError){const failureKind=classifyCoursewareFailure(modelError);attempts.push({kind:'regenerate',durationMs:Date.now()-attemptStart,passed:false,failure:failureKind});await hooks.save?.(key,hash,'failed',{title:spec.title,candidate:module,error:String((modelError as Error).message),failureKind,quality:qualitySummary(attempts),metrics:moduleMetrics});reportQuality();throw modelError}
     moduleMetrics.push(result.metrics);metrics.push(result.metrics);module=prepareCoursewareModule(result.output.module||result.output);
     await hooks.save?.(key,hash,'repairing',{title:spec.title,candidate:module,metrics:moduleMetrics,freshStart:true});
     try{const verified=await validateCandidate(module);checks+=verified.checks;attempts.push({kind:'regenerate',durationMs:Date.now()-attemptStart,passed:true});}
     catch(freshError){
      const freshKind=classifyCoursewareFailure(freshError);
      attempts.push({kind:'regenerate',durationMs:Date.now()-attemptStart,passed:false,failure:freshKind});
      // One final, scoped repair can fix a reintroduced unsafe API or a
      // demonstrably wrong sequential check. It still runs the full validator.
      if((freshKind==='unsafe'||freshKind==='interaction')&&attempts.length===3){
       await hooks.save?.(key,hash,'repairing',{title:spec.title,candidate:module,error:String((freshError as Error).message),failureKind:freshKind,metrics:moduleMetrics});
       attemptStart=Date.now();
       try{
        const finalInstruction=freshKind==='unsafe'?'最后一次局部修复：只移除不安全的DOM/浏览器调用，使用Studio SDK事件与完整render；保留当前教学操作和状态关系。':'最后一次局部修复：依据错误中的操作前后可信状态修正真实交互或checks。checks顺序执行；同一对象拖到同一位置两次若状态不变，不能把第二次写成再次增加。改用不同对象或不同目标验证新变化，或让检查覆盖另一个有效操作；保持已经正确的画面和教学内容。';
        const finalResult=await coursewareModel('repair',{prompt:plan.creatorPrompt,subject:plan.subject,plan:{parameters:plan.parameters,runtime:plan.runtime},module:spec,executionBrief:brief,previousOutput:module,validationIssues:[(freshError as Error).message],failureKind:freshKind,protocol:promptProtocol,instruction:finalInstruction},signal);
        moduleMetrics.push(finalResult.metrics);metrics.push(finalResult.metrics);
        module=prepareCoursewareModule(finalResult.output.module||finalResult.output);
        const verified=await validateCandidate(module);checks+=verified.checks;
        attempts.push({kind:'repair',durationMs:Date.now()-attemptStart,passed:true});
        await hooks.save?.(key,hash,'repairing',{title:spec.title,candidate:module,metrics:moduleMetrics});
       }catch(finalError){const finalKind=classifyCoursewareFailure(finalError);attempts.push({kind:'repair',durationMs:Date.now()-attemptStart,passed:false,failure:finalKind});await hooks.save?.(key,hash,'failed',{title:spec.title,candidate:module,error:String((finalError as Error).message),failureKind:finalKind,quality:qualitySummary(attempts),metrics:moduleMetrics});reportQuality();throw finalError}
      }else{await hooks.save?.(key,hash,'failed',{title:spec.title,candidate:module,error:String((freshError as Error).message),failureKind:freshKind,quality:qualitySummary(attempts),metrics:moduleMetrics});reportQuality();throw freshError}
     }
    }
   }
  }
  reportQuality();
  modules.push(module);await hooks.save?.(key,hash,'passed',{title:spec.title,module,checks:module.checks.length,metrics:moduleMetrics,quality:qualitySummary(attempts)});
 }
 const courseware={version:1 as const,engine:'sandbox' as const,modules,verification:{static:true,browser:true,checkedAt:new Date().toISOString(),checks}};
 const issues=coursewareIssues(courseware);if(issues.length)throw Error(issues.join('；'));
 return {...plan,courseware,runtimeMetrics:metrics};
}
function isTaskEdit(contract:ReturnType<typeof editContract>){return !contract.target.startsWith('module:')&&(contract.target.startsWith('task:')||/学习任务|评价|题目|作答|反馈/.test(contract.category));}
const taskText=(value:string)=>value.replace(/[\s，。？?！!：:、“”"'（）()]/g,'').toLowerCase();
export function removeNamedCoursewareTask(asset:any,instruction:string){
 const contract=editContract(instruction),goal=contract.goal;
 if(!isTaskEdit(contract)||!/^(?:请|把|将|只|仅|我要|我想)?\s*(?:取消|删除|移除)(?:学习)?任务/.test(goal))return null;
 const tasks=asset.definition?.board?.tasks;
 if(!Array.isArray(tasks)||tasks.length<2)throw Error('至少保留一项可完成的学习任务，请先添加替代任务。');
 const named=goal.replace(/^(?:请|把|将|只|仅|我要|我想)?\s*(?:取消|删除|移除)(?:学习)?任务\s*[：:]?\s*/,'').trim();
 const name=taskText(named),matches=tasks.filter((t:any)=>contract.taskId?t.id===contract.taskId:name.length>=6&&(taskText(t.prompt).includes(name)||name.includes(taskText(t.prompt))));
 if(matches.length!==1)throw Error(matches.length?'找到多项相似任务，请在“修改对象”中选择具体任务。':'未找到要取消的任务，请在“修改对象”中选择具体任务。');
 const next=structuredClone(asset),removed=matches[0].id;
 next.definition.board.tasks=next.definition.board.tasks.filter((t:any)=>t.id!==removed);
 if(Array.isArray(next.definition.board.steps)){
  next.definition.board.steps=next.definition.board.steps.map((step:any)=>({...step,tasks:step.tasks.filter((id:string)=>id!==removed)}));
  if(next.definition.board.steps.some((step:any)=>!step.tasks.length))throw Error('该任务是某一步唯一任务，请先为该步骤添加替代任务。');
 }
 next.definition.learning_tasks=next.definition.board.tasks.map((t:any)=>t.prompt);
 next.definition.constraints.taskCount=next.definition.board.tasks.length;
 return next;
}
export async function editCourseware(asset:any,instruction:string,signal?:AbortSignal){
 const startedAt=Date.now();
 const rawInstruction=instruction;
 // Explicit task removal is a structural edit. Resolve it against existing
 // task prompts before asking a model to rewrite any page or evaluation rule.
 const removal=removeNamedCoursewareTask(asset,instruction);
 if(removal)return removal;
 const refined=await coursewareModel('edit',{refineEdit:true,subject:asset.subject,originalInstruction:instruction,current:{title:asset.title,description:asset.description,parameters:asset.definition.parameters,tasks:asset.definition.board.tasks,modules:asset.definition.courseware.modules}},signal);
 const proposal=refined.output;
 const optimized=typeof proposal?.instruction==='string'&&proposal.instruction.trim()&&proposal.instruction.length<=4000?proposal.instruction.trim():null;
 const acceptance=Array.isArray(proposal?.acceptance)?proposal.acceptance.filter((x:any)=>typeof x==='string'&&x.trim()&&x.length<=500).slice(0,8):[];
 // Refinement is advisory: malformed optional prose must not block a valid edit.
 // Execution still retains the original requirement and all runtime gates.
 instruction=rawInstruction+(optimized?'\nAI完善后的执行要求：'+optimized:'')+'\n验收条件：'+(acceptance.length?acceptance.join('；'):'逐项落实原始修改要求；实际操作后画面与状态同步变化，边界与重置可正常运行。');
 return applyCoursewareEdit(asset,instruction,signal,startedAt);
}
export async function applyCoursewareEdit(asset:any,instruction:string,signal?:AbortSignal,startedAt=Date.now()){
 const c=asset.definition.courseware,taskMatch=instruction.match(/task:([A-Za-z][A-Za-z0-9_]{0,29})/);
 const contract=editContract(instruction);
 if(!taskMatch&&isTaskEdit(contract)){
  const input={subject:asset.subject,instruction,currentTasks:asset.definition.board.tasks,parameters:asset.definition.parameters,protocol:coursewareProtocol};
  let result=await coursewareModel('edit',input,signal);
  for(let attempt=0;attempt<2;attempt++){
   try{
    const tasks=result.output?.tasks;
    if(!Array.isArray(tasks)||tasks.length<1||tasks.length>8||new Set(tasks.map((t:any)=>t?.id)).size!==tasks.length)throw Error('任务修改未返回1至8项编号唯一的完整任务');
    const cleaned=tasks.map((raw:any)=>{const task=structuredClone(raw);for(const key of ['unit','label','title','description'])delete task[key];for(const key of ['right','target','requireSign','choices','answer','explanation','ready'])if(task[key]===null)delete task[key];if(task.kind!=='choice'){delete task.choices;delete task.answer}if(task.kind!=='compare')delete task.right;task.value=normalizeCoursewareExpression(task.value);if(task.right!==undefined)task.right=normalizeCoursewareExpression(task.right);const issue=validateCoursewareTask(task,asset.definition.parameters);if(issue)throw Error(issue);return task});
    const next=structuredClone(asset);next.definition.board.tasks=cleaned;next.definition.learning_tasks=cleaned.map((t:any)=>t.prompt);next.definition.constraints.taskCount=cleaned.length;
    // A task edit must remain inside the assessment layer, never replace a
    // working module or silently drop unrelated tasks.
    if(/(?:一项|一个|一道|某项|其中一项)(?:学习)?任务/.test(contract.goal)&&!/新增|添加|删除|取消|移除/.test(contract.goal)){
     const previous=asset.definition.board.tasks;
     if(cleaned.length!==previous.length||cleaned.filter((t:any,i:number)=>t.id!==previous[i]?.id||JSON.stringify(t)!==JSON.stringify(previous[i])).length!==1)throw Error('要求只修改一项任务，但其他任务也发生变化');
    }
    verifyTaskEdit(asset,next,instruction);
    if(JSON.stringify(cleaned)===JSON.stringify(asset.definition.board.tasks))throw Error('修改后学习任务没有变化');
    return next;
   }catch(error){if(attempt)throw error;result=await coursewareModel('edit',{...input,previousOutput:result.output,validationIssues:[(error as Error).message],repairLimit:'仅修复任务数组一次，不修改互动页面或现有正常任务'},signal)}
  }
 }
 if(taskMatch){
  const prior=asset.definition.board.tasks.find((t:any)=>t.id===taskMatch[1]);if(!prior)throw Error('要修改的任务不存在');
  const input={subject:asset.subject,instruction,currentTask:prior,parameters:asset.definition.parameters,protocol:coursewareProtocol,instructionContract:'仅返回{task:原id的完整任务}，修改实际题型或评价时须更新value/right/choices/answer；保留其他任务。二元算式add/sub/mul/div的args必须恰为2项，三数乘法使用嵌套mul。'};
  let result=await coursewareModel('edit',input,signal),task:any;
  for(let attempt=0;attempt<2;attempt++){
   try{const raw=result.output.task;if(raw?.id!==prior.id)throw Error('任务修改未保留原编号');
    const goal=editContract(instruction).goal,keepRules=wordingOnlyEdit(goal)||preserveTaskRules(goal)&&!requiresTaskRuleChange(goal);
    task=keepRules?{...prior,prompt:raw.prompt||prior.prompt,explanation:raw.explanation??prior.explanation}:structuredClone(raw);
    if(!keepRules){for(const k of ['unit','label','title','description'])delete task[k];for(const k of ['right','target','requireSign','choices','answer','explanation','ready'])if(task[k]===null)delete task[k];if(task.kind!=='choice'){delete task.choices;delete task.answer;}if(task.kind!=='compare')delete task.right;}
    task.value=normalizeCoursewareExpression(task.value);if(task.right!==undefined)task.right=normalizeCoursewareExpression(task.right);
    const error=validateCoursewareTask(task,asset.definition.parameters);if(error)throw Error(error);break;
   }catch(error){if(attempt)throw error;result=await coursewareModel('edit',{...input,previousOutput:result.output,validationIssues:[(error as Error).message],repairLimit:'只修复本任务一次，保留用户要求和原id'},signal);}
  }
  const next=structuredClone(asset);next.definition.board.tasks=next.definition.board.tasks.map((t:any)=>t.id===prior.id?task:t);next.definition.learning_tasks=next.definition.board.tasks.map((t:any)=>t.prompt);return next;
 }
 const match=instruction.match(/module:([a-z][a-z0-9_]{0,29})/),number=instruction.match(/第\s*([1-6一二三四五六])\s*页/);
 const index=match?c.modules.findIndex((m:any)=>m.id===match[1]):number?Number(number[1]!.replace(/[一二三四五六]/,x=>String('一二三四五六'.indexOf(x)+1)))-1:c.modules.length===1?0:-1;
 if(index<0||index>=c.modules.length)throw Error('请选择要修改的互动页面，或在要求中写“第1页”等页码');
 const original=c.modules[index],editStarted=startedAt,brief=executionBrief(asset.description+'；'+instruction,{id:original.id,title:original.title,goal:original.goal,interaction:instruction,observable:original.goal},asset.definition.parameters,asset.definition.board.tasks);
 let result=await coursewareModel('edit',{subject:asset.subject,instruction,currentModule:original,executionBrief:brief,parameters:asset.definition.parameters,tasks:asset.definition.board.tasks,protocol:coursewareProtocol},signal);
 let next=prepareCoursewareModule(result.output.module||result.output);
 const domain=original.title+' '+original.goal,mathematics={motion:/转盘|轮盘/.test(domain)&&/转动|旋转|抽取|抽样/.test(domain),fraction:/蛋糕|披萨|比萨|圆片|巧克力|纸片/.test(domain)&&/等分|平均分|切|份/.test(domain),lever:/杠杆|力矩/.test(domain),triangle:/三角形/.test(domain)&&/内角/.test(domain),tiling:/铺砖|铺地砖|砖块铺设/.test(domain+' '+asset.title),sourceContract:/data-model/.test(original.js)&&/data-state-value/.test(original.js),objectDrag:interactionIntent(instruction).objectDrag,tasks:asset.definition.board.tasks};
 const attempts:{kind:'initial'|'repair'|'regenerate';durationMs:number;passed:boolean;failure?:FailureKind}[]=[],failures:FailureKind[]=[];let repaired=false,attemptStart=editStarted,localAttempted=false;
 for(let attempt=0;attempt<3;attempt++){
  try{if(!next||next.id!==original.id)throw Error('修改不能改变页面编号');if(JSON.stringify([next.html,next.css,next.js])===JSON.stringify([original.html,original.css,original.js]))throw Error('修改未改变页面或交互代码，旧作品已保留');await verifyCoursewareModule(next,asset.definition.parameters,mathematics);attempts.push({kind:attempt===0?'initial':localAttempted&&attempt===1?'repair':'regenerate',durationMs:Date.now()-attemptStart,passed:true});repaired=true;break}
  catch(error){const kind=classifyCoursewareFailure(error);attempts.push({kind:attempt===0?'initial':localAttempted&&attempt===1?'repair':'regenerate',durationMs:Date.now()-attemptStart,passed:false,failure:kind});const decision=recoveryDecision(error,failures);failures.push(kind);if(attempt===2||decision==='stop'){console.info(JSON.stringify({event:'courseware_quality',phase:'edit',...qualitySummary(attempts)}));throw error}
   const common={subject:asset.subject,instruction,currentModule:original,executionBrief:brief,parameters:asset.definition.parameters,tasks:asset.definition.board.tasks,protocol:coursewareProtocol,validationIssues:[(error as Error).message],failureKind:kind};
   attemptStart=Date.now();
   if(decision==='repair'&&!localAttempted){localAttempted=true;result=await coursewareModel('repair',{...common,previousOutput:next,repairContract:'只修复所选页面。保留用户目标和页面id；交互断言与真实状态变化一致，不能只新增隐藏文字通过。'},signal)}
   else result=await coursewareModel('edit',{...common,freshStart:true,repairContract:'从原始页面和用户要求重新实现本页。抛弃此前失败代码；每个按钮与滑条共用状态。先用默认状态逐步演算checks，选择确实改变读数的操作，保留原页面编号与教学主题。'},signal);
   next=prepareCoursewareModule(result.output.module||result.output);
  }
 }
 if(!repaired)throw Error('本次修改未通过独立验收，旧版本已保留');
 console.info(JSON.stringify({event:'courseware_quality',phase:'edit',...qualitySummary(attempts)}));
 const updated=structuredClone(asset);updated.definition.courseware.modules[index]=next;updated.definition.courseware.verification={static:true,browser:true,checkedAt:new Date().toISOString(),checks:next.checks.length};return updated;
}
