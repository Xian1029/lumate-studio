import test from 'node:test';
import assert from 'node:assert/strict';
import {draftPlan,refreshStaleAnimationPlan,creationGenerationTimeoutMs,modelTimeoutMs,normalizeCreationError} from '../build/creation-engine.js';

const prompt='设计一个有理数大小比较的教学动画，先展示温度计、海平面和电梯中的正数负数和零，再用动态数轴比较 −3 和 2、−5 和 −2，并让 0.5 与 1/2 重合。时长12秒，最后提交判断题。';

test('创作 AI 使用独立的 90 秒等待上限，不受管理员短等待设置中断',()=>{
  assert.equal(modelTimeoutMs(20000,creationGenerationTimeoutMs),90000);
  assert.equal(modelTimeoutMs(20000),20000);
  assert.equal(modelTimeoutMs(20000,999999),120000);
});

test('中止错误转成清楚的中文原因，不向作品页显示底层 Abort 文案',()=>{
  assert.match(normalizeCreationError(new Error('This operation was aborted')),/AI 请求超时/);
  assert.match(normalizeCreationError(Object.assign(new Error('aborted'),{name:'AbortError'})),/创意仍在输入框中，尚未生成方案/);
});

test('重试时会把旧的通用动画方案刷新为主题对应的数轴动画和判断任务',()=>{
  const plan=draftPlan(prompt,{type:'interactive'});
  const stale={...plan,tasks:['回看动画示例后，选择下一步需要完善的内容'],board:{...plan.board,tasks:[{...plan.board.tasks[0],prompt:'回看动画示例后，选择下一步需要完善的内容'}]}};
  const refreshed=refreshStaleAnimationPlan(stale,prompt);
  assert.ok(refreshed);
  assert.notEqual(refreshed.tasks[0],stale.tasks[0]);
  assert.ok(refreshed.board.animation.objects.some(object=>object.shape==='number_line'));
  assert.ok(refreshed.board.animation.stages.some(stage=>/温度计|海平面|电梯|数轴|有理数/.test(stage.title+stage.text)));
  assert.ok(refreshed.board.tasks.some(task=>/−3|3/.test(task.prompt)));
});

test('已经明确设计过的动画方案不会被重试过程覆盖',()=>{
  const plan=draftPlan(prompt,{type:'interactive'});
  assert.equal(refreshStaleAnimationPlan(plan,prompt),null);
});
