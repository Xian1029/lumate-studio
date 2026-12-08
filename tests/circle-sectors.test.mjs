import test from 'node:test';
import assert from 'node:assert/strict';
import {coursewareMath} from '../build/courseware-math.js';
import {verifyCoursewareModule} from '../build/courseware-validation.js';
import {draftPlan,assetFromPlan} from '../build/creation-engine.js';
import {validateAsset} from '../build/asset-schema.js';
import {evaluate} from '../build/rules.js';
import {generateCourseware,editCourseware} from '../build/courseware-ai.js';
const math=coursewareMath();
test('整圆使用两个半圆弧，不带半径线；零份不画，半圆保持扇形',()=>{
 for(const direction of [1,-1]){const whole=math.sectorPath(100,100,80,-Math.PI/2,-Math.PI/2+direction*2*Math.PI);assert.equal((whole.match(/ A /g)||[]).length,2);assert.doesNotMatch(whole,/ L /);assert.equal(math.collapsedSector(whole),null)}
 assert.equal(math.sectorPath(0,0,90,0,0),'');assert.equal((math.sectorPath(0,0,90,0,Math.PI).match(/ A /g)||[]).length,1);
 assert.throws(()=>math.sectorPath(0,0,0,0,Math.PI));assert.throws(()=>math.sectorPath(0,0,90,0,10));assert.throws(()=>math.sectorPath(NaN,0,90,0,1));
});
test('兼容修正只覆盖明确的大弧整圈，不篡改零扇形、半圆或其他路径',()=>{
 for(const sweep of [0,1]){const legacy=`M100 100 L100 20 A80 80 0 1 ${sweep} 100 20 Z`,fixed=math.normalizeFullCircleSector(legacy);assert.equal((fixed.match(/ A /g)||[]).length,2);assert.ok(math.collapsedSector(legacy));assert.equal(math.collapsedSector(fixed),null)}
 for(const d of ['M100 100 L100 20 A80 80 0 0 1 100 20 Z','M0 0 L90 0 A90 90 0 0 1 -90 0 Z','M0 0L0 -90A90 40 0 1 1 0 -90Z','M0 0L0 -90A90 90 0 1 1 0 -90Z junk','m0 0l0 -90a90 90 0 1 1 0 -90z','M0 0L0 90L90 90Z'])assert.equal(math.normalizeFullCircleSector(d),null,d);
});
test('新的等分食物方案允许1份，服务端评价1/1与0/1并拒绝超额',()=>{
 for(const noun of ['蛋糕','披萨','巧克力','纸片']){const a=assetFromPlan(draftPlan('【互动课件】拖动'+noun+'认识分数'));assert.equal(a.definition.parameters.pieces.min,1);assert.equal(validateAsset(a).ok,true);assert.equal(evaluate('interactive',{pieces:1,taken:1,taskId:'pizza_fraction_answer',answer:'1/1'},a.definition).result,'correct');assert.equal(evaluate('interactive',{pieces:1,taken:0,taskId:'pizza_fraction_answer',answer:'0/1'},a.definition).result,'correct');assert.throws(()=>evaluate('interactive',{pieces:1,taken:2,taskId:'pizza_fraction_answer',answer:2},a.definition),/不能超过/)}
});
function fixture(large){return {id:'cake',title:'蛋糕等分',goal:'切蛋糕理解平均分',html:'<div id="cake"></div>',css:'svg{width:200px;height:200px}',js:`function draw(){const n=Studio.state.totalPieces,cx=100,cy=100,r=80;let paths='';for(let i=0;i<n;i++){const a=i*2*Math.PI/n-Math.PI/2,b=(i+1)*2*Math.PI/n-Math.PI/2;paths+='<path fill="#f4c2c2" d="M100 100 L'+(cx+r*Math.cos(a)).toFixed(2)+' '+(cy+r*Math.sin(a)).toFixed(2)+' A80 80 0 '+${large}+' 1 '+(cx+r*Math.cos(b)).toFixed(2)+' '+(cy+r*Math.sin(b)).toFixed(2)+' Z"/>'}Studio.render('<input data-input="totalPieces" type="range" min="1" max="12" value="'+n+'"><output data-state-value="totalPieces" id="count">'+n+'</output><svg data-model viewBox="0 0 200 200">'+paths+'</svg>')}Studio.on('input',e=>{Studio.set({totalPieces:Number(e.value)});draw()});draw();`,checks:[{action:'input',target:'input',value:'6',expect:'#count',text:'6'}]}}
const parameters={totalPieces:{min:1,max:12,default:4,label:'总份数'}};
function safeFixture(){const safe=fixture('0');safe.js="function draw(){let p='';const n=Studio.state.totalPieces;for(let i=0;i<n;i++)p+='<path fill=\"#f4c2c2\" d=\"'+Studio.math.sectorPath(100,100,80,-Math.PI/2+i*2*Math.PI/n,-Math.PI/2+(i+1)*2*Math.PI/n)+'\"/>';Studio.render('<input data-input=\"totalPieces\" type=\"range\" min=\"1\" max=\"12\" value=\"'+n+'\"><output data-state-value=\"totalPieces\" id=\"count\">'+n+'</output><svg data-model viewBox=\"0 0 200 200\">'+p+'</svg>')}Studio.on('input',e=>{Studio.set({totalPieces:Number(e.value)});draw()});draw();";return safe}
test('生成验收独立操作1、2及最大份数，不能只靠读数通过',async()=>{
 await assert.rejects(()=>verifyCoursewareModule(fixture('0'),parameters,{fraction:true}),/1份时退化为直线/);
 const legacy=await verifyCoursewareModule(fixture('(n===1?1:0)'),parameters,{fraction:true});assert.equal(legacy.checks,4);
 assert.equal((await verifyCoursewareModule(safeFixture(),parameters,{fraction:true})).checks,4);
});
test('新生成和二次编辑均执行单份图形检查并仅局部修复一次',async()=>{
 const fetch=globalThis.fetch,key=process.env.AI_API_KEY,calls=[],responses=[fixture('0'),safeFixture(),{instruction:'修改第1页的蛋糕图形',acceptance:['1份仍显示完整蛋糕']},fixture('0'),safeFixture()];process.env.AI_API_KEY='synthetic-test-key';
 globalThis.fetch=async(_url,request)=>{calls.push(JSON.parse(request.body));return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(responses.shift())}}]}),{status:200,headers:{'Content-Type':'application/json'}})};
 try{
  const plan={title:'蛋糕平均分',subject:'数学',creatorPrompt:'【互动课件】切蛋糕认识平均分',parameters,board:{tasks:[]},runtime:{modules:[{id:'cake',title:'蛋糕等分',goal:'切蛋糕理解平均分',interaction:'调节份数，切蛋糕',observable:'每一份大小相同'}]}};
  const generated=await generateCourseware(plan);assert.equal(calls.length,2);assert.match(JSON.parse(calls[1].messages[1].content).validationIssues[0],/1份时退化/);assert.equal(generated.courseware.modules[0].js,safeFixture().js);
  const original={subject:'数学',definition:{parameters,board:{tasks:[]},courseware:{modules:[fixture('(n===1?1:0)')]}}};
  const edited=await editCourseware(original,'修改第1页的蛋糕图形');assert.equal(calls.length,5);assert.match(JSON.parse(calls[4].messages[1].content).validationIssues[0],/1份时退化/);assert.equal(edited.definition.courseware.modules[0].js,safeFixture().js);assert.equal(original.definition.courseware.modules[0].js,fixture('(n===1?1:0)').js);
 }finally{globalThis.fetch=fetch;if(key===undefined)delete process.env.AI_API_KEY;else process.env.AI_API_KEY=key}
});
