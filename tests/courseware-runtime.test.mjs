import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright';
import {coursewareIssues,needsSandbox,prepareCoursewareModule} from '../build/courseware-runtime.js';
import {verifyCoursewareModule,angleSector,verifyLeverEvidence,pythagorasGeometryIssue} from '../build/courseware-validation.js';
import {assetFromPlan,draftPlan,refreshStaleAnimationPlan} from '../build/creation-engine.js';
import {evaluate} from '../build/rules.js';
import {validateAsset} from '../build/asset-schema.js';
import {autoCover} from '../build/cover-art.js';
import {coursewareSkills} from '../build/courseware-skills.js';
import {normalizePlan} from '../build/creation-engine.js';
import {evalExpr} from '../build/graphic-engine.js';
import {unsafeMarkupURL,readablePair,sandboxDocument} from '../build/courseware-sandbox.js';
import {coursewareMath} from '../build/courseware-math.js';
import {clockRescueModule} from '../build/courseware-clock.js';
import {pythagorasRescueModule} from '../build/courseware-pythagoras.js';
test('勾股面积图按实际边长贴边绘制，极值不裁切且三块面积不覆盖',async()=>{
 const parameters={a:{min:1,max:10,default:3},b:{min:1,max:10,default:4}};
 const plan={creatorPrompt:'【互动课件】勾股定理：用面积证明a²+b²=c²，三边各长出一个正方形',parameters};
 const page=pythagorasRescueModule(plan,{id:'proof',title:'勾股面积',goal:'拖动直角边观察三个正方形'});
 assert.ok(page);
 assert.equal((await verifyCoursewareModule(page,parameters,{pythagoras:true})).checks,2);
 for(const [a,b]of [[3,4],[10,1],[10,10]]){
  const g=coursewareMath().rightTriangleSquares(a,b);
  const boxes={a:g.aSquare,b:g.bSquare,c:g.cSquare};
  const labels=Object.fromEntries(Object.entries(boxes).map(([key,p])=>[key,{x:p.reduce((sum,q)=>sum+q[0],0)/4-4,y:p.reduce((sum,q)=>sum+q[1],0)/4-4,width:8,height:8}]));
  const [, ,width,height]=g.viewBox.split(' ').map(Number);
  assert.equal(pythagorasGeometryIssue({viewBox:{x:0,y:0,width,height},triangle:g.triangle,squares:boxes,labels},a,b),null);
 }
 const g=coursewareMath().rightTriangleSquares(3,4),[, ,width,height]=g.viewBox.split(' ').map(Number);
 const bad={viewBox:{x:0,y:0,width,height},triangle:g.triangle,squares:{a:g.aSquare,b:g.bSquare,c:g.aSquare},labels:{a:{x:50,y:180,width:8,height:8},b:{x:180,y:50,width:8,height:8},c:{x:50,y:180,width:8,height:8}}};
 assert.match(pythagorasGeometryIssue(bad,3,4),/对应边|面积|覆盖/);
});
test('通用SVG验收拦截参数放大后超出画布的核心图形',async()=>{
 const module={id:'diagram',title:'变化图',goal:'改变数值观察图形',html:'<div id="app"></div>',css:'',js:'function draw(){Studio.render(`<div><input data-input="value" type="number" value="${Studio.state.value}"><svg viewBox="0 0 200 100" width="200" height="100"><rect x="${Studio.state.value===3?180:20}" y="10" width="80" height="40" fill="red"/></svg><output id="reading">${Studio.state.value}</output></div>`)}Studio.on("input",e=>{Studio.set({value:Number(e.value)});draw()});draw();',checks:[{action:'input',target:'[data-input="value"]',value:'2',expect:'#reading',text:'2'}]};
 await assert.rejects(()=>verifyCoursewareModule(module,{value:{min:1,max:3,default:1}}),/图形可读性未通过|超出可见画布/);
});
test('钟表救援页在隔离工作器内真实改变指针读数并支持拖动',async()=>{
 const parameters={totalSeconds:{min:0,max:1000,default:0,label:'累计秒数'}};
 const spec={id:'module1',title:'探索钟面',goal:'拖动秒针理解分秒',interaction:'拖动秒针',observable:'秒针一圈时分针移动一格'};
 const page=clockRescueModule({creatorPrompt:'【互动课件】认识钟表的时分秒，用户可以在表盘上操作',parameters},spec);
 assert.ok(page);assert.equal(coursewareIssues({version:1,engine:'sandbox',modules:[page]}).length,0);
 assert.equal((await verifyCoursewareModule(page,parameters,{clock:true})).checks,6);
 const drag={...page,checks:[
  {action:'drag',target:'[data-drag="second"]',x:340,y:200,expect:'#clock-total',text:'累计秒数：15 秒'},
  {action:'drag',target:'[data-drag="second"]',x:200,y:340,expect:'#clock-total',text:'累计秒数：30 秒'},
  {action:'drag',target:'[data-drag="second"]',x:60,y:200,expect:'#clock-total',text:'累计秒数：45 秒'},
  {action:'drag',target:'[data-drag="second"]',x:200,y:60,expect:'#clock-minute',text:'已过 1 分 0 秒'}
 ]};
 assert.equal((await verifyCoursewareModule(drag,parameters)).checks,4);
 const withHour={...parameters,clockHour:{min:1,max:12,default:11,label:'时针小时'}};
 const hourPage=clockRescueModule({creatorPrompt:'【互动课件】认识钟表的时分秒',parameters:withHour},spec);
 assert.ok(hourPage);assert.equal((await verifyCoursewareModule(hourPage,withHour,{clock:true})).checks,6);
 assert.equal(clockRescueModule({creatorPrompt:'【互动课件】概率实验',parameters},{...spec,title:'概率实验',goal:'抽样',interaction:'点击抽样',observable:'频率变化'}),null);
});
test('高频拖动后钟表工作器继续运行，并允许再次拖动',async()=>{
 const parameters={totalSeconds:{min:0,max:1000,default:0,label:'累计秒数'}};
 const spec={id:'module1',title:'探索钟面',goal:'拖动秒针理解分秒',interaction:'拖动秒针',observable:'秒针一圈时分针移动一格'};
 const lesson=clockRescueModule({creatorPrompt:'【互动课件】认识钟表的分秒，用户可以在表盘上操作',parameters},spec);
 const executable=process.env.COURSEWARE_BROWSER_PATH||['/usr/bin/chromium-browser','/usr/bin/chromium','/Users/xian/Library/Caches/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
 const browser=await chromium.launch({headless:true,...(executable?{executablePath:executable}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  const page=await browser.newPage();await page.setContent('<iframe sandbox="allow-scripts" style="width:800px;height:800px"></iframe>');
  await page.locator('iframe').evaluate((el,html)=>{el.srcdoc=html},sandboxDocument(lesson,parameters,'stressclock1234'));
  const frame=page.frameLocator('iframe');await frame.locator('#clock-total').waitFor();
  const grip=await frame.locator('[data-drag="second"]').boundingBox();
  await page.mouse.move(grip.x+grip.width/2,grip.y+grip.height/2);await page.mouse.down();
  await frame.locator('body').evaluate((body,point)=>{for(let i=0;i<500;i++)body.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,pointerId:1,clientX:point.x+Math.sin(i/10)*90,clientY:point.y+Math.cos(i/10)*90}))},{x:grip.x+grip.width/2,y:grip.y+grip.height/2});
  await page.mouse.up();await page.waitForTimeout(80);
  assert.doesNotMatch(await frame.locator('#runtime-status').textContent(),/更新过于频繁|暂时停止/);
  const before=await frame.locator('#clock-total').textContent(),nextGrip=await frame.locator('[data-drag="second"]').boundingBox(),svg=await frame.locator('svg').boundingBox();
  await page.mouse.move(nextGrip.x+nextGrip.width/2,nextGrip.y+nextGrip.height/2);await page.mouse.down();await page.mouse.move(svg.x+svg.width/2,svg.y+svg.height*.85,{steps:8});await page.mouse.up();
  await page.waitForTimeout(80);assert.notEqual(await frame.locator('#clock-total').textContent(),before);assert.doesNotMatch(await frame.locator('#runtime-status').textContent(),/暂时停止/);
 }finally{await browser.close()}
});
test('嵌入课件不把弹性布局中的空状态栏计入两次高度',async()=>{
 const executable=process.env.COURSEWARE_BROWSER_PATH||['/usr/bin/chromium-browser','/usr/bin/chromium','/Users/xian/Library/Caches/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
 const browser=await chromium.launch({headless:true,...(executable?{executablePath:executable}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  const page=await browser.newPage({viewport:{width:900,height:600}});
  await page.setContent('<iframe sandbox="allow-scripts" style="width:800px;height:600px"></iframe>');
  const module={id:'size',title:'高度测试',goal:'检查容器尺寸',html:'<div id="app"></div>',css:'body{display:flex;justify-content:center;min-height:100vh}#app{width:700px}.card{height:780px;background:#fff}',js:'Studio.render(`<div id="app"><div class="card">课件内容</div></div>`)'};
  await page.locator('iframe').evaluate((el,html)=>{el.srcdoc=html},sandboxDocument(module,{},'sizecheck1234'));
  const frame=page.frameLocator('iframe');await frame.locator('.card').waitFor();
  const result=await frame.locator('body').evaluate(body=>({display:getComputedStyle(body).display,root:document.getElementById('lesson').getBoundingClientRect().height,status:document.getElementById('runtime-status').getBoundingClientRect().height,scroll:document.documentElement.scrollHeight}));
  assert.equal(result.display,'block');assert.ok(result.root>=780);assert.ok(result.status<40,JSON.stringify(result));assert.ok(result.scroll<900,JSON.stringify(result));
 }finally{await browser.close()}
});
test('全主题验收只在参数上报、可见读数和服务端算式一致时修复无效检查',async()=>{
 const parameters={a:{min:1,max:10,default:3},b:{min:1,max:10,default:4}};
 const task={id:'area',kind:'number',prompt:'当前斜边正方形面积是多少？',value:{op:'add',args:[{op:'mul',args:[{var:'a'},{var:'a'}]},{op:'mul',args:[{var:'b'},{var:'b'}]}]}};
 const page={id:'proof',title:'勾股面积',goal:'改变直角边观察面积',html:'<div id="app"></div>',css:'',js:'function draw(){Studio.render(`<label>边a<input id="slider-a" data-input="a" type="number" min="1" max="10" value="${Studio.state.a}"></label><output id="reading-c2">${Studio.state.a*Studio.state.a+Studio.state.b*Studio.state.b}</output>`)}Studio.on("input",e=>{if(e.id==="a"){Studio.set({a:Number(e.value)});draw()}});draw();',checks:[{action:'input',target:'#slider-a',value:'3',expect:'#reading-c2',text:'25'}]};
 assert.equal((await verifyCoursewareModule(page,parameters,{tasks:[task]})).checks,1);
 assert.equal(page.checks[0].value,'4');assert.equal(page.checks[0].text,'32');
 const stale={...page,checks:[{action:'input',target:'#slider-a',value:'5',expect:'#reading-c2',text:'25'}]};
 assert.equal((await verifyCoursewareModule(stale,parameters,{tasks:[task]})).checks,1);
 assert.notEqual(stale.checks[0].text,'25');
 const fake={...page,js:page.js.replace('Studio.state.a*Studio.state.a+Studio.state.b*Studio.state.b','99'),checks:[{action:'input',target:'#slider-a',value:'3',expect:'#reading-c2',text:'99'}]};
 await assert.rejects(()=>verifyCoursewareModule(fake,parameters,{tasks:[task]}),/交互没有改变被检查的可见读数/);
});
test('点击验收值过期时按真实状态与学习算式修正，伪造画面不能通过',async()=>{
 const parameters={chickens:{min:0,max:20,default:3},rabbits:{min:0,max:20,default:2}};
 const tasks=[{id:'heads',kind:'number',prompt:'当前有多少个头？',value:{op:'add',args:[{var:'chickens'},{var:'rabbits'}]}},{id:'feet',kind:'number',prompt:'当前有多少只脚？',value:{op:'add',args:[{op:'mul',args:[{var:'chickens'},2]},{op:'mul',args:[{var:'rabbits'},4]}]}}];
 const js='function draw(){Studio.render(`<button data-action="inc-chickens">增加鸡</button><button data-action="inc-rabbits">增加兔</button><output id="head-value">${Studio.state.chickens+Studio.state.rabbits}</output><output id="feet-value">${2*Studio.state.chickens+4*Studio.state.rabbits}</output>`)}Studio.on("action",e=>{if(e.id==="inc-chickens")Studio.set({chickens:Studio.state.chickens+1});if(e.id==="inc-rabbits")Studio.set({rabbits:Studio.state.rabbits+1});draw()});draw();';
 const page={id:'cage',title:'头和脚',goal:'点击改变鸡兔数量',html:'<div id="app"></div>',css:'',js,checks:[{action:'click',target:'[data-action="inc-chickens"]',expect:'#head-value',text:'6'},{action:'click',target:'[data-action="inc-rabbits"]',expect:'#feet-value',text:'18'}]};
 assert.equal((await verifyCoursewareModule(page,parameters,{tasks})).checks,2);assert.equal(page.checks[1].text,'20');
 const fake={...page,js:js.replace('Studio.set({rabbits:Studio.state.rabbits+1})','Studio.local.counter=(Studio.local.counter||0)+1').replace('2*Studio.state.chickens+4*Studio.state.rabbits','(Studio.local.counter?20:14)'),checks:[{action:'click',target:'[data-action="inc-rabbits"]',expect:'#feet-value',text:'20'}]};
 await assert.rejects(()=>verifyCoursewareModule(fake,parameters,{tasks}),/没有对应的可信参数更新/);
});
const module={id:'mean',title:'平均分配',goal:'通过改变人数观察每人所得',html:'<p>平均分配实验</p>',css:'section{max-width:100%;padding:12px}svg{width:100%}',js:'function draw(){Studio.render(\'<section><label>人数<input aria-label="人数" data-input="people" type="number" value="\'+Studio.state.people+\'"></label><output id="amount">每人 \'+(Studio.state.total/Studio.state.people)+\' 份</output></section>\')} Studio.on("input",e=>{Studio.set({people:Number(e.value)});draw()});draw();',checks:[{action:'input',target:'[data-input="people"]',value:'4',expect:'#amount',text:'每人 3 份'}]};
test('关键控件对比度保留合格色，紫色按钮和绿色反馈按原色相校正',()=>{const original=readablePair([0,0,0],[255,255,255]);assert.equal(original.ratio,21);assert.deepEqual(original.foreground,[0,0,0]);const button=readablePair([255,255,255],[139,92,246],true);assert.ok(button.ratio>=4.5);assert.deepEqual(button.foreground,[255,255,255]);const feedback=readablePair([5,150,105],[255,255,255]);assert.ok(feedback.ratio>=4.5);assert.ok(feedback.foreground[1]<150)});
test('拼角路径读取真实几何端点，拒绝额外命令伪装扇形',()=>{assert.deepEqual(angleSector('M 100 100 L 200 100 A 100 100 0 0 1 100 200 Z'),{cx:100,cy:100,sx:200,sy:100,rx:100,ry:100,rotation:0,large:0,sweep:1,ex:100,ey:200});assert.throws(()=>angleSector('M 0 0 L 1 1 L 2 2 Z'),/圆扇形/)});
test('显示位数的舍入区间不误报合法连续力臂，明显错误仍拒绝',()=>{const data={forces:[30,20],arms:[3.3,2],torques:[100,40],rounding:{force:[.05,.05],arm:[.05,.05],torque:[.05,.05]},left:{x:0,y:2},right:{x:2,y:0},pivot:{x:1,y:1}};assert.doesNotThrow(()=>verifyLeverEvidence(data));assert.throws(()=>verifyLeverEvidence({...data,torques:[110,40]}),/力矩读数/)});
test('杠杆独立核对力矩、实际倾斜方向与支点边界',()=>{const data={forces:[2,1],arms:[3,2],torques:[6,2],left:{x:0,y:2},right:{x:2,y:0},pivot:{x:1,y:1}};assert.doesNotThrow(()=>verifyLeverEvidence(data));assert.throws(()=>verifyLeverEvidence({...data,left:{x:0,y:0},right:{x:2,y:2}}),/倾斜方向/);assert.throws(()=>verifyLeverEvidence({...data,torques:[3,2]}),/力矩读数/);assert.throws(()=>verifyLeverEvidence({...data,pivot:{x:4,y:1}}),/支点越过/)});
test('自由引擎允许新创意，教学动画保留原路径',()=>{assert.equal(needsSandbox('【互动课件】拖动三角形三个顶点观察内角和'),true);assert.equal(needsSandbox('【互动课件】制作一个折射率滑块探索新玩法'),true);assert.equal(needsSandbox('【教学动画】三角形内角和'),false);assert.equal(draftPlan('【教学动画】植物生长动画').board.animation.duration>0,true)});
test('蛋糕、披萨、巧克力和纸片共享数学逻辑但对象与封面对应',()=>{for(const [text,food]of [['蛋糕','cake'],['披萨','pizza'],['巧克力','chocolate'],['纸片','paper']]){const asset=assetFromPlan(draftPlan('【互动课件】拖动'+text+'等分认识分数',{title:text+'分数实验'}));assert.equal(validateAsset(asset).ok,true);assert.equal(asset.definition.board.widgets[0].food,food);assert.match(autoCover(asset),new RegExp(text));assert.equal(evaluate('interactive',{pieces:4,taken:1,taskId:'pizza_fraction_answer',answer:'1/4'},asset.definition).result,'correct');if(food!=='pizza')assert.doesNotMatch(autoCover(asset),/披萨/)}});
test('危险HTML、网络代码、DOM和脚本语法错误不能进入作品',()=>{assert.deepEqual(coursewareIssues({version:1,engine:'sandbox',modules:[module]}),[]);for(const override of [{html:'<script>alert(1)</script>'},{html:'<img src="https://invalid.test">'},{css:'@import "https://invalid.test"'},{js:'fetch("/api/auth/me")'},{js:'document.cookie'},{js:'function {'}])assert.ok(coursewareIssues({version:1,engine:'sandbox',modules:[{...module,...override}]}).length)});
test('本页SVG箭头和渐变可用，外部URL仍被拒绝；局部布局变量不误判',()=>{
 assert.equal(unsafeMarkupURL('url(#arrow)'),false);assert.equal(unsafeMarkupURL('url("#gradient")'),false);
 for(const value of ['url(https://example.test/x)','url(//example.test/x)','url(#safe);url(data:text/html,x)','javascript:alert(1)'])assert.equal(unsafeMarkupURL(value),true);
 assert.deepEqual(coursewareIssues({version:1,engine:'sandbox',modules:[{...module,css:'path{marker-end:url(#arrow)}',js:'const top=40;'+module.js}]}),[]);
});
test('仅消除未使用的首行DOM挂载声明，实际DOM操作仍然拒绝',()=>{
 const prepared=prepareCoursewareModule({...module,js:"const app = document.getElementById('app');\n"+module.js});assert.equal(prepared.js,module.js);assert.deepEqual(coursewareIssues({version:1,engine:'sandbox',modules:[prepared]}),[]);
 const active=prepareCoursewareModule({...module,js:"const app = document.getElementById('app');\napp.textContent='hello';"+module.js});assert.match(active.js,/document/);assert.ok(coursewareIssues({version:1,engine:'sandbox',modules:[active]}).length);
});
test('Skills按阶段加载，服务端评价保持确定性',async()=>{const a=await coursewareSkills('design'),b=await coursewareSkills('repair');assert.ok(a.names.includes('instructional-design'));assert.ok(!a.names.includes('courseware-repair'));assert.deepEqual(b.names,['courseware-repair','courseware-validator']);const asset=assetFromPlan({...draftPlan('用数轴观察正负数'),runtime:{engine:'sandbox'},parameters:{total:{min:12,max:12,default:12},people:{min:1,max:10,default:3}},board:{version:1,widgets:[{id:'info',kind:'note',title:'分配',text:'观察每人所得'}],tasks:[{id:'mean',kind:'number',prompt:'每人可以分到多少份？',value:{op:'div',args:[{var:'total'},{var:'people'}]}}]},courseware:{version:1,engine:'sandbox',modules:[module]}});assert.equal(evaluate('interactive',{total:12,people:4,taskId:'mean',answer:3},asset.definition).result,'correct');assert.equal(evaluate('interactive',{total:12,people:4,taskId:'mean',answer:4},asset.definition).result,'incorrect')});
test('真实浏览器操作模型，工作器超时可终止',async()=>{await verifyCoursewareModule(module,{total:{min:12,max:12,default:12},people:{min:1,max:10,default:3}});await assert.rejects(()=>verifyCoursewareModule({...module,js:'Studio.on("input",()=>{});Studio.render("<p>等待</p>");while(true){}'},{people:{min:1,max:10,default:3}}),/时间限制/)});
test('数学计算覆盖直角、钝角、退化和零次试验边界',()=>{
 const m=coursewareMath(),right=m.triangle([[0,0],[3,0],[0,4]]);
 assert.equal(right.kind,'直角三角形');assert.ok(Math.abs(right.angles[0]-90)<1e-9);assert.ok(Math.abs(right.angles[1]-53.13010235415598)<1e-9);assert.ok(Math.abs(right.sum-180)<1e-9);
 assert.equal(m.triangle([[0,0],[1,0],[-1,1]]).kind,'钝角三角形');assert.equal(m.triangle([[0,0],[1,1],[2,2]]),null);
 assert.equal(m.mean([2,5,8]),5);assert.equal(m.frequency(0,0),null);assert.equal(m.frequency(3,4),.75);assert.throws(()=>m.frequency(4,3));assert.equal(m.lever(2,6,3,4).balanced,true);assert.equal(m.fraction(1,4),.25);
});
test('服务端由原始坐标重算三角形读数，不采用客户端上传的角度答案',()=>{
 const parameters={ax:0,ay:0,bx:3,by:0,cx:0,cy:4,claimedAngle:12},args=['ax','ay','bx','by','cx','cy'].map(key=>({var:key}));
 assert.ok(Math.abs(evalExpr({op:'triangle_angle_a',args},parameters)-90)<1e-9);
 assert.ok(Math.abs(evalExpr({op:'triangle_max',args},parameters)-90)<1e-9);
 assert.ok(Math.abs(evalExpr({op:'triangle_sum',args},parameters)-180)<1e-9);
 assert.throws(()=>evalExpr({op:'triangle_sum',args:args.slice(0,2)},parameters),/参数数量/);
 assert.throws(()=>evalExpr({op:'triangle_sum',args},{...parameters,cx:6,cy:0}),/三点共线/);
});
test('互动方案的页数、重复ID和教学字段不能绕过生成边界',()=>{
 const valid={...draftPlan('【互动课件】正负数数轴'),runtime:{engine:'sandbox',reason:'按创意生成',audience:'初中',knowledge:['有理数'],objectives:['理解数的大小'],style:'清晰',modules:[{id:'one',title:'探索',goal:'比较数',interaction:'拖动',observable:'位置变化'}]}};
 assert.equal(normalizePlan(valid).runtime.modules.length,1);
 assert.throws(()=>normalizePlan({...valid,runtime:{...valid.runtime,modules:Array(7).fill(valid.runtime.modules[0])}}),/1–6/);
 assert.throws(()=>normalizePlan({...valid,runtime:{...valid.runtime,modules:[valid.runtime.modules[0],valid.runtime.modules[0]]}}),/编号重复/);
});
test('本页历史可以保存，未声明的集合不会作为平台数值参数上报',async()=>{
 const history={id:'history',title:'历史记录',goal:'抽样记录',html:'<div id="app"></div>',css:'',js:'function draw(){Studio.render(`<button data-action="sample">抽样</button><output id="history">${(Studio.state.history||[]).length}</output>`)}Studio.on("action",()=>{const history=[...(Studio.state.history||[]),{value:1}];Studio.set({people:history.length,history});draw()});draw();',checks:[{action:'click',target:'[data-action]',expect:'#history',text:'1'}]};
 await verifyCoursewareModule(history,{people:{min:0,max:10,default:0}});
});
test('旧动画兼容修复不会把自由课件改回模板或插入时间轴',()=>{
 const plan={...draftPlan('【互动课件】正负数数轴'),runtime:{engine:'sandbox'},creatorPrompt:'【互动课件】在数轴上拖动两个数字小球比较大小'};
 assert.equal(refreshStaleAnimationPlan(plan,plan.creatorPrompt),null);
});
test('需要采样数据的任务在零次时等待，满足条件后服务端重新计算',()=>{
 const asset=assetFromPlan({...draftPlan('【互动课件】正负数数轴'),creatorPrompt:'【互动课件】统计频率',runtime:{engine:'sandbox'},parameters:{hits:{min:0,max:20,default:0},trials:{min:0,max:20,default:0}},board:{version:1,widgets:[{id:'note',kind:'note',title:'统计',text:'先采集数据再观察'}],tasks:[{id:'ratio',kind:'number',prompt:'目前成功次数的频率是多少？',value:{op:'div',args:[{var:'hits'},{var:'trials'}]},ready:{trials:{min:1,max:20}}}]},courseware:{version:1,engine:'sandbox',modules:[module]}});
 assert.equal(evaluate('interactive',{hits:0,trials:0,taskId:'ratio',answer:'0'},asset.definition).result,'pending');
 assert.equal(evaluate('interactive',{hits:3,trials:4,taskId:'ratio',answer:'3/4'},asset.definition).result,'correct');
 assert.equal(evaluate('interactive',{hits:3,trials:4,taskId:'ratio',answer:1},asset.definition).result,'incorrect');
 const mixed=structuredClone(asset);mixed.definition.constraints.presentation='animation';assert.equal(validateAsset(mixed).ok,false);
});
test('SVG非等比视窗的拖动仍落在正确模型坐标',async()=>{
 const drag={id:'dragtest',title:'坐标拖动',goal:'拖动改变坐标',html:'<p>准备坐标</p>',css:'svg{width:100%;height:280px}',js:'function draw(){Studio.render(`<svg viewBox="0 0 400 200"><circle data-drag="point" tabindex="0" cx="${Studio.state.x}" cy="100" r="22" fill="#7566e8"/></svg><output id="reading">${Studio.state.x}</output>`)}Studio.on("drag",e=>{Studio.set({x:Math.round(e.x)});draw()});draw();',checks:[{action:'drag',target:'[data-drag]',x:300,y:100,expect:'#reading',text:'300'}]};
 await verifyCoursewareModule(drag,{x:{min:0,max:400,default:100}});
});
test('小球文字不遮挡拖动，分阶段处理器可由键盘操作',async()=>{
 const drag={id:'labeled_drag',title:'带文字的小球',goal:'拖动改变数值',html:'<div id="app"></div>',css:'svg{width:100%;height:200px}',js:'let held=false;function draw(){Studio.render(`<svg viewBox="0 0 400 200"><circle data-drag="point" tabindex="0" cx="${Studio.state.x}" cy="100" r="22" fill="#7566e8"/><text x="${Studio.state.x}" y="106" text-anchor="middle">A</text></svg><output id="reading">${Studio.state.x}</output>`)}Studio.on("drag",e=>{if(e.phase==="start")held=true;if(e.phase==="move"&&held){Studio.set({x:Math.round(e.x)});draw()}if(e.phase==="end")held=false});draw();',checks:[{action:'drag',target:'[data-drag]',x:300,y:100,expect:'#reading',text:'300'}]};
 await verifyCoursewareModule(drag,{x:{min:0,max:400,default:100}});
});
