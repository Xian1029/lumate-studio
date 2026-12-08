import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';

const origin=process.env.TEST_ORIGIN||'http://127.0.0.1:4317';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const dir='test-artifacts/login';
await mkdir(dir,{recursive:true});
try{
  const direct=await browser.newPage();
  await direct.goto(new URL('/?view=login&fresh=1',origin).toString(),{waitUntil:'networkidle'});
  assert.ok(await direct.locator('#login-title').isVisible(),'直达登录链接应显示登录表单');
  await direct.close();
  for(const [name,viewport] of [['desktop',{width:1280,height:800}],['mobile',{width:390,height:844}]]){
    const page=await browser.newPage({viewport,hasTouch:name==='mobile'});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(origin,{waitUntil:'networkidle'});
    await page.locator('nav [data-page="login"]').click();
    await page.locator('#login-title').waitFor();
    assert.ok(await page.locator('.login-shell').isVisible());
    assert.ok(await page.locator('#login-email').isVisible());
    assert.ok(await page.locator('#login-password').isVisible());
    assert.equal(await page.locator('footer').count(),0);
    assert.equal(await page.getByText('请勿录入真实儿童资料').count(),0);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),true,`${name} 横向溢出`);
    assert.equal(await page.locator('nav .active').getAttribute('data-page'),'login');
    if(name==='mobile') assert.equal(await page.evaluate(()=>document.querySelector('.login-help p').getBoundingClientRect().bottom<document.querySelector('nav').getBoundingClientRect().top),true,'手机帮助文案被导航遮挡');
    await page.screenshot({path:`${dir}/login-${name}.png`,fullPage:true});
    if(name==='desktop'){
      await page.locator('#login-email').fill('不是邮箱');
      await page.locator('#login-password').fill('test-password');
      await page.locator('.login-submit').click();
      await page.getByText('请输入有效邮箱地址；复制账号时只填写邮箱本身。').waitFor();
      await page.locator('#login-email').fill('unknown@local.test');
      await page.locator('#login-password').fill('');
      await page.locator('.login-submit').click();
      await page.getByText('请输入密码。').waitFor();
      await page.locator('#login-password').fill('wrong-password');
      await page.locator('#togglePassword').click();
      assert.equal(await page.locator('#login-password').getAttribute('type'),'text');
      await page.locator('#togglePassword').click();
      assert.equal(await page.locator('#login-password').getAttribute('type'),'password');
      await page.locator('#login-email').fill('unknown@local.test');
      await page.locator('.login-submit').click();
      await page.getByText('账号或密码错误').waitFor();
      assert.ok(await page.locator('#login-email').isVisible(),'登录失败后保留表单');
      await page.screenshot({path:`${dir}/login-error.png`,fullPage:true});
      if(process.env.LOGIN_EMAIL&&process.env.LOGIN_PASSWORD){
        await page.locator('#login-email').fill('`['+process.env.LOGIN_EMAIL+'](mailto:'+process.env.LOGIN_EMAIL+')`');
        assert.equal(await page.locator('#login-email').inputValue(),process.env.LOGIN_EMAIL,'复制的账号链接应识别为邮箱');
        await page.locator('#login-password').fill(process.env.LOGIN_PASSWORD);
        await page.locator('.login-submit').click();
        await page.locator('#account').getByText('已登录').waitFor();
        assert.ok(await page.locator('.hero').isVisible());
        await page.reload({waitUntil:'networkidle'});
        await page.locator('#account').getByText('已登录').waitFor();
      }
    }else{
      await page.locator('.login-back').click();
      assert.ok(await page.locator('.hero').isVisible(),'返回首页按钮应正常工作');
    }
    assert.deepEqual(errors,[]);
    await page.close();
  }
  if(process.env.LOGIN_EMAIL&&process.env.LOGIN_PASSWORD){
    const page=await browser.newPage({viewport:{width:669,height:535}});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(origin,{waitUntil:'networkidle'});
    await page.locator('nav [data-page="login"]').click();
    await page.locator('#login-email').fill('['+process.env.LOGIN_EMAIL+'](mailto:'+process.env.LOGIN_EMAIL+')');
    assert.equal(await page.locator('#login-email').inputValue(),process.env.LOGIN_EMAIL);
    await page.locator('#login-password').fill(process.env.LOGIN_PASSWORD);
    await page.locator('.login-submit').click();
    await page.locator('#account').getByText('已登录').waitFor();
    assert.ok(await page.locator('.hero').isVisible());
    await page.reload({waitUntil:'networkidle'});
    await page.locator('#account').getByText('已登录').waitFor();
    assert.deepEqual(errors,[]);
    await page.close();

    const context=await browser.newContext();
    const oldTab=await context.newPage(),newTab=await context.newPage();
    await Promise.all([oldTab.goto(origin,{waitUntil:'networkidle'}),newTab.goto(origin,{waitUntil:'networkidle'})]);
    await newTab.locator('nav [data-page="login"]').click();
    await newTab.locator('#login-email').fill(process.env.LOGIN_EMAIL);
    await newTab.locator('#login-password').fill(process.env.LOGIN_PASSWORD);
    await newTab.locator('.login-submit').click();
    await newTab.locator('#account').getByText('已登录').waitFor();
    await oldTab.locator('nav [data-page="login"]').click();
    await oldTab.locator('#login-email').fill(process.env.LOGIN_EMAIL);
    await oldTab.locator('#login-password').fill(process.env.LOGIN_PASSWORD);
    await oldTab.locator('.login-submit').click();
    await oldTab.locator('#account').getByText('已登录').waitFor();
    assert.ok(await oldTab.locator('.hero').isVisible(),'旧标签页应识别已有会话');
    await context.close();
  }
  console.log('PASS: 登录页桌面与手机布局、表单状态、错误反馈、页面提醒移除');
}finally{await browser.close()}
