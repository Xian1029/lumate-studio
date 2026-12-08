// Local browser acceptance; disposable TEMPLATE plans only, no AI calls or publications.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {autoCover,coverDesign} from '../build/cover-art.js';
import {localAdminSession,browserPath,localOrigin as origin} from './helpers/local-docker.mjs';

const out='output/playwright/cover-standard-20261130';await mkdir(out,{recursive:true});
const auth=localAdminSession(),browser=await chromium.launch({headless:true,executablePath:browserPath});
const context=await browser.newContext({viewport:{width:1280,height:1000}});await context.addCookies([{name:'studio_session',value:auth.token,url:origin}]);
const ids=[],errors=[],checks=[],measurements=[];
async function call(path,method='GET',data){const r=await context.request.fetch(origin+'/api'+path,{method,headers:{'X-CSRF-Token':auth.csrf},data});const result=await r.json();assert.ok(r.ok(),r.status()+': '+(result.error||''));return result}
const samples=[
 ['太阳系探索：行星运动与知识挑战','solar'],
 ['有理数大小比较：动态数轴上的数字小精灵','interactive'],
 ['杠杆平衡实验室：支点、力臂与力矩','lever'],
 ['《春》互动阅读：四幅春景与修辞探秘','quiz'],
 ['三角形内角和探索：拖拽顶点与拼角验证','geometry'],
 ['切蛋糕认识分数与平均分','interactive'],
 ['温度计认识正数负数和零：观察生活中的温度变化','interactive'],
 ['函数图像：观察斜率与截距','function'],
 ['串联电路：电流、电压与电阻','circuit'],
 ['认识正数负数和零并通过海平面温度计以及数轴探索有理数大小比较的规律'.repeat(3),'interactive'],
 ['WWW123 rational numbers and fractions 1/2 = 0.5 comparison challenge','interactive']
];
try{
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 // Validate the shared SVG contract in a real browser with the same CSS/font stack.
 const css=await (await context.request.get(origin+'/theme.css')).text();
 const covers=samples.map(([title,type],i)=>autoCover({title,type,subject:i===3?'语文':i===8?'物理':'数学',grade:'七年级',definition:{cover:{mode:'auto',revision:i%4}}}));
 await page.setContent(`<html lang="zh-CN"><meta charset="utf-8"><style>${css}</style><style>body{margin:0;padding:24px;font-family:"PingFang SC","Microsoft YaHei",system-ui,sans-serif}.gallery{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px}.sample{border:1px solid #dfe5f4;border-radius:24px;overflow:hidden;background:white}.sample>svg{display:block;width:100%;height:auto}@media(max-width:680px){body{padding:16px}.gallery{grid-template-columns:1fr}}</style><div class="gallery">${covers.map(svg=>`<article class="sample">${svg}</article>`).join('')}</div></html>`);
 await page.evaluate(()=>document.fonts.ready);
 const bounds=await page.locator('[data-cover-standard]').evaluateAll(items=>items.map(svg=>{const title=svg.querySelector('[data-cover-title]').getBBox(),art=svg.querySelector('[data-cover-art] g').getBBox(),t=svg.querySelector('[data-cover-art] g').transform.baseVal.consolidate().matrix;return {title:{x:title.x,y:title.y,right:title.x+title.width,bottom:title.y+title.height},art:{left:art.x*t.a+t.e,right:(art.x+art.width)*t.a+t.e,top:art.y*t.d+t.f,bottom:(art.y+art.height)*t.d+t.f}}}));
 for(const b of bounds){assert.ok(b.title.right<=445,JSON.stringify(b));assert.ok(b.title.bottom<265,JSON.stringify(b));assert.ok(b.art.left>=479&&b.art.right<=753&&b.art.top>=95&&b.art.bottom<=345,JSON.stringify(b))}
 await page.screenshot({path:out+'/cover-gallery-desktop.png',fullPage:true});await page.setViewportSize({width:390,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:out+'/cover-gallery-mobile.png',fullPage:true});checks.push('11种主题/长标题/中英文、4个方案的文字与插画区域无重叠');

 // Exercise actual project cover endpoints and the real works wall, not a mocked list.
 const marker='封面规范验收'+Date.now();
 for(const [i,prompt] of ['太阳系探索，点击行星观察特点','数轴上的有理数大小比较，拖动数字球','杠杆平衡实验，调整力和力臂','春天阅读理解选择问答','三角形内角和，拖动顶点观察','拖动蛋糕切块认识分数，平均分成4份'].entries()){
  const p=await call('/creation/projects','POST',{prompt:(i===1?prompt.repeat(14):prompt)+'；'+marker,source:'TEMPLATE',type:samples[i][1],outputMode:'courseware'});ids.push(p.id);
  const title=samples[i][0],description=i===1?'在数轴上拖动两个数字球，观察位置并比较大小。'.repeat(12):'观察图形，动手探索知识。';
  const plan={...p.plan,title,description,cover:{mode:'auto',revision:i%4}};await call('/creation/projects/'+p.id+'/plan','PATCH',{expectedVersion:p.plan_version,plan});
  const r=await context.request.get(origin+'/api/creation/projects/'+p.id+'/cover');assert.equal(r.status(),200);assert.equal(await r.text(),autoCover({...plan,definition:{cover:plan.cover,board:plan.board}}));
 }
 for(const id of ['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333']){const r=await context.request.get(origin+'/api/assets/'+id+'/cover');assert.equal(r.status(),200);assert.match(await r.text(),/data-cover-standard="lumate-v2"/)}
 checks.push('新方案与已发布自动封面通过同一生成器展示，无需改写旧版本');
 for(const width of [1280,768,390,320]){
  await page.setViewportSize({width,height:1000});await page.goto(origin);await page.locator('nav [data-page=creator]').click();await page.locator('#workSearch').fill(marker);await page.locator('#works .work-card').nth(5).waitFor();
  await page.locator('#works img').evaluateAll(imgs=>Promise.all(imgs.map(img=>img.decode())));
  assert.equal(await page.locator('#works .work-card').count(),6);
  const cards=await page.locator('#works .work-card').evaluateAll(items=>items.map(card=>{const box=card.getBoundingClientRect(),cover=card.querySelector('.work-cover').getBoundingClientRect(),button=card.querySelector('[data-project]').getBoundingClientRect();return {top:Math.round(box.top),bottom:Math.round(box.bottom),ratio:cover.width/cover.height,buttonBottom:Math.round(button.bottom),buttonHeight:button.height,loaded:card.querySelector('img').naturalWidth>0}}));
  for(const c of cards){assert.ok(c.loaded);assert.ok(Math.abs(c.ratio-16/9)<.02);assert.ok(c.buttonHeight>=44);assert.ok(c.bottom-c.buttonBottom>=17)}
  for(const c of cards)for(const d of cards)if(c.top===d.top)assert.ok(Math.abs(c.buttonBottom-d.buttonBottom)<=1);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.locator('#works').screenshot({path:out+'/works-'+width+'.png',style:'header{visibility:hidden!important}'});measurements.push({width,cards});
 }
 checks.push('1280/768/390/320px 作品墙封面比例一致、同行按钮对齐、无横向溢出');assert.deepEqual(errors,[]);
 await writeFile(out+'/results.json',JSON.stringify({checks,coverDesign,bounds,measurements,pageErrors:errors},null,2));console.log(JSON.stringify({checks,pageErrors:errors}));
}finally{for(const id of ids)await call('/creation/projects/'+id,'DELETE').catch(()=>{});await browser.close();auth.cleanup()}
