import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {chromium} from 'playwright';

if(!process.env.LOGIN_EMAIL||!process.env.LOGIN_PASSWORD)throw new Error('请通过环境变量提供本地测试管理员登录信息');
const base=process.env.TEST_ORIGIN||'http://127.0.0.1:4320';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const page=await browser.newPage({viewport:{width:1280,height:900}}),errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
  await page.goto(base+'/');
  await page.locator('nav [data-page=login]').click();
  await page.locator('input[name=email]').fill(process.env.LOGIN_EMAIL);
  await page.locator('input[name=password]').fill(process.env.LOGIN_PASSWORD);
  await page.locator('#login .login-submit').click();
  await page.locator('#account').getByText('已登录').waitFor();
  await page.locator('nav [data-page=integrations]').click();
  await page.getByRole('heading',{name:'外部平台集成'}).waitFor();
  for(const section of ['已接入平台','知识点映射','学习结果同步','用户身份关联'])await page.getByRole('heading',{name:section}).waitFor();
  assert.ok(await page.getByText('mock-lumate').count()>0);
  assert.equal(await page.getByText('集成功能未启用').count(),0);
  await mkdir('test-artifacts/integration-v06',{recursive:true});
  for(const [name,width,height,columns] of [['desktop',1100,900,3],['tablet',768,900,2],['mobile',390,844,1]]){
    await page.setViewportSize({width,height});
    const layout=await page.evaluate(()=>{
      const bounds=element=>{const r=element.getBoundingClientRect();return {width:r.width,height:r.height}};
      const form=document.querySelector('#integrationMapping'),controls=[...form.querySelectorAll('input:not([type=checkbox]),select,button')].filter(x=>x.getClientRects().length>0);
      return {form:bounds(form),table:bounds(document.querySelector('.integration-table')),controls:controls.map(x=>({height:bounds(x).height,radius:getComputedStyle(x).borderTopLeftRadius,appearance:getComputedStyle(x).appearance})),columns:getComputedStyle(form).gridTemplateColumns.split(' ').length,overflow:document.documentElement.scrollWidth>innerWidth+2};
    });
    assert.equal(layout.columns,columns,`${name} 映射表单列数`);
    assert.equal(layout.overflow,false,`${name} 页面不应横向溢出`);
    assert.ok(Math.abs(layout.form.width-layout.table.width)<2,`${name} 表单应与表格同宽`);
    assert.ok(layout.controls.every(x=>Math.abs(x.height-52)<1&&x.radius==='16px'),`${name} 表单控件应同高同圆角`);
    assert.ok(layout.controls.filter(x=>x.appearance==='none').length>=2,`${name} 下拉框应使用统一外观`);
    if(name!=='tablet'){
      const section=page.locator('.integration-section').filter({has:page.getByRole('heading',{name:'知识点映射'})});
      await section.screenshot({path:`test-artifacts/integration-v06/admin-mapping-${name}.png`});
    }
  }
  assert.ok(await page.getByText('已确认').count()>0);
  await page.setViewportSize({width:1280,height:900});
  const mappingTest=await page.evaluate(async()=>{
    const me=await (await fetch('/api/auth/me')).json();
    const original=await (await fetch('/api/admin/integrations/knowledge')).json();
    const item=original.mappings.find(x=>x.external_platform==='mock-lumate'&&x.mapping_status==='verified');
    if(!item)return {error:'缺少已确认的 Mock 映射'};
    const fields={platform:item.external_platform,courseId:item.external_course_id,chapterId:item.external_chapter_id,externalKnowledgePointId:item.external_knowledge_point_id,localKnowledgePointId:item.local_knowledge_point_id};
    const create=await fetch('/api/admin/integrations/knowledge',{method:'POST',headers:{'content-type':'application/json','x-csrf-token':me.csrfToken},body:JSON.stringify(fields)});
    const duplicate=await create.json();let absent=false;
    try{
      await fetch('/api/admin/integrations/knowledge/'+item.mapping_id,{method:'PATCH',headers:{'content-type':'application/json','x-csrf-token':me.csrfToken},body:JSON.stringify({status:'cancelled'})});
      const after=await (await fetch('/api/admin/integrations/knowledge')).json();
      absent=after.mappings.some(x=>x.mapping_id===item.mapping_id&&x.mapping_status==='cancelled');
    }finally{
      await fetch('/api/admin/integrations/knowledge/'+item.mapping_id,{method:'PATCH',headers:{'content-type':'application/json','x-csrf-token':me.csrfToken},body:JSON.stringify({status:'verified'})});
    }
    return {original:item.mapping_id,duplicate:duplicate.mapping_id,absent};
  });
  assert.equal(mappingTest.error,undefined,mappingTest.error);
  assert.equal(mappingTest.duplicate,mappingTest.original,'重复映射应返回原 ID');
  assert.equal(mappingTest.absent,true);
  const originalScopes=await page.evaluate(async()=>{
    const me=await (await fetch('/api/auth/me')).json(),clients=await (await fetch('/api/admin/integrations/clients')).json();
    const client=clients.items.find(x=>x.id==='mock-lumate');
    const patch=await fetch('/api/admin/integrations/clients/mock-lumate',{method:'PATCH',headers:{'content-type':'application/json','x-csrf-token':me.csrfToken},body:JSON.stringify({scopes:['assets:read']})});
    if(!patch.ok)throw new Error('范围设置失败');return client.scopes;
  });
  try{
    const env=Object.fromEntries((await readFile('.env.docker.local','utf8')).split('\n').filter(x=>x.includes('=')).map(x=>x.split(/=(.*)/s).slice(0,2)));
    const basic='Basic '+Buffer.from(`${env.MOCK_CLIENT_ID}:${env.MOCK_CLIENT_SECRET}`).toString('base64');
    const denied=await fetch(base+'/api/integrations/v1/launches',{method:'POST',headers:{authorization:basic,'content-type':'application/json','x-integration-origin':'http://127.0.0.1:4331'},body:'{}'});
    assert.equal(denied.status,403,'缺少启动范围的客户端应被拒绝');
  }finally{
    await page.evaluate(async scopes=>{const me=await (await fetch('/api/auth/me')).json();await fetch('/api/admin/integrations/clients/mock-lumate',{method:'PATCH',headers:{'content-type':'application/json','x-csrf-token':me.csrfToken},body:JSON.stringify({scopes})})},originalScopes);
  }
  await mkdir('test-artifacts/integration-v06',{recursive:true});
  await page.screenshot({path:'test-artifacts/integration-v06/admin.png',fullPage:true});
  assert.deepEqual(errors,[]);
  console.log('PASS: 管理员浏览器登录、集成后台四区块及实际数据可见');
}finally{await browser.close()}
