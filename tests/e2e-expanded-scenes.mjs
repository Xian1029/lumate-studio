// Run only against the isolated fixture database (TEST_ORIGIN defaults to port 4317).
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import pg from 'pg';
import {chromium} from 'playwright';
const origin=process.env.TEST_ORIGIN||'http://127.0.0.1:4317';
assert.equal(new URL(origin).port,'4317','不得对日常用户实例运行批量测试');
const db=new pg.Client({connectionString:process.env.DATABASE_URL});await db.connect();
const users=(await db.query("SELECT id,email,role FROM users WHERE active=true AND email NOT LIKE '%@integration.local' AND role IN ('admin','teacher','student') ORDER BY created_at")).rows;
const teacher=users.find(x=>x.role==='teacher'),admin=users.find(x=>x.role==='admin'),student=users.find(x=>x.role==='student');assert.ok(teacher&&admin&&student,'需要已有隔离测试账号');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
await mkdir('test-artifacts/expanded-scenes',{recursive:true});
const errors=[],records=[];
async function login(user){const context=await browser.newContext({viewport:{width:1280,height:900}}),page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(origin);await page.locator('nav [data-page=login]').click();await page.locator('#login-email').fill(user.email);await page.locator('#login-password').fill('test-only-password-0f2b8a41');await page.locator('.login-submit').click();await page.locator('#account').getByText('已登录').waitFor();const me=await (await page.request.get(origin+'/api/auth/me')).json();const call=async(path,method='GET',body)=>{const r=await page.request.fetch(origin+'/api'+path,{method,headers:{'X-CSRF-Token':me.csrfToken},data:body});return {status:r.status(),data:await r.json()}};return {page,call,context}}
try{
 const t=await login(teacher),a=await login(admin),s=await login(student);
 for(const [type,prompt] of [['geometry','制作矩形和直角三角形面积与周长的互动探索课件，调节尺寸，计算并提交结果。'],['function','制作一次函数图像探索，调整斜率、截距并预测函数值。'],['circuit','制作串联电路实验，调节电压电阻与开关，计算电流。'],['quiz','制作一个生物基础科学知识问答示例，学生选择答案并阅读解析。']]){
  const page=t.page;await page.locator('nav [data-page=creator]').click();await page.locator('#make').waitFor();
  assert.equal(await page.locator('#creationType option').count(),9);assert.equal(await page.locator('#creationType').inputValue(),'auto');
  await page.locator('#creationPrompt').fill(prompt);
  const createdResponse=page.waitForResponse(r=>r.url()===origin+'/api/creation/projects'&&r.request().method()==='POST');await page.locator('.studio-submit').click();const created=await (await createdResponse).json();assert.equal(created.plan.type,type);const id=created.id;
  await page.locator('#generate').click();await page.locator('#playCreation').waitFor({timeout:15000});const project=(await t.call('/creation/projects/'+id)).data,asset=project.versions[0].definition;
  const sessionsBefore=(await db.query('SELECT count(*)::int AS n FROM learning_sessions WHERE user_id=$1',[teacher.id])).rows[0].n;
  await page.locator('#playCreation').click();await page.locator('#extraAnswerForm').waitFor();assert.equal(await page.locator('#stage h2').isVisible(),true);
  const set=async(key,value)=>{const el=page.locator(`[data-extra-param="${key}"]`);if(await el.evaluate(e=>e.tagName==='SELECT'))await el.selectOption(String(value));else await el.fill(String(value))};
  const numeric=async(value)=>{await page.locator('#extraAnswer').fill(String(value));await page.locator('#submit').click();await page.locator('#status.good').waitFor()};
  if(type==='geometry'){
   await set('width',3);await set('height',4);await set('shape',1);await numeric(6);await page.locator('#extraTaskSelect').selectOption('perimeter');await numeric(12);
   await set('width',12);await set('height',12);await set('shape',0);await page.locator('#extraTaskSelect').selectOption('area');await numeric(144);
  }else if(type==='function'){
   await set('slope',5);await set('intercept',10);await set('x',5);await page.locator('#extraVisual').getByText(/窗口之外/).waitFor();await numeric(35);await page.locator('#extraTaskSelect').selectOption('trend');await page.locator('#extraAnswer').selectOption('递增');await page.locator('#submit').click();await page.locator('#status.good').waitFor();
  }else if(type==='circuit'){
   await set('voltage',12);await set('resistance1',1);await set('resistance2',0);await numeric(12);await set('closed',0);await numeric(0);
  }else{
   for(let i=0;i<asset.definition.questions.length;i++){const q=asset.definition.questions[i];await page.locator(`[data-quiz-choice="${q.choices.indexOf(q.answer)}"]`).click();await page.locator('#submit').click();await page.locator('#status.good').waitFor();if(i+1<asset.definition.questions.length)await page.locator('#nextQuestion').click()}
  }
  await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:`test-artifacts/expanded-scenes/${type}-desktop.png`,fullPage:true});
  await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false,`${type} 手机不能溢出`);await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:`test-artifacts/expanded-scenes/${type}-mobile.png`});
  await page.locator('#reset').click();if(type==='geometry')assert.equal(await page.locator('[data-extra-param=width]').inputValue(),String(asset.definition.parameters.width.default));if(type==='circuit')assert.equal(await page.locator('[data-extra-param=closed]').inputValue(),'1');
  await page.locator('#finish').click();await page.setViewportSize({width:1280,height:900});
  assert.equal((await db.query('SELECT count(*)::int AS n FROM learning_sessions WHERE user_id=$1',[teacher.id])).rows[0].n,sessionsBefore,'试玩不应写入学习记录');
  assert.equal((await s.call('/creation/projects/'+id)).status,404,'学生不能读取教师草稿');
  await page.locator('#submitReview').click();await page.getByText('等待审核',{exact:false}).first().waitFor();
  const samplePrediction=type==='geometry'?{width:3,height:4,shape:0,task:'area',answer:12}:type==='function'?{slope:2,intercept:1,x:2,task:'value',answer:5}:type==='circuit'?{voltage:6,resistance1:3,resistance2:3,closed:1,answer:1}:{questionId:asset.definition.questions[0].id,answer:asset.definition.questions[0].answer};
  assert.equal((await a.call('/creation/projects/'+id+'/preview/evaluate','POST',samplePrediction)).data.result,'correct','管理员可在审核时规则试玩');
  assert.equal((await s.call('/creation/projects/'+id+'/preview/evaluate','POST',samplePrediction)).status,404,'其他学生不能试玩私人草稿');
  const review=(await a.call('/creation/reviews')).data.items.find(x=>x.project_id===id);assert.ok(review);assert.equal((await s.call('/creation/reviews/'+review.id+'/decision','POST',{decision:'approved'})).status,403);
  const publication=await a.call('/creation/reviews/'+review.id+'/decision','POST',{decision:'approved'});assert.equal(publication.status,200);const assetId=publication.data.asset_id;
  assert.equal((await s.call('/community/assets?type='+type)).data.items.some(x=>x.id===assetId),true);
  const start=await s.call('/learning/sessions','POST',{assetId});assert.equal(start.status,201);const sessionId=start.data.id;
  const predictions=type==='geometry'?[{width:3,height:4,shape:1,task:'area',answer:6},{width:3,height:4,shape:1,task:'perimeter',answer:12}]:type==='function'?[{slope:2,intercept:1,x:2,task:'value',answer:5},{slope:2,intercept:1,x:2,task:'trend',answer:'递增'}]:type==='circuit'?[{voltage:6,resistance1:3,resistance2:3,closed:1,answer:1}]:asset.definition.questions.map(q=>({questionId:q.id,answer:q.answer}));
  for(const payload of predictions){const eventKey=randomUUID(),body={eventKey,type:'prediction_submitted',payload};const r=await s.call('/learning/sessions/'+sessionId+'/events','POST',body);assert.equal(r.status,202,JSON.stringify(r));assert.equal(r.data.evaluation.result,'correct');const duplicate=await s.call('/learning/sessions/'+sessionId+'/events','POST',body);assert.equal(duplicate.data.duplicate,true)}
  const nextVersion=structuredClone(asset);nextVersion.publishStatus='published';
  if(type==='quiz'){nextVersion.definition.questions[0].answer=nextVersion.definition.questions[0].choices.find(x=>x!==nextVersion.definition.questions[0].answer);nextVersion.definition.questions.push({...nextVersion.definition.questions[0],id:'new_version_only',prompt:'新版新增题：'+nextVersion.definition.questions[0].prompt});nextVersion.definition.constraints.taskCount=nextVersion.definition.questions.length}
  else{const key=Object.keys(nextVersion.definition.parameters)[0];nextVersion.definition.parameters[key].default=nextVersion.definition.parameters[key].max}
  assert.equal((await a.call('/assets/'+assetId,'PATCH',nextVersion)).status,200);
  const originalVersionCheck=await s.call('/learning/sessions/'+sessionId+'/events','POST',{eventKey:randomUUID(),type:'prediction_submitted',payload:predictions[0]});assert.equal(originalVersionCheck.data.evaluation.result,'correct','发布新版后旧会话仍按原答案评价');
  assert.equal((await t.call('/learning/sessions/'+sessionId)).status,404);
  // Refresh must restore the exact stored version and parameters in the shared renderer.
  await s.page.goto(origin+'/?acceptance='+sessionId+'#session/'+sessionId);await s.page.locator('#extraAnswerForm').waitFor();await s.page.reload();await s.page.locator('#extraAnswerForm').waitFor();
  // A refresh creates a new writer; wait for the prior tab's 3-second test lease to expire.
  await s.page.waitForTimeout(4000);
  await s.page.locator('#finish').click();await s.page.getByRole('heading',{name:/学习反馈/}).waitFor();await s.page.screenshot({path:`test-artifacts/expanded-scenes/${type}-report.png`,fullPage:true});
  const report=(await s.call('/learning/sessions/'+sessionId+'/report')).data;assert.equal(report.result.rule.taskCompleted,true);assert.equal(report.result.rule.remainingTasks.length,0);
  assert.equal((await s.call('/learning/sessions/'+sessionId+'/events','POST',{eventKey:randomUUID(),type:'parameter_changed',payload:{x:2}})).status,409);
  const persisted=(await db.query('SELECT count(*)::int AS n FROM interaction_events WHERE session_id=$1 AND type=$2',[sessionId,'prediction_submitted'])).rows[0].n;assert.equal(persisted,predictions.length+1);
  records.push({type,projectId:id,assetId,sessionId,preview:true,published:true,taskCompleted:true,persistedPredictions:persisted});console.log('PASS:',type,'创作、预览、边界、审核发布、学习、刷新、去重、权限和报告');
 }
 assert.deepEqual(errors,[]);await writeFile('test-artifacts/expanded-scenes/acceptance.json',JSON.stringify({records,pageErrors:errors},null,2));
}catch(e){for(const [i,page] of browser.contexts().flatMap(c=>c.pages()).entries()){await page.screenshot({path:`test-artifacts/expanded-scenes/failure-${i}.png`,fullPage:true});console.error('PAGE',i,(await page.locator('#view').innerText()).slice(0,500))}throw e}finally{await browser.close();await db.end()}
