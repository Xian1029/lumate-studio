// Opt-in real model calls. Credentials and model key are never written to artifacts.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const origin=process.env.TEST_ORIGIN||'http://127.0.0.1:4320';assert.ok(process.env.LOGIN_EMAIL&&process.env.LOGIN_PASSWORD);
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}),page=await browser.newPage({viewport:{width:1280,height:900}}),errors=[],results=[];page.on('pageerror',e=>errors.push(e.message));
await mkdir('test-artifacts/expanded-scenes/live',{recursive:true});
try{
 await page.goto(origin);await page.locator('nav [data-page=login]').click();await page.locator('#login-email').fill(process.env.LOGIN_EMAIL);await page.locator('#login-password').fill(process.env.LOGIN_PASSWORD);await page.locator('.login-submit').click();await page.locator('#account').getByText('已登录').waitFor();
 for(const [type,prompt] of [['function','制作一次函数图像实验，默认斜率为 -2，截距为 3，观察点 x 为 1。学习任务是计算函数值和判断增减趋势。'],['quiz','制作两道中国古诗单选题，分别围绕《静夜思》和《春晓》，每题提供三个选项、正确答案及简短解析。']]){
  await page.locator('nav [data-page=creator]').click();await page.locator('#make').waitFor();await page.locator('#creationPrompt').fill(prompt);await page.locator('#creationType').selectOption('auto');await page.locator('#creationSource').selectOption('REAL_AI');
  const response=page.waitForResponse(r=>r.url()===origin+'/api/creation/projects'&&r.request().method()==='POST');await page.locator('.studio-submit').click();const r=await response,created=await r.json();assert.equal(r.status(),201,JSON.stringify(created));assert.equal(created.source,'REAL_AI');assert.equal(created.plan.type,type);const id=created.id;
  await page.locator('#generate').click();await page.locator('#playCreation').waitFor({timeout:55000});const project=await (await page.request.get(origin+'/api/creation/projects/'+id)).json(),asset=project.versions[0].definition;assert.equal(project.project.creation_source,'REAL_AI');assert.equal(asset.type,type);
  if(type==='quiz'){assert.equal(asset.definition.questions.length,2);assert.ok(asset.definition.questions.some(q=>/静夜思|李白/.test(q.prompt+q.explanation)));assert.ok(asset.definition.questions.some(q=>/春晓|孟浩然/.test(q.prompt+q.explanation)));assert.ok(!asset.definition.questions.some(q=>/叶绿体|凝固点/.test(q.prompt)));}
  else{assert.equal(asset.definition.parameters.slope.default,-2);assert.equal(asset.definition.parameters.intercept.default,3);assert.equal(asset.definition.parameters.x.default,1)}
  await page.locator('#playCreation').click();await page.locator('#extraAnswerForm').waitFor();
  if(type==='function'){const p=asset.definition.parameters;await page.locator('#extraAnswer').fill(String(p.slope.default*p.x.default+p.intercept.default))}
  else{const q=asset.definition.questions[0];await page.locator(`[data-quiz-choice="${q.choices.indexOf(q.answer)}"]`).click()}
  await page.locator('#submit').click();await page.locator('#status.good').waitFor();await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:`test-artifacts/expanded-scenes/live/${type}.png`,fullPage:true});await page.locator('#finish').click();
  await page.locator('#modify input').fill('把标题改为「'+(type==='quiz'?'诗词探索小课堂':'函数规律探索')+'」，保留所有题目、参数和规则');await page.locator('#modify button').click();await page.getByText('创作工作台 · 版本 2',{exact:true}).waitFor({timeout:35000});
  await page.reload();await page.locator('nav [data-page=creator]').click();await page.locator(`[data-project="${id}"]`).click();await page.getByText('创作工作台 · 版本 2',{exact:true}).waitFor();const saved=await (await page.request.get(origin+'/api/creation/projects/'+id)).json();assert.equal(saved.versions.length,2);assert.equal(saved.versions.find(v=>v.version===1).definition.title,asset.title);
  results.push({type,projectId:id,creationSource:'REAL_AI',schemaPassed:true,playable:true,versions:2,persistedAfterReload:true});console.log('PASS: DeepSeek REAL_AI',type,'方案、生成、主题/参数、试玩评价、修改、双版本及刷新持久化');
 }
 assert.deepEqual(errors,[]);await writeFile('test-artifacts/expanded-scenes/live/results.json',JSON.stringify({results,pageErrors:errors},null,2));
}catch(e){await page.screenshot({path:'test-artifacts/expanded-scenes/live/failure.png',fullPage:true});console.error((await page.locator('#creationStatus').textContent().catch(()=>''))||'');throw e}finally{await browser.close()}
