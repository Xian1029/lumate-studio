import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {draftPlan,assetFromPlan} from '../build/creation-engine.js';
const prompt='页面中央展示数轴，学生拖动两个不同颜色的数字小球，比较两个有理数大小，包含正数负数零分数小数，教学动画约12秒';
const asset=assetFromPlan(draftPlan(prompt,{type:'interactive',title:'双球数轴'})),out='test-artifacts/number-line-pair';await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}),page=await browser.newPage({viewport:{width:1280,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto('http://127.0.0.1:4320/');
 await page.evaluate(async asset=>{const host=document.querySelector('#view');host.innerHTML='<div id="graphicTest"></div><div id="status"></div>';const params=Object.fromEntries(Object.entries(asset.definition.parameters).map(([key,r])=>[key,r.default]));window.pairTest={params,events:[]};const {renderGraphicScene}=await import('/graphic-scenes.js');renderGraphicScene({root:document.querySelector('#graphicTest'),asset,params,event:async(type,payload)=>window.pairTest.events.push({type,payload}),submit:async payload=>{window.pairTest.submitted=payload;return {result:window.pairTest.verdict||'incorrect'}},message:text=>window.pairTest.message=text})},asset);
 await page.locator('[data-kind=number_line_pair]').waitFor();assert.equal(await page.locator('[data-pair-marker]').count(),2);
 await page.locator('[data-pair-compare]').click();assert.match(await page.locator('[data-pair-relation]').innerText(),/-3 ＜ 2/);
 await page.locator('[data-pair-range=left]').fill('40');await page.locator('[data-pair-compare]').click();assert.match(await page.locator('[data-pair-relation]').innerText(),/4 ＞ 2/);
 await page.locator('[data-pair-random]').click();assert.match(await page.locator('#graphicPrompt').innerText(),/数轴/);assert.equal(await page.locator('#graphicChoice option').count(),4);await page.locator('#graphicChoice').selectOption({index:1});await page.locator('#submit').click();assert.match(await page.locator('[data-pair-relation]').innerText(),/哪个更靠右|观察连线两端/);await page.waitForFunction(()=>getComputedStyle(document.querySelector('[data-pair-line]')).opacity==='1');await page.evaluate(()=>window.pairTest.verdict='correct');await page.locator('#submit').click();assert.equal(await page.locator('[data-kind=number_line_pair]').evaluate(el=>el.classList.contains('is-correct')),true);assert.match(await page.locator('[data-pair-relation]').innerText(),/数轴上越靠右/);
 await page.screenshot({path:out+'/desktop.png',fullPage:true});await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:out+'/mobile.png',fullPage:true});assert.deepEqual(errors,[]);console.log('PASS: 双球拖动、比一比、随机题库、手机布局、无运行时异常');
}finally{await browser.close()}
