import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';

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
const cwd='/Users/xian/Documents/Codex/2026-11-17/files-pasted-by-the-user-codex/lumate-studio';
const url=execFileSync('docker',['compose','--env-file','.local/combined/compose.env','-f','compose.yaml','-f','compose.integrated.yaml','exec','-T','lumate_api','python','-'],{cwd,input:py,encoding:'utf8'}).trim();
assert.ok(url.startsWith('http://127.0.0.1:4320/integrations/v1/enter?code='));
const browser=await chromium.launch({headless:true,executablePath:'/Users/xian/Library/Caches/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell'});
const page=await browser.newPage({viewport:{width:1100,height:850}}),errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto(url,{waitUntil:'domcontentloaded'});
 await page.getByRole('heading',{name:/学习反馈/}).waitFor({timeout:15000});
 await page.locator('.integration-return a').getByText(/返回原学习空间/).waitFor({timeout:10000});
 assert.match(await page.locator('.integration-return a').getAttribute('href'),/^http:\/\/127\.0\.0\.1:3003\/studio-return\?launch=/);
 assert.equal(await page.getByRole('button',{name:'返回学习记录'}).count(),0);
 const position=await page.locator('.report').evaluate(el=>{const title=el.querySelector('h1'),box=el.querySelector('.report-return');return {afterTitle:title.nextElementSibling===box,top:box.getBoundingClientRect().top,bottom:box.getBoundingClientRect().bottom}});assert.equal(position.afterTitle,true);assert.ok(position.top>=0&&position.bottom<850);
 await page.setViewportSize({width:390,height:844});await page.evaluate(()=>scrollTo(0,0));const mobile=await page.locator('.report-return').boundingBox();assert.ok(mobile&&mobile.y>=0&&mobile.y+mobile.height<844);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:cwd+'/test-artifacts/report-return-mobile.png'});await page.setViewportSize({width:1100,height:850});
 assert.match(await page.locator('.report').innerText(),/找到正数|找到负数|找到零/);
 assert.equal(new URL(page.url()).hash.startsWith('#report/'),true);
 assert.deepEqual(errors,[]);
 await page.screenshot({path:cwd+'/test-artifacts/report-reentry.png',fullPage:true});
 const guest=await browser.newPage();
 await guest.goto('http://127.0.0.1:4320/#report/00000000-0000-4000-8000-000000000000');
 await guest.getByRole('heading',{name:'请从学习记录重新打开报告'}).waitFor();
 await guest.getByRole('button',{name:'返回上一页'}).waitFor();
 await guest.close();
 console.log('PASS: 保存的报告通过新授权在真实浏览器显示，并提供返回原学习空间入口');
}finally{await browser.close()}
