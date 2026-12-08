// Lumate 的恢复/历史授权 UI 尚未调用新协议；下方服务端驱动只在测试进程使用客户端凭证。
import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {chromium,request} from 'playwright';
const f=JSON.parse(await readFile('/private/tmp/lumate-v07-fixture.json','utf8'));
const admin=JSON.parse(await readFile('/private/tmp/lumate-v07-studio-admin.json','utf8'));
const env=Object.fromEntries((await readFile('/private/tmp/lumate-v07-api.env','utf8')).split('\n').filter(x=>x.includes('=')).map(x=>x.split(/=(.*)/s).slice(0,2)));
const studio='http://127.0.0.1:4321',lumate='https://localhost:8444',headers={authorization:'Basic '+Buffer.from(env.STUDIO_CLIENT_ID+':'+env.STUDIO_CLIENT_SECRET).toString('base64'),'x-integration-origin':lumate};
const service=await request.newContext({ignoreHTTPSErrors:true}),browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}),errors=[];
await mkdir('test-artifacts/v061-real',{recursive:true});
async function login(){const context=await browser.newContext({ignoreHTTPSErrors:true}),page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(lumate+'/login',{waitUntil:'networkidle'});await page.getByPlaceholder('请输入用户名').fill(f.username);await page.getByPlaceholder('请输入密码').fill(f.password);await page.getByRole('button',{name:'进入我的学习空间'}).click();await page.waitForURL(/settings\/ai|home/);return {context,page}}
async function authorize(purpose,id,task){
 const r=await service.post(studio+'/api/integrations/v1/launches',{headers,data:{purpose,sessionId:id,externalUserId:f.user,externalCourseId:f.course,externalChapterId:f.chapter,externalKnowledgePointId:f.point,externalTaskId:task,assetId:'11111111-1111-4111-8111-111111111111',assetVersion:1,returnTarget:env.STUDIO_RETURN_URL}});assert.equal(r.status(),201,await r.text());return studio+(await r.json()).entry_path;
}
try{
 // 只调整隔离 Studio 测试客户端的授权范围，不改 Lumate。
 const adminContext=await request.newContext();let r=await adminContext.post(studio+'/api/auth/login',{data:{email:admin.email,password:admin.password}});assert.equal(r.status(),200);const am=await r.json();
 r=await adminContext.patch(studio+'/api/admin/integrations/clients/'+env.STUDIO_CLIENT_ID,{headers:{'x-csrf-token':am.csrfToken},data:{scopes:['assets:read','launch:create','results:receive','sessions:read']}});assert.equal(r.status(),200);
 await adminContext.dispose();let current=await login(),p=current.page;
 await p.goto(`${lumate}/course/${f.course}?node=${f.chapter}`,{waitUntil:'networkidle'});await p.getByRole('button',{name:'开始互动学习'}).click();await p.waitForURL(/4321\/.*#session/);await p.locator('#stage').waitFor();const id=p.url().split('#session/')[1];
 await p.locator('[data-choice="右边更大"]').click();await p.locator('#submit').click();await p.locator('#status').getByText(/判断正确/).waitFor();
 const task=await p.evaluate(async id=>(await (await fetch('/api/integrations/v1/sessions/'+id)).json()).external_task_id,id);
 await p.screenshot({path:'test-artifacts/v061-real/partial.png',fullPage:true});await current.context.close();
 await new Promise(resolve=>setTimeout(resolve,4500));
 current=await login();p=current.page;
 const sessions=await service.get(studio+'/api/integrations/v1/learning-sessions?'+new URLSearchParams({externalUserId:f.user,externalCourseId:f.course,externalTaskId:task,status:'learning'}),{headers});assert.equal(sessions.status(),200);assert.equal((await sessions.json()).items[0].session_id,id);
 await p.goto(await authorize('resume',id,task));await p.locator('#stage').waitFor();await p.getByText(/已恢复 1 项已验证任务/).waitFor();
 await p.locator('[data-param=d]').fill('2');await p.locator('[data-param=d]').dispatchEvent('change');await p.locator('[data-choice="右边更大"]').click();await p.locator('#submit').click();await p.locator('#status').getByText(/判断正确/).waitFor();
 await new Promise(resolve=>setTimeout(resolve,1200));await p.locator('#finish').click();await p.locator('.report').waitFor();await p.screenshot({path:'test-artifacts/v061-real/studio-completed.png',fullPage:true});
 const report=await (await p.request.get(studio+`/api/learning/sessions/${id}/report`)).json();assert.equal(report.result.rule.completedTasks.length,2);assert.ok(report.active_seconds!==null);
 await p.getByRole('link',{name:/返回原学习空间/}).first().click();
 let results=[];for(let i=0;i<20;i++){const res=await p.request.get(lumate+'/api/integrations/studio/results?course_id='+f.course);assert.equal(res.status(),200);results=(await res.json()).items.filter(x=>x.studio_session_id===id);if(results.length)break;await new Promise(resolve=>setTimeout(resolve,1000))}
 assert.equal(results.length,1,'真实 Lumate 应只收到一个原会话结果');assert.equal(results[0].completion_status,'completed');assert.equal(results[0].evidence.evidence_summary.learning_time.active_seconds,Math.floor(report.active_seconds));
 await p.screenshot({path:'test-artifacts/v061-real/lumate-return.png',fullPage:true});await current.context.close();
 current=await login();p=current.page;await p.goto(await authorize('report',id,task));await p.locator('.report').waitFor();await p.reload();await p.locator('.report').waitFor();
 const again=await (await p.request.get(studio+`/api/learning/sessions/${id}/report`)).json();assert.equal(again.active_seconds,report.active_seconds);assert.equal(again.learning_evidence.length,report.learning_evidence.length);
 await p.screenshot({path:'test-artifacts/v061-real/reauthorized-history.png',fullPage:true});
 const summary={studio_session_id:id,lumate_launch_id:task,completion_status:results[0].completion_status,processing_status:results[0].processing_status,active_seconds:Math.floor(report.active_seconds),consumer_event_version:results[0].evidence.event_version,driver_required_for:['session_query','resume_authorization','report_authorization'],page_errors:errors};
 await writeFile('test-artifacts/v061-real/result.json',JSON.stringify(summary,null,2));assert.deepEqual(errors,[]);
 console.log('PASS: 真实 Lumate 登录/启动→部分学习→新浏览器登录+服务端协议驱动恢复→同会话完成→真实签名接收→回跳→新浏览器协议驱动历史报告；Lumate 原 UI 尚无恢复/重新授权入口');
}finally{await browser.close();await service.dispose()}
