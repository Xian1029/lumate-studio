import test from 'node:test';
import assert from 'node:assert/strict';
import {likeTermsModule} from '../build/courseware-like-terms.js';
import {normalizeLikeTermPlan} from '../build/courseware-plan-bounds.js';
import {verifyCoursewareModule} from '../build/courseware-validation.js';

test('任意一次式按全部带符号项生成分类操作，放入和重置通过真实浏览器验收',async()=>{
 const plan={creatorPrompt:'【互动课件】考察同类型，点一个项再点它的篮子，字母一样的住一起：5x − 3y + 2x + 4 − y',parameters:{xCount:{min:0,max:3,default:0},yCount:{min:0,max:2,default:0},constCount:{min:0,max:1,default:0},xSum:{min:0,max:7,default:0},ySum:{min:-3,max:-3,default:-3},constSum:{min:0,max:4,default:0}},board:{tasks:[{id:'x',kind:'number',prompt:'当前x项数',value:{var:'xCount'}},{id:'y',kind:'number',prompt:'当前y系数和',value:{var:'ySum'}}]},runtime:{modules:[{id:'sort',title:'分类同类项',goal:'把相同字母的项放在一起',interaction:'点选代数项后放进相应篮子',observable:'显示当前项数和系数和'}]}};
 normalizeLikeTermPlan(plan.creatorPrompt,plan);
 assert.deepEqual(plan.parameters.ySum,{min:-4,max:0,default:0});
 const page=likeTermsModule(plan,plan.runtime.modules[0]);
 assert.ok(page);
 assert.match(page.js,/"display":"-y"/);
 assert.equal(page.checks.length,11);
 const verified=await verifyCoursewareModule(page,plan.parameters,{tasks:plan.board.tasks});
 assert.equal(verified.checks,11);
});
