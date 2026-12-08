import assert from 'node:assert/strict';import{chromium}from'playwright';import{execFileSync}from'node:child_process';import{mkdir}from'node:fs/promises';
const browser=await chromium.launch({headless:true,executablePath:'/Users/xian/Library/Caches/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell'});await mkdir('test-artifacts/login-notice',{recursive:true});
try{const page=await browser.newPage();await page.goto('http://127.0.0.1:4320/');await page.getByRole('region',{name:'登录提醒'}).waitFor();await page.locator('nav [data-page="assets"]').click();await page.getByRole('region',{name:'登录提醒'}).waitFor();await page.screenshot({path:'test-artifacts/login-notice/guest-assets.png'});await page.getByRole('region',{name:'登录提醒'}).getByRole('button',{name:'登录 Studio'}).click();await page.locator('#login').waitFor();await page.locator('nav [data-page="creator"]').click();await page.locator('#login').waitFor();assert.equal(await page.locator('#retryCreation').count(),0);await page.close();
const py=`import asyncio
from types import SimpleNamespace
from sqlalchemy import select
from database import async_session
from models.studio_integration import StudioLaunch,StudioLearningResult
from routers.studio_integration import launch_report
async def main():
 async with async_session() as db:
  row=(await db.execute(select(StudioLearningResult,StudioLaunch).join(StudioLaunch,StudioLearningResult.launch_id==StudioLaunch.id).order_by(StudioLearningResult.received_at.desc()).limit(1))).first()
  if not row: raise RuntimeError('No saved Studio result')
  result,launch=row
  opened=await launch_report(launch.id,SimpleNamespace(id=launch.user_id),db)
  print(opened['url'])
asyncio.run(main())`;
const url=execFileSync('docker',['exec','-i','lumate-studio-lumate_api-1','python','-'],{input:py,encoding:'utf8'}).trim();const report=await browser.newPage(),errors=[];report.on('pageerror',e=>errors.push(e.message));await report.goto(url);await report.locator('.report-return').waitFor();await report.locator('nav [data-page="home"]').click();await report.locator('#cards [data-open]').first().waitFor();assert.doesNotMatch(await report.locator('#view').innerText(),/资源加载失败|学习记录加载失败|当前授权仅允许/);await report.locator('nav [data-page="assets"]').click();await report.locator('#communityCards [data-open],#cards [data-open]').first().waitFor();await report.locator('nav [data-page="creator"]').click();await report.locator('#login').waitFor();assert.equal(await report.locator('#account').innerText(),'未登录');await report.locator('#login-email').fill('invalid-report-login@local.test');await report.locator('#login-password').fill('invalid-password-test');const response=report.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/login');await report.getByRole('button',{name:'登录并继续'}).click();assert.equal((await response).status(),401);await report.getByText('账号或密码错误',{exact:true}).waitFor();const identity=await(await report.request.get('http://127.0.0.1:4320/api/auth/me')).json();assert.equal(identity.reportOnly,true);assert.equal((await report.request.get('http://127.0.0.1:4320/api/creation/projects')).status(),403);await report.screenshot({path:'test-artifacts/login-notice/report-login.png'});assert.deepEqual(errors,[]);await report.close();console.log('PASS: 游客提醒、创作引导登录、报告授权不能冒充登录、无效密码不提升权限');
}finally{await browser.close()}
