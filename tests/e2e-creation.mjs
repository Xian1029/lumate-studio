import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import pg from 'pg';

const db=new pg.Client({connectionString:process.env.DATABASE_URL});await db.connect();
const user=(await db.query("SELECT email FROM users WHERE role='student' ORDER BY created_at LIMIT 1")).rows[0];
const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try{
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:4317/');
  await page.locator('nav [data-page="login"]').click();
  await page.locator('input[name=email]').fill(user.email);
  await page.locator('input[name=password]').fill('test-only-password-0f2b8a41');
  await page.locator('#login .login-submit').click();
  await page.locator('#account').getByText('已登录').waitFor();
  await page.locator('#cards .card').first().waitFor();
  await page.waitForFunction(()=>window.creationReady===true);
  await page.locator('nav [data-page=creator]').click();
  await page.locator('#make textarea').fill('制作一个四道题的分数比较闯关小游戏，能调节分数并提交预测。');
  await page.locator('#make .studio-submit').click();
  await page.getByText('创作方案 · 第 1 版').waitFor();
  await page.locator('#generate').click();
  await page.locator('#creationPreview').waitFor({state:'visible',timeout:15000});
  await page.locator('#playCreation').click();
  await page.locator('[data-choice="左边更大"]').click();
  await page.locator('#submit').click();
  await page.locator('#status').getByText(/正确|错误|比较/).waitFor();
  await page.locator('#finish').click();
  await page.locator('#modify input').fill('改为六道题');
  await page.locator('#modify button').click();
  await page.getByText('创作工作台 · 版本 2').waitFor();
  assert.deepEqual(errors,[]);
  console.log('PASS: 浏览器登录、创作方案、生成、交互预览、规则评价、局部修改');
}finally{await browser.close();await db.end()}
