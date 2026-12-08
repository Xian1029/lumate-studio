import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {localAdminSession,localOrigin as origin,browserPath} from './helpers/local-docker.mjs';
import {autoCover} from '../build/cover-art.js';

const out=process.env.COURSEWARE_QA_OUT||'qa-artifacts/20261130-courseware/native';await mkdir(out,{recursive:true});
const auth=localAdminSession(),browser=await chromium.launch({headless:true,executablePath:browserPath}),context=await browser.newContext({viewport:{width:1280,height:900}});
await context.addCookies([{name:'studio_session',value:auth.token,url:origin}]);
const projects=[],users=[],contexts=[],results=[];
async function call(path,method='GET',data,ctx=context,csrf=auth.csrf){const r=await ctx.request.fetch(origin+'/api'+path,{method,headers:{'X-CSRF-Token':csrf},data});const body=await r.json();assert.ok(r.ok(),path+': '+r.status()+' '+(body.error||''));return body}
async function check(id,fn){const start=Date.now();try{await fn();results.push({id,status:'PASS',durationMs:Date.now()-start})}catch(e){results.push({id,status:'FAIL',error:e.message,durationMs:Date.now()-start})}await writeFile(out+'/results.json',JSON.stringify(results,null,2));}
async function create(prompt,outputMode='courseware',knowledge){
 const created=await call('/creation/projects','POST',{prompt,source:'TEMPLATE',type:'auto',outputMode});projects.push(created.id);
 let planVersion=1;if(outputMode==='animation'&&/三角形/.test(prompt)){const animation=created.plan.board.animation;animation.objects.filter(o=>o.shape==='triangle').forEach(o=>o.label='三角形');animation.stages[0].text='观察三角形的起始形状和位置';animation.stages[1].text='观察三角形的平移与旋转，位置和方向变化，边长与角度保持不变';created.plan.tasks=created.plan.tasks.map(x=>x.replaceAll('观察图形','观察三角形'));created.plan.board.tasks.forEach(t=>{t.prompt=t.prompt.replaceAll('观察图形','观察三角形')});}
 if(knowledge){const patched=await call('/creation/projects/'+created.id+'/plan','PATCH',{expectedVersion:1,plan:{...created.plan,knowledgePointIds:knowledge}});planVersion=patched.plan_version;}
 const job=await call('/creation/projects/'+created.id+'/generate','POST',{expectedPlanVersion:planVersion});let state;
 for(let n=0;n<80;n++){state=await call('/creation/jobs/'+job.job_id);if(state.status==='SUCCEEDED')break;assert.notEqual(state.status,'FAILED',state.error_code);await new Promise(r=>setTimeout(r,150));}
 assert.equal(state.status,'SUCCEEDED');const data=await call('/creation/projects/'+created.id);return {id:created.id,asset:data.versions[0].definition};
}
async function preview(fixture){const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(origin);await page.waitForFunction(()=>typeof window.creationOpenProject==='function');await page.evaluate(id=>window.creationOpenProject(id),fixture.id);await page.locator('#playCreation').click();await page.locator('#stage').waitFor();return {page,errors};}
async function snapshot(page,name){for(const width of [1280,768,390]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false,width+'px overflow');if(width!==768)await page.screenshot({path:out+'/'+name+'-'+width+'.png',fullPage:true});}await page.setViewportSize({width:1280,height:900});}
let cake;
try{
 for(const[noun,food]of[['蛋糕','cake'],['披萨','pizza'],['巧克力','chocolate'],['纸片','paper'],['圆片','circle']])await check('FOOD-'+food,async()=>{
  const fixture=await create('拖动'+noun+'切块，平均分成4份，用分数说明取出的部分与整体的关系。');if(food==='cake')cake=fixture;
  assert.equal(fixture.asset.definition.board.widgets[0].food,food);const{page,errors}=await preview(fixture);
  await page.getByRole('button',{name:'取出第1块'+noun,exact:true}).click();await page.locator('.pizza-fraction-readout strong').getByText('1/4',{exact:true}).waitFor();
  await page.getByRole('button',{name:'放回第1块'+noun,exact:true}).focus();await page.keyboard.press('Enter');await page.locator('.pizza-fraction-readout strong').getByText('0/4',{exact:true}).waitFor();
  await page.getByRole('button',{name:'取出第1块'+noun,exact:true}).click();await page.locator('#graphicNumeric').fill('1/4');await page.locator('#submit').click();await page.locator('#status.good').waitFor();
  const text=await page.locator('#stage').innerText();if(food!=='pizza')assert.doesNotMatch(text,/披萨/);await snapshot(page,'food-'+food);assert.deepEqual(errors,[]);await page.close();
 });
 await check('COVER-VERSION',async()=>{
  assert.ok(cake);const page=await context.newPage();await page.goto(origin);await page.waitForFunction(()=>typeof window.creationOpenProject==='function');await page.evaluate(id=>window.creationOpenProject(id),cake.id);
  const editor=page.locator('#workCoverEditor');const details=editor.locator('xpath=ancestor::details[1]');if(await details.count()&&!await editor.isVisible())await details.locator('summary').first().click();
  for(let n=0;n<3;n++)await editor.getByRole('button',{name:'重新生成封面',exact:true}).click();assert.match(await editor.locator('.cover-editor-preview').innerHTML(),/方案 4/);
  await editor.getByRole('button',{name:'更新封面并保存新版本',exact:true}).click();await page.getByText('封面已保存；发布前请按流程提交审核。',{exact:true}).waitFor();
  const saved=await call('/creation/projects/'+cake.id),current=saved.versions.find(v=>v.version===2);assert.equal(current.definition.definition.cover_revision,3);assert.equal(saved.versions.find(v=>v.version===1).definition.definition.cover_revision,undefined);
  const response=await context.request.get(origin+'/api/creation/projects/'+cake.id+'/cover?version=2');assert.equal(await response.text(),autoCover(current.definition));
  const stale=await context.request.post(origin+'/api/creation/projects/'+cake.id+'/modify',{headers:{'X-CSRF-Token':auth.csrf},data:{instruction:'更新封面',expectedVersion:1,cover:{mode:'auto'}}});assert.equal(stale.status(),409);
  await page.reload();await page.waitForFunction(()=>typeof window.creationOpenProject==='function');await page.evaluate(id=>window.creationOpenProject(id),cake.id);await page.locator('#workCoverEditor').waitFor({state:'attached'});await page.screenshot({path:out+'/cover-version.png',fullPage:true});await page.close();
 });
 for(const[topic,shape]of[['水循环','drop'],['植物生长','plant'],['三角形平移旋转','triangle'],['小车匀速运动','car']])await check('ANIMATION-'+shape,async()=>{
  const fixture=await create('制作'+topic+'教学动画，时长12秒，最后提交观察判断。','animation',({drop:['水循环','蒸发','凝结','降水'],plant:['种子萌发','植物生长'],triangle:['图形平移','图形旋转'],car:['匀速直线运动','速度与路程']})[shape]);assert.equal(fixture.asset.definition.courseware,undefined);if(shape!=='triangle')assert.equal(fixture.asset.definition.constraints.presentation,'animation');assert.ok(fixture.asset.definition.board.animation.objects.some(o=>o.shape===shape));
  const{page,errors}=await preview(fixture);await page.locator('.teaching-animation').waitFor();const output=page.locator('.animation-timeline output');assert.match(await output.textContent(),/0 \/ 12/);
  await page.locator('[data-play]').click();await page.waitForTimeout(600);await page.locator('[data-play]').click();assert.doesNotMatch(await output.textContent(),/^0 \/ 12/);
  await page.locator('[data-speed]').selectOption({value:'2'},{force:true});await page.locator('.animation-timeline input').fill('12');await page.locator('.animation-timeline input').dispatchEvent('change');assert.match(await output.textContent(),/12 \/ 12/);
  const task=fixture.asset.definition.board.tasks[0];await page.locator('#graphicChoice').selectOption({label:task.answer},{force:true});await page.locator('#submit').click();await page.locator('#status.good').waitFor();
  await page.emulateMedia({reducedMotion:'reduce'});await page.locator('[data-restart]').click();assert.match(await output.textContent(),/0 \/ 12/);assert.equal(await page.locator('[data-play]').getAttribute('aria-pressed'),'false');await snapshot(page,'animation-'+shape);assert.deepEqual(errors,[]);await page.close();
 });
 await check('AUTH-ROLES-CSRF',async()=>{
  const guest=await browser.newContext();contexts.push(guest);assert.equal((await guest.request.get(origin+'/api/creation/projects')).status(),401);
  const withoutCsrf=await context.request.post(origin+'/api/creation/projects',{data:{prompt:'无CSRF的合成创意测试',source:'TEMPLATE',outputMode:'courseware'}});assert.equal(withoutCsrf.status(),403);
  for(const role of ['teacher','student']){
   const password=randomBytes(24).toString('hex'),email='cw-qa-'+role+'-'+randomBytes(5).toString('hex')+'@example.test';
   const u=await call('/admin/users','POST',{email,password,name:'课件验收'+(role==='teacher'?'教师':'学生'),role,createLumateAccount:false});users.push(u.id);
   const ctx=await browser.newContext();contexts.push(ctx);const login=await ctx.request.post(origin+'/api/auth/login',{data:{email,password}});assert.equal(login.status(),200);const identity=await login.json();
   assert.equal((await ctx.request.get(origin+'/api/admin/ai-settings')).status(),403);assert.equal((await ctx.request.get(origin+'/api/creation/projects/'+cake.id)).status(),404);
   const caps=await call('/creation/capabilities','GET',undefined,ctx,identity.csrfToken);assert.equal(caps.aiAllowed,role==='teacher');
   if(role==='student'){const ai=await ctx.request.post(origin+'/api/creation/projects',{headers:{'X-CSRF-Token':identity.csrfToken},data:{prompt:'合成AI权限测试，不调用模型',source:'REAL_AI',type:'auto',outputMode:'courseware'}});assert.equal(ai.status(),403);}
   const page=await ctx.newPage();await page.goto(origin);await page.locator('nav [data-page=creator]').click();await page.locator('#make').waitFor();await page.screenshot({path:out+'/'+role+'-creator.png',fullPage:true});await page.close();
  }
 });
}finally{
 for(const ctx of contexts)await ctx.close();
 for(const id of projects)await call('/creation/projects/'+id,'DELETE').catch(()=>{});
 for(const id of users)await call('/admin/users/'+id,'DELETE').catch(()=>{});
 await browser.close();auth.cleanup();
}
console.log(JSON.stringify(results));if(results.some(x=>x.status==='FAIL'))process.exitCode=1;
