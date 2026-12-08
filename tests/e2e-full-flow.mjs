import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {chromium} from 'playwright';
import pg from 'pg';
import {mkdir} from 'node:fs/promises';
const db=new pg.Client({connectionString:process.env.DATABASE_URL});await db.connect();
const sample=(await db.query("SELECT email,password_hash FROM users WHERE role='student' ORDER BY created_at LIMIT 1")).rows[0];
const admin=(await db.query("SELECT email FROM users WHERE role='admin' ORDER BY created_at LIMIT 1")).rows[0];
const teacherEmail='v041-teacher@example.test';
await db.query("INSERT INTO users(id,email,display_name,password_hash,role) VALUES($1,$2,'测试教师',$3,'teacher') ON CONFLICT(email) DO NOTHING",[randomUUID(),teacherEmail,sample.password_hash]);
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
await mkdir('test-artifacts',{recursive:true});
async function login(email){const page=await browser.newPage({viewport:{width:1280,height:800}});await page.goto('http://127.0.0.1:4317/');await page.locator('nav [data-page=login]').click();await page.locator('input[name=email]').fill(email);await page.locator('input[name=password]').fill('test-only-password-0f2b8a41');await page.locator('#login .login-submit').click();await page.locator('#account').getByText('已登录').waitFor();return page}
try{
 const teacher=await login(teacherEmail),errors=[];teacher.on('pageerror',e=>errors.push(e.message));
 await teacher.locator('nav [data-page=creator]').click();await teacher.locator('#make').waitFor();
 await teacher.locator('#make textarea').fill('制作一个四关的分数大小比较游戏，学生调整两个分数并预测结果。');
 await teacher.locator('#make .studio-submit').click();await teacher.getByText('创作方案 · 第 1 版').waitFor();
 const teacherId=(await db.query('SELECT id FROM users WHERE email=$1',[teacherEmail])).rows[0].id;
 const project=(await db.query('SELECT id FROM creation_projects WHERE owner_id=$1 ORDER BY created_at DESC LIMIT 1',[teacherId])).rows[0].id;
 await teacher.locator('#generate').click();await teacher.locator('#playCreation').waitFor({timeout:15000});
 await teacher.screenshot({path:'test-artifacts/teacher-preview.png',fullPage:true});
 await teacher.locator('#playCreation').click();await teacher.locator('[data-choice="左边更大"]').click();await teacher.locator('#submit').click();await teacher.locator('#status').getByText(/正确|错误|比较/).waitFor();await teacher.locator('#finish').click();
 await teacher.locator('#modify input').fill('改成六关');await teacher.locator('#modify button').click();await teacher.getByText('创作工作台 · 版本 2').waitFor();
 await teacher.locator('#submitReview').click();await teacher.getByText('等待审核').waitFor();
 const review=(await db.query("SELECT id FROM content_reviews WHERE project_id=$1 AND decision='pending' ORDER BY created_at DESC LIMIT 1",[project])).rows[0].id;
 await teacher.close();
 const adminPage=await login(admin.email);adminPage.on('pageerror',e=>errors.push(e.message));await adminPage.locator('nav [data-page=admin]').click();await adminPage.locator(`[data-approve="${review}"]`).waitFor();await adminPage.screenshot({path:'test-artifacts/admin-review-flow.png',fullPage:true});await Promise.all([adminPage.waitForResponse(r=>r.url().includes(`/creation/reviews/${review}/decision`)&&r.status()===200),adminPage.locator(`[data-approve="${review}"]`).click()]);
 const published=(await db.query('SELECT published_asset_id,published_version FROM creation_projects WHERE id=$1',[project])).rows[0];assert.ok(published.published_asset_id);await adminPage.close();
 const student=await login(sample.email);student.on('pageerror',e=>errors.push(e.message));await student.locator('nav [data-page=assets]').click();await student.locator(`[data-open="${published.published_asset_id}"]`).waitFor();await student.locator(`[data-open="${published.published_asset_id}"]`).click();await student.locator('#start').click();await student.locator('[data-choice="左边更大"]').click();await student.locator('#submit').click();await student.locator('#status').getByText(/正确|错误|比较/).waitFor();await student.locator('#finish').click();await student.getByRole('heading',{name:/学习反馈/}).waitFor();await student.screenshot({path:'test-artifacts/published-learning-report.png',fullPage:true});
 const rows=(await db.query('SELECT count(*)::int AS n FROM learning_sessions WHERE asset_id=$1',[published.published_asset_id])).rows[0].n;assert.ok(rows>=1);
 const studentId=(await db.query('SELECT id FROM users WHERE email=$1',[sample.email])).rows[0].id;
 const beforePreview=(await db.query('SELECT count(*)::int AS n FROM learning_sessions WHERE user_id=$1',[studentId])).rows[0].n;
 await student.locator('nav [data-page=creator]').click();await student.locator('#make').waitFor();await student.locator('#make textarea').fill('制作太阳系互动探索作品，选择行星并回答知识问题。');await student.locator('#make select[name=type]').selectOption('solar');await student.locator('#make .studio-submit').click();await student.getByText('创作方案 · 第 1 版').waitFor();await student.locator('#generate').click();await student.locator('#playCreation').waitFor({timeout:15000});await student.locator('#playCreation').click();await student.locator('#solar canvas').waitFor();await student.locator('#pause').click();await student.locator('#speed').fill('2');await student.locator('#planetSelect').selectOption('火星');await student.locator('[data-answer="表面呈红色"]').click();await student.locator('#submit').click();await student.locator('#status').getByText(/正确|探索/).waitFor();await student.screenshot({path:'test-artifacts/solar-creation-preview.png',fullPage:true});
 const afterPreview=(await db.query('SELECT count(*)::int AS n FROM learning_sessions WHERE user_id=$1',[studentId])).rows[0].n;assert.equal(afterPreview,beforePreview);assert.deepEqual(errors,[]);
 console.log('PASS: 教师创作、试玩、六关修改、审核发布、学生学习报告、太阳系 Three.js 预览且不污染学习记录');
}finally{await browser.close();await db.end()}
