import {Script} from 'node:vm';
import {unsafeMarkupURL} from './courseware-sandbox.js';

export type CoursewareModule={id:string;title:string;goal:string;html:string;css:string;js:string;checks:{action:'click'|'input'|'drag';target:string;value?:string;x?:number;y?:number;expect:string;text:string;setup?:{action:'click'|'input';target:string;value?:string}[]}[]};
export type CoursewareDesign={engine:'sandbox';reason:string;audience:string;knowledge:string[];objectives:string[];style:string;modules:{id:string;title:string;goal:string;interaction:string;observable:string}[]};
export type CoursewarePackage={version:1;engine:'sandbox';modules:CoursewareModule[];verification?:{static:boolean;browser:boolean;checkedAt:string;checks:number};};
export function coursewareDesignIssues(d:any):string[]{
 if(!d||d.engine!=='sandbox'||!Array.isArray(d.modules)||d.modules.length<1||d.modules.length>6)return ['互动方案需要1–6个明确的页面'];
 const issues:string[]=[];
 for(const key of ['reason','audience','style'])if(typeof d[key]!=='string'||!d[key].trim()||d[key].length>400)issues.push('互动方案的'+key+'无效');
 for(const key of ['knowledge','objectives'])if(!Array.isArray(d[key])||!d[key].length||d[key].length>30||d[key].some((x:any)=>typeof x!=='string'||!x.trim()||x.length>200))issues.push('互动方案缺少有效的教学知识点或目标');
 if(new Set(d.modules.map((m:any)=>m?.id)).size!==d.modules.length)issues.push('互动方案的页面编号重复');
 for(const m of d.modules)if(!m||!/^[a-z][a-z0-9_]{0,29}$/.test(m.id)||['title','goal','interaction','observable'].some(k=>typeof m[k]!=='string'||!m[k].trim()||m[k].length>400))issues.push('互动页面缺少有效的目标、操作与可观察结果');
 return [...new Set(issues)];
}
const string=(maxLength:number)=>({type:'string',minLength:1,maxLength});
// Some generators prepend an unused DOM mount lookup to otherwise valid Worker code.
// Remove only a first statement whose binding never occurs again; live DOM use stays rejected.
export function prepareCoursewareModule(value:any):CoursewareModule{
 const module=structuredClone(value);
 if(typeof module?.js!=='string')return module;
 const match=module.js.match(/^\s*(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*document\.getElementById\(\s*(['"])[A-Za-z][\w:.-]*\2\s*\)\s*;[ \t]*(?:\r?\n)?/);
 if(match){const rest=module.js.slice(match[0].length),escaped=match[1]!.replace(/[$]/g,'\\$&');if(!new RegExp('(?<![\\w$])'+escaped+'(?![\\w$])').test(rest))module.js=rest;}
 return module;
}
const actionCheckSchema={
 type:'object',additionalProperties:false,required:['action','target','expect','text'],
 properties:{
  action:{enum:['click','input','drag']},target:string(120),value:{type:'string',maxLength:120},
  x:{type:'number',minimum:0,maximum:2000},y:{type:'number',minimum:0,maximum:2000},
  expect:string(120),text:string(200),
  setup:{type:'array',minItems:1,maxItems:2,items:{type:'object',additionalProperties:false,required:['action','target'],properties:{action:{enum:['click','input']},target:string(120),value:{type:'string',maxLength:120}}}}
 }
};
export const coursewareSchema={
 type:'object',additionalProperties:false,required:['version','engine','modules'],
 properties:{
  version:{const:1},engine:{const:'sandbox'},
  modules:{type:'array',minItems:1,maxItems:6,items:{type:'object',additionalProperties:false,required:['id','title','goal','html','css','js','checks'],properties:{
   id:{type:'string',pattern:'^[a-z][a-z0-9_]{0,29}$'},title:string(80),goal:string(200),html:string(20000),css:{type:'string',maxLength:14000},js:string(35000),checks:{type:'array',minItems:1,maxItems:12,items:actionCheckSchema}
  }}},
  verification:{type:'object',additionalProperties:false,required:['static','browser','checkedAt','checks'],properties:{static:{type:'boolean'},browser:{type:'boolean'},checkedAt:string(40),checks:{type:'integer',minimum:0,maximum:100}}}
 }
};

export function coursewareIssues(c:any):string[]{
 const issues:string[]=[];
 if(!c||c.engine!=='sandbox'||c.version!==1||!Array.isArray(c.modules)||!c.modules.length||c.modules.length>6)return ['互动模块结构无效'];
 if(JSON.stringify(c).length>240000)return ['互动课件超过大小限制'];
 if(new Set(c.modules.map((m:any)=>m.id)).size!==c.modules.length)issues.push('互动页编号重复');
 for(const m of c.modules){
  if(!m||['id','title','goal','html','css','js'].some(k=>typeof m[k]!=='string')){issues.push('互动页字段缺失');continue}
  const prefix=m.id+': ';
  if(/<\s*(?:script|iframe|object|embed|link|base|meta|form|input[^>]*type=["']?file)\b|\bon\w+\s*=|(?:src|href)\s*=|javascript\s*:|https?:\/\//i.test(m.html.replaceAll('http://www.w3.org/2000/svg','')))issues.push(prefix+'页面含脚本标签、外链或不允许的元素');
  if(/@import|expression\s*\(|https?:\/\//i.test(m.css)||unsafeMarkupURL(m.css))issues.push(prefix+'样式含外部资源');
  if(/\b(?:fetch|XMLHttpRequest|WebSocket|importScripts|localStorage|sessionStorage|indexedDB|navigator|document|window|location|eval|Function|Worker|SharedWorker|import)\b|\.constructor\b|https?:\/\//.test(m.js.replaceAll('http://www.w3.org/2000/svg','')))issues.push(prefix+'代码尝试使用课件工作器之外的能力');
  try{new Script(m.js)}catch{issues.push(prefix+'互动代码语法错误')}
  if(!/Studio\s*\.\s*render\s*\(/.test(m.js)||!/Studio\s*\.\s*on\s*\(/.test(m.js))issues.push(prefix+'缺少实际交互与画面更新');
  if(!Array.isArray(m.checks)||!m.checks.length)issues.push(prefix+'缺少可执行交互验收');
 }
 return issues;
}

// Original request wins over the component catalog. The catalog is a fast path,
// not an exhaustive list of allowed ideas. Animation routing is deliberately separate.
export function needsSandbox(prompt:string,requested?:unknown){
 if(!prompt.startsWith('【互动课件】'))return false;
 if(requested==='quiz'||/只要选择题|纯问答/.test(prompt))return false;
 if(/自由搭建|自由画板|连线|排序|匹配|两个.{0,8}(?:数字|小球)|支点.{0,6}(?:调|移动)|移动重物|拖.{0,6}顶点|内角和|概率|抛硬币|掷骰|空间几何|圆锥|立方体|二次函数|抛物线|并联电路|课文|修辞|古诗|词语|语法|句子|平均数|平均分配/.test(prompt))return true;
 return !/分数|披萨|比萨|蛋糕|温度|正数|负数|数轴|苹果|杠杆|力矩|太阳系|行星|一次函数|矩形|直角三角形|串联|欧姆|电流|电压|种子|细胞|光合作用|水循环|食物链|扩散|物态变化|酸碱/.test(prompt);
}

export const coursewareProtocol={
 effect:'画面解释必须与实际按钮动作和状态变化一致。声称“增加一个对象使读数增加N”时，按钮若只增加这一对象，N必须等于同一状态算式的实际差值；若是保持总数不变的替换，必须同时减少被替换对象并明确写出两个动作。不得把替换产生的差值写成单独增加的效果。每条checks的text从前置状态逐步计算，不复用默认答案。',
 pythagoras:'勾股定理三边正方形面积证明：a、b是正的直角边。优先调用Studio.math.rightTriangleSquares(a,b,scale,padding)，它返回viewBox、triangle、aSquare、bSquare、cSquare和areas。用polygon绘制并分别标记data-proof-triangle、data-proof-square="a|b|c"；文字标记data-proof-label="a|b|c"，放在对应正方形内部。三个正方形必须分别贴在三角形的两条直角边和斜边外侧，内部不得互相覆盖；viewBox要随a、b变化完整覆盖图形。浏览器会对默认、单边最大和双边最大状态独立核对几何、面积、标签与裁切。不要用数值公式正确但图形错误的伪证明。',
 clock:'当原始创意明确要求认识钟表的时分秒时，页面必须有时针、分针、秒针，时针用data-clock-hand="hour"标记，当前时分秒读数用data-clock-time标记；提供可操作的“前进1时”按钮并标记data-action="hour"。操作后读数和时针角度要真实变化。须展示秒针一圈=1分、分针一圈=1时，以及59分59秒到下一整点的进位；不能只展示分秒。只要求分秒时可简化。',
 motion:'互动页的旋转动画：目标元素加data-motion="wheel"（标记整个盘面，固定指针放在外部）；Worker调用request=Studio.animate("wheel",起始角度,结束角度,毫秒)启动平滑减速旋转，不访问DOM。正常单次800–1600ms，批次可缩短每次旋转。Studio.on("animationend", e=>{})收到{id,request,to,cancelled,reducedMotion}；只处理当前request且未取消的完成事件，停止后再计入试验次数。Studio.cancelAnimation(id)可中断；render会取消旧对象上的动画。动画期间禁用重复转动入口，清零可取消当前批次；不要逐帧render。减少动态效果时桥会直接到终点并回调，批次可一次完成剩余抽样。Studio.math.wheelSpin([扇区权重...],Math.random(),当前角度,完整圈数)返回{index,position,angle,to}，扇区从12点起顺时针排列，固定指针在12点；样本index决定结果，to决定落点，两者必须对应，不可旋转后再另抽一个结果。转盘可用data-wheel-frame标记盘面区域、data-wheel-pointer标记固定指针，SVG扇区用data-wheel-sector或data-wheel-color标记稳定结果键，展示读数使用data-wheel-result且键值必须相同。浏览器验收会在动画结束后读取指针位置下实际填充扇区，核对公布结果；无转动、落点与读数不符均不可通过生成。',
 physics:'杠杆根容器data-math-model="lever"。可见读数用data-force、data-arm、data-torque分别标记left/right，单位N、m、N·m；梁上连接重物的可见圆点circle data-end="left|right"，支点可见circle data-pivot。真实变换后的点将被核算：力矩大的一侧必须下沉，左右相等须水平，支点不越过重物。SVG中左侧较重需要负旋转角。',
 geometry:'三角形画布根容器data-math-model="triangle"；三个circle顶点data-vertex="A|B|C"；三个可见角度data-angle="A|B|C"，内角和data-angle-sum。拼角使用当前角度绘制三个相邻圆扇形path，data-angle-piece="A|B|C"，d为M中心 L起点 A半径 半径 0 0 1 终点 Z；圆心半径相同，按A B C排列，无重叠共180度。真实路径将被独立验算。用CSS或分帧呈现从原角到拼角的移动，不能用固定三个直角代替。',
 tiling:'铺砖及类似固定区域的铺设实验：地面和砖块尺寸是不同状态。地面rect标记data-reference-region，砖块宽/高控件标记data-object-size-input；改变砖块尺寸时地面rect的x/y/width/height和SVG viewBox必须保持完全不变。每个可铺位置始终画出可见的未铺分块轮廓并标记data-tiling-slot，已铺块另画data-paved-tile。初始画面要能看见至少一块已铺块及全部分块轮廓，进度滑条初值、已铺读数和实际已铺图形数量相同；调整砖块尺寸应保留已铺进度并截断到新上限，不得无故清零。铺一块、铺满、清空和滑条必须共用一个进度变量，操作后同时重画滑条值、已铺图形与读数。读数标记data-progress-items="[data-paved-tile]"并只显示整数。',
 output:'JSON模块 {id,title,goal,html,css,js,checks}。html为一个可访问的页面片段（含SVG可视区域）；css为页面样式；js为在独立工作器内运行的JavaScript。不要script标签、外链、DOM、网络、存储或库导入。界面默认中文。',
 sdk:'代码运行在隔离工作器，没有document、window或浏览器DOM；用普通变量/Studio.local保存非评分状态，绝不能调用querySelector、createElement、addEventListener。Studio.state 初始含方案的数值参数；Studio.set 更新状态，只有parameters中声明的有限数值同步给平台。Studio.update({参数:新值},draw)原子地更新状态和画面。历史数组、颜色、选中态可放本页普通变量或Studio.local；兼容通过set保存的局部字段，但这些字段不会传给平台或参与评分。状态最多120KB，历史需限制条数并可清零。Studio.render(完整HTML字符串) 会替换页面挂载容器的全部子内容，绝不是向已有svg追加片段；draw每次都必须输出完整的svg、data-model主图、data-drag目标、data-state-value读数和操作按钮。不能只render路径、矩形、文字等SVG内部片段，否则画面与控件会被清空。Studio.on("input", ({id,value})=>{})，Studio.on("action", ({id,value})=>{})，Studio.on("drag", ({id,x,y,phase})=>{if(phase==="end"){/*更新本页变量或Studio.state，然后draw()*/}})；on只注册一次。拖拽目标用SVG元素data-drag、外层svg加data-surface，交互事件只能由Studio.on收取。初始与每次交互后均render。html字段只需简短初始骨架，不要与js中的完整render模板重复，减少生成等待。重置时平台重启本页并传回参数默认值。',
 math:'Studio.math.triangle([[ax,ay],[bx,by],[cx,cy]]) 返回 {angles:[A,B,C],sum,area,kind}，三点共线时返回null；mean([数值])返回平均数；lever(F1,L1,F2,L2)返回{left,right,difference,balanced}；frequency(成功次数,总次数)零次时返回null；fraction(部分,整体)返回比值；sectorPath(cx,cy,r,start,end) 返回圆扇形SVG的d，角度使用弧度：零跨度返回空字符串，完整2π自动用两段圆弧画完整圆形且不画半径线。等分第i块用起角-π/2+i*2π/n、终角-π/2+(i+1)*2π/n。分成1份仍是一个整体，吃完/取完后已无剩余；不可用起终点相同的一条A命令画整圆。优先复用确定性计算，不要硬编码角度或试验结果。',
 controls:'input/select加data-input="参数名"（input事件value为字符串）；button加data-action="操作名"及可选data-value；SVG或HTML可拖对象加data-drag="对象名"、tabindex="0"、role="button"、aria-label；外层坐标面加data-surface，SVG设置viewBox。SVG的drag坐标为viewBox坐标，HTML的drag坐标为容器内像素；phase为start/move/end。拖放命中目标只能根据x/y与预先定义的目标区域几何边界判断，不能用DOM查询或elementFromPoint；键盘方向键也触发drag。不得使用内联事件。',
 checks:'每页1–4个常规真实操作检查，有等分、数量变化等边界时增加必要检查（每页最多12条），{action:click|input|drag,target:CSS选择器,value?:输入字符串,x?:拖动终点坐标,y?:终点坐标,expect:CSS选择器,text:操作后必须出现的可见文字}。所有data-input="参数名"控件必须把输入值通过Studio.set更新同名可信参数；初始及每次按钮操作后，控件显示值必须与可信参数同步。不同控件控制同一状态时，按钮、滑条、读数与图形必须从同一状态重新渲染。仅用于页面进度且不参与任务评分的计数，可在读数元素标注data-progress-items为对应可见图形项的CSS选择器；读数必须是纯整数，并始终等于实际可见项数。任务答案仍必须由可信参数计算。每条检查都必须模拟真实教学操作并验证被检查的可见读数确实因操作而改变；expected必须按当前参数和公式预先计算，不能取页面当前已有值作为操作后预期。若读数需要前置状态，可在该条检查中加setup:[{action:input|click,target:CSS选择器,value?:输入字符串}]，先完成最多两项真实前置操作再测目标动作；也可按顺序先加入对应操作检查，后续检查沿用该状态。默认处于空值或边界时，减少、清空等按钮的无变化不能算合格检查，应先设到可操作状态。电路调参时先确认参数、开关与公式绑定，再选择有效输入验证对应电流/电压读数。等分需覆盖1份、2份、最大份数、全部取完/吃完和重置，实际图形与数量一致，不能仅验证总份数字样。检查必须作用于页面实际控件，不能依赖新增隐藏文本伪造通过。带.类名的expect选择器必须真实存在；尽量使用稳定id。SVG拖动坐标按实际viewBox换算，断言应与终点值对应；相等的两个数不能断言小于。',
 example:'最小工作器代码：function draw(){Studio.render(`<button data-action="increase">增加</button><output id="reading">${Studio.state.n}</output>`)};Studio.on("action",e=>{if(e.id==="increase"){Studio.set({n:Math.min(10,Studio.state.n+1)});draw()}});draw(); 这只是SDK示例，实际内容必须按原始主题设计。',
 teaching:'html中提供简短目标、操作说明、可观察模型、实时读数和解释。只有展示动画而没有可操作状态变化不满足互动课件。模块不重复平台翻页栏与提交按钮。触控44px，body无横向溢出，字体使用中文系统字体，prefers-reduced-motion。',
 matching:'拖拽/点击匹配题必须先让学生思考：未作答的空位只显示问题线索或中性占位语，不能预先显示与正确答案相同或包含正确答案的文字；答案只放在待选标签中。错误反馈只能给线索，不能直接列出所有正确对应关系。空位可用[data-match-slot]标记，线索用[data-match-hint]标记，待选项用[data-match-choice]标记；空位匹配后再显示已选答案。每项匹配都要真的由学生选择，初始画面不得显示完成状态。浏览器验收会比较空位线索与待选项；如果把答案提前印在空位，生成或修改必须失败并修复。',
 assessment:'另输出parameters:{key:{min,max,default,label?,unit?}}和tasks:[{id,prompt,kind:number|compare|sign|choice,value:安全算式,right?,choices?,answer?,explanation?,ready?:{变量名:{min,max}}}]；所有变量需声明、通过Studio.set上报；label使用简短中文说明对应对象，供编辑页展示。服务端重新计算答案；代码内的“已完成”不能作为学习评价。value是数字、{var:key}或{op:add|sub|mul|div|abs|min|max,args:[...]}。需要先完成数据收集的任务用ready限制作答状态，例如trials至少1，零次试验频率显示尚无数据。三角形数值题用op:triangle_angle_a|triangle_angle_b|triangle_angle_c|triangle_max|triangle_sum，args按Ax,Ay,Bx,By,Cx,Cy绑定六个原始坐标，服务端独立计算。不要声明angleSum、maxAngle等客户端派生参数作为可信答案。固定答案choice只用于不随参数变化的知识事实；需要“当前图形属于哪类”的题应改为求当前最大角或明确条件的知识判断。题干要求特定数值状态时必须用ready限定对应输入，或改问“当前”状态。'
};
