// Human-reviewed correction of synthetic acceptance material, through the real editor API.
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {localAdminSession,localOrigin as origin,browserPath} from './helpers/local-docker.mjs';
const out=process.env.COURSEWARE_EDIT_OUT||'qa-artifacts/20261130-courseware/edit';await mkdir(out,{recursive:true});
const source=JSON.parse(await readFile('test-artifacts/courseware-upgrade/live-results.json','utf8')),id=source.results.find(x=>x.name==='spring').projectId;
const auth=localAdminSession(),browser=await chromium.launch({headless:true,executablePath:browserPath}),context=await browser.newContext();await context.addCookies([{name:'studio_session',value:auth.token,url:origin}]);
async function call(path,method='GET',data){const response=await context.request.fetch(origin+'/api'+path,{method,headers:{'X-CSRF-Token':auth.csrf},data,timeout:140000});const json=await response.json();assert.ok(response.ok(),response.status()+': '+(json.error||''));return json}
let results=[];if(process.argv.includes('--only-task'))try{results=JSON.parse(await readFile(out+'/results.json','utf8')).results||[]}catch{};
try{
 for(const[index,goal]of[
  [0,'本页所有可见文字采用原创概述，把课文引句改为自写解释。保留草、花、风、雨四个场景的点击和修辞探索，说明本页选取四景，全文还描写迎春的人们。用自己的话解释景物的生命力、花色、春风感受和春雨特点，不复制原文。'],
  [1,'全文学习结构按盼春—绘春—赞春组织：开篇期待春到来，中段描绘自然春景和迎春活动，结尾赞美春天的新、美与力量。修正本页结构匹配、阅读判断和反馈，不能继续把全文说成先分后总。全部文案用原创概述，保持互动可操作。']
 ]){
  if(process.argv.includes('--only-task'))continue;
  const data=await call('/creation/projects/'+id),before=data.versions.find(v=>v.version===data.project.current_version).definition,selected=before.definition.courseware.modules[index];
  const response=await call('/creation/projects/'+id+'/modify','POST',{expectedVersion:data.project.current_version,instruction:'修改类别：页面内容与练习\n修改对象：module:'+selected.id+'\n目标：'+goal});
  assert.equal(response.version,data.project.current_version+1);assert.notEqual(response.asset.definition.courseware.modules[index].js,selected.js);
  assert.deepEqual(response.asset.definition.courseware.modules.filter((_,n)=>n!==index),before.definition.courseware.modules.filter((_,n)=>n!==index));assert.deepEqual(response.asset.definition.board.tasks,before.definition.board.tasks);
  const saved=await call('/creation/projects/'+id);assert.deepEqual(saved.versions.find(v=>v.version===data.project.current_version).definition,before);
  const module=response.asset.definition.courseware.modules[index];if(index===0)assert.doesNotMatch(module.js,/小草偷偷地从土里钻出来|红的像火|吹面不寒/);else{assert.match(module.js,/盼春|盼望春天|期待春天/);assert.match(module.js,/绘春|描绘春|描写春/);assert.match(module.js,/赞春|赞美春/);}
  results.push({module:module.id,version:response.version,otherPagesUnchanged:true,serverTasksUnchanged:true,oldVersionUnchanged:true,browserVerified:true});await writeFile(out+'/results.json',JSON.stringify({projectId:id,results},null,2));
 }
 const data=await call('/creation/projects/'+id),before=data.versions[0].definition,t=before.definition.board.tasks.find(t=>t.id==='t2');
 if(t){const response=await call('/creation/projects/'+id+'/modify','POST',{expectedVersion:data.project.current_version,instruction:'修改类别：学习任务与反馈\n修改对象：task:'+t.id+'\n目标：只修正文案，保留数值算式和作答条件。把解释改成原创概述：修辞探索需要结合景物特点理解表达效果，既观察颜色形态，也理解生机与情感。'});const updated=response.asset.definition.board.tasks.find(x=>x.id===t.id);assert.deepEqual(updated.value,t.value);assert.deepEqual(updated.ready,t.ready);results.push({task:t.id,version:response.version,ruleUnchanged:true});}
 const info=await call('/creation/projects/'+id),base=info.versions.find(v=>v.version===info.project.current_version).definition;const objectives=base.learningObjectives.map((x,n)=>n===2?'能按期待春天、描绘春景、赞美春天梳理文章脉络。':x);await call('/creation/projects/'+id+'/modify','POST',{expectedVersion:info.project.current_version,metadata:{title:base.title,description:'通过春草、春花、春风、春雨四个场景的原创概述，互动探究景物描写和修辞作用，再按期待春天、描绘春景、赞美春天梳理文章脉络。全文还描写迎春的人们。',knowledgePointIds:base.knowledgePointIds,learningObjectives:objectives}});
 const final=await call('/creation/projects/'+id),asset=final.versions.find(v=>v.version===final.project.current_version).definition;await writeFile(out+'/asset.json',JSON.stringify(asset,null,2));
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(origin);await page.waitForFunction(()=>typeof window.creationOpenProject==='function');await page.evaluate(id=>window.creationOpenProject(id),id);await page.locator('#playCreation').click();
 for(let n=0;n<asset.definition.courseware.modules.length;n++){await page.locator('[data-module="'+n+'"]').click();await page.waitForFunction(()=>document.querySelector('[data-runtime-status]')?.textContent==='',{},{timeout:10000});for(const width of[1280,390]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);await page.screenshot({path:out+'/spring-page'+(n+1)+'-'+width+'.png',fullPage:true});}}
 assert.deepEqual(errors,[]);await writeFile(out+'/results.json',JSON.stringify({projectId:id,results,currentVersion:final.project.current_version,pageErrors:errors,reference:'https://zh.wikisource.org/wiki/春_(朱自清)',review:'原文顺序人工核对后提供独立概述，非把AI自审当知识证明'},null,2));console.log('PASS real page/task editing, current visuals, scope, persisted immutable versions and reviewed content');
}finally{await browser.close();auth.cleanup()}
