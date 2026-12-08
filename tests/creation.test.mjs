import test from 'node:test';
import assert from 'node:assert/strict';
import {unsafeCreationContent,draftPlan,assetFromPlan} from '../build/creation-engine.js';
test('创作结构拒绝脚本和外部链接',()=>{assert.equal(unsafeCreationContent({title:'<script>alert(1)</script>'}),true);assert.equal(unsafeCreationContent({description:'https://example.org'}),true);assert.equal(unsafeCreationContent({title:'分数探索'}),false)});
test('四关提示生成四题元数据且结构有效',()=>{const plan=draftPlan('制作一个四关的分数比较游戏',{type:'fraction'});assert.equal(plan.taskCount,4);assert.equal(assetFromPlan(plan).definition.constraints.taskCount,4)});
