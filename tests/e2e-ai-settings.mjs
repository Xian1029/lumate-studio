import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {chromium,request} from 'playwright';
if(!process.env.LOGIN_EMAIL||!process.env.LOGIN_PASSWORD)throw new Error('需要本地测试管理员登录信息');
const base='http://127.0.0.1:4320',b=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}),p=await b.newPage(),errors=[];
p.on('pageerror',e=>errors.push(e.message));
try{
 await p.goto(base+'/#ai-settings');await p.locator('#login-email').waitFor();await p.locator('#login-email').fill(process.env.LOGIN_EMAIL);await p.locator('#login-password').fill(process.env.LOGIN_PASSWORD);await p.locator('.login-submit').click();await p.locator('#aiSettingsForm').waitFor();
 const initial=await (await p.request.get(base+'/api/admin/ai-settings')).json();assert.equal(initial.storageReady,true);assert.equal(initial.keyConfigured,true);assert.ok(initial.keyMasked.startsWith('••••'));assert.equal('apiKey' in initial,false);
 assert.equal(await p.locator('[name=apiKey]').inputValue(),'');
 await p.locator('[name=model]').fill(initial.model);await p.locator('#testAiConnection').click();await p.locator('#aiSettingsStatus').getByText(/连接成功/).waitFor({timeout:20000});
 await p.locator('#saveAiSettings').click();await p.locator('#aiSettingsStatus').getByText(/已保存/).waitFor({timeout:20000});
 const saved=await (await p.request.get(base+'/api/admin/ai-settings')).json();assert.equal(saved.revision,initial.revision+1);assert.equal(saved.keyMasked,initial.keyMasked);assert.equal(await p.locator('[name=apiKey]').inputValue(),'');
 await p.locator('[name=enabled]').uncheck();await p.locator('#saveAiSettings').click();await p.locator('#aiSettingsStatus').getByText(/已保存/).waitFor();assert.equal((await (await p.request.get(base+'/api/ai/status')).json()).tutor_configured,false);
 await p.locator('[name=enabled]').check();await p.locator('#saveAiSettings').click();await p.locator('#aiSettingsStatus').getByText(/已保存/).waitFor({timeout:20000});assert.equal((await (await p.request.get(base+'/api/ai/status')).json()).tutor_configured,true);
 const finalSaved=await (await p.request.get(base+'/api/admin/ai-settings')).json();
 const forbidden=await p.request.put(base+'/api/admin/ai-settings',{data:{}});assert.equal(forbidden.status(),403,'缺少 CSRF 应拒绝');
 const old=await p.evaluate(async revision=>{const me=await (await fetch('/api/auth/me')).json();const r=await fetch('/api/admin/ai-settings',{method:'PUT',headers:{'content-type':'application/json','x-csrf-token':me.csrfToken},body:JSON.stringify({expectedRevision:revision})});return r.status},initial.revision);assert.equal(old,409);
 await mkdir('test-artifacts/ai-settings',{recursive:true});await p.screenshot({path:'test-artifacts/ai-settings/desktop.png',fullPage:true});await p.setViewportSize({width:390,height:844});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);await p.screenshot({path:'test-artifacts/ai-settings/mobile.png',fullPage:true});
 await p.reload();await p.locator('#aiSettingsForm').waitFor();assert.equal(await p.locator('[name=apiKey]').inputValue(),'');
 const anonymous=await request.newContext();assert.equal((await anonymous.get(base+'/api/admin/ai-settings')).status(),401);await anonymous.dispose();
 const fixture=JSON.parse(await readFile('.local/combined/demo.json','utf8')),student=await b.newPage();await student.goto('http://127.0.0.1:3003/login');await student.getByPlaceholder('请输入用户名').fill(fixture.username);await student.getByPlaceholder('请输入密码').fill(fixture.password);await Promise.all([student.waitForResponse(r=>r.url().endsWith('/api/auth/login')&&r.status()===200),student.getByRole('button',{name:'进入我的学习空间'}).click()]);await student.waitForURL(u=>u.pathname!=='/login');await student.goto(`http://127.0.0.1:3003/course/${fixture.course}?node=${fixture.chapter}`);await student.getByRole('button',{name:'开始互动学习'}).click();await student.waitForURL(/4320\/.*#session/);await student.locator('#stage').waitFor();assert.equal(await student.locator('nav [data-page=ai-settings]').isVisible(),false);assert.equal((await student.request.get(base+'/api/admin/ai-settings')).status(),403);
 const env=Object.fromEntries((await readFile('.local/combined/ai.env','utf8')).split('\n').filter(x=>x.includes('=')).map(x=>x.split(/=(.*)/s).slice(0,2)));const encrypted=await readFile('.local/combined/ai-config/settings.enc','utf8');assert.equal(encrypted.includes(env.AI_API_KEY),false);assert.deepEqual(errors,[]);
 await writeFile('test-artifacts/ai-settings/result.json',JSON.stringify({admin_visible:true,masked_only:true,csrf_enforced:true,revision_enforced:true,student_forbidden:true,anonymous_forbidden:true,encrypted:true,toggle_live:true,revision:finalSaved.revision},null,2));
 console.log('PASS: 管理员设置页、连接测试、留空保留 Key、保存、刷新、手机布局、匿名/学生拒绝、CSRF和版本冲突、加密文件');
}finally{await b.close()}
