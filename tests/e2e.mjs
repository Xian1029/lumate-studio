import {openSeed} from './open-seed.mjs';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import pg from 'pg';

const db=new pg.Client({connectionString:process.env.DATABASE_URL});
await db.connect();
const user=(await db.query("SELECT email FROM users WHERE role='student' AND active=true AND email NOT LIKE '%@integration.local' ORDER BY created_at DESC LIMIT 1")).rows[0];
await db.end();
assert.ok(user);
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
  const page=await browser.newPage({viewport:{width:1280,height:800}});page.on('response',async r=>{if(r.status()>=400&&r.url().includes('/api/learning/'))console.error('Learning request:',r.status(),await r.text())});
  await page.goto('http://127.0.0.1:4317/');await page.locator('nav [data-page=login]').click();
  async function login(){
    await page.getByPlaceholder('邮箱').fill(user.email);
    await page.getByPlaceholder('密码').fill('test-only-password-0f2b8a41');
    await page.locator('#login .login-submit').click();
    await page.locator('#account').getByText('已登录').waitFor();

  }
  await login();
  await openSeed(page,'fraction','11111111-1111-4111-8111-111111111111');
  await page.getByRole('button',{name:'开始学习'}).waitFor();
  const lessonTitle=await page.locator('#view h1').innerText();
  await page.getByRole('button',{name:'开始学习'}).click();
  await page.getByRole('spinbutton',{name:'左分子'}).fill('1');
  await page.getByRole('spinbutton',{name:'左分母'}).fill('2');
  await page.getByRole('spinbutton',{name:'右分子'}).fill('2');
  await page.getByRole('spinbutton',{name:'右分母'}).fill('3');
  await page.getByRole('spinbutton',{name:'右分母'}).blur();
  await page.getByRole('button',{name:'右边更大'}).click();
  await page.getByRole('button',{name:'提交预测'}).click();
  await page.getByText('判断正确。比较不同分母时可用交叉相乘。').waitFor();
  await page.getByRole('button',{name:'完成并查看学习反馈'}).click();
  await page.getByRole('heading',{name:lessonTitle+' · 学习反馈'}).waitFor();
  await page.reload();
  await page.getByRole('heading',{name:lessonTitle+' · 学习反馈'}).waitFor();
  await page.getByRole('button',{name:'个人中心'}).click();
  await page.getByRole('button',{name:'退出登录'}).click();
  await login();
  await page.getByRole('button',{name:'我的学习'}).click();
  await page.getByRole('article').filter({hasText:lessonTitle}).first().waitFor();
  console.log('PASS: 浏览器登录、资源、操作、评价、报告刷新、退出重登、历史记录');
} finally {await browser.close()}
