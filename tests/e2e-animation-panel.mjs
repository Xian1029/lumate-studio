import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {browserPath,localAdminSession,localOrigin} from './helpers/local-docker.mjs';

const session=localAdminSession();
const browser=await chromium.launch({headless:true,...(browserPath?{executablePath:browserPath}:{})});
try{
 const context=await browser.newContext();
 await context.addCookies([{name:'studio_session',value:session.token,url:localOrigin,httpOnly:true}]);
 const page=await context.newPage();
 await page.goto(localOrigin,{waitUntil:'domcontentloaded'});
 await page.locator('nav [data-page="creator"]').click();
 await page.locator('#make').waitFor();
 await page.locator('#make [name="outputMode"][value="animation"]').check();
 const panel=page.locator('.animation-video-panel');
 await page.locator('.animation-video-create').waitFor();
 assert.equal(await panel.isVisible(),false,'新创意页面不应自动展示上一次制作的视频');
 assert.equal(await page.locator('.animation-video-create').isVisible(),true);
 const history=page.locator('.animation-video-history');
 if(await history.count()){
  await history.click();
  assert.equal(await panel.isVisible(),true);
  assert.equal(await panel.locator('h3').innerText(),'上次制作的教学动画');
 }
 console.log(JSON.stringify({newJobHiddenByDefault:true,historyAvailable:!!await history.count()}));
}finally{await browser.close();session.cleanup()}
