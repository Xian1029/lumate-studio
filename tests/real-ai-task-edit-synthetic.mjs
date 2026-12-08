// All content in this test is fabricated. No saved work, learner data or
// private courseware is sent to the configured model provider.
import assert from 'node:assert/strict';
import {editCourseware} from './build/courseware-ai.js';
import {verifyModification} from './build/modification-effect.js';
import {validateAsset} from './build/asset-schema.js';
import {draftPlan,assetFromPlan} from './build/creation-engine.js';

const asset=assetFromPlan(draftPlan('用虚构温度计认识正数与负数',{type:'interactive'}));
asset.definition.courseware={version:1,engine:'sandbox',modules:[{id:'synthetic_page',title:'虚构温度观察',goal:'观察虚构温度',html:'<div><button data-action="next">下一步</button><output id="reading">0</output></div>',css:'',js:'function draw(){Studio.render(`<button data-action="next">下一步</button><output id="reading">${Studio.state.temperature}</output>`)};Studio.on("action",()=>Studio.update({temperature:1},draw));draw();',checks:[{action:'click',target:'[data-action="next"]',expect:'#reading',text:'1'}]}]};
const instruction='修改类别：学习任务与反馈\n修改对象：整个课件\n目标：把一项任务的题干改成明确根据当前可见温度作答，保留原有题型、答案计算和其他任务。';
const next=await editCourseware(asset,instruction);
assert.deepEqual(next.definition.courseware,asset.definition.courseware);
assert.notDeepEqual(next.definition.board.tasks,asset.definition.board.tasks);
assert.ok(verifyModification(asset,next,instruction).length);
assert.equal(validateAsset(next).ok,true);
console.log(JSON.stringify({passed:true,syntheticOnly:true,taskCount:next.definition.board.tasks.length,coursewareUnchanged:true}));
