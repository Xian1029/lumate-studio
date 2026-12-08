import {test} from 'node:test';
import assert from 'node:assert/strict';
import {evaluate} from '../build/rules.js';
test('异分母比较用交叉相乘',()=>{assert.equal(evaluate('fraction',{a:2,b:3,c:3,d:5,prediction:'左边更大'}).result,'correct')});
test('相等分数',()=>{assert.equal(evaluate('fraction',{a:2,b:4,c:1,d:2,prediction:'一样大'}).result,'correct')});
test('无效分母',()=>{assert.throws(()=>evaluate('fraction',{a:1,b:0,c:1,d:2,prediction:'左边更大'}))});
test('杠杆力矩平衡',()=>{assert.equal(evaluate('lever',{leftForce:2,leftArm:3,rightForce:3,rightArm:2,prediction:'平衡'}).result,'correct')});
test('杠杆倾斜',()=>{assert.equal(evaluate('lever',{leftForce:4,leftArm:3,rightForce:3,rightArm:2,prediction:'左侧下沉'}).result,'correct')});
test('行星知识',()=>{assert.equal(evaluate('solar',{planet:'地球',answer:'目前已知存在生命'}).result,'correct')});
