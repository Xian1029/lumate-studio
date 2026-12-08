import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const f=JSON.parse(await readFile('.local/combined/demo.json','utf8'));
const b=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}),p=await b.newPage();
try{
 await p.goto('http://127.0.0.1:3003/login');await p.getByPlaceholder('请输入用户名').fill(f.username);await p.getByPlaceholder('请输入密码').fill(f.password);
 await Promise.all([p.waitForResponse(r=>r.url().endsWith('/api/auth/login')&&r.status()===200),p.getByRole('button',{name:'进入我的学习空间'}).click()]);await p.waitForURL(u=>u.pathname!=='/login');
 await p.goto(`http://127.0.0.1:3003/course/${f.course}?node=${f.chapter}`);await p.getByRole('button',{name:'开始互动学习'}).click();await p.waitForURL(/4320\/.*#session/);await p.locator('#stage').waitFor();
 await p.locator('[data-param=b]').fill('4');await p.locator('[data-param=b]').dispatchEvent('change');
 const response=p.waitForResponse(r=>r.url().includes('/tutor/hints'),{timeout:30000});await p.locator('#hint').click();const r=await response,data=await r.json();assert.equal(r.status(),200);assert.equal(data.source,'model',data.model_error||'未得到真实模型回答');
 await p.locator('#aiMode').getByText('AI 学习引导师 · 实时回答').waitFor();await p.locator('#tutorCurrent .bubble').last().waitFor();
 await mkdir('test-artifacts/live-tutor',{recursive:true});await p.screenshot({path:'test-artifacts/live-tutor/live-model.png',fullPage:true});await writeFile('test-artifacts/live-tutor/result.json',JSON.stringify({source:data.source,ai_available:data.ai_available,hint_level:data.hint_level,content:data.content},null,2));
 console.log('PASS: 真实 DeepSeek 调用，source=model，实时提示已显示，导师记录来自实际后端');
}finally{await b.close()}
