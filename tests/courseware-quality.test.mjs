import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyCoursewareFailure,recoveryDecision,executionBrief,interactionIntent,qualitySummary,aggregateQualityEvents} from '../build/courseware-quality.js';

test('错误按根因分流，连接失败不触发收费重试，同类失败有调用上限',()=>{
 assert.equal(classifyCoursewareFailure(Error('交互断言失败')),'interaction');
 assert.equal(classifyCoursewareFailure(Error('交互断言失败：反馈未出现；运行错误：')),'interaction');
 assert.equal(classifyCoursewareFailure(Error('交互断言失败：反馈未出现；运行错误：状态更新异常')),'runtime');
 assert.equal(classifyCoursewareFailure(Error('数值参数超出边界：distance；尝试值=181，允许范围=0至100')),'interaction');
 assert.equal(recoveryDecision(Error('交互断言失败')),'repair');
 assert.equal(recoveryDecision(Error('代码尝试使用课件工作器之外的能力')),'repair');
 assert.equal(recoveryDecision(Error('代码尝试使用课件工作器之外的能力'),['unsafe']),'regenerate');
 assert.equal(recoveryDecision(Error('AI 服务连接失败')),'stop');
 assert.equal(recoveryDecision(Error('交互断言失败'),['interaction']),'regenerate');
 assert.equal(recoveryDecision(Error('交互断言失败'),['interaction','interaction','interaction']),'stop');
});

test('代码生成前的执行约束由教学方案和原始需求产生',()=>{
 const brief=executionBrief('探究磁力与距离',{id:'scene',title:'磁针',goal:'理解距离影响',interaction:'拖动磁铁',observable:'观察磁针偏转'},
  {distance:{min:1,max:10,default:3,label:'距离'}},[{id:'t1',prompt:'当前距离是多少',value:{var:'distance'}}]);
 assert.equal(brief.originalRequest,'探究磁力与距离');
 assert.deepEqual(brief.assessments[0].reads,['distance']);
 assert.equal(brief.state[0].initial,3);
 assert.equal(brief.implementationRules.length,5);
});

test('生成质量指标区分首次成功、最终成功和修复次数',()=>{
 assert.deepEqual(qualitySummary([{kind:'initial',durationMs:1100,passed:false,failure:'interaction'},{kind:'repair',durationMs:800,passed:true}]),
  {firstPass:false,finalPass:true,repairCount:1,durationMs:1900,failures:['interaction']});
});

test('质量报表同时计算首次与最终成功率及平均修复次数',()=>{
 const result=aggregateQualityEvents([
  {event:'courseware_quality',phase:'generate',firstPass:true,finalPass:true,repairCount:0,durationMs:1000},
  {event:'courseware_quality',phase:'generate',firstPass:false,finalPass:true,repairCount:1,durationMs:2000},
  {event:'courseware_quality',phase:'edit',firstPass:false,finalPass:false,repairCount:2,durationMs:3000},
 ]);
 assert.deepEqual(result.generate,{observed:2,firstPassRate:0.5,finalPassRate:1,averageRepairCount:0.5,averageDurationMs:1500});
 assert.equal(result.edit.finalPassRate,0);
});

test('从原始需求提取拖动对象，不把普通进度滑条误认为拖拽课件',()=>{
 assert.equal(interactionIntent('把词语拖到主语、谓语和宾语的位置').objectDrag,true);
 assert.equal(interactionIntent('拖动滑块调节温度').objectDrag,false);
 assert.equal(interactionIntent('拖动食盐和水的滑块观察浓度').objectDrag,false);
 assert.equal(interactionIntent('拖动滑块并把词语拖入篮子').objectDrag,true);
 assert.equal(interactionIntent('拖动词语到篮子，并用滑块调节大小').objectDrag,true);
});
