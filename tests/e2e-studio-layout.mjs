import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';

const origin=process.env.TEST_ORIGIN||'http://127.0.0.1:4320';
assert.ok(process.env.LOGIN_EMAIL&&process.env.LOGIN_PASSWORD,'需要本地测试账号');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const page=await browser.newPage();
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
await mkdir('test-artifacts/studio-layout',{recursive:true});

try{
  await page.goto(origin,{waitUntil:'networkidle'});
  await page.locator('nav [data-page=login]').click();
  await page.locator('#login-email').fill(process.env.LOGIN_EMAIL);
  await page.locator('#login-password').fill(process.env.LOGIN_PASSWORD);
  await page.locator('.login-submit').click();
  await page.locator('#account').getByText('已登录').waitFor();
  assert.equal((await (await page.request.get(origin+'/api/auth/me')).json()).role,'admin','此布局测试需要本地管理员测试账号');
  await page.locator('nav [data-page=creator]').click();
  await page.locator('#make').waitFor();

  await page.locator('#creationSource').selectOption('TEMPLATE');
  await page.getByText('创作方式',{exact:true}).waitFor();
  assert.equal(await page.locator('#creationSource option[value=TEMPLATE]').textContent(),'使用示例模板');
  assert.equal(await page.locator('#creationSource option[value=REAL_AI]').textContent(),'AI 帮我设计');
  assert.match(await page.locator('#creationSourceHelp').innerText(),/不调用 AI/);
  assert.equal(await page.locator('#creationSource').getAttribute('aria-describedby'),'creationSourceHelp');
  await page.locator('#creationSource').selectOption('REAL_AI');
  assert.match(await page.locator('#creationSourceHelp').innerText(),/AI 服务/);
  assert.match(await page.locator('#creationSourceHelp').innerText(),/温度计/);
  await page.locator('#creationSource').selectOption('TEMPLATE');

  for(const [name,width,height] of [['desktop',1280,900],['tablet',768,900],['mobile',390,844]]){
    await page.setViewportSize({width,height});
    if(name!=='desktop'){
      await page.reload({waitUntil:'networkidle'});
      await page.locator('nav [data-page=creator]').click();
      await page.locator('#make').waitFor();
    }
    const layout=await page.evaluate(()=>{
      const bounds=selector=>{
        const rect=document.querySelector(selector).getBoundingClientRect();
        return {width:rect.width,height:rect.height,left:rect.left,right:rect.right};
      };
      const radius=selector=>getComputedStyle(document.querySelector(selector)).borderTopLeftRadius;
      return {
        type:bounds('#creationType'),source:bounds('#creationSource'),submit:bounds('.studio-submit'),
        search:bounds('#workSearch'),filter:bounds('#workStatus'),
        review:bounds('#reviewQueue'),works:bounds('#works'),empty:document.querySelector('#works .empty-state')?bounds('#works .empty-state'):null,
        radii:['#creationPrompt','#creationType','#creationSource','.studio-submit','#workSearch','#workStatus','#reviewQueue'].map(radius),
        selectAppearance:getComputedStyle(document.querySelector('#creationType')).appearance,
        overflow:document.documentElement.scrollWidth>innerWidth+2,
      };
    });
    assert.ok(await page.locator('.creator-tutor').evaluate(e=>e.getBoundingClientRect().bottom<=document.querySelector('.studio-submit').getBoundingClientRect().top),'先选择导师再提交');
    assert.equal(layout.overflow,false,`${name} 不应横向溢出`);
    assert.ok([layout.source,layout.submit,layout.search,layout.filter].every(x=>Math.abs(x.height-layout.type.height)<1),`${name} 表单与筛选控件应同高`);
    assert.ok(layout.type.height>=48,`${name} 控件应有足够触控高度`);
    assert.ok(layout.radii.every(x=>x==='16px'),`${name} 输入、选择和操作按钮应统一为 16px 圆角`);
    assert.equal(layout.selectAppearance,'none',`${name} 下拉框不应显示系统方角外观`);
    assert.equal(layout.review.height,layout.type.height,`${name} 审核入口与表单控件应同高`);
    if(layout.empty)assert.ok(layout.empty.width>=layout.works.width-2,`${name} 空状态应铺满作品墙`);
    if(name==='desktop')assert.ok([layout.source,layout.submit].every(x=>Math.abs(x.width-layout.type.width)<1),'桌面三个主控件应等宽');
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.screenshot({path:`test-artifacts/studio-layout/${name}.png`,fullPage:name==='desktop'});
    await page.locator('#make').screenshot({path:`test-artifacts/studio-layout/${name}-creation-form.png`});
    if(name!=='desktop'){
      await page.locator('.studio-works-title').scrollIntoViewIfNeeded();
      assert.ok(await page.locator('.studio-works-title h2').isVisible());
      await page.screenshot({path:`test-artifacts/studio-layout/${name}-works.png`});
    }
  }

  await page.locator('#creationSource').selectOption('TEMPLATE');
  await page.locator('[data-idea="2"]').click();
  assert.match(await page.locator('#creationPrompt').inputValue(),/杠杆平衡实验/);
  assert.equal(await page.locator('#creationType').inputValue(),'lever');
  assert.deepEqual(await page.locator('#make').evaluate(form=>[...new FormData(form)].map(([key,value])=>[key,String(value)]).filter(([key])=>key!=='prompt')),[['tutorEnabled','true'],['type','lever'],['source','TEMPLATE']]);
  await page.locator('#workStatus').selectOption('PUBLISHED');
  assert.equal(await page.locator('#workStatus').inputValue(),'PUBLISHED');
  await page.locator('#reviewQueue').click();
  await page.getByRole('heading',{name:'人工审核队列'}).waitFor();
  await page.locator('#backWorks').click();
  await page.locator('#make').waitFor();
  assert.deepEqual(errors,[]);
  console.log('PASS: 创作方式说明切换、桌面/平板/手机布局与真实控件交互');
}finally{await browser.close()}
