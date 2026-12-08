import test from'node:test';import assert from'node:assert/strict';import{draftPlan,assetFromPlan,normalizePlan}from'../build/creation-engine.js';import{inferScene}from'../build/scene-catalog.js';import{evaluate}from'../build/rules.js';import{interactionIntentIssues}from'../build/interaction-intent.js';
const prompt='【互动课件】通过拖动披萨切块，认识分数';
test('披萨操作按需求路由到组合组件，普通分数比较不变',()=>{assert.equal(inferScene(prompt,'auto'),'interactive');assert.equal(inferScene('比较两个分数的大小','auto'),'fraction');const p=draftPlan(prompt),a=assetFromPlan(p);assert.ok(a.definition.board.widgets.some(w=>w.kind==='pizza_fraction'));assert.ok(a.knowledgePointIds.includes('分子与分母'));assert.throws(()=>draftPlan(prompt,{type:'fraction'}),/不能用分数比较条/)});
test('实际块数与等份数由服务端核对，不能提交超出整体的数量',()=>{const a=assetFromPlan(draftPlan(prompt));assert.equal(evaluate('interactive',{pieces:4,taken:1,taskId:'numerator',answer:1},a.definition).result,'correct');assert.equal(evaluate('interactive',{pieces:4,taken:1,taskId:'denominator',answer:4},a.definition).result,'correct');assert.equal(evaluate('interactive',{pieces:4,taken:1,taskId:'denominator',answer:1},a.definition).result,'incorrect');assert.throws(()=>evaluate('interactive',{pieces:4,taken:5,taskId:'numerator',answer:5},a.definition),/不能超过/);assert.equal(evaluate('interactive',{pieces:4,taken:0,taskId:'numerator',answer:0},a.definition).result,'pending')});
test('仅改标题不能通过生成验收，多个请求对象均需要对应组件',()=>{const wrong=draftPlan('【互动课件】用数轴观察正负数',{type:'interactive'});assert.throws(()=>normalizePlan({...wrong,creatorPrompt:prompt},'interactive',true),/披萨/);assert.ok(interactionIntentIssues('【互动课件】拖动温度计，同时拖动苹果','interactive',{widgets:[{kind:'thermometer'}]}).some(x=>x.includes('苹果')))});

import {applyPizzaFractionTaskEdit} from '../build/pizza-course.js';
import {verifyModification} from '../build/modification-effect.js';
import {taskContracts} from '../build/task-contract.js';
test('分数修改必须改变真实评价，拒绝只改题目文字；保留原任务和视觉',()=>{
 const before=assetFromPlan(draftPlan(prompt));before.definition.board.tasks=before.definition.board.tasks.filter(t=>t.id!=='pizza_fraction_answer');
 const instruction='修改类别：学习任务与反馈 修改对象：整个课件 目标：任务类型要有分数描述，当前只有整数问答';
 const fake=structuredClone(before);fake.definition.board.tasks[0].prompt='用分数作答';assert.throws(()=>verifyModification(before,fake,instruction),/分数作答/);
 const after=structuredClone(before);assert.equal(applyPizzaFractionTaskEdit(after,instruction),true);assert.ok(verifyModification(before,after,instruction).includes('学习任务与评价'));
 assert.deepEqual(after.definition.board.widgets,before.definition.board.widgets);assert.equal(after.definition.board.tasks.length,3);
 const payload={pieces:4,taken:1,taskId:'pizza_fraction_answer'};
 for(const answer of ['1/4','2/8','0.25','25%'])assert.equal(evaluate('interactive',{...payload,answer},after.definition).result,'correct');
 for(const answer of ['1','4','1/2'])assert.equal(evaluate('interactive',{...payload,answer},after.definition).result,'incorrect');
 assert.match(taskContracts(after.definition)[0].submission,/分数/);assert.doesNotMatch(taskContracts(after.definition)[0].action,/观察到的整数/);
 assert.equal(applyPizzaFractionTaskEdit(structuredClone(before),'修改作品标题'),false);
});
test('其他互动课件的题型修改也不能仅改文案',()=>{const before=assetFromPlan(draftPlan('用温度计认识正负数',{type:'interactive'})),after=structuredClone(before);after.definition.board.tasks[0].prompt='新的题型';assert.throws(()=>verifyModification(before,after,'修改任务类型与评分规则'),/评价规则未变化/)});
