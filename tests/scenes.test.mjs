import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog,sceneTypes,inferScene,requiredTasks} from '../build/scene-catalog.js';
import {draftPlan,assetFromPlan,normalizePlan} from '../build/creation-engine.js';
import {validateAsset} from '../build/asset-schema.js';
import {evaluate} from '../build/rules.js';

test('自动识别七类场景，非实验主题进入跨学科问答',()=>{
 for(const [prompt,type] of [['分数比大小','fraction'],['杠杆力臂实验','lever'],['太阳系公转','solar'],['几何图形面积','geometry'],['一次函数图像','function'],['串联电路电流','circuit'],['唐诗中描写春天的诗句问答','quiz']])assert.equal(inferScene(prompt,'auto'),type);
 for(const type of sceneTypes){const asset=assetFromPlan(draftPlan('制作一个互动学习作品',{type}));assert.equal(validateAsset(asset).ok,true);assert.ok(requiredTasks(type,asset.definition).length>0)}
 assert.throws(()=>draftPlan('执行代码并制作流体仿真'),/不支持/);
});
test('几何规则计算矩形与直角三角形，拒绝溢出与伪造完成',()=>{
 const definition=assetFromPlan(draftPlan('制作几何面积探索')).definition;
 const p={width:3,height:4,shape:0,task:'area',answer:12};
 assert.equal(evaluate('geometry',p,definition).result,'correct');
 assert.equal(evaluate('geometry',{...p,shape:1,answer:6},definition).result,'correct');
 assert.equal(evaluate('geometry',{...p,shape:1,task:'perimeter',answer:12},definition).result,'correct');
 assert.equal(evaluate('geometry',{...p,width:12,height:12,task:'area',answer:144},definition).result,'correct');
 assert.equal(evaluate('geometry',{...p,answer:3},definition).result,'incorrect');
 for(const invalid of [{width:Infinity},{width:13},{height:0},{shape:2},{answer:NaN},{task:'completed',completed:true}])assert.throws(()=>evaluate('geometry',{...p,...invalid},definition));
});
test('函数支持负斜率、常数、范围边界与增减判断',()=>{
 const p={slope:-5,intercept:-10,x:5,task:'value',answer:-35};
 assert.equal(evaluate('function',p).result,'correct');
 assert.equal(evaluate('function',{...p,task:'trend',answer:'递减'}).result,'correct');
 assert.equal(evaluate('function',{...p,slope:0,task:'trend',answer:'不变'}).result,'correct');
 assert.equal(evaluate('function',{...p,slope:5,task:'trend',answer:'递增'}).result,'correct');
 assert.throws(()=>evaluate('function',{...p,slope:6}));
 assert.throws(()=>evaluate('function',{...p,answer:'-35'}));
});
test('电路基于欧姆定律，开关、零电阻、最大最小边界可预测',()=>{
 const p={voltage:6,resistance1:3,resistance2:3,closed:1,answer:1};
 assert.equal(evaluate('circuit',p).result,'correct');
 assert.equal(evaluate('circuit',{...p,closed:0,answer:0}).result,'correct');
 assert.equal(evaluate('circuit',{...p,voltage:12,resistance1:1,resistance2:0,answer:12}).result,'correct');
 assert.equal(evaluate('circuit',{...p,voltage:1,resistance1:20,resistance2:20,answer:0.03}).result,'correct');
 assert.equal(evaluate('circuit',{...p,answer:0}).result,'incorrect');
 for(const invalid of [{voltage:13},{resistance1:0},{resistance2:-1},{closed:2},{answer:Infinity}])assert.throws(()=>evaluate('circuit',{...p,...invalid}));
});
test('问答使用可信版本答案，不采信客户端传来的正确答案与完成标记',()=>{
 const asset=assetFromPlan(draftPlan('制作跨学科问答',{type:'quiz'})),q=asset.definition.questions[0];
 assert.equal(evaluate('quiz',{questionId:q.id,answer:q.answer},asset.definition).result,'correct');
 assert.equal(evaluate('quiz',{questionId:q.id,answer:q.choices[1],expected:q.choices[1],completed:true},asset.definition).result,'incorrect');
 assert.throws(()=>evaluate('quiz',{questionId:'absent',answer:q.answer},asset.definition));
 assert.throws(()=>evaluate('quiz',{questionId:q.id,answer:'不在选项中'},asset.definition));
 assert.equal(requiredTasks('quiz',asset.definition).length,asset.definition.questions.length);
});
test('AI 扩展结构保留题目与参数，拒绝缺题、错误答案、未知组件与脚本',()=>{
 const base=draftPlan('一次函数探索',{type:'function'});
 const refined=normalizePlan({...base,parameters:{...base.parameters,slope:{min:-2,max:2,default:-1}}},'function');
 assert.equal(assetFromPlan(refined).definition.parameters.slope.default,-1);
 assert.throws(()=>normalizePlan({...base,parameters:{...base.parameters,slope:{min:-100,max:100,default:0}}},'function'));
 assert.throws(()=>normalizePlan({...base,components:['arbitrary_code']},'function'));
 assert.throws(()=>normalizePlan({type:'quiz',title:'地理问答'},'quiz',true),/未生成/);
 const quiz=draftPlan('地理选择题',{type:'quiz'});quiz.questions=[{id:'geo1',prompt:'中国首都在哪里？',choices:['北京','上海'],answer:'北京',explanation:'北京是中国首都。'}];
 const a=assetFromPlan(normalizePlan(quiz,'quiz',true));assert.equal(a.definition.questions[0].id,'geo1');
 for(const invalid of [ {...a.definition.questions[0],answer:'巴黎'}, {...a.definition.questions[0],choices:['北京','北京']}, {...a.definition.questions[0],prompt:'<script>alert(1)</script>'}])assert.throws(()=>normalizePlan({...quiz,questions:[invalid]},'quiz',true));
});
