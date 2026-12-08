// Domain review corrections use the same editor API as users. Only synthetic QA projects.
import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {localAdminSession,localOrigin as origin,browserPath} from './helpers/local-docker.mjs';
const topic=process.argv.find(x=>x.startsWith('--topic='))?.slice(8);
const fixtures={rational:['qa-artifacts/20261130-courseware/rational-retest/live-results.json','rational'],triangle:['qa-artifacts/20261130-courseware/triangle-trusted/live-results.json','triangle'],lever:['qa-artifacts/20261130-courseware/live/live-results.json','lever'],open:['qa-artifacts/20261130-courseware/live/live-results.json','open']};
assert.ok(fixtures[topic]);const [file,name]=fixtures[topic],id=JSON.parse(await readFile(file,'utf8')).results.find(x=>x.name===name).projectId;
const out=process.env.COURSEWARE_DOMAIN_OUT||'qa-artifacts/20261130-courseware/domain-'+topic;await mkdir(out,{recursive:true});
const auth=localAdminSession(),browser=await chromium.launch({headless:true,executablePath:browserPath}),ctx=await browser.newContext();await ctx.addCookies([{name:'studio_session',value:auth.token,url:origin}]);
async function call(path,method='GET',data){const r=await ctx.request.fetch(origin+'/api'+path,{method,headers:{'X-CSRF-Token':auth.csrf},data,timeout:150000});const json=await r.json();assert.ok(r.ok(),r.status()+': '+(json.error||''));return json}
const edits={
 rational:[['task:sign_a','把本题改成随当前小球A变化的正负零判断题，kind为sign，value绑定a；不再用固定choice答案，也不限制A必须小于0。题目询问当前状态，所有合法数值都能作答。'],['task:practice_compare','把随机练习改为kind compare，value绑定a、right绑定b，保留trials至少1的条件。真实比较当前随机数字，不能固定选择答案A<B，答案大小符号由服务端计算。']],
 triangle:[['module:module1','保留当前三角形拖拽、读数、退化保护和按当前A/B/C角度计算的三个data-angle-piece圆扇形。增加真实拼角动画：CSS @keyframes让A/B/C三个扇形分别从左上、上方、右上方移入最终相邻位置，约0.8秒，使用三种颜色；不能只瞬间切换静态画面。动画结束transform:none，最终d按累计角度直接计算，保持同圆心同半径相邻共180度。prefers-reduced-motion时关闭动画并显示最终状态。保留拖动与拼角两个真实checks，所有角度按当前坐标计算。']],
 lever:[['module:module1','保留当前参数和真实N·m读数，修正倾斜：左侧力矩大时左端在屏幕中向下，SVG旋转角须为负。支点拖动不能越过重物，重物位置和支点位置分开记录。请按协议加可核算标记：根div data-math-model=lever；可见读数span data-force、data-arm、data-torque各标left/right；梁上连接左右重物的可见circle加data-end=left/right，随梁旋转；支点circle加data-pivot。质量kg×g=10N/kg得到N，力矩=N×m。保留重物拖拽、支点移动、滑块、重置，checks至少通过输入验证不平衡、拖动支点，断言与真实读数一致。']],
 open:[['module:m1','修正边界与比较：改变绿色概率滑块后，清零当前批次trials greenCount lastResult batches并明确提示“概率已改变，开始新一组试验”，保留设定的新概率；避免把不同分布的累计频率与当前概率误比。抽样最多到parameters的trials.max=200，连续10次只补到剩余次数，满200次后禁用抽样按钮并提示清零，可继续清零重试。保留历史频率条形图、理论概率线、概率0%和100%边界，零次时显示尚无数据。保留原id和参数。checks需覆盖变更概率清零、正常抽样。']]
};
let results=[];if(process.argv.includes('--only-tasks'))try{results=JSON.parse(await readFile(out+'/results.json','utf8')).results||[]}catch{};
try{
 for(const [target,goal]of edits[topic]){
  if(process.argv.includes('--only-tasks')&&target.startsWith('module:'))continue;
  const data=await call('/creation/projects/'+id),before=data.versions.find(v=>v.version===data.project.current_version).definition;
  const response=await call('/creation/projects/'+id+'/modify','POST',{expectedVersion:data.project.current_version,instruction:'修改类别：'+(target.startsWith('task:')?'学习任务与反馈':'页面内容与交互')+'\n修改对象：'+target+'\n目标：'+goal});
  const saved=await call('/creation/projects/'+id);assert.equal(response.version,data.project.current_version+1);assert.deepEqual(saved.versions.find(v=>v.version===data.project.current_version).definition,before);
  if(target.startsWith('module:'))assert.deepEqual(response.asset.definition.board.tasks,before.definition.board.tasks);else assert.deepEqual(response.asset.definition.courseware,before.definition.courseware);
  results.push({target,version:response.version,oldVersionUnchanged:true,unselectedScopeUnchanged:true});await writeFile(out+'/results.json',JSON.stringify({projectId:id,results},null,2));
 }
 const data=await call('/creation/projects/'+id),asset=data.versions.find(v=>v.version===data.project.current_version).definition;await writeFile(out+'/asset.json',JSON.stringify(asset,null,2));
 console.log(JSON.stringify({topic,projectId:id,version:data.project.current_version,results}));
}finally{await browser.close();auth.cleanup()}
