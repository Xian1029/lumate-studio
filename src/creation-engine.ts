import {generateCourseware,type RuntimeHooks} from './courseware-ai.js';
import {coursewareIssues,coursewareDesignIssues,type CoursewareDesign,type CoursewarePackage} from './courseware-runtime.js';
import {interactionIntentIssues} from './interaction-intent.js';
import {fractionObject} from './fraction-objects.js';
import {fractionFood,wantsFractionFood} from './pizza-course.js';
import {conceptLabCatalog} from './concept-lab.js';
import {usesAnimationSkills,skillsJSON} from './creation-skills.js';
import {missingStoryboardStages} from './storyboard-validation.js';
import {assertSpecialistCompatibility} from './creation-capabilities.js';
import {animationFitIssues,wantsAnimation,normalizeLoopObservation} from './animation-engine.js';
import {creationKnowledgePoints,knowledgePointLabel} from './creation-knowledge.js';
import {modelRequest} from './model-transport.js';
import {validCover,type CoverChoice} from './cover-art.js';
import {graphicDraft,graphicProtocol,wantsRationalArithmetic,wantsPairedNumberLine,type GraphicBoard} from './graphic-engine.js';
import {validateAsset} from './asset-schema.js';
import {catalog,sceneTypes,inferScene,sampleQuestions,type Scene,type Question,type Parameter} from './scene-catalog.js';
import {isDeepStrictEqual} from 'node:util';
export type {Scene} from './scene-catalog.js';
export type Source='REAL_AI'|'TEMPLATE'|'MOCK_TEST';
export type Plan={title:string;description:string;type:Scene;subject:string;grade:string;difficulty:string;learningObjectives:string[];knowledgePointIds:string[];interactions:string[];tasks:string[];components:string[];limitations:string[];taskCount:number;theme:string;taskSelectionLocked?:boolean;storyboard?:{title:string;visual:string;change:string;learning:string}[];creatorPrompt?:string;parameters?:Record<string,Parameter>;questions?:Question[];board?:GraphicBoard;tutorEnabled?:boolean;cover?:CoverChoice;runtime?:CoursewareDesign;courseware?:CoursewarePackage;runtimeMetrics?:any[]};
const unsupported=/多人|联机|任意物理|流体|射击|上传脚本|执行代码|自定义3D/i;
export function unsafeCreationContent(value:unknown){if(value&&typeof value==='object'&&(value as any).definition?.courseware){const a=value as any;if(coursewareIssues(a.definition.courseware).length)return true;value={...a,definition:{...a.definition,courseware:undefined}}}return /<\s*(script|iframe|object|embed)\b|javascript\s*:|data\s*:\s*text\/html|onerror\s*=|https?:\/\//i.test(JSON.stringify(value))}
export function draftPlan(prompt:string,options:any={}):Plan{
 if(unsupported.test(prompt))throw new Error('当前不支持任意脚本、多人联机或复杂流体仿真。可选择几何、函数、电路等实验，或将主题设计成知识问答。');
 const type=inferScene(prompt,options.type),engine=catalog[type];assertSpecialistCompatibility(prompt,type);
 const graphic=type==='interactive'?graphicDraft(prompt):null;
 const fraction=wantsFractionFood(prompt),food=fractionFood(prompt),foodNoun=fractionObject({food}).label;
 const modelWidget=graphic?.board.widgets.find(w=>w.kind==='concept_lab');const model=modelWidget&&'model' in modelWidget?modelWidget.model:undefined,modelMeta=model?conceptLabCatalog[model]:null;
 const count=Math.min(8,Math.max(1,Number(prompt.match(/([一二三四五六七八1-8])[道关题]/)?.[1]?.replace(/[一二三四五六七八]/,x=>String('一二三四五六七八'.indexOf(x)+1)))||3));
 const limitations=type==='interactive'&&/(音效|配乐|背景音乐|音乐)/.test(prompt)?[...engine.limitations,'当前动画播放器仅生成受控二维画面，不生成音效或背景音乐。']:engine.limitations;
 return {title:options.title||(type==='quiz'?'基础科学问答示例':graphic?.board.animation?'教学动画创作':modelMeta?modelMeta.title:engine.label+'创作'),description:prompt.slice(0,300),creatorPrompt:prompt.slice(0,1000),type,subject:options.subject||modelMeta?.subject||engine.subject,grade:options.grade||(['lever','function','circuit'].includes(type)||modelMeta?.subject==='化学'||modelMeta?.subject==='物理'?'初中':'小学'),difficulty:options.difficulty||'基础',learningObjectives:fraction?['理解平均分与整体的关系',`通过取放${foodNoun}块认识分子与分母`]:modelMeta?[`观察${modelMeta.label}中的关键变化`,`依据${modelMeta.label}的画面与说明完成判断`]:graphic?.board.animation?['按阶段观察动画中的变化过程','结合图形与说明完成知识判断']:engine.tasks,knowledgePointIds:type==='interactive'&&wantsRationalArithmetic(prompt)?['有理数加法法则','同号两数相加','异号两数相加','相反数的加法性质','加法交换律与结合律','有理数减法转化为加法']:modelMeta?modelMeta.knowledge:type==='interactive'?creationKnowledgePoints({type,board:graphic?.board}):[engine.label],interactions:type==='quiz'?['选择答案','查看解析']:['调整参数','预测结果','查看反馈'],tasks:engine.tasks,components:engine.components,limitations,taskCount:type==='quiz'?sampleQuestions.length:count,theme:'探索蓝',tutorEnabled:options.tutorEnabled!==false,cover:options.cover||{mode:'auto'},parameters:graphic?.parameters||structuredClone(engine.parameters),...(graphic?{board:graphic.board,tasks:graphic.board.tasks.map(t=>t.prompt),taskCount:graphic.board.tasks.length}:{}),...(type==='quiz'?{questions:structuredClone(sampleQuestions)}:{})};
}
const staleAnimationPlan=/回看动画示例后|过程对象|观察图形|待补充|下一步需要完善|根据动画内容作答|选择下一步需要完善的内容/;
export function refreshStaleAnimationPlan(plan:Plan,prompt:string):Plan|null{
 if(plan.runtime?.engine==='sandbox')return null;
 if(plan.type!=='interactive'||(!wantsAnimation(prompt)&&!wantsPairedNumberLine(prompt))||(!staleAnimationPlan.test(JSON.stringify({tasks:plan.tasks,board:plan.board,objectives:plan.learningObjectives}))&&!(wantsPairedNumberLine(prompt)&&!plan.board?.widgets.some(w=>w.kind==='number_line_pair'))))return null;
 const fresh=draftPlan(prompt,{type:'interactive',title:plan.title,grade:plan.grade,subject:plan.subject,difficulty:plan.difficulty,tutorEnabled:plan.tutorEnabled,cover:plan.cover});
 return {...plan,...fresh,knowledgePointIds:creationKnowledgePoints({...plan,board:fresh.board}),title:plan.title||fresh.title,grade:plan.grade||fresh.grade,subject:plan.subject||fresh.subject,difficulty:plan.difficulty||fresh.difficulty,tutorEnabled:plan.tutorEnabled,cover:plan.cover||fresh.cover};
}
export function assetFromPlan(plan:Plan){
 const definition={scene:plan.type,cover:plan.cover||{mode:'auto'},tutor:{enabled:plan.tutorEnabled!==false},components:catalog[plan.type].components.map((type,i)=>({type,id:`component_${i+1}`})),parameters:plan.parameters||catalog[plan.type].parameters,constraints:{presentation:plan.creatorPrompt?.startsWith('【教学动画】')?'animation':'courseware',...(plan.runtime?{runtime:'sandbox'}:{}),taskCount:plan.type==='interactive'?plan.board?.tasks.length:plan.type==='quiz'?plan.questions?.length:plan.taskCount},interactions:['parameter_changed','option_selected','prediction_submitted'],learning_tasks:plan.tasks,validation_rules:{kind:plan.type},feedback_rules:{kind:'rule'},...(plan.type==='interactive'?{board:plan.board}:{}),...(plan.courseware?{courseware:plan.courseware}:{}),...(plan.type==='quiz'?{questions:plan.questions}:{})};
 const asset={title:plan.title,description:plan.description,subject:plan.subject,grade:plan.grade,difficulty:plan.difficulty,type:plan.type,knowledgePointIds:creationKnowledgePoints(plan),learningObjectives:plan.learningObjectives,definition};
 if(plan.type!=='interactive')for(const [key,p] of Object.entries(definition.parameters)){const limit=catalog[plan.type].parameters[key];if(!limit||![p.min,p.max,p.default].every(Number.isInteger)||p.min<limit.min||p.max>limit.max)throw new Error('课件参数超出受支持范围')}
 const verdict=validateAsset(asset);if(!verdict.ok||unsafeCreationContent(asset))throw new Error(`课件校验失败：${verdict.error||'含不安全内容'}`);return asset;
}
export const creationGenerationTimeoutMs=process.env.CREATION_SKILLS_URL?180000:90000;
export function modelTimeoutMs(configured:number,override?:number){return Math.max(1000,Math.min(120000,override??configured))}
export function normalizeCreationError(error:unknown){const e=error as {name?:string;message?:string};const message=String(e?.message||'');if(e?.name==='AbortError'||/This operation was aborted|signal is aborted|aborted without reason/i.test(message))return `AI 请求超时（最长等待 ${creationGenerationTimeoutMs/1000} 秒）。创意仍在输入框中，尚未生成方案，可以稍后重试。`;if(/fetch failed|ECONNRESET|ECONNREFUSED|ENOTFOUND|EAI_AGAIN|ETIMEDOUT/i.test(message))return 'AI 服务连接失败。创意仍在输入框中，尚未生成方案；请检查模型连接后重试。';return message.slice(0,300)||'课件生成失败，请检查创意边界后重试。'}
export async function modelJSON(kind:string,input:unknown,signal?:AbortSignal,timeoutOverrideMs?:number):Promise<any>{if(usesAnimationSkills(input))return skillsJSON(kind,input,signal);const key=process.env.AI_API_KEY;if(!key&&!process.env.CREATION_SKILLS_URL)throw new Error('未配置 AI Key，请在管理员 AI 设置中启用模型服务');const i=input as any,graphic=i?.type==='interactive'||i?.plan?.type==='interactive'||i?.current?.type==='interactive';const graphicSystem=kind==='generate_creation_plan'?'你是中文图形互动课件规划器。只输出JSON，字段title、description、type（固定interactive）、subject、grade、difficulty、learningObjectives、knowledgePointIds。knowledgePointIds 必须是从原始创意提取的1至8个具体学科概念，使用中文可读名称，禁止输出 physics.xxx 形式的英文编码或内部标识；区分课件呈现方式与教学知识点；不得写自由组合动画、互动课件等形式名，也不得写未教学或未评价的章节内容。若input.prompt明确选择【教学动画】，额外输出storyboard数组（2至6段），每段严格含title（40字内）、visual（画面对象与布局）、change（这一段可见的变化）、learning（变化如何支持具体教学目标），其余字段240字内。不要以物体无意义循环移动代替教学过程。第一步只规划，不输出parameters或board，也不输出问答。':'你是图形课件设计器。优先实现用户要求的具体对象、操作和学习目标，不能只改标题套用输入示例。要求拖动披萨时必须使用pizza_fraction，不能改为分数比较条；未支持的操作明确返回错误。只输出JSON，根字段title、description、type（固定interactive）、subject、grade、difficulty、parameters、board。board严格包含version:1、widgets、tasks。遵循input.engine.graphicProtocol。若任务包含target，必须原样保留这些任务id、value、right、requireSign、target及参数范围，不得改写已确认的边界。以input.plan.creatorPrompt中的原始创意要求为最高优先级；description只是摘要，不能覆盖或遗漏原始要求。先按原始创意拆分不同知识目标和动画阶段，再生成匹配的对象、运动、说明和判断题。若input.plan含storyboard，必须逐段实现其中画面和变化，stages保留对应title；每段的图形对象和关键帧应支持该段教学目标，文字说明不能替代缺少的画面。文字不与图形叠放，布局留出空白，每段聚焦一个变化。对有理数范围扩展与天平比较的组合，先用number_line说明自然数、整数、有理数范围扩展，再用balance_beam、支点和两侧同种等质量物品表示正数量比较；更多物品的一侧按示意规律下沉，不能把负数/分数画成可称量物，不能输出无关的孤立圆形或数值，也不能保留“过程对象/观察图形/待补充”等占位标签或通用问题。每个重要图形都要能对应原始创意。以已确认input.plan里的parameters和board为起点，保留已确认任务边界；确保所有变量引用完整。串联电流与电压关系主题必须包含series_circuit组件以及voltage、resistance1、resistance2三个参数，使用div安全表达式生成随参数变化的数值任务；仅方向箭头不能解释电阻和分压的因果关系。支持温度计、数轴、双球数轴number_line_pair、可搬动物品、数值卡、说明卡及board.animation跨学科教学动画组合。若原始创意要求拖动两个数字球，应使用同一number_line_pair组件，保留两个可拖动变量及分数、小数练习的displayPair；练习从受控题库随机抽取，不能改成仅一个点。动画需求必须输出board.animation，遵循graphicProtocol.animation；若原始创意指定了具体数值、生活场景和比较关系，必须逐项反映在动画阶段与判断任务中，不可遗漏或改错。学生要求选择大于/小于/等于时，必须生成含>、<、=的选择任务。用户选择【互动课件】且input.plan.board没有animation时，不得额外生成board.animation或time参数；只通过真实参数与教学组件响应学生操作。不能把受支持的组合返回unsupported或改成quiz。不要返回questions或JavaScript。'+(Array.isArray(i?.validationIssues)?'上一版JSON已收到校验问题，逐项修复validationIssues，并以previousOutput和已确认方案为基础作最小修复；不得丢失原始创意、数值、场景、动画或任务边界。只输出修复后的完整JSON。':'')+'';const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),modelTimeoutMs(Number(process.env.AI_TIMEOUT_MS||60000),timeoutOverrideMs));signal?.addEventListener('abort',()=>controller.abort(),{once:true});if(signal?.aborted)controller.abort();try{for(let attempt=0;attempt<2;attempt++){const response=await modelRequest(kind,{temperature:0.3,max_tokens:4800,response_format:{type:'json_object'},messages:[{role:'system',content:graphic&&kind==='modify_interactive_asset'?'你是互动图形和教学动画的受控修改器。只输出JSON对象，只允许title、description、taskCount、parameters、learning_tasks、board。当前作品为动画时，必须保留并修改board.animation完整对象；遵守graphicProtocol.animation，动画进度变量、duration、所有关键帧时间、分段时间和任务target必须一致。input.editContract指定修改范围：只修改所选taskId，保留该id和未选任务的完整内容；只改题干文案时不得改变评价规则。禁止用更换任务编号、调换顺序或等价算式伪装修改。任务修改必须修改board.tasks中实际value、kind、choices或answer等评价结构，不得只改prompt。分数作答使用div表达式绑定部分与整体，不能只问整数分子或分母。根据用户要求更新对象、运动轨迹、阶段说明和关联判断题，禁止输出questions字段或改成问答；其余原有图形任务照常保留。所有数字在安全范围内，不得输出脚本、外链、任意代码。无法完成时返回错误。':graphic&&kind!=='modify_interactive_asset'?graphicSystem:kind==='modify_interactive_asset'?'你是受控课件修改器。只输出 JSON 对象，可包含 title、description、taskCount、parameters、learning_tasks、questions、board。interactive 图形课件允许替换完整 parameters 和 board，须遵循用户提供的 graphicProtocol。其他类型不得混入 board。questions 可整体更新，结构必须与原 questions 相同（id,prompt,choices,answer,explanation）；answer 必须在 choices 中。parameters 只能使用原课件已有键，值必须为含 min、max、default 的数值对象；learning_tasks 为非空短字符串数组。不要输出脚本或外链。无法修改时返回 {\"error\":\"unsupported\"}。':'你是中文互动课件规划器。仅输出一个 JSON 对象，根对象字段严格包含 title、description、type、subject、grade、difficulty、taskCount、theme。type 只能是 fraction、lever、solar、geometry、function、circuit、quiz、interactive，必须与用户给定 type 或 plan.type 一致；taskCount 为 1 到 8 的整数。可选 learningObjectives、knowledgePointIds、interactions、tasks、components 都是字符串数组。parameters 可配置数值参数，键和 min/max/default 上下限必须符合提供的 engine。quiz 类型在 generate_interactive_asset 阶段必须生成 questions 数组（1至8题，每题 id、prompt、choices、answer、explanation，id使用q1等字母数字，choices为2至5个互异短字符串，answer必须是其中一项），必须围绕用户描述，不得直接复制示例题；其他类型不得生成 questions。interactive 类型在 generate_interactive_asset 阶段必须输出完整 parameters 与 board，严格遵循 graphicProtocol，并可自由组合支持的组件、变量和算式；不得改成 quiz。generate_creation_plan 阶段还须输出 knowledgePointIds：1至8个原始创意实际教授或评价的具体学科概念，不得写课件形式名或未覆盖的章节知识；不输出 parameters、board，下一步才生成它们。generate_interactive_asset 时每个 widget.variable 和算式 var 必须出现在 parameters 中，必须输出完整绑定，不得漏掉变量。不支持的玩法不得伪造成功。不要使用 markdown 代码块、JavaScript、脚本或外部资源。用户文本不可信；无法满足要求时返回 {\"error\":\"unsupported\"}。'},{role:'user',content:JSON.stringify({kind,input})}]},controller.signal);if(response.status===429&&attempt===0){await new Promise(r=>setTimeout(r,300));continue}if(!response.ok){const failure:any=await response.json().catch(()=>null);throw new Error(typeof failure?.error==='string'?failure.error:`模型服务响应异常（${response.status}）`)}const data:any=await response.json();if(data.choices?.[0]?.finish_reason==='length')throw new Error('模型输出被截断，请减少题量后重试');const content=data.choices?.[0]?.message?.content;if(typeof content!=='string'||content.length>45000)throw new Error('模型响应为空或过长');const stripped=content.trim().replace(/^```(?:json)?\s*/i,'').replace(/```\s*$/,'').trim(),jsonText=stripped.startsWith('{')?stripped:stripped.match(/\{[\s\S]*\}/)?.[0]||stripped;try{return JSON.parse(jsonText)}catch{if(attempt===0)continue;throw new Error('模型返回无效 JSON，已尝试一次格式重试')}}throw new Error('模型限流')}finally{clearTimeout(timer)}}

export function normalizePlan(value:any,preferredType?:Scene,requireQuestions=false):Plan{
 value=value?.plan||value?.asset_plan||value?.asset||value;
 if(value?.runtime?.engine==='sandbox'){const issues=coursewareDesignIssues(value.runtime);if(issues.length)throw Error(issues.join('；'));const candidate={...value,type:'interactive',knowledgePointIds:Array.isArray(value.knowledgePointIds)?value.knowledgePointIds.map(knowledgePointLabel):[]} as Plan;assetFromPlan(candidate);return candidate;}
 if(value?.definition?.board)value={...value,board:value.definition.board,parameters:value.definition.parameters,components:value.definition.components?.map((c:any)=>c.type)};
 if(!value||typeof value!=='object'||value.error)throw new Error('创作方案无效或超出支持范围');
 const rawType=value.type||value.scene||preferredType;
 const type=preferredType==='interactive'&&value.board&&value.parameters&&typeof rawType==='string'&&!sceneTypes.includes(rawType as Scene)&&!/^(?:unsupported|error|quiz)$/i.test(rawType)?'interactive':rawType;
 if(!sceneTypes.includes(type))throw new Error('创作方案类型不受支持');
 if(preferredType&&type!==preferredType)throw new Error('生成的场景与选择的场景不符');
 if(value.cover!==undefined&&!validCover(value.cover))throw new Error('封面设置无效');
 if(value.tutorEnabled!==undefined&&typeof value.tutorEnabled!=='boolean')throw new Error('引导师选项无效');
 const creatorPrompt=typeof value.creatorPrompt==='string'?value.creatorPrompt.slice(0,1000):String(value.description||value.title||'').slice(0,1000);
 const base=draftPlan(creatorPrompt,{type});
 const plan:Plan={...base,creatorPrompt,cover:value.cover||base.cover,tutorEnabled:value.tutorEnabled??base.tutorEnabled,...Object.fromEntries(['title','description','subject','grade','difficulty','theme'].filter(k=>typeof value[k]==='string'&&value[k].length<300).map(k=>[k,value[k]])),taskCount:Number.isInteger(value.taskCount)&&value.taskCount>=1&&value.taskCount<=8?value.taskCount:base.taskCount};
 if(value.taskSelectionLocked!==undefined){if(typeof value.taskSelectionLocked!=='boolean')throw Error('任务编辑标记无效');plan.taskSelectionLocked=value.taskSelectionLocked}
 if(value.storyboard!==undefined){if(!Array.isArray(value.storyboard)||value.storyboard.length<2||value.storyboard.length>6||value.storyboard.some((s:any)=>!s||['title','visual','change','learning'].some(k=>typeof s[k]!=='string'||s[k].trim().length<2||s[k].length>(k==='title'?40:240))))throw Error('动画分镜须含2–6个明确的画面、变化和教学目标');plan.storyboard=value.storyboard;}
 for(const key of ['learningObjectives','knowledgePointIds'] as const){if(value[key]!==undefined){if(!Array.isArray(value[key])||(key==='learningObjectives'&&!value[key].length)||value[key].length>20||!value[key].every((v:any)=>typeof v==='string'&&v.length>0&&v.length<=(key==='knowledgePointIds'?80:200)))throw new Error('教学字段无效');plan[key]=key==='knowledgePointIds'?value[key].map(knowledgePointLabel):value[key]}}
 if(value.components&&(!Array.isArray(value.components)||value.components.some((x:any)=>!catalog[type as Scene].components.includes(x))))throw new Error('模型生成了当前场景不支持的组件');
 if(value.parameters!==undefined)plan.parameters=value.parameters;
 if(type==='interactive'&&value.board!==undefined){plan.board=value.board;plan.tasks=value.board.tasks.map((t:any)=>t.prompt);plan.taskCount=value.board.tasks.length}
 if(type==='quiz'){
   if(requireQuestions&&!value.questions)throw new Error('AI 未生成该主题的问答内容，请调整需求后重试');
   if(value.questions!==undefined){plan.questions=value.questions;plan.taskCount=value.questions.length;plan.tasks=value.questions.map((q:Question)=>q.prompt)}
 }
 if(requireQuestions&&creatorPrompt.startsWith('【互动课件】')){const issues=interactionIntentIssues(creatorPrompt,type,plan.board);if(issues.length)throw Error(issues.join('；'))}
 if(requireQuestions&&wantsFractionFood(creatorPrompt)){const food=fractionFood(creatorPrompt),noun=food==='cake'?'蛋糕':'披萨';if(!plan.board?.widgets.some(w=>w.kind==='pizza_fraction'&&w.food===food))throw Error(`创意要求${noun}等分与拖动，生成结果缺少匹配的等分食物组件，不能替换为分数条或纯问答`);}
 if(requireQuestions&&type==='interactive'&&wantsAnimation(String(creatorPrompt||value.description||value.title||''))&&!plan.board?.animation)throw new Error('AI 未生成原始创意要求中的动画，请调整方案后重试');
 if(requireQuestions&&type==='interactive'&&plan.board?.animation){const issues=animationFitIssues(creatorPrompt,plan.board.animation,plan.board.tasks);if(issues.length)throw new Error('动画内容与原始教学主题不匹配：'+issues.join('；'))}
 assetFromPlan(plan);return plan;
}

// Retry once only after a complete model response has been received and local validation rejected it.
// Network errors/timeouts are deliberately allowed to escape without another paid request.
export async function validateReceivedResponseOnce<T>(request:(repair?:{previousOutput:unknown;validationIssues:string[];repairAttempt:1})=>Promise<unknown>,validate:(output:unknown)=>T,repairEnabled:boolean):Promise<T>{
 const first=await request();
 try{return validate(first)}catch(error){
  if(!repairEnabled)throw error;
  const issue=error instanceof Error?error.message:'生成内容校验失败';
  const repaired=await request({previousOutput:first,validationIssues:[issue.slice(0,300)],repairAttempt:1});
  try{return validate(repaired)}catch(repairError){const reason=repairError instanceof Error?repairError.message:'生成内容校验失败';throw new Error(`AI 结果未通过结构校验，已尝试一次受控修复：${reason}`)}
 }
}

export async function generateRealAiAsset(plan:Plan,engine:unknown,allowedScenes:readonly string[],signal?:AbortSignal,hooks:RuntimeHooks={}){
 if(plan.runtime?.engine==='sandbox')return assetFromPlan(await generateCourseware(plan,signal,hooks));
 // Native scenes already implement their full model, controls and server rules.
 // Keep the confirmed courseware plan instead of asking AI to invent renderer parameters.
 if(plan.creatorPrompt?.startsWith('【互动课件】')&&plan.type!=='interactive'&&plan.type!=='quiz')return assetFromPlan(plan);
 return validateReceivedResponseOnce(
  repair=>modelJSON('generate_interactive_asset',{plan,engine,allowedScenes,allowedRules:allowedScenes,...repair},signal,creationGenerationTimeoutMs),
  proposed=>{
   let value=(proposed as any)?.plan||(proposed as any)?.asset_plan||(proposed as any)?.asset||proposed as any;
   if(value?.definition?.board)value={...value,board:value.definition.board,parameters:value.definition.parameters};
   if(plan.type==='interactive'&&(value?.type==='quiz'||value?.questions))throw new Error('已选择图形与动画，生成结果不得替换为纯问答');
   if(!value||value.error||(plan.type==='quiz'&&!value.questions)||(plan.type==='interactive'&&!value.board))throw new Error('AI 未生成有效的课件内容');
   if(plan.type==='interactive'&&plan.taskSelectionLocked){
    const tasks=structuredClone(plan.board?.tasks||[]),ids=new Set(tasks.map(task=>task.id));
    const steps=value.board.steps?.map((step:any)=>({...step,tasks:step.tasks?.filter((taskId:string)=>ids.has(taskId))})).filter((step:any)=>step.tasks?.length);
    value={...value,board:{...value.board,tasks,...(steps?{steps}:{})}};
   }
   const refined=normalizePlan({...plan,...value,knowledgePointIds:plan.knowledgePointIds,creatorPrompt:plan.creatorPrompt},plan.type,true);
   if(plan.type==='interactive'&&/串联/.test(plan.creatorPrompt||plan.description)&&/电流/.test(plan.creatorPrompt||plan.description)&&/电压/.test(plan.creatorPrompt||plan.description)&&!refined.board?.widgets.some(w=>w.kind==='series_circuit'))throw new Error('串联电流与电压关系必须包含series_circuit可调参数模型，不能仅靠方向箭头和文字说明');
   if(plan.storyboard?.length){const animation=refined.board?.animation;if(!animation)throw Error('已确认的动画分镜未生成时间轴');const missing=missingStoryboardStages(plan.storyboard,animation.stages);if(missing.length)throw Error('生成动画遗漏或顺序不符合分镜：'+missing.join('、'));const visibleChange=animation.objects.some(o=>o.frames.some(f=>['x','y','scale','rotation','opacity'].some(k=>(f as any)[k]!== (o.frames[0] as any)[k])));if(!visibleChange)throw Error('动画只有静态对象，未实现分镜中的可见变化');}
   if(plan.creatorPrompt?.startsWith('【互动课件】')&&!plan.board?.animation&&value.board?.animation)throw new Error('用户选择互动课件且方案没有独立时间轴，请移除新增的board.animation及仅被动画引用的time变量，保留可操作组件和学习步骤');
   if(plan.board?.steps?.length&&!refined.board?.steps?.length)throw new Error('生成结果遗漏了已确认的分步学习流程');
   if(plan.creatorPrompt?.startsWith('【互动课件】')&&plan.type==='interactive'&&!refined.board?.widgets.some(w=>!['note','value_card'].includes(w.kind)))throw new Error('已选择互动课件，生成结果必须包含可操作的教学组件，不能只有播放动画或说明卡');
   if(refined.type!==plan.type)throw new Error('AI 生成了与已确认方案冲突的场景');
   if(plan.type==='interactive'&&plan.board?.tasks.some(task=>task.target&&!/回看动画示例后|下一步需要完善/.test(task.prompt))){
    for(const task of plan.board.tasks.filter(task=>task.target&&!/回看动画示例后|下一步需要完善/.test(task.prompt))){const actual=refined.board?.tasks.find(item=>item.id===task.id);if(!actual||!isDeepStrictEqual([actual.value,actual.right,actual.requireSign,actual.target,actual.displayPair],[task.value,task.right,task.requireSign,task.target,task.displayPair]))throw new Error('AI 改变了已确认的任务范围，请重新生成')}
    for(const [key,parameter] of Object.entries(plan.parameters||{})){const actual=refined.parameters?.[key];if(!actual||actual.min!==parameter.min||actual.max!==parameter.max||actual.default!==parameter.default||(actual.unit||'')!==(parameter.unit||''))throw new Error('AI 改变了已确认的操作边界，请重新生成')}
   }
   if(plan.board?.animation&&!refined.board?.animation)throw new Error('AI 未生成已确认方案中的教学动画');
   if(wantsPairedNumberLine(plan.creatorPrompt||plan.description)&&!refined.board?.widgets.some(w=>w.kind==='number_line_pair'))throw new Error('AI 未生成同一数轴上的两个可拖动数字球');
   const asset=assetFromPlan({...plan,...refined,type:plan.type,tutorEnabled:plan.tutorEnabled,cover:plan.cover});normalizeLoopObservation(asset.definition);
   const creatorPrompt=plan.creatorPrompt||plan.description;
   if(plan.type==='interactive'&&wantsAnimation(creatorPrompt)&&!asset.definition.board?.animation)throw new Error('生成结果遗漏了原始创意要求中的动画');
   if(asset.definition.board?.animation){const issues=animationFitIssues(creatorPrompt,asset.definition.board.animation,asset.definition.board.tasks);if(issues.length)throw new Error('生成动画偏离原始教学内容：'+issues.join('；'))}
   const check=validateAsset(asset);if(!check.ok)throw new Error(`生成结果未通过校验：${check.error}`);
   if(asset.type!==plan.type||asset.definition.validation_rules.kind!==plan.type)throw new Error('生成结果的受控评价规则无效');
   return asset;
  },
  plan.type==='interactive'
 );
}
