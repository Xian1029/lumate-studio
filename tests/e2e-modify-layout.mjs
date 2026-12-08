import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
const origin=process.env.TEST_ORIGIN||'http://127.0.0.1:4320',before=process.env.CAPTURE_BEFORE==='1';
assert.ok(process.env.LOGIN_EMAIL&&process.env.LOGIN_PASSWORD);
const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}),page=await browser.newPage(),errors=[];let mutations=0;page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.method()==='POST'&&/\/creation\/.*(modify|decision)$/.test(r.url()))mutations++});await mkdir('test-artifacts/modify-layout',{recursive:true});
try{
 await page.goto(origin);await page.locator('nav [data-page=login]').click();await page.locator('#login-email').fill(process.env.LOGIN_EMAIL);await page.locator('#login-password').fill(process.env.LOGIN_PASSWORD);await page.locator('.login-submit').click();await page.locator('#account').getByText('已登录').waitFor();
 const projects=await(await page.request.get(origin+'/api/creation/projects')).json(),project=projects.items.find(x=>x.id===process.env.PROJECT_ID)||projects.items.find(x=>x.status==='PREVIEW_READY');assert.ok(project,'需要现有可编辑作品；测试不会生成或修改作品');
 await page.locator('nav [data-page=creator]').click();await page.locator(`[data-project="${project.id}"]`).click();await page.locator('#modify').waitFor();
 for(const [name,width,height] of [['desktop',1280,900],['tablet',768,900],['mobile',390,844],['small-mobile',320,700]]){
  await page.setViewportSize({width,height});const input=page.locator('#modify [name=instruction]');await input.fill('想绑成温度计样式，要有趣。请把标题、参数和操作说明调整得更直观。'.repeat(5));await input.focus();await input.scrollIntoViewIfNeeded();
  const layout=await page.locator('#modify').evaluate(form=>{const i=form.querySelector('[name=instruction]'),b=form.querySelector('button'),ir=i.getBoundingClientRect(),br=b.getBoundingClientRect(),style=getComputedStyle(i);return {input:{left:ir.left,right:ir.right,top:ir.top,bottom:ir.bottom,height:ir.height},button:{left:br.left,right:br.right,top:br.top,bottom:br.bottom,height:br.height},outlineWidth:parseFloat(style.outlineWidth)||0,outlineOffset:Math.max(0,parseFloat(style.outlineOffset)||0),overflow:document.documentElement.scrollWidth>innerWidth+2}});
  const horizontalGap=layout.button.left-layout.input.right,verticalGap=layout.button.top-layout.input.bottom;
  if(!before){assert.equal(layout.overflow,false,`${name} 不横向溢出`);assert.ok(horizontalGap>=12||verticalGap>=12,`${name} 输入框和按钮须有独立间距`);assert.ok(horizontalGap>=layout.outlineWidth+layout.outlineOffset||verticalGap>=layout.outlineWidth+layout.outlineOffset,`${name} 焦点边框不能碰到按钮`);assert.ok(Math.abs(layout.input.height-layout.button.height)<1,`${name} 控件应等高`);assert.ok(layout.button.height>=48)}
  await page.screenshot({path:`test-artifacts/modify-layout/${before?'before-':''}${name}.png`});console.log(name,JSON.stringify({horizontalGap,verticalGap,overflow:layout.overflow}));
 }
 if(!before){
  await page.locator('nav [data-page=admin]').click();await page.getByRole('heading',{name:'人工审核队列'}).waitFor();assert.ok(await page.locator('.review-card').count(),'需要真实待审作品，测试不会审核');
  for(const [name,width,height] of [['desktop',1280,900],['tablet',768,900],['mobile',390,844],['small-mobile',320,700]]){
   await page.setViewportSize({width,height});const card=page.locator('.review-card').first();await card.scrollIntoViewIfNeeded();
   const boxes=await card.locator('.review-actions button').evaluateAll(buttons=>buttons.map(b=>{const r=b.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,height:r.height}}));assert.equal(boxes.length,3);
   for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){const a=boxes[i],b=boxes[j];assert.ok(b.left-a.right>=12||a.left-b.right>=12||b.top-a.bottom>=12||a.top-b.bottom>=12,name+' 审核按钮需有清晰间距')}
   assert.ok(boxes.every(b=>b.height>=48));assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);
   await page.screenshot({path:'test-artifacts/modify-layout/review-'+name+'.png'});
  }
 }
 assert.deepEqual(errors,[]);assert.equal(mutations,0,'布局验收不提交修改或调用 AI');console.log(before?'Captured original form layout':'PASS: 长文本、焦点边框、桌面/平板/手机布局；未提交作品修改');
}finally{await browser.close()}
