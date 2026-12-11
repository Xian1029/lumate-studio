import test from 'node:test';
import assert from 'node:assert/strict';
import {draftPlan,normalizePlan,assetFromPlan} from '../build/creation-engine.js';
import {taskContracts} from '../build/task-contract.js';

test('edited task and removed tasks survive plan normalization and asset creation',()=>{
  const plan=draftPlan('【互动课件】用温度计认识正负数',{type:'interactive'});
  assert.ok(plan.board.tasks.length>1);
  plan.board.tasks=plan.board.tasks.slice(0,1);
  plan.board.tasks[0].prompt='拖动温度计并判断当前温度的正负';
  plan.board.tasks[0].explanation='零度是正数与负数的分界点。';
  plan.board.tasks[0].target={min:2,max:12};
  if(plan.board.steps)plan.board.steps=plan.board.steps.map(step=>({...step,tasks:step.tasks?.filter(id=>plan.board.tasks.some(task=>task.id===id))})).filter(step=>step.tasks?.length);
  plan.tasks=plan.board.tasks.map(task=>task.prompt);
  plan.taskCount=1;
  plan.taskSelectionLocked=true;
  const saved=normalizePlan(plan);
  const asset=assetFromPlan(saved);
  assert.equal(saved.taskSelectionLocked,true);
  assert.equal(asset.definition.board.tasks.length,1);
  assert.deepEqual(asset.definition.board.tasks[0].target,{min:2,max:12});
  assert.deepEqual(asset.definition.learning_tasks,['拖动温度计并判断当前温度的正负']);
  assert.ok(asset.definition.board.steps?.every(step=>step.tasks.every(id=>id===plan.board.tasks[0].id)));
  const [contract]=taskContracts({parameters:saved.parameters,board:saved.board});
  assert.equal(contract.title,'任务 1 · 拖动温度计并判断当前温度的正负');
  assert.match(contract.action,/拖动温度计并判断当前温度的正负/);
  assert.equal(contract.explanation,'零度是正数与负数的分界点。');
});
