// Declarative animation only: no HTML, scripts, external resources or physics claims.
export type AnimationFrame={at:number;x:number;y:number;scale?:number;rotation?:number;opacity?:number};
export type TeachingAnimation={variable:string;duration:number;objects:{id:string;shape:'circle'|'rectangle'|'triangle'|'arrow'|'label'|'path'|'dial'|'hand'|'line'|'sun'|'cloud'|'drop'|'plant'|'apple'|'car'|'number_line'|'balance_beam'|'battery'|'resistor'|'bulb'|'water_surface'|'steam'|'landscape'|'beaker'|'molecule'|'leaf'|'cell'|'mirror'|'animal';label:string;color:string;path?:string;followPath?:boolean;frames:AnimationFrame[]}[];connections?:{from:string;to:string;label?:string;fromPort?:'left'|'right';toPort?:'left'|'right';via?:{x:number;y:number}[]}[];stages:{at:number;title:string;text:string}[]};
const bounded=(minimum:number,maximum:number)=>({type:'number',minimum,maximum});
export const animationSchema={type:'object',additionalProperties:false,required:['variable','duration','objects','stages'],properties:{connections:{type:'array',maxItems:20,items:{type:'object',additionalProperties:false,required:['from','to'],properties:{fromPort:{enum:['left','right']},toPort:{enum:['left','right']},via:{type:'array',maxItems:4,items:{type:'object',required:['x','y'],additionalProperties:false,properties:{x:bounded(5,95),y:bounded(10,90)}}},from:{type:'string',pattern:'^[A-Za-z][A-Za-z0-9_]{0,29}$'},to:{type:'string',pattern:'^[A-Za-z][A-Za-z0-9_]{0,29}$'},label:{type:'string',maxLength:30}}}},variable:{type:'string',pattern:'^[A-Za-z][A-Za-z0-9_]{0,29}$'},duration:{type:'integer',minimum:4,maximum:60},objects:{type:'array',minItems:1,maxItems:24,items:{type:'object',additionalProperties:false,required:['id','shape','label','color','frames'],properties:{path:{type:'string',minLength:3,maxLength:500,pattern:'^[MmLlHhVvCcSsQqTtAaZz0-9.,+\\-\\s]+$'},followPath:{type:'boolean'},id:{type:'string',pattern:'^[A-Za-z][A-Za-z0-9_]{0,29}$'},shape:{enum:['circle','rectangle','triangle','arrow','label','path','dial','hand','line','sun','cloud','drop','plant','apple','car','number_line','balance_beam','battery','resistor','bulb','water_surface','steam','landscape','beaker','molecule','leaf','cell','mirror','animal']},label:{type:'string',maxLength:30},color:{type:'string',pattern:'^#[0-9a-fA-F]{6}$'},frames:{type:'array',minItems:2,maxItems:8,items:{type:'object',additionalProperties:false,required:['at','x','y'],properties:{at:{type:'integer',minimum:0,maximum:60},x:bounded(15,85),y:bounded(23,77),scale:bounded(0.3,2),rotation:bounded(-360,360),opacity:bounded(0,1)}}}}}},stages:{type:'array',minItems:2,maxItems:8,items:{type:'object',additionalProperties:false,required:['at','title','text'],properties:{at:{type:'integer',minimum:0,maximum:60},title:{type:'string',minLength:1,maxLength:40},text:{type:'string',minLength:2,maxLength:240}}}}}};
export function validateAnimation(a:TeachingAnimation,parameters:any){
 const ids=new Set(a.objects.map(o=>o.id));for(const edge of a.connections||[]){if(!ids.has(edge.from)||!ids.has(edge.to)||edge.from===edge.to)throw Error('连线必须引用两个不同的现有对象')}
 for(const o of a.objects){const path=(o as typeof o&{path?:string}).path;if(o.shape==='path'&&(!path||!/^[MmLlHhVvCcSsQqTtAaZz0-9.,+\-\s]+$/.test(path)||path.length>500))throw Error('自定义图形路径只允许有限的 SVG 路径命令和数值');if(o.shape!=='path'&&path!==undefined)throw Error('只有 path 图形可以声明自定义路径')}
 const p=parameters[a.variable];if(!p||p.min!==0||p.max!==a.duration||p.default!==0)throw Error('动画进度变量必须从0开始，上限等于动画时长');
 if(new Set(a.objects.map(o=>o.id)).size!==a.objects.length)throw Error('动画对象ID不能重复');
 for(const o of a.objects){if(o.frames[0]?.at!==0||o.frames.at(-1)?.at!==a.duration||o.frames.some((f,i)=>f.at>a.duration||i>0&&f.at<=o.frames[i-1]!.at))throw Error('关键帧须按时间递增，包含起点0和结束时刻');}
 if(a.stages[0]?.at!==0||a.stages.some((s,i)=>s.at>a.duration||i>0&&s.at<=a.stages[i-1]!.at))throw Error('动画分段须从0开始、按时间递增且不超过时长');
}
export function animationFitIssues(prompt:string,a:TeachingAnimation,tasks?:any[]):string[]{
 const issues:string[]=[],shapes=new Set(a.objects.map(o=>o.shape)),lesson=a.stages.map(s=>s.title+' '+s.text).join(' ');
 if(tasks?.some(t=>/回看动画示例后|下一步需要完善|需要结合具体知识说明|只要播放完毕就说明已经掌握/.test(String(t.prompt||'')+' '+String(t.answer||''))))issues.push('学习任务仍是通用占位内容，必须提出可依据当前动画作答的具体学科问题');
 if(a.objects.some(o=>/^(?:过程对象|观察水的变化|观察图形|待补充|未知对象|示例对象)$/.test(o.label))||/根据动画最后一个阶段回答一个与主题相关的问题|需要结合具体知识说明/.test(lesson))issues.push('仍有未对应创意主题的占位内容');
 if(/钟表|时钟|表盘|秒针|分针/.test(prompt)){
  const hands=a.objects.filter(o=>o.shape==='hand');
  if(!shapes.has('dial')||!hands.length)issues.push('钟表动画需要表盘和可旋转指针，不能只显示文字或通用圆形');
  if(/分秒|秒针.{0,12}分针|分针.{0,12}秒针/.test(prompt)&&hands.length<2)issues.push('分秒关系需要同时呈现秒针与分针');
  if(hands.length&&hands.every(o=>o.frames.at(-1)!.rotation===o.frames[0]!.rotation))issues.push('钟表指针没有随时间转动');
 }
 if(/串联|并联/.test(prompt)&&/电流|电压|电阻|电路/.test(prompt)){if(!a.connections?.length)issues.push('电路说明缺少显式元件连线，不能用分离色块代替电路');if(!shapes.has('battery')||!shapes.has('resistor'))issues.push('电路说明必须使用电源与电阻符号');const parts=a.objects.filter(o=>['battery','resistor','bulb'].includes(o.shape));const ids=new Set(parts.map(o=>o.id)),edges=(a.connections||[]).filter(e=>ids.has(e.from)&&ids.has(e.to));if(/串联/.test(prompt)&&parts.length>=3){const degree=(id:string)=>edges.filter(e=>e.from===id||e.to===id).length;const visited=new Set<string>();const visit=(id:string)=>{if(visited.has(id))return;visited.add(id);for(const e of edges){if(e.from===id)visit(e.to);if(e.to===id)visit(e.from)}};visit(parts[0]!.id);if(parts.some(o=>degree(o.id)!==2)||visited.size!==parts.length)issues.push('串联元件必须组成单一闭合回路，不能断开或包含支路');}if(/并联/.test(prompt)&&!a.objects.some(o=>(a.connections||[]).filter(e=>e.from===o.id||e.to===o.id).length>=3))issues.push('并联说明缺少明确分支节点和独立支路');}
 const balance=(/天平/.test(prompt)&&/比较|数据|数量|苹果|物品|重量|更重/.test(prompt)&&!/力矩|力臂|杠杆|动力学/.test(prompt))||/相同物品.{0,8}(?:数量|质量)|数量越多.{0,8}越重|物品数量.{0,8}(?:重量|质量)/.test(prompt);
 if(balance){if(!shapes.has('balance_beam'))issues.push('画面缺少天平横梁');if(!shapes.has('triangle'))issues.push('画面缺少天平支点');if(a.objects.filter(o=>['apple','circle','rectangle','plant'].includes(o.shape)).length<2)issues.push('天平两侧缺少可比较的物品');if(!/数量|质量|重量/.test(lesson)||!/倾斜|下沉|更重/.test(lesson))issues.push('动画说明没有把数量、总质量与下沉方向联系起来')}
 const numberStory=lesson+' '+a.objects.map(o=>o.label).join(' ');
 const rational=/有理数|分数|小数/.test(prompt);
 if(rational){
  if(!shapes.has('number_line'))issues.push('有理数内容缺少数轴示意');
  for(const [label,pattern] of [['整数',/整数/],['分数',/分数|\d+\s*\/\s*\d+/],['小数',/小数|\d+\.\d+/]] as const){if(pattern.test(prompt)&&!pattern.test(numberStory))issues.push('动画未呈现创意中明确要求的'+label)}
  const asksExpansion=/范围.{0,10}(?:为什么|变多|扩大|扩展)|(?:为什么|变多|扩大|扩展).{0,10}范围/.test(prompt);
  if(asksExpansion&&!/负数|分数|小数/.test(numberStory))issues.push('范围扩展没有展示新增的负数、分数或小数');
  const asksHierarchy=/自然数/.test(prompt)&&/整数/.test(prompt)&&/有理数/.test(prompt)||/自然数.{0,16}(?:包含|属于|整数|有理数)|包含关系|数系.{0,8}范围关系/.test(prompt);
  if(asksHierarchy&&(!/自然数/.test(numberStory)||!/整数/.test(numberStory)||!/有理数/.test(numberStory)||!/包含|属于|⊂/.test(numberStory)))issues.push('动画未说明创意中明确要求的自然数、整数与有理数关系');
  const normalize=(value:string)=>value.replace(/[−–－]/g,'-').replace(/[＜﹤]/g,'<').replace(/[＞﹥]/g,'>').replace(/[＝]/g,'=').replace(/\s+/g,'');
  const story=normalize(numberStory);
  const requestedPairs=[...prompt.matchAll(/([−–－-]?\d+(?:\.\d+)?(?:\/\d+)?)\s*(?:和|与)\s*([−–－-]?\d+(?:\.\d+)?(?:\/\d+)?)/g)].map(match=>[normalize(match[1]!),normalize(match[2]!) ] as const);
  for(const [left,right] of requestedPairs){
   if(!story.includes(left)||!story.includes(right))issues.push(`动画没有呈现创意中的数值 ${left} 和 ${right}`);
   const numeric=(value:string)=>{const parts=value.split('/');return parts.length===2?Number(parts[0])/Number(parts[1]):Number(value)};
   const aValue=numeric(left),bValue=numeric(right),operator=aValue<bValue?'<':aValue>bValue?'>':'=';
   if(!story.includes(`${left}${operator}${right}`)&&!(operator==='='&&story.includes(left)&&story.includes(right)&&/同一位置|相等|相同位置|重合/.test(story)))issues.push(`动画没有正确说明 ${left} 与 ${right} 的大小关系`);
  }
  for(const [name,pattern] of [['温度计',/温度计/],['海平面',/海平面/],['电梯',/电梯/]] as const)if(pattern.test(prompt)&&!pattern.test(lesson))issues.push(`动画遗漏了创意中的${name}生活场景`);
  if(tasks&&/自主选择.{0,16}(?:大于号|小于号|等于号)|选择.{0,20}(?:大于号|小于号|等于号)/.test(prompt)){
   const symbolTasks=tasks.filter(task=>task.kind==='choice'&&['>','<','='].every(symbol=>task.choices?.includes(symbol)));
   for(const [left,right] of requestedPairs){const numeric=(value:string)=>{const parts=value.split('/');return parts.length===2?Number(parts[0])/Number(parts[1]):Number(value)};const answer=numeric(left)<numeric(right)?'<':numeric(left)>numeric(right)?'>':'=';if(!symbolTasks.some(task=>normalize(task.prompt||'').includes(left)&&normalize(task.prompt||'').includes(right)&&task.answer===answer))issues.push(`缺少围绕 ${left} 和 ${right} 的大于、小于、等于符号判断任务`)}
  }
 }
 if(/水循环/.test(prompt)){for(const [shape,label] of [['water_surface','水面'],['steam','蒸发上升示意'],['landscape','地表回流场景']] as const)if(!shapes.has(shape))issues.push('水循环画面缺少'+label+'，不能仅用孤立图标代替完整过程');if(!shapes.has('cloud')||!shapes.has('drop'))issues.push('水循环画面缺少云或水滴');if(![/蒸发/,/凝结/,/降水|降雨|下雨|雨滴.{0,15}(?:落|回到)/].every(pattern=>pattern.test(lesson)))issues.push('水循环阶段没有完整说明蒸发、凝结和降水')}
 if(/植物生长|种子发芽|植物发芽/.test(prompt)){if(!shapes.has('plant'))issues.push('植物生长画面缺少植物对象');if(!/萌发|发芽/.test(lesson)||!/生长/.test(lesson))issues.push('植物阶段没有说明萌发和生长变化')}
 if(/(?:三角形|几何图形).{0,8}(?:平移|旋转)|(?:平移|旋转).{0,8}(?:三角形|几何)/.test(prompt)){if(!shapes.has('triangle')&&!shapes.has('rectangle'))issues.push('图形变换画面缺少几何对象');if(!/平移/.test(lesson)||!/旋转/.test(lesson))issues.push('图形变换阶段没有分别说明平移与旋转')}
 if(/小车.{0,8}(?:运动|匀速)|匀速运动/.test(prompt)){if(!shapes.has('car'))issues.push('运动画面缺少小车对象');if(!/速度|路程|匀速/.test(lesson))issues.push('运动阶段没有说明速度或路程关系')}
 return issues;
}
export const animationProtocol={
 visualDesign:'画面应有清楚的场景参照、前后层次和每阶段的视觉重点，不能只有几个小图标在大片空白中移动。说明必须与真实变化对应。水循环应包含water_surface水面、steam蒸发示意、cloud云、drop降水及landscape地表；通过位置、大小和显隐展示蒸发、凝结、降水与回流。水蒸气本身不可见，波纹必须说明是示意。',
 description:'可跨学科自由组合的二维教学动画，不限于太阳系。board.animation 与图形组件共存；支持过程解释、运动轨迹、图形变换、数量变化。不是任意程序或完整物理仿真。',
 structure:'board.animation={variable:"time",duration:12,objects:[{id,shape,label,color,frames:[{at:0,x:20,y:50},{at:12,x:80,y:50}]}],stages:[{at:0,title,text},{at:6,title,text}]}。根parameters.time必须为{min:0,max:duration,default:0,unit:"秒"}。时长4至60秒；objects1至24个（优先不超过12个，仅为清晰分镜增加必要对象）；每个frames2至8项，at整数严格递增，必须含0与duration；坐标为百分比x15..85、y23..77。',
 connections:'可选connections:[{from:对象id,to:对象id,fromPort:left|right,toPort:left|right,label?:最多30字,via?:[{x:5..95,y:10..90}]}]声明关系或导线；电路必须显式连接电源、电阻，串联形成单一闭合回路（每个元件连接两条导线），导线必须连接元件左右端子（fromPort/toPort），不能穿过元件中心，使用via折点绕开其他元件和文字，并联分别声明支路，不得用孤立色块代替元件或把文字标签充当导线。只表达示意，不能虚构仿真结果。',
 shapes:'water_surface（波纹水面）、steam（蒸发上升示意，水蒸气本身不可见）、landscape（地表山坡背景）、battery（电池符号）、resistor（电阻符号）、bulb（灯泡符号）、circle、rectangle、triangle、arrow、label、dial（表盘）、hand（从中心向上的可旋转指针）、line（线段）、path（只允许安全的SVG路径d命令和数值，不得包含标签、样式或脚本）、sun、cloud、drop、plant、apple、car、number_line、balance_beam。dial与hand对象放在相同x/y中心，hand用rotation表达角度，分秒针使用不同scale；秒针走一圈时分针应同步按时间比例转动。number_line用于数的范围和位置示意；balance_beam用于静态倾斜趋势示意，必须配支点并说明不是动力学仿真。color仅#六位十六进制；label最多30字。每帧可选scale0.3..2、rotation-360..360、opacity0..1。插值为线性；labels固定，分段说明随时间变化。stages2至8段，从at:0起。禁止HTML、SVG源码、图片URL、JS和无支持的模型类型。',
 tasks:'稳态或循环示意的知识判断不设置target时间门槛，学生可在任意播放进度作答；仅确有前后状态变化且问题依赖指定阶段时设置target。保留至少1个board.tasks。可以用kind:choice，字段id,prompt,value:{var:"time"},target:{min:阶段起点,max:阶段终点},choices:[2至5个互异中文选项],answer:选项之一,explanation:依据动画的科学解释；先到目标进度再提交知识判断。也支持原有sign/number/compare任务。不能仅将播放完毕当作理解知识。',
 planning:'电路解释必须区分电流相等和电流大小：串联各处电流相同，但固定电源电压时电流由总电阻决定，不得笼统说电流与电阻无关。标注电压V、电流A、电阻Ω，示意不能当作完整电路仿真。先明确教学主题、变化过程或阶段、总时长及观察目标；AI须根据原始创意逐条落实对象、轨迹、说明和问题，不能把两个知识目标混成一个无关物体。数学数值比较必须在阶段说明中保留创意点名的数值和正确关系，不能只讲一般规律；若要求学生选择大于、小于、等于，应生成带>,<,=选项的服务端判断任务，并给出对应解释。涉及温度计、海平面或电梯时，逐一落实到阶段内容。若同时包含数的范围扩展和天平比较：先用数轴说明自然数、整数、有理数的包含关系与范围扩展，再用天平比较同种、单件质量相同的物品；明确天平只类比正数量，不把负数说成可称量物。天平画面必须有balance_beam、支点和两侧物品，倾斜方向要与数量/质量比较一致。不能直接套太阳系或改成纯问答。未支持的交互应说明限制，不得编造。'
};
export const wantsAnimation=(p:string)=>!p.startsWith('【互动课件】')&&/教学动画|动画|动起来|运动轨迹|分步演示|过程演示/.test(p);
export function animationDraft(prompt:string){
 const duration=Math.max(4,Math.min(60,Number([...prompt.matchAll(/(?:時長|时长|动画.{0,8}长|播放.{0,8}时长)[：:\s]*(?:大约|约)?\s*(\d+)\s*秒|(?:大约|约)\s*(\d+)\s*秒/g)].at(-1)?.slice(1).find(Boolean)||12))),mid=Math.floor(duration/2);
 const balance=(/天平/.test(prompt)&&/比较|数据|数量|苹果|物品|重量|更重/.test(prompt)&&!/力矩|力臂|杠杆|动力学/.test(prompt))||/相同物品数量越多|天平上放物体|物品数量.{0,8}(?:重|质量)|比较.{0,12}重量/.test(prompt),rational=/有理数|自然数|正数.{0,8}负数|负数.{0,8}正数|整数.{0,8}(?:范围|变多|扩展)|数的范围/.test(prompt);
 if(balance){
  const first=Math.max(1,Math.floor(duration/3)),second=Math.max(first+1,Math.floor(duration*2/3)),end=duration;
  const staged=(start:any,shown:any,finish:any)=>[{at:0,...start},{at:first,...start},{at:second,...shown},{at:end,...finish}];
  const objects:any[]=[];
  if(rational){
   objects.push({id:'range_axis',shape:'number_line',label:'',color:'#7566E8',frames:[{at:0,x:50,y:39,scale:.35,opacity:0},{at:first,x:50,y:39,scale:1.15,opacity:1},{at:second,x:50,y:39,scale:1.15,opacity:0},{at:end,x:50,y:39,scale:1.15,opacity:0}]});
   objects.push({id:'range_sets',shape:'label',label:'自然数 ⊂ 整数 ⊂ 有理数',color:'#4F46B8',frames:[{at:0,x:50,y:29,opacity:0},{at:first,x:50,y:29,opacity:1},{at:second,x:50,y:29,opacity:0},{at:end,x:50,y:29,opacity:0}]});
  }
  objects.push({id:'scale_beam',shape:'balance_beam',label:'',color:'#7566E8',frames:staged({x:50,y:63,rotation:0,opacity:0},{x:50,y:63,rotation:0,opacity:1},{x:50,y:63,rotation:7,opacity:1})});
  objects.push({id:'scale_pivot',shape:'triangle',label:'支点',color:'#475673',frames:staged({x:50,y:71,opacity:0},{x:50,y:71,opacity:1},{x:50,y:71,opacity:1})});
  const apple=(id:string,x:number)=>objects.push({id,shape:'apple',label:'',color:'#E8A439',frames:staged({x,y:54,scale:.55,opacity:0},{x,y:54,scale:.55,opacity:1},{x,y:54,scale:.55,opacity:1})});
  apple('left_apple_1',34);apple('left_apple_2',42);apple('right_apple_1',57);apple('right_apple_2',63);apple('right_apple_3',69);apple('right_apple_4',75);
  objects.push({id:'left_count',shape:'label',label:'左侧 2 个',color:'#27324B',frames:staged({x:38,y:28,opacity:0},{x:38,y:28,opacity:1},{x:38,y:28,opacity:1})});
  objects.push({id:'right_count',shape:'label',label:'右侧 4 个',color:'#27324B',frames:staged({x:65,y:28,opacity:0},{x:65,y:28,opacity:1},{x:65,y:28,opacity:1})});
  const stages=rational?[
   {at:0,title:'数的范围逐步扩大',text:'自然数属于整数，整数又属于有理数；有理数还包括分数和小数。'},
   {at:first,title:'在数轴上看见更多数',text:'加入负数、分数等后，数轴上能表示的数更多。0是整数和有理数，但不是正数也不是负数。'},
   {at:second,title:'再用天平比较物品数量',text:'两侧是同种物品、每件质量相同且支点居中时，物品更多的一侧总质量更大，会向下倾斜。天平这里只类比正数量。'}
  ]:[
   {at:0,title:'比较两侧物品',text:'先确认两侧放的是同一种、单件质量相同的物品。'},
   {at:first,title:'观察数量与总质量',text:'每件物品质量相同，数量越多的一侧总质量越大。'},
   {at:second,title:'观察天平倾斜',text:'较重的一侧下沉；这是静态趋势示意，不是完整动力学仿真。'}
  ];
  const time=(min:number,max:number)=>({id:'time',kind:'choice' as const,value:{var:'time'},target:{min,max}});
  const more='同种物品每件质量相同，右侧数量更多，所以右侧总质量更大';
  const tasks=rational?[
   {...time(first,Math.max(first,second-1)),id:'number_range',prompt:'数的范围扩展到有理数后，可以表示哪些原来不在自然数中的数？',choices:['负整数、分数和小数等也能表示','只有更大的自然数','数轴上的数变少'],answer:'负整数、分数和小数等也能表示',explanation:'整数包含自然数和负整数；有理数还包括分数及可化为分数的有限小数。'},
   {...time(second,end),id:'balance_compare',prompt:'为什么本例中右侧会下沉？',choices:[more,'天平只看物品颜色，不看数量','数量更多的一侧一定更轻'],answer:more,explanation:'前提是两侧物品相同且每件质量相同；右侧数量更多，因此总质量更大。'}
  ]:[{...time(second,end),id:'balance_compare',prompt:'哪一侧会下沉，为什么？',choices:[more,'天平只看物品颜色，不看数量','数量更多的一侧一定更轻'],answer:more,explanation:'前提是两侧物品相同且每件质量相同；右侧数量更多，因此总质量更大。'}];
  return {parameters:{time:{min:0,max:duration,default:0,unit:'秒'}},board:{version:1 as const,animation:{variable:'time',duration,objects,stages},widgets:[{id:'model_note',kind:'note' as const,title:'模型说明',text:'二维静态教学示意；动画只表达阶段和倾斜趋势。天平按同种、单件质量相同的物品处理，只类比正数量。'}],tasks}};
 }
 if(rational){
  const third=Math.max(1,Math.floor(duration/4)),half=Math.max(third+1,Math.floor(duration/2)),threeQuarter=Math.max(half+1,Math.floor(duration*3/4));
  const frame=(at:number,x:number,y:number,opacity=1,scale=1)=>({at,x,y,opacity,scale});
  const timed=(id:string,shape:string,label:string,color:string,frames:AnimationFrame[])=>({id,shape,label,color,frames});
  const end=duration,hide=0,axisX=(value:number)=>50+value*6.25,marker=(at:number,value:number,opacity=1)=>frame(at,axisX(value),48,opacity,.65);
  const objects:any[]=[
   timed('rational_axis','number_line','', '#7566E8',[frame(0,50,55,1,1.6),frame(end,50,55,1,1.6)]),
   timed('thermometer_scene','label','温度计：0℃上下','#FF7899',[frame(0,22,28),frame(third,22,28),frame(half,22,28,hide),frame(end,22,28,hide)]),
   timed('sea_scene','label','海平面：上方与下方','#4E9BC8',[frame(0,50,28),frame(third,50,28),frame(half,50,28,hide),frame(end,50,28,hide)]),
   timed('elevator_scene','label','电梯：楼层相对0','#56A889',[frame(0,78,28),frame(third,78,28),frame(half,78,28,hide),frame(end,78,28,hide)]),
   timed('zero_marker','circle','0','#F3B441',[frame(0,50,52,hide),frame(third,50,52),frame(half,50,52),frame(end,50,52)]),
   timed('minus_three','circle','−3','#FF8B6A',[marker(0,-3,hide),marker(third,-3,hide),marker(half,-3),marker(threeQuarter,-3),marker(end,-3)]),
   timed('two_marker','circle','2','#70B4E2',[marker(0,2,hide),marker(third,2,hide),marker(half,2),marker(threeQuarter,2),marker(end,2)]),
   timed('minus_five','circle','−5','#A88BE8',[marker(0,-5,hide),marker(third,-5,hide),marker(half,-5,hide),marker(threeQuarter,-5),marker(end,-5)]),
   timed('minus_two','circle','−2','#4AB9A7',[marker(0,-2,hide),marker(third,-2,hide),marker(half,-2,hide),marker(threeQuarter,-2),marker(end,-2)]),
   timed('half_decimal','circle','0.5','#F07CA3',[marker(0,.5,hide),marker(third,.5,hide),marker(half,.5,hide),marker(threeQuarter,.5),marker(end,.5)]),
   timed('half_fraction','circle','','#7B72E8',[marker(0,.5,hide),marker(third,.5,hide),marker(half,.5,hide),marker(threeQuarter,.5),marker(end,.5)]),
   timed('half_equivalence','label','0.5 = 1/2','#4F46B8',[frame(0,axisX(.5),35,hide),frame(third,axisX(.5),35,hide),frame(half,axisX(.5),35,hide),frame(threeQuarter,axisX(.5),35,hide),frame(end,axisX(.5),35)])
  ];
  const animation={variable:'time',duration,objects,stages:[
   {at:0,title:'走进数字王国',text:'从温度计、海平面和电梯观察正数、负数与0；0是正负分界。'},
   {at:third,title:'数字精灵找到位置',text:'自然数之外加入负数，并用分数和有限小数表示更多位置；整数、分数和小数都能在数轴上找到位置。'},
   {at:half,title:'沿数轴比较大小',text:'−3在2左侧，所以−3<2；−5在−2左侧，所以−5<−2。负数绝对值越大，数反而越小。'},
   {at:threeQuarter,title:'不同写法，同一位置',text:'0.5和1/2在数轴上落在同一位置，因此0.5=1/2。越靠右的数越大。'}
  ]};
  const choices=['>','<','='];
  const tasks=[
   {id:'compare_minus_three_two',prompt:'看数轴，−3 与 2 之间应填哪个比较符号？',kind:'choice' as const,value:{var:'time'},target:{min:half,max:duration},choices,answer:'<',explanation:'−3在数轴上位于2的左侧，所以−3<2。'},
   {id:'compare_minus_five_minus_two',prompt:'看数轴，−5 与 −2 之间应填哪个比较符号？',kind:'choice' as const,value:{var:'time'},target:{min:threeQuarter,max:duration},choices,answer:'<',explanation:'−5在−2左侧；两个负数比较时，绝对值较大的数反而较小。'},
   {id:'compare_half_forms',prompt:'看数轴，0.5 与 1/2 之间应填哪个比较符号？',kind:'choice' as const,value:{var:'time'},target:{min:threeQuarter,max:duration},choices,answer:'=',explanation:'0.5和1/2表示同一个数，在数轴上位于同一位置。'}
  ];
  return {parameters:{time:{min:0,max:duration,default:0,unit:'秒'}},board:{version:1 as const,animation,widgets:[{id:'rational_context',kind:'note' as const,title:'数字王国探索提示',text:'先观察温度计、海平面和电梯中的正数、负数与0，再沿数轴比较整数、分数和小数。数轴上越靠右的数越大。'}],tasks}};
 }
 const water=/水循环|蒸发|降水/.test(prompt),plant=/植物|生长|种子|发芽/.test(prompt),geometry=/几何|三角|矩形|旋转|平移/.test(prompt),motion=/运动|小车|速度|路程/.test(prompt);
 const stages=water?[['水面蒸发','阳光提供能量，液态水蒸发成为水蒸气。'],['冷却凝结','水蒸气遇冷凝结成小水滴，形成云。'],['降水回流','云中水滴增大后形成降水，水回到地表。']]:plant?[['种子阶段','在适宜水分、空气和温度下，种子开始萌发。'],['幼苗阶段','根和芽逐渐生长，幼苗伸出地面。'],['继续生长','幼苗在适宜条件下继续生长；时间已经压缩。']]:geometry?[['起始图形','观察图形的形状和初始位置。'],['图形变换','图形改变位置或方向，各边长度保持不变。'],['比较前后','平移或旋转不会改变图形的形状和大小。']]:motion?[['准备出发','观察小车的起点，以相同时间间隔比较位移。'],['匀速运动','示例中小车沿直线匀速前进。'],['到达终点','相同时间内通过相同路程；本图只作运动示意。']]:[['确定起点','这是一份动画结构示例，请用AI设计或修改成你的教学阶段。'],['观察变化','使用图形位置、大小和方向变化解释过程。'],['回看过程','请补充具体知识说明和与动画关联的问题，再提交审核。']];
 const frames=(start:any,middle:any,end:any)=>[{at:0,...start},{at:mid,...middle},{at:duration,...end}];
 const objects:any[]=water?[
  {id:'land',shape:'landscape',label:'',color:'#77B895',frames:[{at:0,x:50,y:70,scale:1.8},{at:duration,x:50,y:70,scale:1.8}]},
  {id:'lake',shape:'water_surface',label:'湖泊与地表水',color:'#4CACE0',frames:[{at:0,x:32,y:76,scale:1.3},{at:duration,x:32,y:76,scale:1.3}]},
  {id:'sun',shape:'sun',label:'阳光提供能量',color:'#F2B648',frames:[{at:0,x:20,y:25,scale:1.2},{at:duration,x:20,y:25,scale:1.2}]},
  ...[0,1,2].map(i=>({id:'vapor_'+i,shape:'steam',label:i===1?'蒸发：水蒸气上升（示意）':'',color:'#57AAC5',frames:[{at:0,x:30+i*9,y:66,opacity:.15,scale:.6},{at:Math.floor(duration/3),x:38+i*9,y:38,opacity:1,scale:.85},{at:Math.floor(duration*2/3),x:48+i*9,y:30,opacity:0,scale:.6},{at:duration,x:48+i*9,y:30,opacity:0,scale:.6}]})),
  {id:'cloud',shape:'cloud',label:'凝结：形成小水滴与云',color:'#D9E8F5',frames:[{at:0,x:70,y:29,opacity:.12,scale:.6},{at:Math.floor(duration/3),x:70,y:29,opacity:.8,scale:1},{at:Math.floor(duration*2/3),x:70,y:29,opacity:1,scale:1.5},{at:duration,x:70,y:29,opacity:.8,scale:1.3}]},
  ...[0,1,2].map(i=>({id:'rain_'+i,shape:'drop',label:i===1?'降水回到地面':'',color:'#459BCC',frames:[{at:0,x:62+i*8,y:38,opacity:0,scale:.35},{at:Math.floor(duration/3),x:62+i*8,y:38,opacity:0,scale:.35},{at:Math.floor(duration*2/3),x:62+i*8,y:42,opacity:1,scale:.45},{at:duration,x:58+i*8,y:69,opacity:1,scale:.55}]}))
 ]:[{id:'main',shape:plant?'plant':geometry?'triangle':motion?'car':'circle',label:plant?'观察幼苗':geometry?'观察图形':motion?'小车':'过程对象',color:'#7566E8',frames:frames({x:25,y:55,scale:plant?0.3:1,rotation:0},{x:50,y:plant?50:55,scale:plant?0.8:1,rotation:geometry?90:0},{x:75,y:plant?45:55,scale:plant?1.4:1,rotation:geometry?180:0})}];
 const answer=water?'蒸发、凝结、降水':plant?'生长需要适宜条件':geometry?'形状和大小保持不变':motion?'相同时间通过相同路程':'需要结合具体知识说明';
 return {parameters:{time:{min:0,max:duration,default:0,unit:'秒'}},board:{version:1 as const,animation:{variable:'time',duration,objects,stages:stages.map(([title,text],i)=>({at:[0,Math.floor(duration/3),Math.floor(duration*2/3)][i]!,title:title!,text:text!}))},widgets:[{id:'model_note',kind:'note' as const,title:'模型说明',text:'二维教学示意，时间和尺寸已简化。'+(water?'上升波纹只示意蒸发，水蒸气本身不可见。':'')+'可暂停、调速、拖动进度，按目标阶段完成任务。'+(!water&&!plant&&!geometry&&!motion?' 当前为动画结构示例，教学内容需要继续完善。':'')}],tasks:[{id:'observe_process',prompt:water?'观看水的三个阶段，选择示例中的循环过程':plant?'观看幼苗的变化，判断生长条件':geometry?'观察图形变换前后，判断形状和大小':motion?'观察小车的运动，判断匀速特点':'回看动画示例后，选择下一步需要完善的内容',kind:'choice' as const,value:{var:'time'},target:{min:Math.floor(duration*2/3),max:duration},choices:[answer,'只要播放完毕就说明已经掌握'],answer,explanation:stages[2]![1]!}]}};
}

// In a steady-state scene a circulating marker does not create a timed knowledge state.
export function normalizeLoopObservation(def:any){
 const a=def.board?.animation;if(!a?.objects.some((o:any)=>o.followPath))return false;
 const staticObjects=a.objects.filter((o:any)=>!o.followPath);
 const unchanged=staticObjects.every((o:any)=>o.frames.every((f:any)=>['x','y','scale','opacity','rotation'].every(k=>(f[k]??({scale:1,opacity:1,rotation:0} as any)[k])===(o.frames[0][k]??({scale:1,opacity:1,rotation:0} as any)[k]))));
 if(!unchanged)return false;let changed=false;
 for(const t of def.board.tasks)if(t.kind==='choice'&&t.value?.var===a.variable){if(t.target){delete t.target;changed=true}const old=t.prompt;t.prompt=t.prompt.replace(/请先把时间拖到[^，。！？]*[，。]?/g,'').replace(/[，,]?并让电流箭头[^。！？]*[。]?/g,'').replace(/[，,]?再提交答案[。]?/g,'').trim();if(t.prompt!==old)changed=true;}
 def.learning_tasks=def.board.tasks.map((t:any)=>t.prompt);return changed;
}
