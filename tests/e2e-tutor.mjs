import {openSeed} from './open-seed.mjs';
import {chromium} from 'playwright';
import pg from 'pg';
import assert from 'node:assert/strict';
const db=new pg.Client({connectionString:process.env.DATABASE_URL});await db.connect();
const email=(await db.query("SELECT email FROM users WHERE role='student' AND active=true AND email NOT LIKE '%@integration.local' ORDER BY created_at DESC LIMIT 1")).rows[0].email;
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
  const page=await browser.newPage();await page.goto('http://127.0.0.1:4317/');await page.locator('nav [data-page=login]').click();
  await page.getByPlaceholder('邮箱').fill(email);await page.getByPlaceholder('密码').fill('test-only-password-0f2b8a41');await page.locator('#login .login-submit').click();
  await openSeed(page,'fraction','11111111-1111-4111-8111-111111111111');await page.getByRole('button',{name:'开始学习'}).click();
  for(const [label,value] of [['左分子','1'],['左分母','4'],['右分子','2'],['右分母','3']]){const input=page.getByRole('spinbutton',{name:label});await input.fill(value);await input.blur()}
  await page.getByRole('button',{name:'左边更大'}).click();await page.getByRole('button',{name:'提交预测'}).click();await page.getByText(/正确关系是右边更大/).waitFor();
  await Promise.all([page.waitForResponse(r=>r.url().endsWith('/tutor/hints')&&r.status()===200),page.getByRole('button',{name:'给我一点提示'}).click()]);await page.waitForFunction(()=>document.querySelector('#tutorHistory')?.textContent.includes('分母'));await page.getByText(/预设教学提示 · 尚未启用 AI 引导/).waitFor();assert.ok((await page.locator('#tutorHistory').innerText()).includes('分母'));
  await page.getByRole('button',{name:'右边更大'}).click();await page.getByRole('button',{name:'提交预测'}).click();await page.getByText(/判断正确/).waitFor();
  await page.getByRole('button',{name:'完成并查看学习反馈'}).click();await page.getByRole('heading',{name:/学习反馈/}).waitFor();assert.ok((await page.locator('main').innerText()).includes('预设教学提示'));
  console.log('PASS: 错误预测、当前状态引导、重新尝试、包含引导记录的报告');
}finally{await browser.close();await db.end()}
