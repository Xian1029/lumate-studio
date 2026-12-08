import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyCoursewareModule} from '../build/courseware-validation.js';

const parameters={n:{min:0,max:2,default:0}};
const base={id:'counter',title:'计数实验',goal:'用按钮和滑条调整数量',html:'<div id="app"></div>',css:'',checks:[{action:'click',target:'[data-action="add"]',expect:'#reading',text:'1'}]};
const script=sliderValue=>'function draw(){Studio.render(`<input type="range" data-input="n" min="0" max="2" value="'+sliderValue+'"><button data-action="add">加一</button><output id="reading">${Studio.state.n}</output>`)}Studio.on("input",e=>{Studio.set({n:Number(e.value)});draw()});Studio.on("action",()=>{Studio.set({n:Math.min(2,Studio.state.n+1)});draw()});draw();';

test('平台独立检查按钮改变状态后滑条是否同步',async()=>{
 await assert.rejects(()=>verifyCoursewareModule({...base,js:script('0')},parameters),/操作控件与可信状态不同步/);
 assert.equal((await verifyCoursewareModule({...base,js:script('${Studio.state.n}')},parameters)).checks,1);
});

test('操作后才出现的状态读数可以验收，始终缺失时给出明确错误',async()=>{
 const page={id:'magnet',title:'磁极实验',goal:'点击磁铁后观察磁极状态',html:'<div id="app"></div>',css:'',checks:[{action:'click',target:'[data-action="flip"]',expect:'[data-state-value="magnetPole"]',text:'1'}]};
 const js='function draw(){Studio.render(`<button data-action="flip">翻转磁铁</button><svg data-model viewBox="0 0 100 50"><rect x="${Studio.state.magnetPole?30:10}" y="10" width="30" height="20"/></svg>${Studio.state.magnetPole?`<output data-state-value="magnetPole">${Studio.state.magnetPole}</output>`:""}`)}Studio.on("action",()=>Studio.update({magnetPole:1},draw));draw();';
 const bounds={magnetPole:{min:0,max:1,default:0}};
 assert.equal((await verifyCoursewareModule({...page,js},bounds)).checks,1);
 await assert.rejects(()=>verifyCoursewareModule({...page,js:js.replace('<output data-state-value="magnetPole">${Studio.state.magnetPole}</output>','<output>没有状态标记</output>')},bounds),/交互断言失败/);
});

test('平台独立检查未写在生成断言中的滑条',async()=>{
 const broken={...base,js:'function draw(){Studio.render(`<input type="range" data-input="n" min="0" max="2" value="${Studio.state.n}"><button data-action="add">加一</button><output id="reading">${Studio.state.n}</output>`)}Studio.on("input",()=>{});Studio.on("action",()=>{Studio.set({n:Studio.state.n+1});draw()});draw();'};
 await assert.rejects(()=>verifyCoursewareModule(broken,parameters),/操作控件没有更新可信状态/);
});

test('局部进度滑条、完成按钮和实际图形数量必须双向联动',async()=>{
 const page={id:'progress',title:'完成进度',goal:'拖动与点击都改变实际图形数量',html:'<div id="app"></div>',css:'',checks:[{action:'click',target:'[data-action="fill"]',expect:'#count',text:'2'}]};
 const script=handler=>'let progress=0;function draw(){Studio.render(`<input type="range" data-input="progress" min="0" max="2" value="${progress}"><button data-action="fill">全部完成</button><div>${Array.from({length:progress},()=>\'<span data-piece>●</span>\').join(\'\')}</div><output id="count" data-progress-items="[data-piece]">${progress}</output>`)}Studio.on("input",e=>{'+handler+'});Studio.on("action",()=>{progress=2;draw()});draw();';
 await assert.rejects(()=>verifyCoursewareModule({...page,js:script('')},{}),/进度滑条与实际可见图形数量不同步|进度滑条没有驱动画面/);
 assert.equal((await verifyCoursewareModule({...page,js:script('progress=Number(e.value);draw()')},{})).checks,1);
});

test('边界处无变化的减量检查先建立可验证前置状态',async()=>{
 const page={id:'decrease',title:'减量实验',goal:'操作滑条和减量按钮',html:'<div id="app"></div>',css:'',js:'function draw(){Studio.render(`<input type="range" data-input="n" min="0" max="5" value="${Studio.state.n}"><button data-action="less">减少一格</button><output id="reading">${Studio.state.n}</output>`)}Studio.on("input",e=>{Studio.set({n:Number(e.value)});draw()});Studio.on("action",()=>{Studio.set({n:Math.max(0,Studio.state.n-1)});draw()});draw();',checks:[{action:'click',target:'[data-action="less"]',expect:'#reading',text:'0'}]};
 const task={id:'amount',kind:'number',prompt:'当前还剩几格？',value:{var:'n'}};
 assert.equal((await verifyCoursewareModule(page,{n:{min:0,max:5,default:0}},{tasks:[task]})).checks,1);
 assert.deepEqual(page.checks[0].setup,[{action:'input',target:'[data-input="n"]',value:'5'}]);
 assert.equal(page.checks[0].text,'4');
});

test('铺设对象尺寸不能改变固定地面，未铺分块必须可见',async()=>{
 const js='function draw(){const fw=Studio.state.floorWidth,tw=Studio.state.tileWidth,total=Math.ceil(fw/tw);const slots=Array.from({length:total},(_,i)=>`<rect data-tiling-slot x="${10+i*tw*40}" y="10" width="${Math.min(tw,fw-i*tw)*40}" height="40" fill="#fff4d4" stroke="#b45309"/>`).join("");Studio.render(`<input type="range" data-input="floorWidth" min="1" max="3" value="${fw}"><input type="range" data-input="tileWidth" data-object-size-input min="1" max="2" value="${tw}"><svg viewBox="0 0 220 100"><rect data-reference-region x="10" y="10" width="${fw*40}" height="40" fill="#fff4d4"/>${slots}<rect data-paved-tile x="10" y="10" width="${Math.min(tw,fw)*40}" height="40" fill="#a78bfa"/></svg><output id="paved" data-progress-items="[data-paved-tile]">1</output><output id="total">${total}</output>`)}Studio.on("input",e=>{Studio.set({[e.id]:Number(e.value)});draw()});draw();';
 const page={id:'tiling',title:'铺砖实验',goal:'调整砖块宽度观察分块',html:'<div id="app"></div>',css:'',js,checks:[{action:'input',target:'[data-input="tileWidth"]',value:'2',expect:'#total',text:'1'}]};
 const bounds={floorWidth:{min:1,max:3,default:2},tileWidth:{min:1,max:2,default:1}};
 assert.equal((await verifyCoursewareModule(page,bounds,{tiling:true})).checks,1);
 const broken={...page,js:js.replace('width="${fw*40}" height="40" fill="#fff4d4"','width="${fw*tw*40}" height="40" fill="#fff4d4"')};
 await assert.rejects(()=>verifyCoursewareModule(broken,bounds,{tiling:true}),/对象尺寸变化改变了固定参照区域/);
});

test('全新题材的可信状态、数值读数和图形变化由平台独立核对',async()=>{
 const page={id:'magnet',title:'磁力实验',goal:'调整磁力观察磁针位置',html:'<div id="app"></div>',css:'',checks:[{action:'input',target:'[data-input="force"]',value:'2',expect:'#reading',text:'2'}]};
 const source='function draw(){const value=Studio.state.force;Studio.render(`<input type="range" data-input="force" min="0" max="2" value="${value}"><span data-state-value="force">${value}</span><svg data-model viewBox="0 0 100 60"><circle cx="${10+value*20}" cy="30" r="8"/></svg><output id="reading">${value}</output>`)}Studio.on("input",e=>Studio.update({force:Number(e.value)},draw));draw();';
 const bounds={force:{min:0,max:2,default:0}};
 assert.equal((await verifyCoursewareModule({...page,js:source},bounds,{sourceContract:true})).checks,1);
 await assert.rejects(()=>verifyCoursewareModule({...page,js:source.replace('>${value}</span>','>${value+1}</span>')},bounds,{sourceContract:true}),/可见参数读数与可信状态不同步/);
 await assert.rejects(()=>verifyCoursewareModule({...page,js:source.replace('${10+value*20}','10')},bounds,{sourceContract:true}),/主要教学图形或样式没有随可信状态变化/);
});

test('用户明确要求拖动对象时，生成的点击或输入检查不能冒充拖动验收',async()=>{
 const page={...base,js:script('${Studio.state.n}')};
 await assert.rejects(()=>verifyCoursewareModule(page,parameters,{objectDrag:true}),/原始需求要求拖动对象/);
});

test('纯拖动新题材可由平台检查真实图形变化，不强制附加滑条或按钮',async()=>{
 const page={id:'drag_scene',title:'移动模型',goal:'拖动物体观察位置',html:'<div id="app"></div>',css:'',js:'let x=20;function draw(){Studio.render(`<svg data-model data-surface viewBox="0 0 100 100" width="300"><circle data-drag="object" tabindex="0" role="button" aria-label="拖动物体" cx="${x}" cy="50" r="10" fill="purple"/></svg><output id="reading">${x}</output>`)}Studio.on("drag",e=>{if(e.id==="object"&&e.phase==="end"){x=Math.round(e.x);draw()}});draw();',checks:[{action:'drag',target:'[data-drag="object"]',x:80,y:50,expect:'#reading',text:'80'}]};
 assert.equal((await verifyCoursewareModule(page,{},{objectDrag:true,sourceContract:true})).checks,1);
});
test('首条拖动检查坐标写错时只按真实目标修正，状态与主图未改变仍拒绝',async()=>{
 const page={id:'drag_target',title:'拖动目标',goal:'将物体拖到目标',html:'<div id="app"></div>',css:'',checks:[{action:'drag',target:'[data-drag="object"]',x:40,y:50,expect:'#reading',text:'1'}]};
 const draw='function draw(){Studio.render(`<svg data-model data-surface viewBox="0 0 100 100" width="300"><rect data-drop-slot x="70" y="40" width="20" height="20" fill="${Studio.state.n?\'green\':\'orange\'}"/><circle data-drag="object" tabindex="0" role="button" aria-label="拖动物体" cx="20" cy="50" r="8" fill="purple"/></svg><output id="reading">${Studio.state.n}</output>`)}';
 const working={...page,js:draw+'Studio.on("drag",e=>{if(e.phase==="end"&&e.x>=70&&e.x<=90)Studio.update({n:1},draw)});draw();'};
 assert.equal((await verifyCoursewareModule(working,{n:{min:0,max:1,default:0}},{sourceContract:true,objectDrag:true})).checks,1);
 assert.ok(working.checks[0].x>=70&&working.checks[0].x<=90);
 await assert.rejects(()=>verifyCoursewareModule({...page,js:draw+'Studio.on("drag",()=>draw());draw();'},{n:{min:0,max:1,default:0}},{sourceContract:true,objectDrag:true}),/交互断言失败/);
});

test('平台验收支持与运行时一致的 HTML 拖动坐标面',async()=>{
 const page={id:'html_drag',title:'词语拖放',goal:'拖动词语改变排列',html:'<div id="app"></div>',css:'',js:'let x=20;function draw(){Studio.render(`<div data-model data-surface style="position:relative;width:200px;height:100px;background:#eee"><span data-drag="word" tabindex="0" role="button" aria-label="拖动词语" style="position:absolute;left:${x-10}px;top:40px;width:20px;height:20px;background:purple"></span></div><output id="reading">${x}</output>`)}Studio.on("drag",e=>{if(e.id==="word"&&e.phase==="end"){x=Math.round(e.x);draw()}});draw();',checks:[{action:'drag',target:'[data-drag="word"]',x:120,y:50,expect:'#reading',text:'120'}]};
 assert.equal((await verifyCoursewareModule(page,{},{objectDrag:true,sourceContract:true})).checks,1);
 const fallback={...page,js:page.js.replace('data-model data-surface','data-model')};
 assert.equal((await verifyCoursewareModule(fallback,{},{objectDrag:true,sourceContract:true})).checks,1);
});

test('模型漏写拖动 checks 时，平台独立执行真实拖放并核对图形',async()=>{
 const page={id:'probe_drag',title:'拖动图形',goal:'拖动观察位置',html:'<div id="app"></div>',css:'',js:'let x=20;function draw(){Studio.render(`<div data-model data-surface style="position:relative;width:200px;height:100px;background:#eee"><span data-drag="object" tabindex="0" role="button" aria-label="拖动对象" style="position:absolute;left:${x-10}px;top:40px;width:20px;height:20px;background:purple"></span></div><button data-action="advance">向前</button><output id="reading">${x}</output>`)}Studio.on("drag",e=>{if(e.phase==="end"){x=Math.round(e.x);draw()}});Studio.on("action",()=>{x=40;draw()});draw();',checks:[{action:'click',target:'[data-action="advance"]',expect:'#reading',text:'40'}]};
 assert.equal((await verifyCoursewareModule(page,{},{objectDrag:true,sourceContract:true})).checks,1);
});
