import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';

const origin=process.env.TEST_ORIGIN||'http://127.0.0.1:4320';
assert.ok(process.env.LOGIN_EMAIL&&process.env.LOGIN_PASSWORD,'需要本地测试账号');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const page=await browser.newPage({viewport:{width:1280,height:900}});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
await mkdir('test-artifacts/lesson-controls',{recursive:true});

async function open(type){
  await page.locator('nav [data-page=home]').click();
  await page.locator(`.explore-card[data-scene=${type}] [data-open]`).click();
  await page.locator('#start').click();
  await page.locator('#stage .answer-group').waitFor();
  assert.ok(await page.locator('#stage .lesson-actions #submit.primary').isVisible());
  assert.ok((await page.locator('#stage .answer-option').count())>=3);
}

try{
  await page.goto(origin,{waitUntil:'networkidle'});
  await page.locator('nav [data-page=login]').click();
  await page.locator('#login-email').fill(process.env.LOGIN_EMAIL);
  await page.locator('#login-password').fill(process.env.LOGIN_PASSWORD);
  await page.locator('.login-submit').click();
  await page.locator('#account').getByText('已登录').waitFor();

  await open('fraction');
  await page.locator('[data-param=a]').fill('4');
  await page.locator('[data-param=a]').blur();
  assert.equal(await page.locator('#fa .fraction-unit').count(),2,'4/2 应显示两个完整整体');
  assert.equal(await page.locator('#fa .fraction-unit i.fill').count(),4);
  assert.match(await page.locator('#fl').innerText(),/200\.0% · 2个整体/);
  assert.equal(await page.locator('#fb .fraction-unit').count(),1);
  await page.locator('[data-choice="左边更大"]').click();
  assert.equal(await page.locator('[data-choice="左边更大"]').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('[data-choice="右边更大"]').getAttribute('aria-pressed'),'false');
  assert.ok(await page.locator('#stage .lesson-reset').isVisible());
  await page.locator('#stage').screenshot({path:'test-artifacts/lesson-controls/fraction-200.png'});
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true,'手机分数图不应横向溢出');
  await page.locator('#stage').screenshot({path:'test-artifacts/lesson-controls/fraction-200-mobile.png'});
  await page.locator('#submit').click();
  await page.locator('#status').getByText(/判断正确/).waitFor();
  await page.setViewportSize({width:1280,height:900});
  await page.locator('#reset').click();
  assert.equal(await page.locator('#fa .fraction-unit').count(),1);
  assert.equal(await page.locator('[data-choice="左边更大"]').getAttribute('aria-pressed'),'false');
  await page.locator('[data-param=a]').fill('20');
  await page.locator('[data-param=a]').blur();
  await page.locator('[data-param=b]').fill('1');
  await page.locator('[data-param=b]').blur();
  assert.equal(await page.locator('#fa .fraction-unit').count(),20,'允许范围内的 20/1 应完整显示');
  assert.equal(await page.locator('#fa .fraction-unit i.fill').count(),20);
  await page.locator('#reset').click();

  await open('lever');
  await page.locator('#reset').click();
  await page.getByText('左侧 6 N·格 · 右侧 6 N·格').waitFor();
  assert.equal(await page.locator('#beam').getAttribute('y1'),await page.locator('#beam').getAttribute('y2'));
  for(const [key,value] of [['leftForce',7],['leftArm',4],['rightForce',1],['rightArm',2]]){
    await page.locator(`[data-param=${key}]`).evaluate((input,next)=>{input.value=String(next);input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}))},value);
  }
  await page.getByText('左侧 28 N·格 · 右侧 2 N·格').waitFor();
  await page.waitForTimeout(320);
  const leverGeometry=await page.evaluate(()=>{
    const beam=document.querySelector('#beam'),left=document.querySelector('#leftForceArrow'),right=document.querySelector('#rightForceArrow');
    return {leftX:+beam.getAttribute('x1'),leftY:+beam.getAttribute('y1'),rightX:+beam.getAttribute('x2'),rightY:+beam.getAttribute('y2'),leftArrowX:+left.getAttribute('x2'),leftArrowY:+left.getAttribute('y2'),rightArrowX:+right.getAttribute('x2'),rightArrowY:+right.getAttribute('y2')};
  });
  assert.ok(leverGeometry.leftY>leverGeometry.rightY,'较大左力矩应让左端下降');
  assert.ok(Math.abs(leverGeometry.leftX-leverGeometry.leftArrowX)<1&&Math.abs(leverGeometry.rightX-leverGeometry.rightArrowX)<1,'力箭头应跟随作用点');
  assert.ok(Math.abs(leverGeometry.leftY-leverGeometry.leftArrowY-8)<1&&Math.abs(leverGeometry.rightY-leverGeometry.rightArrowY-8)<1);
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.screenshot({path:'test-artifacts/lesson-controls/lever-28-vs-2.png',fullPage:true});
  for(const [key,value] of [['leftForce',10],['leftArm',10],['rightForce',1],['rightArm',1]]){
    await page.locator(`[data-param=${key}]`).evaluate((input,next)=>{input.value=String(next);input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}))},value);
  }
  await page.getByText('左侧 100 N·格 · 右侧 1 N·格').waitFor();
  await page.waitForTimeout(320);
  assert.equal(await page.locator('[data-param=leftForce]').getAttribute('max'),'10');
  assert.ok(await page.evaluate(()=>[...document.querySelectorAll('#leverDiagram [x1],#leverDiagram [y1],#leverDiagram [x2],#leverDiagram [y2]')].every(el=>['x1','y1','x2','y2'].filter(k=>el.hasAttribute(k)).every(k=>Number.isFinite(Number(el.getAttribute(k)))))));
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.screenshot({path:'test-artifacts/lesson-controls/lever-100-vs-1.png',fullPage:true});
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true,'手机杠杆图不应横向溢出');
  await page.setViewportSize({width:1280,height:900});
  await page.locator('#reset').click();
  await page.locator('[data-choice="平衡"]').click();
  assert.equal(await page.locator('[data-choice="平衡"]').getAttribute('aria-pressed'),'true');
  await page.locator('#submit').click();
  await page.locator('#status').getByText(/预测正确/).waitFor();
  await page.locator('#reset').click();
  assert.equal(await page.locator('[data-choice="平衡"]').getAttribute('aria-pressed'),'false');

  await open('solar');
  await page.locator('#planetSelect').waitFor();
  assert.ok((await page.locator('#stage .answer-option').count())>=8,'动态行星答案应加入答案组');
  await page.locator('#planetSelect').selectOption('地球');
  await page.locator('[data-answer="目前已知存在生命"]').click();
  assert.equal(await page.locator('[data-answer="目前已知存在生命"]').getAttribute('aria-pressed'),'true');
  await page.locator('#submit').click();
  await page.locator('#status').getByText(/探索正确/).waitFor();

  assert.deepEqual(errors,[]);
  console.log('PASS: 分数完整图示、杠杆箭头随动与力矩边界、三课件答案提交和重置');
}finally{await browser.close()}
