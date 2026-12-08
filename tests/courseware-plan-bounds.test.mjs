import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeLikeTermPlan,dynamicFixedParameterIssues} from '../build/courseware-plan-bounds.js';

test('同类项篮子的可达范围按原式所有带符号项计算，包括隐含系数与空篮子',()=>{
 const plan={parameters:{xSum:{min:0,max:7,default:0},ySum:{min:-3,max:-3,default:-3},xCount:{min:0,max:3,default:0},yCount:{min:0,max:2,default:0},constSum:{min:0,max:4,default:0}},modules:[{interaction:'点击项，再点对应篮子，更新 xSum、ySum 和计数。'}],tasks:[{kind:'number',value:{var:'ySum'},explanation:'只有-3y',ready:{xCount:{min:0,max:3}}}]};
 normalizeLikeTermPlan('【互动课件】将 5x − 3y + 2x + 4 − y 放入同类项篮子',plan);
 assert.deepEqual(plan.parameters.ySum,{min:-4,max:0,default:0});
 assert.deepEqual(plan.parameters.xCount,{min:0,max:2,default:0});
 assert.deepEqual(plan.tasks[0].ready.xCount,{min:0,max:2});
 assert.deepEqual(plan.parameters.yCount,{min:0,max:2,default:0});
 assert.match(plan.tasks[0].explanation,/-3y.*-y/);
 assert.match(plan.modules[0].interaction,/全部5个项：5x、-3y、\+2x、\+4、-y/);
 assert.deepEqual(dynamicFixedParameterIssues(plan),[]);
});

test('不同字母与常数按任意子集给出安全边界，其他学科参数不被改写',()=>{
 const plan={parameters:{aSum:{min:0,max:0,default:0},bSum:{min:0,max:0,default:0},constSum:{min:0,max:0,default:0},temperature:{min:-20,max:20,default:0}},modules:[],tasks:[]};
 normalizeLikeTermPlan('将 -2a + 6a - 3b + b - 5 + 8 放入对应篮子，找同类项',plan);
 assert.deepEqual(plan.parameters.aSum,{min:-2,max:6,default:0});
 assert.deepEqual(plan.parameters.bSum,{min:-3,max:1,default:0});
 assert.deepEqual(plan.parameters.constSum,{min:-5,max:8,default:0});
 assert.deepEqual(plan.parameters.temperature,{min:-20,max:20,default:0});
});

test('其他主题中把固定参数写成可更新变量会在方案阶段报错',()=>{
 const plan={parameters:{total:{min:3,max:3,default:3,label:'当前总数'},target:{min:5,max:5,default:5,label:'目标数量'}},modules:[{interaction:'每次点击都更新total，并与固定目标target比较。'}]};
 assert.match(dynamicFixedParameterIssues(plan).join('；'),/total.*固定值/);
 assert.doesNotMatch(dynamicFixedParameterIssues(plan).join('；'),/target/);
});
