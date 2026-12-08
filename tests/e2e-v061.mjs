import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium,request} from 'playwright';
import {setup,db,base,json,launchBody} from './support-v061.mjs';
const c=await setup(),service=await request.newContext(),browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}),errors=[];
await mkdir('test-artifacts/v061',{recursive:true});
async function code(extra={}){const r=await json(service,'/integrations/v1/launches','POST',launchBody('browser-user',extra),c.headers);assert.equal(r.status,201,JSON.stringify(r.data));return r.data.entry_path}
async function enter(path){const ctx=await browser.newContext(),page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(base+path);return {ctx,page}}
try{
 let current=await enter(await code()),p=current.page;await p.locator('#stage').waitFor();const id=p.url().split('#session/')[1];
 await p.locator('[data-param=a]').fill('1');await p.locator('[data-param=a]').dispatchEvent('change');
 await p.locator('[data-param=d]').fill('2');await p.locator('[data-param=d]').dispatchEvent('change');
 await p.locator('[data-choice="右边更大"]').click();await p.locator('#submit').click();await p.locator('#status').getByText(/判断正确/).waitFor();
 await p.screenshot({path:'test-artifacts/v061/partial.png',fullPage:true});await current.ctx.close();await new Promise(r=>setTimeout(r,3200));
 current=await enter(await code({purpose:'resume',sessionId:id,assetVersion:1}));p=current.page;await p.locator('#stage').waitFor();assert.equal(p.url().split('#session/')[1],id);assert.equal(await p.locator('[data-param=d]').inputValue(),'2');await p.getByText(/已恢复 1 项已验证任务/).waitFor();
 await p.screenshot({path:'test-artifacts/v061/resumed.png',fullPage:true});
 const competitor=await browser.newPage();await competitor.context().addCookies(await current.ctx.cookies());await competitor.goto(base+'/#session/'+id);await competitor.locator('#stage').waitFor();await competitor.locator('#status').getByText(/另一个页面正在学习/).waitFor();await competitor.close();
 await p.locator('[data-param=d]').fill('3');await p.locator('[data-param=d]').dispatchEvent('change');await p.locator('[data-choice="右边更大"]').click();await p.locator('#submit').click();await p.locator('#status').getByText(/判断正确/).waitFor();await p.locator('#finish').click();await p.locator('.report').waitFor();
 const before=(await db.query('SELECT active_seconds,(SELECT count(*) FROM interaction_events WHERE session_id=l.id) n FROM learning_sessions l WHERE id=$1',[id])).rows[0];await current.ctx.close();
 current=await enter(await code({purpose:'report',sessionId:id,assetVersion:1}));p=current.page;await p.locator('.report').waitFor();await p.getByText(/有效学习时长估计/).waitFor();await p.reload();await p.locator('.report').waitFor();await p.screenshot({path:'test-artifacts/v061/reauthorized-report.png',fullPage:true});
 assert.deepEqual((await db.query('SELECT active_seconds,(SELECT count(*) FROM interaction_events WHERE session_id=l.id) n FROM learning_sessions l WHERE id=$1',[id])).rows[0],before);
 assert.deepEqual(errors,[]);console.log('PASS V061 浏览器: 部分学习→关闭→新浏览器恢复→多标签竞争→完成→全新浏览器报告授权→刷新只读且不计时');
}finally{await browser.close();await service.dispose();await db.end()}
