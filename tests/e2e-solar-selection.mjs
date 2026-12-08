import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';

const origin=process.env.TEST_ORIGIN||'http://127.0.0.1:4320';
assert.ok(process.env.LOGIN_EMAIL&&process.env.LOGIN_PASSWORD,'需要本地测试账号');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const page=await browser.newPage({viewport:{width:1280,height:900}});
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
page.on('console',message=>{if(message.type()==='error')errors.push(`${message.text()} ${message.location().url||''}`)});
await mkdir('test-artifacts/solar-selection',{recursive:true});

try{
  await page.goto(origin,{waitUntil:'networkidle'});
  await page.locator('nav [data-page=login]').click();
  await page.locator('#login-email').fill(process.env.LOGIN_EMAIL);
  await page.locator('#login-password').fill(process.env.LOGIN_PASSWORD);
  await page.locator('.login-submit').click();
  await page.locator('#account').getByText('已登录').waitFor();
  await page.locator('.explore-card[data-scene=solar] [data-open]').click();
  await page.locator('#start').click();
  await page.locator('#solar canvas').waitFor();
  await page.locator('#planetSelect').selectOption('木星');
  await page.locator('#planet').getByText('已选中：木星').waitFor();
  assert.equal(await page.locator('#planetMarker .solar-marker-label').innerText(),'木星');
  assert.ok(await page.locator('#planetMarker .solar-marker-ring').isVisible());

  await page.locator('#solar').scrollIntoViewIfNeeded();
  const marker=await page.locator('#planetMarker .solar-marker-ring').boundingBox();
  assert.ok(marker&&marker.width>=40);
  await page.locator('#planetSelect').evaluate(select=>{select.value='地球';select.dispatchEvent(new Event('change',{bubbles:true}))});
  assert.equal(await page.locator('#planetMarker .solar-marker-label').innerText(),'地球');
  await page.mouse.click(marker.x+marker.width/2,marker.y+marker.height/2);
  await page.locator('#planet').getByText('已选中：木星').waitFor();
  assert.equal(await page.locator('#planetSelect').inputValue(),'木星','画布点击应同步下拉框');
  assert.equal(await page.locator('#planetMarker .solar-marker-label').innerText(),'木星');
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.screenshot({path:'test-artifacts/solar-selection/desktop-jupiter.png',fullPage:true});

  await page.setViewportSize({width:390,height:844});
  await page.reload({waitUntil:'networkidle'});
  await page.locator('nav [data-page=home]').click();
  await page.locator('.explore-card[data-scene=solar] [data-open]').click();
  await page.locator('#start').click();
  await page.locator('#pause').click();
  const sceneBox=await page.locator('#solar').boundingBox();
  for(const name of ['水星','金星','地球','火星','木星','土星','天王星','海王星']){
    await page.locator('#planetSelect').selectOption(name);
    const ring=await page.locator('#planetMarker .solar-marker-ring').boundingBox();
    assert.ok(ring.x>=sceneBox.x-1&&ring.x+ring.width<=sceneBox.x+sceneBox.width+1,`${name} 的选中标记应留在手机场景内`);
  }
  await page.locator('#planetSelect').selectOption('土星');
  await page.locator('#planet').getByText('已选中：土星').waitFor();
  assert.equal(await page.locator('#planetMarker .solar-marker-label').innerText(),'土星');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);
  await page.locator('#solar').scrollIntoViewIfNeeded();
  await page.screenshot({path:'test-artifacts/solar-selection/mobile-scene.png'});
  await page.locator('#planetSelect').scrollIntoViewIfNeeded();
  await page.screenshot({path:'test-artifacts/solar-selection/mobile-controls.png'});
  assert.deepEqual(errors,[]);
  console.log('PASS: 行星画布点击与选择框同步、选中高亮、手机布局');
}finally{await browser.close()}
