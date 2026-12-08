import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import pg from 'pg';
import {mkdir} from 'node:fs/promises';
const db=new pg.Client({connectionString:process.env.DATABASE_URL});await db.connect();
const users=(await db.query("SELECT email,role FROM users WHERE role IN ('admin','student') ORDER BY created_at")).rows;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
await mkdir('test-artifacts',{recursive:true});
async function login(page,role){await page.locator('nav [data-page=login]').click();await page.locator('input[name=email]').fill(users.find(x=>x.role===role).email);await page.locator('input[name=password]').fill('test-only-password-0f2b8a41');await page.locator('#login .login-submit').click();await page.locator('#account').getByText('已登录').waitFor()}
async function visible(page,label,file){const root=page.locator('#view');await root.locator('h1,h2,.card').first().waitFor();const box=await root.boundingBox();assert.ok(box?.height>100,`${label} main height`);assert.ok((await root.innerText()).trim().length>30,`${label} main content`);await page.screenshot({path:`test-artifacts/${file}.png`,fullPage:true})}
try{
 for(const role of ['student','admin']){
  const page=await browser.newPage({viewport:{width:1280,height:800}}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await page.goto('http://127.0.0.1:4317/',{waitUntil:'networkidle'});await visible(page,'访客首页','guest-home');assert.ok(await page.locator('#cards .card').count()>=1);
  await login(page,role);await visible(page,`${role}首页`,`${role}-home`);
  await page.locator('nav [data-page=assets]').click();await page.locator('#cards .card').first().waitFor();await visible(page,'资源中心',`${role}-assets`);
  await page.locator('nav [data-page=history]').click();await page.locator('.learning-summary .metric').first().waitFor();await visible(page,'我的学习',`${role}-history`);
  await page.locator('[data-page=profile]').click();await visible(page,'个人中心',`${role}-profile`);
  await page.locator('nav [data-page=creator]').click();await page.locator('#make').waitFor();await visible(page,'创作工作室',`${role}-creator`);
  if(role==='admin'){await page.locator('[data-page=admin]').click();await visible(page,'审核队列','admin-reviews')}
  await page.reload({waitUntil:'networkidle'});await visible(page,'刷新首页',`${role}-reload`);
  if(role==='student'){
   await page.route('**/api/community/assets*',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'测试服务异常'})}));
   await page.locator('nav [data-page=home]').click();await page.getByText('资源加载失败').waitFor();await page.screenshot({path:'test-artifacts/api-error-state.png',fullPage:true});await page.unroute('**/api/assets*');
   await page.context().clearCookies();await page.locator('nav [data-page=history]').click();await page.locator('#login').waitFor();await page.screenshot({path:'test-artifacts/session-expired.png',fullPage:true});
  }
  assert.deepEqual(errors.filter(x=>!/(status of 503|status of 401)/.test(x)),[],`${role} unexpected console errors`);await page.close();
 }
 console.log('PASS: 访客、学生、管理员页面非空白，资源来自数据库，导航与刷新正常');
}finally{await browser.close();await db.end()}
