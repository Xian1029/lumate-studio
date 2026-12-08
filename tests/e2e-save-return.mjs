import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const f=JSON.parse(await readFile('.local/combined/demo.json','utf8'));
const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}),context=await browser.newContext(),p=await context.newPage(),errors=[];
p.on('pageerror',e=>errors.push(e.message));await mkdir('test-artifacts/save-return',{recursive:true});
try{
 await p.goto('http://127.0.0.1:3003/login',{waitUntil:'domcontentloaded'});
 await p.getByPlaceholder('请输入用户名').fill(f.username);await p.getByPlaceholder('请输入密码').fill(f.password);await Promise.all([p.waitForResponse(r=>r.url().endsWith('/api/auth/login')&&r.status()===200),p.getByRole('button',{name:'进入我的学习空间'}).click()]);await p.waitForURL(url=>url.pathname!=='/login');
 const prior=await (await p.request.get('http://127.0.0.1:3003/api/integrations/studio/results?course_id='+f.course)).json();const planAlreadyComplete=prior.items.some(x=>x.processing_status==='task_completed');
 await p.goto(`http://127.0.0.1:3003/course/${f.course}?node=${f.chapter}${planAlreadyComplete?'':'&studio_task='+f.task}`,{waitUntil:'domcontentloaded'});
 await p.getByRole('button',{name:'开始互动学习'}).waitFor();await p.screenshot({path:'test-artifacts/save-return/lumate-course.png',fullPage:true});
 await p.getByRole('button',{name:'开始互动学习'}).click();await p.waitForURL(/127\.0\.0\.1:4320\/.*#session/);await p.locator('#stage').waitFor();const id=p.url().split('#session/')[1];
 const user=await (await p.request.get('http://127.0.0.1:4320/api/auth/me')).json();assert.equal(user.role,'student');
 await p.locator('[data-choice="右边更大"]').click();await p.locator('#submit').click();await p.locator('#status').getByText(/判断正确/).waitFor();
 await p.locator('[data-param=d]').fill('2');await p.locator('[data-param=d]').dispatchEvent('change');await p.locator('[data-choice="右边更大"]').click();await p.locator('#submit').click();await p.locator('#status').getByText(/判断正确/).waitFor();
 await p.route('**/api/learning/sessions/'+id+'/complete',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'测试保存失败'})}));
 await p.getByRole('link',{name:'保存并返回原学习空间 →',exact:true}).click();await p.getByText(/暂未提交成功/).waitFor();assert.match(p.url(),/4320/);await p.screenshot({path:'test-artifacts/save-return/save-error.png',fullPage:true});await p.unroute('**/api/learning/sessions/'+id+'/complete');
 await p.getByRole('link',{name:'重试保存并返回 →',exact:true}).click();await p.waitForURL(u=>u.pathname==='/course/'+f.course&&u.searchParams.get('node')===f.chapter);

 let result;for(let i=0;i<20;i++){
  const r=await p.request.get('http://127.0.0.1:3003/api/integrations/studio/results?course_id='+f.course);assert.equal(r.status(),200);const list=(await r.json()).items.filter(x=>x.studio_session_id===id);if(list.length){assert.equal(list.length,1);result=list[0];break}await new Promise(r=>setTimeout(r,1000));
 }
 assert.ok(result,'Docker 内 HTTPS 签名结果应送达 Lumate');assert.equal(result.completion_status,'completed');assert.equal(result.processing_status,planAlreadyComplete?'recorded_only':'task_completed');assert.equal(result.evidence.integration_client_id,'lumate-combined-local');
 await p.waitForURL(u=>u.pathname==='/course/'+f.course&&u.searchParams.get('node')===f.chapter);await p.getByText('互动学习记录已更新。',{exact:true}).waitFor();await p.screenshot({path:'test-artifacts/save-return/lumate-return.png',fullPage:true});
 // Simulate leaving through an old bookmark without the save action: show truthful pending state.
 await p.getByRole('button',{name:'开始互动学习'}).click();await p.waitForURL(/4320\/.*#session/);await p.locator('.integration-return').waitFor();const unfinished=p.url().split('#session/')[1],target=await p.getByRole('link',{name:'保存并返回原学习空间 →',exact:true}).getAttribute('href');await p.goto(target);await p.waitForURL(u=>u.pathname==='/course/'+f.course);await p.getByText('本次互动尚未提交结束。请返回互动页，点击“保存并返回”后同步结果。',{exact:true}).waitFor();await p.getByRole('link',{name:'返回互动页提交'}).click();await p.waitForURL(u=>u.hash==='#session/'+unfinished);await p.locator('.integration-return').waitFor();await p.getByRole('link',{name:'保存并返回原学习空间 →',exact:true}).click();await p.waitForURL(u=>u.pathname==='/course/'+f.course);await p.getByText('互动学习记录已更新。',{exact:true}).waitFor();
 const lastResults=await(await p.request.get('http://127.0.0.1:3003/api/integrations/studio/results?course_id='+f.course)).json();const unfinishedResult=lastResults.items.find(r=>r.studio_session_id===unfinished);assert.ok(unfinishedResult);assert.equal(unfinishedResult.completion_status,'submitted');assert.equal(unfinishedResult.evidence.completed_tasks.length,0);assert.equal(lastResults.items.filter(r=>r.studio_session_id===id).length,1);assert.deepEqual(errors,[]);await writeFile('test-artifacts/save-return/result.json',JSON.stringify({studio_session_id:id,completion_status:result.completion_status,processing_status:result.processing_status,event_id:result.evidence.event_id,saveOnReturn:true,errorStaysAndRetry:true,unsubmittedStateAccurate:true,incompleteNotMarkedComplete:true,errors},null,2));
 console.log('PASS: 保存并返回/失败不跳转与重试/未提交识别/零作答不冒充完成，全 Docker Lumate 登录→真实课件→Studio 独立会话→两项规则任务→TLS/HMAC 回传→结果持久化→回跳');
}catch(e){console.error('页面',p.url(),(await p.locator('body').innerText()).slice(0,1000));await p.screenshot({path:'.local/combined/browser-error.png',fullPage:true});throw e}finally{await browser.close()}
