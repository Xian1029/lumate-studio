import test from 'node:test';import assert from 'node:assert/strict';
import {editContract,verifyTaskEdit,requiresTaskRuleChange} from '../build/edit-contract.js';
import {verifyModification} from '../build/modification-effect.js';
import {draftPlan,assetFromPlan} from '../build/creation-engine.js';
const lesson=()=>assetFromPlan(draftPlan('用温度计和数轴认识正数负数和0',{type:'interactive'}));
const scoped=(id,goal)=>`修改类别：学习任务与反馈\n修改对象：task:${id}\n目标：${goal}`;
test('只修正文案时不能悄悄改变数值或评分边界',()=>{const a=lesson(),b=structuredClone(a),id=a.definition.board.tasks[0].id;b.definition.board.tasks[0].value=7;assert.throws(()=>verifyTaskEdit(a,b,scoped(id,'只修正文案，让描述更清晰')),/不能改变原有评分规则/)});
test('保留答案计算的题干修改无需改变评分；明确改答案仍须变更',()=>{const a=lesson(),b=structuredClone(a),id=a.definition.board.tasks[0].id;b.definition.board.tasks[0].prompt='根据当前画面读数填写结果';const goal='把题干改成根据当前读数作答，保留原有题型、答案计算和其他任务';assert.equal(requiresTaskRuleChange(goal),false);assert.doesNotThrow(()=>verifyModification(a,b,scoped(id,goal)));assert.equal(requiresTaskRuleChange('修改答案计算规则'),true);assert.equal(requiresTaskRuleChange('保留题型，但修改答案计算'),true)});
test('评分字段顺序变化不误判为规则修改',()=>{const a=lesson(),b=structuredClone(a),t=b.definition.board.tasks[0];b.definition.board.tasks[0]=Object.fromEntries(Object.entries(t).reverse());assert.doesNotThrow(()=>verifyTaskEdit(a,b,scoped(t.id,'只修正文案')))});
test('题干中的颜色与位置描述不误判为修改画面',()=>{const a=lesson(),b=structuredClone(a),id=a.definition.board.tasks[0].id;b.definition.board.tasks[0].explanation='观察颜色和位置，再说明变化';assert.ok(verifyModification(a,b,scoped(id,'只修正文案，说明如何观察颜色和位置')).includes('任务文案'))});
test('清单标签不作为实际目标，避免类别和下拉文字污染修改意图',()=>{
 const a=lesson(),b=structuredClone(a);b.title='新标题';assert.equal(editContract('修改类别：画面布局与对象\n修改对象：整个课件\n目标：标题改为新标题').goal,'标题改为新标题');
 assert.ok(verifyModification(a,b,'修改类别：画面布局与对象\n修改对象：整个课件\n目标：标题改为新标题').includes('作品名称'));
});
test('任务换编号、调顺序不再算评价变化',()=>{
 const a=lesson(),b=structuredClone(a);b.definition.board.tasks.reverse();b.definition.board.tasks.forEach((t,i)=>{t.id='new'+i;t.prompt='已修改的题目'});
 assert.throws(()=>verifyTaskEdit(a,b,'修改任务类型与评价规则'),/文案或编号/);
});
test('算式加零等价改写无法伪装规则修改',()=>{
 const a=lesson(),b=structuredClone(a);b.definition.board.tasks.forEach(t=>{t.value={op:'add',args:[t.value,0]}});
 assert.throws(()=>verifyTaskEdit(a,b,'修改答案计算规则'),/试算结果/);
});
test('修改指定任务必须保留其他任务，遗漏所选任务也拒绝',()=>{
 const a=lesson(),b=structuredClone(a),id=a.definition.board.tasks[0].id;
 b.definition.board.tasks[1].prompt='不该改变的任务';assert.throws(()=>verifyTaskEdit(a,b,scoped(id,'修改答案计算规则')),/超出了所选任务/);
 const c=structuredClone(a);c.definition.board.tasks.shift();assert.throws(()=>verifyTaskEdit(a,c,scoped(id,'修改题型')),/遗漏/);
 assert.throws(()=>verifyTaskEdit(a,b,scoped('unknown','改题型')),/不存在/);
});
test('目标任务的真实评价修改通过；只润色题干允许保留原规则',()=>{
 const a=lesson(),b=structuredClone(a),id=a.definition.board.tasks[0].id;
 b.definition.board.tasks[0].kind='number';assert.doesNotThrow(()=>verifyTaskEdit(a,b,scoped(id,'改成数值题并修改评价规则')));
 const c=structuredClone(a);c.definition.board.tasks[0].prompt='新的清晰题干';assert.deepEqual(verifyModification(a,c,scoped(id,'只修改题干文案')),['任务文案']);
});
test('分数要求不能靠除以1、静态文字或无关整数任务通过',()=>{
 const a=lesson(),b=structuredClone(a);b.definition.board.tasks.forEach(t=>{t.kind='number';t.value={op:'div',args:[t.value,1]}});
 assert.throws(()=>verifyTaskEdit(a,b,'任务类型要有分数描述'),/仍只能得到整数/);
});
test('指定选择题时不能交付数值题',()=>{
 const a=lesson(),b=structuredClone(a);b.definition.board.tasks[0].kind='number';assert.throws(()=>verifyTaskEdit(a,b,scoped(a.definition.board.tasks[0].id,'改成选择题')),/作答类型/);
});
