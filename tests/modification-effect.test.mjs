import test from 'node:test';import assert from 'node:assert/strict';
import {verifyModification} from '../build/modification-effect.js';
import {assetFromPlan,draftPlan} from '../build/creation-engine.js';
test('只改所选自由页面内的练习，其他页面和平台任务必须保持原样',()=>{
 const before=assetFromPlan(draftPlan('用温度计和数轴认识正负数',{type:'interactive'}));before.definition.courseware={version:1,engine:'sandbox',modules:[{id:'one',html:'<p>第一页</p>',css:'p{}',js:'first()'},{id:'two',html:'<p>第二页</p>',css:'p{}',js:'second()'}]};
 const after=structuredClone(before);after.definition.courseware.modules[1].js='updatedQuestion()';
 const instruction='修改类别：页面练习\n修改对象：module:two\n目标：修改本页选项与答案说明';assert.ok(verifyModification(before,after,instruction).includes('画面或操作参数'));
 const overscoped=structuredClone(after);overscoped.definition.courseware.modules[0].html='改动第一页';assert.throws(()=>verifyModification(before,overscoped,instruction),/未选择的页面/);
 const wrongTasks=structuredClone(after);wrongTasks.definition.board.tasks[0].prompt='外部平台任务已变';assert.throws(()=>verifyModification(before,wrongTasks,instruction),/平台学习任务/);
});
for(const type of ['fraction','lever','solar','geometry','function','circuit','quiz','interactive'])test(type+' 拒绝仅修改说明或无效配置，允许真实内容修改',()=>{
 const prompts={interactive:'用温度计和数轴认识正数负数和0',quiz:'知识问答'};
 const before=assetFromPlan(draftPlan(prompts[type]||'课件探索',{type}));
 const after=structuredClone(before);after.description='已按要求调整画面';
 assert.throws(()=>verifyModification(before,after,'调整画面布局'),/未变化/);
 const unused=structuredClone(before);unused.definition.constraints.theme='浅蓝';assert.throws(()=>verifyModification(before,unused,'调整背景颜色'),/未创建新版本/);
 const title=structuredClone(before);title.title='新的作品名称';assert.ok(verifyModification(before,title,'编辑作品基本内容',true).includes('作品名称'));
 if(type!=='solar'&&type!=='quiz'){const changed=structuredClone(before),key=Object.keys(changed.definition.parameters)[0];changed.definition.parameters[key].default=changed.definition.parameters[key].min; if(changed.definition.parameters[key].default===before.definition.parameters[key].default)changed.definition.parameters[key].default++;assert.ok(verifyModification(before,changed,'调整操作参数').includes('画面或操作参数'));}
});
test('题量必须对应实际任务，不能只改计数字段',()=>{const before=assetFromPlan(draftPlan('知识问答',{type:'quiz'}));const after=structuredClone(before);after.definition.constraints.taskCount=6;assert.throws(()=>verifyModification(before,after,'改成6道题'),/未创建/)});
test('只改动画颜色不算轨迹修改；明确时长必须兑现',()=>{const before=assetFromPlan(draftPlan('制作水循环动画',{type:'interactive'})),after=structuredClone(before);after.definition.board.animation.objects[0].color='#123456';assert.throws(()=>verifyModification(before,after,'修改运动轨迹'),/轨迹/);after.definition.board.animation.objects[0].frames[1].x++;assert.throws(()=>verifyModification(before,after,'改成20秒动画'),/20/)});
