import {needsSandbox} from './courseware-runtime.js';
import {needsComposition} from './creation-capabilities.js';
import {wantsAnimation} from './animation-engine.js';
import {inferScene,catalog} from './scene-catalog.js';

type BriefQuestion={id:string;label:string;hint?:string;example?:string;options:string[]};
const aiOption='我不确定，请让 AI 按主题和学段给我建议';
const hasRange=(p:string)=>/(?:范围|数值|数据|从|到|至)\s*-?\d/.test(p);
const hasGoal=(p:string)=>/提交|判断|计算|读数|完成|任务|目标|回答/.test(p);
const hasDuration=(p:string)=>/(?:时长|动画.{0,8}长|播放.{0,8}时长)[：:\s]*(?:大约|约)?\s*\d+\s*秒|(?:大约|约)\s*\d+\s*秒/.test(p);
const hasAnimationProcess=(p:string)=>/(?:先|首先|第一步)[\s\S]{1,300}(?:再|然后|接着|随后|最后)|(?:→|->)|第一阶段|从.{1,18}到.{1,18}(?:变化|形成|到达)/.test(p);

function animationQuestions(prompt:string):BriefQuestion[]{
 const questions:BriefQuestion[]=[];
 const balance=(/天平/.test(prompt)&&/比较|数据|数量|苹果|物品|重量|更重/.test(prompt)&&!/力矩|力臂|杠杆|动力学/.test(prompt))||/比较数据|比较.{0,8}大小|两组数据|两侧数据|左右两边/.test(prompt);
 const rationalBalance=balance&&/有理数|自然数|数集|数的范围/.test(prompt);
 const water=/水循环|蒸发|凝结|降水/.test(prompt);
 const plant=/植物|种子|发芽|生长/.test(prompt);
 const geometry=/几何|三角形|矩形|平移|旋转/.test(prompt);
 const motion=/小车|运动|速度|路程|位移/.test(prompt);

 if(balance){
  if(!/比较对象|比较什么|比较的是|比较(?:两个|两组|两种|商品|价格|人数|数值|分数|重量|测量结果)|比较.{0,12}(?:价格|人数|数值|重量|分数)/.test(prompt))questions.push({id:'compareData',label:'天平两边放的是什么数据？',hint:'说清楚比较对象，AI 才能选对画面标签和例题。',example:'例如：比较两个商品的价格、两组人数，或两个数值。',options:['比较两个数值，单位相同','比较两组数据（如人数或价格）','比较两个测量结果（请在“其他要求”写明单位）',aiOption]});
  if(!hasRange(prompt))questions.push({id:'dataRange',label:'数值大约会落在哪个范围？需要小数或负数吗？',hint:'范围会影响天平上的示例值和练习题；不确定可让 AI 按年级建议。',example:'例如：0–20 的整数，允许相等；或者 0–100，保留一位小数。',options:['0–20，整数；包含两边相等的情况','0–100，整数；包含左边大、相等、右边大的情况','0–100，允许一位小数',aiOption]});
  if(!/学生.{0,8}(调整|输入|拖动|选择)|操作方式/.test(prompt))questions.push({id:'comparisonAction',label:'学生怎么参与比较？',hint:'选择操作方式，不需要写课件术语。',example:'可以让学生先预测，再播放天平倾斜，最后解释理由。',options:['先预测哪边大，再播放天平变化并核对','观看左边更重、平衡、右边更重的预设示例','学生选择一组数据，先预测再查看动画',aiOption]});
  if(rationalBalance)questions.push({id:'conceptBridge',label:'“有理数范围扩展”和“天平比较”怎样衔接？',hint:'它们是两个相关但不同的知识点：数轴能表示负数和分数，天平只类比正数量的轻重。',example:'先用数轴展示自然数→整数→有理数，再用相同苹果比较正整数数量。',options:['按这个顺序讲，并明确数轴和天平各自说明什么','拆成两个动画段落，先数轴后天平','不确定，请让 AI 按学段安排顺序并检查数学关系',aiOption]});
  if(!hasGoal(prompt))questions.push({id:'animationGoal',label:'学生看完后要回答什么？',hint:'选择一个能从动画中验证的目标。',example:'判断左边更大、一样大或右边更大，并说出天平哪边下沉。',options:['选择左边更大、一样大或右边更大','预测哪边下沉，并解释数据和倾斜方向的关系','比较两个数值相差多少',aiOption]});
 }else{
  if(!hasAnimationProcess(prompt))questions.push({id:'process',label:'动画要展示哪些变化？',hint:'按发生顺序说 2–4 步即可；如果不确定，让 AI 根据主题拟定步骤。',example:'例如：种子吸水 → 长出根和芽 → 形成幼苗。',options:water?['水面蒸发 → 水汽凝结成云 → 降水回到地面',aiOption]:plant?['种子吸水 → 长出根和芽 → 形成幼苗',aiOption]:geometry?['三角形先平移再旋转，比较变换前后的形状',aiOption]:motion?['小车从起点出发 → 匀速移动 → 到达终点',aiOption]:['先展示起始状态，再展示变化，最后解释结果','请 AI 根据主题设计 2–4 个阶段','我还没想好，请 AI 提出一版过程']});
  if(!/观察对象|动画对象|画面(?:中|里).{0,20}(?:对象|主体)|展示.{0,8}(?:太阳|水滴|植物|图形|小车|数字小精灵)/.test(prompt))questions.push({id:'visualObjects',label:'画面里最重要的对象是什么？',hint:'例如水滴、云、植物、几何图形或运动物体。',options:[water?'太阳、水面、水滴和云':plant?'种子、根、嫩芽和幼苗':geometry?'一个三角形和位置标记':motion?'小车、起点和终点':'主题对象与变化前后的状态',aiOption]});
 }
 if(!hasDuration(prompt))questions.push({id:'duration',label:'动画大约多长？',hint:'这只是播放时长，之后可以暂停、调速或拖动进度。',options:['约 12 秒，展示几个关键步骤','约 20 秒，放慢展示并留时间观察',aiOption]});
 if(!/播放|暂停|调速|拖动进度|回看/.test(prompt))questions.push({id:'playback',label:'学生需要哪些播放控制？',options:['播放、暂停、调速和拖动进度回看','只播放一次，重点放在观察和回答','请 AI 根据年龄和内容安排',aiOption]});
  if(!hasGoal(prompt)&&!balance)questions.push({id:'animationGoal',label:'完成动画后，学生要展示什么理解？',hint:'尽量把“看懂了”变成可观察的回答或判断。',example:'根据动画最后一个阶段回答一个与主题相关的问题。',options:['回答一个和动画过程相关的判断题','描述前后状态发生了什么变化',aiOption]});
 return questions;
}

export function creationBrief(prompt:string,type?:string){
 const scene=inferScene(prompt,type),questions:BriefQuestion[]=[];
 if(needsSandbox(prompt,type))return {scene:'interactive',label:'按创意设计互动课件',questions:[],summary:'AI 会根据你的主题安排对象、操作、范围和学习反馈，生成后可按页修改。'};
 if(prompt.startsWith('【互动课件】')&&/温度计/.test(prompt)&&/正数|负数|正负/.test(prompt)&&!/范围|初始温度|苹果/.test(prompt))return {scene:'interactive',label:'温度计分步互动课件',questions:[],summary:'默认采用−20至20℃，按读数、认识0、比较冷暖、参照迁移组织探索。方案中可核对和修改边界。'};
 const needsAnimationRoute=(wantsAnimation(prompt)||needsComposition(prompt))&&scene!=='interactive'&&!(scene==='solar'&&/太阳系|行星|公转/.test(prompt));
 if(needsAnimationRoute)return {scene,label:catalog[scene].label,questions:[{id:'representation',label:'这个主题超出了所选专用场景。要切换到自由组合动画吗？',hint:'切换后 AI 会按你的主题设计动画；是否使用由你确认。',options:['切换为自动组合，用二维教学动画解释这个主题，并说明它是示意模型','我先回去修改主题或呈现方式']}],summary:'专用场景只使用已实现的规则；动画或其他主题请自动组合。'};
 const animation=(wantsAnimation(prompt)||needsComposition(prompt))&&scene==='interactive';
 if(animation){
  if(needsComposition(prompt)&&!wantsAnimation(prompt))questions.push({id:'representation',label:'这个主题超出了专用实验规则，是否用教学示意动画讲解？',hint:'如果需要精确计算或科学仿真，请在创意中说明；AI 会先判断当前组件是否能表达。',options:['使用二维教学动画解释过程，明确标注示意模型','我不确定能否这样呈现，请让 AI 先给出可行方案','这个主题需要精确规则，我先返回补充要求']});
  questions.push(...animationQuestions(prompt));
  return {scene,label:'跨学科教学动画',questions:questions.slice(0,6),summary:'这些选择用于补足动画对象、变化过程和学习目标。每项都可以交给 AI 建议；混合主题会分段组织，并先展示可检查、可修改的方案。'};
 }
 const topic=/正数|负数|正负|分数|杠杆|太阳系|行星|几何|矩形|三角|函数|电路|古诗|语文|英语|历史|生物|地理|温度|苹果|楼层|光合|植物/.test(prompt);
 if(!topic)questions.push({id:'topic',label:'这次主要想让孩子学习什么？',hint:'写知识主题即可，不需要提前设计题目。',options:['认识正数、负数和0','比较两个分数的大小','理解杠杆平衡','探索太阳系','认识图形面积与周长',aiOption]});
 if(!/拖|搬|调|选|比较|计算|预测|读数|升温|降温|问答|选择题|闯关/.test(prompt))questions.push({id:'interaction',label:'希望孩子怎样动手学习？',hint:'也可以交给 AI 结合主题推荐一种操作方式。',options:['拖动或调节图形，观察变化并提交判断','知识问答：选择答案并阅读解析',aiOption]});
 if(scene==='interactive'){
  if(/温度/.test(prompt)&&(!/-?\d+\s*(?:至|到|~|～)\s*\+?-?\d+/.test(prompt)||(/正数|负数|正负/.test(prompt)&&(()=>{const m=[...prompt.matchAll(/温度范围\s*(-?\d+)\s*(?:至|到|~|～)\s*(-?\d+)/g)].at(-1);return !!m&&(Number(m[1])>=0||Number(m[2])<=0)})())))questions.push({id:'range',label:'温度从哪里开始，可以调整到什么范围？',hint:'要讲正数、负数和 0，范围需要跨过 0。',options:['初始温度 0℃，范围 -20 至 20℃','初始温度 -5℃，范围 -10 至 10℃',aiOption]});
  if(/苹果|物品|星星|方块/.test(prompt)&&!/(?:原有|参照|初始数量)\s*\d+/.test(prompt))questions.push({id:'baseline',label:'用多少个物品作为增减的参照？',hint:'物品数量不能为负；负数表示比参照数量少。',options:['原有 5 个，最多 10 个；与原有 5 个比较','原有 3 个，最多 8 个；与原有 3 个比较',aiOption]});
  if(!hasGoal(prompt))questions.push({id:'goal',label:'操作后希望孩子提交什么？',hint:'选择一项可以按操作记录判定的结果。',options:['分别操作到正数、负数和 0，每种状态提交一次分类判断','读取或计算图形数值，提交数值答案',aiOption]});
 }
 return {scene,label:catalog[scene].label,questions:questions.slice(0,5),summary:'只补充会影响课件内容的选择；不确定时可以让 AI 提议，方案仍会先展示给你确认。'};
}
