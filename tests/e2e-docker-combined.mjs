import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const out=process.env.E2E_ARTIFACT_DIR||'test-artifacts/docker-combined';
const f=JSON.parse(await readFile('.local/combined/demo.json','utf8'));
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}),context=await browser.newContext(),p=await context.newPage(),errors=[];
p.on('pageerror',e=>errors.push(e.message));await mkdir(out,{recursive:true});
try{
 await p.goto('http://127.0.0.1:3003/login',{waitUntil:'domcontentloaded'});
 await p.getByPlaceholder('请输入用户名').fill(f.username);await p.getByPlaceholder('请输入密码').fill(f.password);await Promise.all([p.waitForResponse(r=>r.url().endsWith('/api/auth/login')&&r.status()===200),p.getByRole('button',{name:'进入我的学习空间'}).click()]);await p.waitForURL(url=>url.pathname!=='/login');
 const prior=await (await p.request.get('http://127.0.0.1:3003/api/integrations/studio/results?course_id='+f.course)).json();const planAlreadyComplete=prior.items.some(x=>x.processing_status==='task_completed');
 await p.goto(`http://127.0.0.1:3003/course/${f.course}?node=${f.chapter}${planAlreadyComplete?'':'&studio_task='+f.task}`,{waitUntil:'domcontentloaded'});
 await p.getByRole('button',{name:'开始互动学习'}).waitFor();await p.screenshot({path:out+'/lumate-course.png',fullPage:true});
 await p.getByRole('button',{name:'开始互动学习'}).click();await p.waitForURL(/127\.0\.0\.1:4320\/.*#session/);await p.locator('#stage').waitFor();const id=p.url().split('#session/')[1];
 const user=await (await p.request.get('http://127.0.0.1:4320/api/auth/me')).json();assert.equal(user.role,'student');
 await p.locator('[data-choice="右边更大"]').click();await p.locator('#submit').click();await p.locator('#status').getByText(/判断正确/).waitFor();
 await p.locator('[data-param=d]').fill('2');await p.locator('[data-param=d]').dispatchEvent('change');await p.locator('[data-choice="右边更大"]').click();await p.locator('#submit').click();await p.locator('#status').getByText(/判断正确/).waitFor();
 await p.locator('#finish').click();await p.locator('.report').waitFor();await p.screenshot({path:'test-artifacts/docker-combined/studio-report.png',fullPage:true});
 await p.getByRole('link',{name:/返回原学习空间/}).first().click();await p.waitForURL(/127\.0\.0\.1:3003/);
 let result;for(let i=0;i<20;i++){
  const r=await p.request.get('http://127.0.0.1:3003/api/integrations/studio/results?course_id='+f.course);assert.equal(r.status(),200);const list=(await r.json()).items.filter(x=>x.studio_session_id===id);if(list.length){assert.equal(list.length,1);result=list[0];break}await new Promise(r=>setTimeout(r,1000));
 }
 assert.ok(result,'Docker 内 HTTPS 签名结果应送达 Lumate');assert.equal(result.completion_status,'completed');assert.equal(result.processing_status,planAlreadyComplete?'recorded_only':'task_completed');assert.equal(result.evidence.integration_client_id,'lumate-combined-local');
 await p.waitForURL(u=>u.pathname==='/course/'+f.course&&u.searchParams.get('node')===f.chapter);await p.getByText('互动学习记录已更新。',{exact:true}).waitFor();await p.screenshot({path:'test-artifacts/docker-combined/lumate-return.png',fullPage:true});
 assert.deepEqual(errors,[]);await writeFile('test-artifacts/docker-combined/result.json',JSON.stringify({studio_session_id:id,completion_status:result.completion_status,processing_status:result.processing_status,event_id:result.evidence.event_id,errors},null,2));
 console.log('PASS: 全 Docker Lumate 登录→真实课件→Studio 独立会话→两项规则任务→TLS/HMAC 回传→结果持久化→回跳');
}catch(e){console.error('页面',p.url(),(await p.locator('body').innerText()).slice(0,1000));await p.screenshot({path:'.local/combined/browser-error.png',fullPage:true});throw e}finally{await browser.close()}
