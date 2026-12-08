import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {coursewareModel,designCourseware,applyCoursewareEdit as editCourseware,generateCourseware,normalizeCoursewareExpression,removeNamedCoursewareTask,moduleDuplicatesGradedTasks} from '../build/courseware-ai.js';
import {graphicParameterIssue} from '../build/graphic-engine.js';

async function provider(responses,run){
 const original=globalThis.fetch,key=process.env.AI_API_KEY;let calls=[];
 process.env.AI_API_KEY='synthetic-test-key';
 globalThis.fetch=async(_url,request)=>{calls.push(JSON.parse(request.body));const next=responses.shift();if(next instanceof Error)throw next;return new Response(JSON.stringify(next.body),{status:next.status||200,headers:{'Content-Type':'application/json'}})};
 try{await run(calls)}finally{globalThis.fetch=original;if(key===undefined)delete process.env.AI_API_KEY;else process.env.AI_API_KEY=key}
}
const completion=output=>({body:{choices:[{finish_reason:'stop',message:{content:typeof output==='string'?output:JSON.stringify(output)}}],usage:{prompt_tokens:100,completion_tokens:50,total_tokens:150}}});
test('生成页不能用本地计数面板冒充正式学习任务完成状态',()=>{
 assert.equal(moduleDuplicatesGradedTasks({html:'<div id="app"></div>',js:'Studio.render(`<div class="task-panel">任务1：测试3次 ✅ 完成！</div>`)'}),true);
 assert.equal(moduleDuplicatesGradedTasks({html:'<div id="app"></div>',js:'Studio.render(`<p>观察同名磁极的排斥现象</p>`)'}),false);
});
test('有限常量包装保持数学含义，未知算式仍交给严格校验',()=>{assert.deepEqual(normalizeCoursewareExpression({op:'mul',args:[{var:'mass'},{const:10}]}),{op:'mul',args:[{var:'mass'},10]});assert.deepEqual(normalizeCoursewareExpression({const:'10'}),{const:'10'});assert.deepEqual(normalizeCoursewareExpression({const:10,extra:true}),{const:10,extra:true})});
const plan={title:'抽样频率探索',description:'改变实验次数，观察频率',subject:'数学',grade:'初中',learningObjectives:['区别概率和频率'],knowledgePointIds:['频率'],parameters:{hits:{min:0,max:100,default:0},trials:{min:0,max:100,default:0}},tasks:[{id:'frequency',prompt:'当前事件的频率是多少？',kind:'number',value:{op:'div',args:[{var:'hits'},{var:'trials'}]},ready:{trials:{min:1,max:100}}}],modules:[{id:'experiment',title:'抽样探索',goal:'改变试验次数观察频率',interaction:'抽样与重置',observable:'实际次数和频率变化'}]};
test('多页作品修改整套任务走任务协议，不误入页面代码修改',async()=>{
 const prior=plan.tasks[0],other={id:'reason',prompt:'这个事件更可能发生吗？',kind:'choice',value:0,choices:['是','否'],answer:'是',explanation:'观察频率。'};
 const modules=[{id:'one',title:'第一页'},{id:'two',title:'第二页'}],asset={subject:'数学',definition:{courseware:{modules},parameters:plan.parameters,board:{tasks:[prior,other]},learning_tasks:[prior.prompt,other.prompt],constraints:{taskCount:2}}};
 const changed={...prior,prompt:'当成功次数和总次数变化时，当前频率是多少？'};
 await provider([completion({tasks:[changed,other]})],async calls=>{
  const updated=await editCourseware(asset,'修改类别：学习任务与反馈\n修改对象：整个课件\n目标：让频率任务的题干明确根据当前数据作答');
  assert.equal(calls.length,1);assert.deepEqual(updated.definition.courseware.modules,modules);assert.equal(updated.definition.board.tasks[0].prompt,changed.prompt);assert.equal(updated.definition.board.tasks[1].prompt,other.prompt);
 });
});
test('要求只改一项任务时，整套任务返回结果不得暗改其他题',async()=>{
 const prior=plan.tasks[0],other={id:'reason',prompt:'原有概念题',kind:'choice',value:0,choices:['是','否'],answer:'是',explanation:'原有解释。'};
 const asset={subject:'数学',definition:{courseware:{modules:[{id:'one'},{id:'two'}]},parameters:plan.parameters,board:{tasks:[prior,other]},learning_tasks:[prior.prompt,other.prompt],constraints:{taskCount:2}}};
 const changed=[{...prior,prompt:'根据当前次数求频率'}, {...other,prompt:'被意外改写的题目'}];
 await provider([completion({tasks:changed}),completion({tasks:changed})],async()=>{
  await assert.rejects(()=>editCourseware(asset,'修改类别：学习任务与反馈\n修改对象：整个课件\n目标：只修改一项任务的题干，其他任务保持不变'),/其他任务也发生变化/);
  assert.equal(asset.definition.board.tasks[1].prompt,'原有概念题');
 });
});
test('取消指定任务同步任务清单，旧课件页面和剩余任务保持原样',()=>{
 const tasks=[{id:'count',prompt:'在阅读判断练习中，你判断正确的次数是多少？',kind:'number',value:{var:'hits'}},{id:'reason',prompt:'文章运用了什么修辞？',kind:'choice',value:0,choices:['比喻','拟人'],answer:'比喻',explanation:'观察文本。'}];
 const modules=[{id:'one',html:'原页面',js:'原交互'},{id:'two',html:'第二页',js:'另一个交互'}],asset={definition:{courseware:{modules},board:{tasks},learning_tasks:tasks.map(t=>t.prompt),constraints:{taskCount:2}}};
 const updated=removeNamedCoursewareTask(asset,'修改类别：学习任务与反馈\n修改对象：整个课件\n目标：取消任务：在阅读判断练习中，你判断正确的次数是多少？');
 assert.deepEqual(updated.definition.board.tasks,[tasks[1]]);assert.deepEqual(updated.definition.courseware.modules,modules);assert.equal(updated.definition.constraints.taskCount,1);assert.equal(asset.definition.board.tasks.length,2);
 assert.throws(()=>removeNamedCoursewareTask(asset,'修改类别：学习任务与反馈\n修改对象：整个课件\n目标：取消任务：不存在的题目'),/未找到/);
});
test('方案阶段退回题干已给出答案的计数题，再要求知识点相关任务',async()=>{
 const base={title:'磁铁探索',description:'操作磁铁观察吸引和排斥',subject:'科学',grade:'小学',learningObjectives:['理解同名磁极排斥'],knowledgePointIds:['磁极相互作用'],parameters:{repelCount:{min:0,max:4,default:0}},modules:[{id:'magnet',title:'磁极探索',goal:'观察同名磁极排斥',interaction:'拖动并翻转磁铁',observable:'磁铁互相推开'}]};
 const broken={...base,tasks:[{id:'repel',prompt:'当排斥次数达到2次时，同名磁极相互排斥的次数是多少？',kind:'number',value:{var:'repelCount'},ready:{repelCount:{min:2,max:2}},explanation:'排斥次数为2次。'}]};
 const corrected={...base,tasks:[{id:'repel',prompt:'将两块磁铁的同名磁极相对时，会出现什么现象？',kind:'choice',value:0,choices:['相互排斥','相互吸引'],answer:'相互排斥',explanation:'同名磁极相互排斥。'}]};
 await provider([completion(broken),completion(corrected)],async calls=>{const result=await designCourseware('【互动课件】制作玩磁铁的闯关游戏，理解磁极知识',{});assert.equal(result.board.tasks[0].kind,'choice');assert.match(JSON.parse(calls[1].messages[1].content).validationIssues[0],/题干已经给出/)});
});
test('原始创意考查性质时，拒绝模型自行改成操作次数读数题',async()=>{
 const base={title:'磁铁探索',description:'用磁铁观察吸引和排斥',subject:'科学',grade:'小学',learningObjectives:['理解吸引次数和磁极作用'],knowledgePointIds:['磁极作用'],parameters:{attractedCount:{min:0,max:4,default:0,label:'吸引物体次数'}},modules:[{id:'magnet',title:'磁铁探索',goal:'观察磁力',interaction:'拖动磁铁靠近不同材料',observable:'材料移动或不动'}]};
 const broken={...base,tasks:[{id:'count',prompt:'你已经成功吸引了几个物体？',kind:'number',value:{var:'attractedCount'},ready:{attractedCount:{min:1,max:4}},explanation:'计数会增加。'}]};
 const corrected={...base,tasks:[{id:'material',prompt:'观察操作结果后，哪种物体会被磁铁吸引？',kind:'choice',value:0,choices:['铁钉','木块'],answer:'铁钉',explanation:'磁铁能够吸引铁制物体。'}]};
 await provider([completion(broken),completion(corrected)],async calls=>{const result=await designCourseware('【互动课件】玩磁铁闯关，理解磁铁能吸引哪些材料',{});assert.equal(result.board.tasks[0].id,'material');assert.match(JSON.parse(calls[1].messages[1].content).validationIssues[0],/只让学生复述操作次数/)});
});
test('方案拒绝把内部变量占位符和正确选项直接露给学生',async()=>{
 const base={title:'材料探索',description:'拖动磁铁观察材料',subject:'科学',grade:'小学',learningObjectives:['认识磁铁吸引的材料'],knowledgePointIds:['磁铁吸引铁'],parameters:{materialIndex:{min:0,max:2,default:0,label:'材料序号'}},modules:[{id:'magnet',title:'材料探索',goal:'观察不同材料',interaction:'拖动磁铁',observable:'铁钉移动，木块不动'}]};
 const broken={...base,tasks:[{id:'material',prompt:'现在材料编号为【materialIndex】，磁铁能吸引铁钉吗？',kind:'choice',value:0,choices:['能','不能'],answer:'能',explanation:'铁制品可以被磁铁吸引。'}]};
 const corrected={...base,tasks:[{id:'material',prompt:'观察磁铁靠近不同材料后的变化，哪种物品会被吸引？',kind:'choice',value:0,choices:['铁钉','木块'],answer:'铁钉',explanation:'铁制品可以被磁铁吸引。'}]};
 await provider([completion(broken),completion(corrected)],async calls=>{const result=await designCourseware('【互动课件】拖动磁铁，观察哪些材料会被吸引',{});assert.equal(result.board.tasks[0].prompt,corrected.tasks[0].prompt);assert.match(JSON.parse(calls[1].messages[1].content).validationIssues[0],/内部变量占位符/)});
});
test('钟表方案参数错误只定位一次，修复保留分秒主题',async()=>{
 const clock={...plan,title:'钟表分秒探索',description:'拖动秒针并观察分针进位',parameters:{elapsedSeconds:{min:0,max:180,default:0}},tasks:[{id:'seconds',prompt:'当前累计经过多少秒？',kind:'number',value:{var:'elapsedSeconds'}}],modules:[{id:'clock',title:'表盘探索',goal:'认识分和秒',interaction:'拖动秒针更新累计秒数',observable:'秒针转动一圈时分针前进一格'}]};
 assert.equal(graphicParameterIssue(clock.parameters,true),null);
 const broken={...clock,parameters:{elapsedSeconds:{min:0,max:180}}};
 await provider([completion(broken),completion(clock)],async calls=>{
  const result=await designCourseware('【互动课件】认识钟表的分秒，用户可以在表盘上操作',{});
  assert.equal(result.parameters.elapsedSeconds.default,0);
  assert.equal(result.runtime.modules[0].interaction,clock.modules[0].interaction);
  const issues=JSON.parse(calls[1].messages.find(m=>m.role==='user').content).validationIssues;
  assert.equal(issues.length,1);assert.match(issues[0],/elapsedSeconds.*default/);assert.doesNotMatch(issues[0],/task1|task2|task3/);
 });
});
test('钟表方案拒绝分针位于刻度之间却问指向数字的错误题目',async()=>{
 const base={...plan,title:'钟表探索',parameters:{totalSeconds:{min:0,max:1000,default:0}},modules:[{id:'clock',title:'钟面',goal:'认识分秒',interaction:'拖动秒针',observable:'分针随秒针进位'}]};
 const broken={...base,tasks:[{id:'minute',prompt:'当累计秒数为90秒时，分针指向数字几？',kind:'number',value:{op:'div',args:[{var:'totalSeconds'},300]},ready:{totalSeconds:{min:90,max:90}}}]};
 const corrected={...base,tasks:[{id:'minute',prompt:'当前累计经过多少秒？',kind:'number',value:{var:'totalSeconds'}}]};
 await provider([completion(broken),completion(corrected)],async calls=>{const result=await designCourseware('【互动课件】认识钟表，拖动秒针观察分针',{});assert.equal(result.board.tasks[0].prompt,corrected.tasks[0].prompt);assert.match(JSON.parse(calls[1].messages[1].content).validationIssues[0],/位于两个数字之间/)});
});
test('明确要求时分秒时，方案不得遗漏小时状态与整点进位',async()=>{
 const basic={title:'认识钟表',description:'操作钟面',subject:'数学',grade:'小学',learningObjectives:['认识时分秒'],knowledgePointIds:['钟表时分秒'],parameters:{totalSeconds:{min:0,max:1000,default:0}},tasks:[{id:'seconds',prompt:'当前累计经过多少秒？',kind:'number',value:{var:'totalSeconds'}}],modules:[{id:'clock',title:'探索钟面',goal:'认识分秒',interaction:'拖动秒针',observable:'秒针一圈分针前进一格'}]};
 const complete={...basic,parameters:{...basic.parameters,clockHour:{min:1,max:12,default:12,label:'当前小时'}},tasks:[...basic.tasks,{id:'hour',prompt:'分针走一圈，时针前进多少大格？',kind:'choice',value:0,choices:['1大格','2大格'],answer:'1大格',explanation:'一时等于六十分'}],modules:[{...basic.modules[0],goal:'认识时分秒',interaction:'拖动秒针并操作时针',observable:'时针、分针、秒针联动；59分59秒后整点进位，小时读数更新'}]};
 await provider([completion(basic),completion(complete)],async calls=>{const result=await designCourseware('【互动课件】认识钟表的时分秒，用户可以在表盘上操作',{});assert.equal(result.parameters.clockHour.default,12);assert.match(JSON.parse(calls[1].messages[1].content).validationIssues[0],/时分秒/)})
});
test('题干固定复合数量时，不能用全参数范围冒充已满足作答条件',async()=>{
 const base={title:'鸡兔数量探索',description:'调整鸡兔数量观察头脚',subject:'数学',grade:'小学',learningObjectives:['理解头脚关系'],knowledgePointIds:['鸡兔同笼'],parameters:{chickens:{min:0,max:20,default:3},rabbits:{min:0,max:20,default:2}},tasks:[{id:'rabbits',prompt:'如果共有8个头、26只脚，那么兔有几只？请先调整数量再作答。',kind:'number',value:{var:'rabbits'},ready:{chickens:{min:0,max:20},rabbits:{min:0,max:20}}}],modules:[{id:'cage',title:'数头脚',goal:'观察头脚变化',interaction:'调整鸡兔数量',observable:'头脚读数随操作变化'}]};
 const fixed={...base,tasks:[{...base.tasks[0],ready:{chickens:{min:3,max:3},rabbits:{min:5,max:5}}}]};
 await provider([completion(base),completion(fixed)],async calls=>{const result=await designCourseware('【互动课件】鸡兔同笼，拖动鸡兔数量观察头和脚',{});assert.equal(result.board.tasks[0].ready.rabbits.min,5);assert.match(JSON.parse(calls[1].messages[1].content).validationIssues[0],/特定数值状态|特定状态/)});
});
test('连续两次生成 DOM 代码时，钟表页使用安全救援实现并通过真实浏览器验收',async()=>{
 const broken={id:'module1',title:'探索钟面',goal:'认识分秒',html:'<div id="app"></div>',css:'',js:'document.body.innerHTML="错误";',checks:[{action:'click',target:'button',expect:'#app',text:'完成'}]};
 const clockPlan={title:'钟表分秒',description:'拖动秒针观察分针',subject:'数学',grade:'小学',creatorPrompt:'【互动课件】认识钟表的时分秒，用户可以在表盘上操作',parameters:{totalSeconds:{min:0,max:1000,default:0,label:'累计秒数'}},runtime:{engine:'sandbox',modules:[{id:'module1',title:'探索钟面',goal:'认识分秒',interaction:'拖动秒针',observable:'秒针一圈时分针移动一格'}]},board:{tasks:[{id:'minute',prompt:'当累计秒数为90秒时，分针指向数字几？',kind:'number',ready:{totalSeconds:{min:90,max:90}},value:{op:'div',args:[{var:'totalSeconds'},300]}}]}};
 await provider([completion(broken),completion(broken)],async calls=>{const result=await generateCourseware(clockPlan);assert.equal(calls.length,2);assert.equal(result.courseware.verification.browser,true);assert.match(result.courseware.modules[0].js,/Studio\.render/);assert.doesNotMatch(result.courseware.modules[0].js,/document\./);assert.match(result.board.tasks[0].prompt,/分针从12起走过多少小格/);assert.deepEqual(result.board.tasks[0].value,{op:'div',args:[{var:'totalSeconds'},60]});assert.ok(result.board.tasks.some(t=>/时针前进多少大格/.test(t.prompt)))});
 const oldHash=createHash('sha256').update(JSON.stringify({plan:clockPlan,spec:clockPlan.runtime.modules[0]})).digest('hex');
 await provider([],async calls=>{const result=await generateCourseware(clockPlan,undefined,{load:async(_key,hash)=>hash===oldHash?{candidate:broken}:null});assert.equal(calls.length,0);assert.equal(result.courseware.verification.browser,true)});
});
test('单页输出截断时只精简重生成一次，原方案及质量指标保留',async()=>{
 const good={id:'scene',title:'长度观察',goal:'调整长度观察图形',html:'<div id="app"></div>',css:'',js:'function draw(){const n=Studio.state.length;Studio.render(`<input type="range" data-input="length" min="1" max="3" value="${n}"><output data-state-value="length">${n}</output><svg data-model viewBox="0 0 100 40"><rect x="5" y="5" width="${n*20}" height="20"/></svg><output id="reading">${n}</output>`)}Studio.on("input",e=>Studio.update({length:Number(e.value)},draw));draw();',checks:[{action:'input',target:'[data-input="length"]',value:'3',expect:'#reading',text:'3'}]};
 const shortPlan={title:'长度观察',description:'调整长度',subject:'数学',grade:'小学',creatorPrompt:'【互动课件】观察长度变化',parameters:{length:{min:1,max:3,default:1}},runtime:{engine:'sandbox',modules:[{id:'scene',title:'长度观察',goal:'调整长度观察图形',interaction:'移动滑块',observable:'长方形长度随参数变化'}]},board:{tasks:[{id:'length',prompt:'当前长度是多少？',kind:'number',value:{var:'length'}}]}};
 const truncated={body:{choices:[{finish_reason:'length',message:{content:'{"id":"scene"'}}]}};
 let saved;
 await provider([truncated,completion(good)],async calls=>{const result=await generateCourseware(shortPlan,undefined,{save:async(_key,_hash,state,output)=>{if(state==='passed')saved=output}});assert.equal(calls.length,2);assert.equal(result.courseware.verification.browser,true);assert.equal(saved.quality.firstPass,false);assert.equal(saved.quality.finalPass,true);assert.equal(saved.quality.repairCount,1);});
});
test('再生成意外引入不安全代码时，最后一次局部修复仍须通过完整浏览器验收',async()=>{
 const plan={title:'数量实验',description:'点击观察数量',subject:'数学',grade:'小学',creatorPrompt:'【互动课件】点击观察数量',parameters:{n:{min:0,max:3,default:0}},runtime:{engine:'sandbox',modules:[{id:'scene',title:'数量实验',goal:'观察数量',interaction:'点击增加',observable:'数量和图形一起增加'}]},board:{tasks:[{id:'count',prompt:'当前数量是多少？',kind:'number',value:{var:'n'}}]}};
 const base={id:'scene',title:'数量实验',goal:'观察数量',html:'<div id="app"></div>',css:'',checks:[{action:'click',target:'[data-action="add"]',expect:'#reading',text:'1'}]};
 const bad={...base,js:'function draw(){Studio.render(`<button data-action="add">增加</button><output id="reading">${Studio.state.n}</output><svg data-model viewBox="0 0 100 40"><rect x="5" y="5" width="${20+Studio.state.n*10}" height="20"/></svg>`)}Studio.on("action",()=>draw());draw();'};
 const unsafe={...base,js:'document.body.innerHTML="不安全";Studio.on("action",()=>{});'};
 const good={...base,js:'function draw(){Studio.render(`<button data-action="add">增加</button><output id="reading">${Studio.state.n}</output><svg data-model viewBox="0 0 100 40"><rect x="5" y="5" width="${20+Studio.state.n*10}" height="20"/></svg>`)}Studio.on("action",()=>Studio.update({n:Math.min(3,Studio.state.n+1)},draw));draw();'};
 let saved;
 await provider([completion(bad),completion(bad),completion(unsafe),completion(good)],async calls=>{const result=await generateCourseware(plan,undefined,{save:async(_key,_hash,state,output)=>{if(state==='passed')saved=output}});assert.equal(calls.length,4);assert.equal(result.courseware.verification.browser,true);assert.equal(saved.quality.finalPass,true);assert.equal(saved.quality.repairCount,3)});
});
test('再生成仍给出无效顺序检查时，最后一次局部修复有界且重新验收',async()=>{
 const plan={title:'数量实验',description:'点击观察数量',subject:'数学',grade:'小学',creatorPrompt:'【互动课件】点击观察数量',parameters:{n:{min:0,max:3,default:0}},runtime:{engine:'sandbox',modules:[{id:'scene',title:'数量实验',goal:'观察数量',interaction:'点击增加',observable:'数量和图形一起增加'}]},board:{tasks:[{id:'count',prompt:'当前数量是多少？',kind:'number',value:{var:'n'}}]}};
 const base={id:'scene',title:'数量实验',goal:'观察数量',html:'<div id="app"></div>',css:'',checks:[{action:'click',target:'[data-action="add"]',expect:'#reading',text:'1'}]};
 const draw='function draw(){Studio.render(`<button data-action="add">增加</button><output id="reading">${Studio.state.n}</output><svg data-model viewBox="0 0 100 40"><rect x="5" y="5" width="${20+Studio.state.n*10}" height="20"/></svg>`)}';
 const bad={...base,js:draw+'Studio.on("action",()=>draw());draw();'};
 const good={...base,js:draw+'Studio.on("action",()=>Studio.update({n:Math.min(3,Studio.state.n+1)},draw));draw();'};
 await provider([completion(bad),completion(bad),completion(bad),completion(good)],async calls=>{const result=await generateCourseware(plan);assert.equal(calls.length,4);assert.equal(result.courseware.verification.browser,true);assert.match(JSON.parse(calls[3].messages[1].content).instruction,/最后一次局部修复/)});
});
test('模型连接失败只调用一次，记录失败质量并保留原方案',async()=>{
 const plan={title:'长度观察',description:'调整长度',subject:'数学',grade:'小学',creatorPrompt:'【互动课件】观察长度',parameters:{length:{min:1,max:3,default:1}},runtime:{engine:'sandbox',modules:[{id:'scene',title:'长度观察',goal:'观察长度',interaction:'移动滑块',observable:'长度变化'}]},board:{tasks:[{id:'length',prompt:'当前长度是多少？',kind:'number',value:{var:'length'}}]}};
 let failed;
 await provider([new Error('fetch failed')],async calls=>{await assert.rejects(()=>generateCourseware(plan,undefined,{save:async(_key,_hash,state,output)=>{if(state==='failed')failed=output}}),/连接 AI 模型服务失败/);assert.equal(calls.length,1);assert.equal(failed.quality.firstPass,false);assert.equal(failed.quality.finalPass,false);assert.equal(failed.failureKind,'transport');assert.equal(plan.courseware,undefined)});
});
test('仅改题干时只采纳文字，保留原评分和作答条件',async()=>{
 const prior=plan.tasks[0],asset={subject:'数学',definition:{courseware:{modules:[]},parameters:plan.parameters,board:{tasks:[prior]}}};
 await provider([completion({task:{...prior,prompt:'现在的实测频率是多少？',explanation:'先完成采样再计算',value:99,ready:{trials:{min:0,max:10}}}})],async()=>{
  const result=await editCourseware(asset,'修改对象：task:frequency\n目标：只修正文案，使题意清晰');
  assert.equal(result.definition.board.tasks[0].prompt,'现在的实测频率是多少？');assert.deepEqual(result.definition.board.tasks[0].value,prior.value);assert.deepEqual(result.definition.board.tasks[0].ready,prior.ready);assert.deepEqual(asset.definition.board.tasks[0],prior);
 });
});
test('页面二次编辑失败只局部修复一次，通过后保留其他页',async()=>{
 const original={id:'one',title:'人数分配',goal:'观察人数与所得',html:'<div id="app"></div>',css:'',js:'Studio.render("<p>原始模型</p>");Studio.on("action",()=>{});',checks:[{action:'click',target:'button',expect:'p',text:'原始'}]};
 const repaired={...original,js:'function draw(){Studio.render(`<label>人数<input data-input="people" value="${Studio.state.people}"></label><output id="amount">每人 ${12/Studio.state.people}份</output>`)}Studio.on("input",e=>{Studio.set({people:Number(e.value)});draw()});draw();',checks:[{action:'input',target:'input',value:'4',expect:'#amount',text:'每人 3份'}]};
 const other={...original,id:'two'},asset={title:'平均分配',description:'调整人数观察',subject:'数学',definition:{courseware:{modules:[original,other]},parameters:{people:{min:1,max:10,default:3}},board:{tasks:[]}}};
 await provider([completion({...repaired,js:'document.body.innerHTML="bad"'}),completion(repaired)],async calls=>{
  const result=await editCourseware(asset,'修改对象：module:one\n目标：增加人数输入和实际读数');assert.equal(calls.length,2);assert.equal(result.definition.courseware.modules[0].js,repaired.js);assert.deepEqual(result.definition.courseware.modules[1],other);assert.equal(asset.definition.courseware.modules[0].js,original.js);
 });
});
test('修改页局部修复仍失败时，从原页面重新生成并验收',async()=>{
 const original={id:'counter',title:'数量实验',goal:'点击增加数量',html:'<div id="app"></div>',css:'',js:'Studio.render("<p>原始页面</p>");Studio.on("action",()=>{});',checks:[{action:'click',target:'button',expect:'p',text:'完成'}]};
 const bad={...original,js:'document.body.innerHTML="错误";'};
 const good={...original,js:'function draw(){Studio.render(`<button data-action="add">加一</button><output id="reading">${Studio.state.n}</output>`)}Studio.on("action",()=>{Studio.set({n:Math.min(3,Studio.state.n+1)});draw()});draw();',checks:[{action:'click',target:'[data-action="add"]',expect:'#reading',text:'1'}]};
 const asset={subject:'数学',definition:{courseware:{modules:[original]},parameters:{n:{min:0,max:3,default:0}},board:{tasks:[]}}};
 await provider([completion(bad),completion(bad),completion(good)],async calls=>{
  const result=await editCourseware(asset,'修改对象：module:counter；增加可操作的数量按钮');
  assert.equal(calls.length,3);assert.equal(result.definition.courseware.modules[0].js,good.js);
  const finalInput=JSON.parse(calls[2].messages[1].content);assert.equal(finalInput.freshStart,true);assert.match(finalInput.validationIssues[0],/工作器之外/);
 });
});
test('任务编辑的多数乘法错误受控修复，使用安全嵌套算式',async()=>{
 const prior=plan.tasks[0],bad={...prior,prompt:'当前成功数乘6是多少？',value:{op:'mul',args:[{var:'hits'},2,3]}},fixed={...bad,unit:'次',value:{op:'mul',args:[{op:'mul',args:[{var:'hits'},2]},3]}};
 const asset={subject:'数学',definition:{courseware:{modules:[]},parameters:plan.parameters,board:{tasks:[prior]}}};
 await provider([completion({task:bad}),completion({task:fixed})],async calls=>{const result=await editCourseware(asset,'修改对象：task:frequency\n目标：修改评价，求当前成功数乘6');assert.equal(calls.length,1);assert.deepEqual(result.definition.board.tasks[0].value,fixed.value);assert.equal(result.definition.board.tasks[0].unit,undefined)});
});

test('完整但无效JSON仅修复一次，原始需求和零次状态保留',async()=>{
 await provider([completion('{"title":"不完整"} invalid'),completion(plan)],async calls=>{
  const result=await designCourseware('【互动课件】制作随机抽样互动，一页。',{});
  assert.equal(calls.length,2);assert.equal(result.parameters.trials.default,0);assert.equal(result.board.tasks[0].ready.trials.min,1);assert.equal(result.runtime.modules.length,1);
  const repair=JSON.parse(calls[1].messages.find(m=>m.role==='user').content);assert.equal(repair.prompt,'【互动课件】制作随机抽样互动，一页。');assert.ok(repair.validationIssues.length);assert.ok(repair.previousOutput.invalidJSON);
 });
});
test('供应商错误不自动重发，也不暴露服务端返回的密钥或原文',async()=>{
 await provider([{status:400,body:{error:{code:'unsupported_parameter',param:'response_format',message:'sensitive-reflected-prompt synthetic-test-key'}}}],async calls=>{
  await assert.rejects(()=>coursewareModel('design',{prompt:'合成测试'}),e=>{assert.match(e.message,/400.*unsupported_parameter/);assert.doesNotMatch(e.message,/synthetic-test-key|sensitive-reflected-prompt/);return true});assert.equal(calls.length,1);
 });
 await provider([new TypeError('fetch failed')],async calls=>{await assert.rejects(()=>coursewareModel('design',{prompt:'合成测试'}),/连接.*失败/);assert.equal(calls.length,1)});
});
test('修复仍然没有满足方案契约时停止，不无限调用模型',async()=>{
 await provider([completion({...plan,modules:[]}),completion({...plan,modules:[]}),completion({...plan,modules:[]})],async calls=>{await assert.rejects(()=>designCourseware('【互动课件】制作采样实验，一页。',{}),/要求1页/);assert.equal(calls.length,3)});
});
test('随机状态的比较不能用固定选择答案，固定数值题必须限制实际输入',async()=>{
 const dynamic={...plan,tasks:[{id:'compare',kind:'choice',value:0,prompt:'随机练习比较当前两个小球的大小关系',choices:['大于','小于'],answer:'小于'}]};
 await provider([completion(dynamic),completion(dynamic),completion(dynamic)],async()=>{await assert.rejects(()=>designCourseware('【互动课件】一页数轴比较',{}),/固定答案不能评价/)});
 const fixed={...plan,tasks:[{id:'read',kind:'number',value:{var:'hits'},prompt:'当成功次数为5时，当前成功次数是多少？',ready:{trials:{min:1,max:100}}}]};
 await provider([completion(fixed),completion(fixed),completion(fixed)],async()=>{await assert.rejects(()=>designCourseware('【互动课件】一页试验',{}),/不能仅限制操作次数/)});
});

test('多项加乘及极值运算转换为等价二元树，减除保持严格参数检查',()=>{
 for(const op of ['add','mul','min','max'])assert.deepEqual(normalizeCoursewareExpression({op,args:[2,3,4]}),{op,args:[{op,args:[2,3]},4]});
 assert.deepEqual(normalizeCoursewareExpression({op:'sub',args:[2,3,4]}),{op:'sub',args:[2,3,4]});
});

test('提交修改先完善要求，保留原文与验收条件再执行任务修改',async()=>{
 const {editCourseware:editWithRefinement}=await import('../build/courseware-ai.js');
 const prior=plan.tasks[0],asset={subject:'数学',definition:{courseware:{modules:[]},parameters:plan.parameters,board:{tasks:[prior]}}};
 await provider([completion({instruction:'只修正题干，保留实时计算与前置条件',acceptance:['新题干显示，计算规则保持一致']}),completion({task:{...prior,prompt:'当前实测频率是多少？'}})],async calls=>{
  const next=await editWithRefinement(asset,'修改对象：task:frequency\n目标：只修正文案');
  assert.equal(calls.length,2);
  assert.match(JSON.parse(calls[1].messages[1].content).instruction,/AI完善后的执行要求.*只修正题干/s);
  assert.equal(next.definition.board.tasks[0].prompt,'当前实测频率是多少？');
  assert.deepEqual(next.definition.board.tasks[0].value,prior.value);
 });
});

test('描述优化返回错误结构也继续执行原始修改，优化步骤不混入代码生成指令',async()=>{
 const {editCourseware:editWithRefinement}=await import('../build/courseware-ai.js');
 const prior=plan.tasks[0],asset={subject:'数学',definition:{courseware:{modules:[]},parameters:plan.parameters,board:{tasks:[prior]}}};
 await provider([completion({module:{title:'错误响应'}}),completion({task:{...prior,prompt:'新的清晰题干'}})],async calls=>{
  const next=await editWithRefinement(asset,'修改对象：task:frequency\n目标：只修正文案');
  assert.equal(next.definition.board.tasks[0].prompt,'新的清晰题干');
  assert.match(JSON.parse(calls[1].messages[1].content).instruction,/只修正文案/);
  assert.doesNotMatch(calls[0].messages[0].content,/js仅运行在Worker/);
 });
});
