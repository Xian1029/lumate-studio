import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';

const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const page=await browser.newPage();
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
try{
  await page.setContent('<main id="view"></main>');
  await page.addStyleTag({path:new URL('../dist/theme.css',import.meta.url).pathname});
  await page.evaluate(()=>{
    const ids={first:'11111111-1111-4111-8111-111111111111',second:'22222222-2222-4222-8222-222222222222',point:'33333333-3333-4333-8333-333333333333',point2:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'};
    const local=[{id:'44444444-4444-4444-8444-444444444444',subject:'数学',label:'加法'},
      {id:'55555555-5555-4555-8555-555555555555',subject:'数学',label:'运算律'}];
    window.__posted=[];
    window.communityContext={view:document.querySelector('#view'),user:()=>({role:'admin'}),esc:value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),api:async(path,options)=>{
      if(options?.method==='POST'&&path==='/admin/integrations/knowledge'){
        window.__posted.push(JSON.parse(options.body));return {count:2};
      }
      if(path==='/integrations/v1/status')return {mode:'lumate_integration'};
      if(path==='/admin/integrations/clients')return {items:[{id:'lumate-test',name:'Lumate',enabled:true,secret_suffix:'1234',origin:'https://example.test',webhook_url:'https://example.test/callback',return_urls:['https://example.test/return'],scopes:['assets:read']}],catalog_provider:'lumate-test',catalog_configured:true};
      if(path.startsWith('/admin/integrations/knowledge'))return {local_points:local,mappings:[{mapping_id:'mapped-one',external_platform:'lumate-test',external_course_id:ids.first,external_knowledge_point_id:ids.point,local_knowledge_point_id:local[0].id,mapping_status:'verified'}]};
      if(path==='/admin/integrations/deliveries'||path==='/admin/integrations/identities')return {items:[]};
      if(path.startsWith('/admin/integrations/catalog/labels?'))return {courses:[{id:ids.first,name:'同名课程',owner_name:'甲教师',owner_username:'alpha@example.test'}],points:[{id:ids.point,name:'有理数加法'}]};
      if(path.startsWith('/admin/integrations/catalog/users?'))return {items:[
        {id:'77777777-7777-4777-8777-777777777777',name:'甲教师',username:'alpha@example.test',course_count:1},
        {id:'88888888-8888-4888-8888-888888888888',name:'乙教师',username:'beta@example.test',course_count:1}]};
      if(path.startsWith('/admin/integrations/catalog?')){
        const query=new URL(path,'https://studio.test').searchParams;
        if(query.get('courseId'))return {course:{id:query.get('courseId')},uploads:[{id:'99999999-9999-4999-8999-999999999999',filename:'七年级数学.pdf',status:'completed'}],chapters:[{id:'66666666-6666-4666-8666-666666666666',title:'整数',level:0,source_file:'七年级数学.pdf'}],points:[{id:ids.point,name:'有理数加法',chapter_id:'66666666-6666-4666-8666-666666666666',source_file:'七年级数学.pdf'},{id:ids.point2,name:'加法交换律',chapter_id:'66666666-6666-4666-8666-666666666666',source_file:'七年级数学.pdf'}]};
        return {items:[{id:ids.first,name:'同名课程',owner_name:'甲教师',owner_username:'alpha@example.test'},
          {id:ids.second,name:'同名课程',owner_name:'乙教师',owner_username:'beta@example.test'}].filter(item=>item.owner_username===(query.get('ownerId')==='77777777-7777-4777-8777-777777777777'?'alpha@example.test':'beta@example.test'))};
      }
      throw Error('未预期的接口 '+path);
    }};
  });
  await page.addScriptTag({path:new URL('../dist/integration-ui.js',import.meta.url).pathname});
  await page.evaluate(()=>window.integrationOpen());
  const users=await page.locator('#integrationMapping select[name="ownerId"] option').allTextContents();
  assert.ok(users.some(text=>text.includes('alpha@example.test')));
  assert.ok(users.some(text=>text.includes('beta@example.test')));
  await mkdir('output/playwright',{recursive:true});
  await page.locator('#integrationMapping').screenshot({path:'output/playwright/integration-mapping-user.png'});
  await page.locator('#integrationMappingSearch').fill('alpha@example.test');
  assert.equal(await page.locator('.integration-section').filter({has:page.getByRole('heading',{name:'知识点映射'})}).locator('tbody tr').first().isVisible(),true);
  await page.locator('#integrationMappingSearch').fill('beta@example.test');
  assert.equal(await page.locator('.integration-section').filter({has:page.getByRole('heading',{name:'知识点映射'})}).locator('tbody tr').first().isVisible(),false);
  await page.locator('#integrationMappingSearch').fill('');
  await page.locator('#integrationMapping select[name="ownerId"]').selectOption('88888888-8888-4888-8888-888888888888');
  const options=await page.locator('#integrationMapping select[name="courseId"] option').allTextContents();
  assert.ok(options.some(text=>text==='同名课程'));
  assert.ok(options.every(text=>!text.includes('alpha@example.test')));
  await page.locator('#integrationMapping select[name="courseId"]').selectOption('22222222-2222-4222-8222-222222222222');
  assert.ok((await page.locator('#integrationUploadList').textContent()).includes('七年级数学.pdf'));
  await page.locator('#integrationMapping .integration-filter-details').nth(1).locator('summary').click();
  await page.locator('#integrationMapping select[name="sourceFile"]').selectOption('七年级数学.pdf');
  await page.locator('#integrationMapping select[name="chapterId"]').selectOption('66666666-6666-4666-8666-666666666666');
  await page.locator('#integrationExternalChoices input').first().check();
  await page.locator('#integrationExternalChoices input').nth(1).check();
  await page.locator('#integrationLocalChoices input').first().check();
  await page.locator('#integrationLocalChoices input').nth(1).check();
  await page.locator('#integrationMapping').screenshot({path:'output/playwright/integration-mapping-selected.png'});
  await page.locator('#integrationMapping button.primary').click();
  await page.waitForFunction(()=>window.__posted.length===1);
  const posted=await page.evaluate(()=>window.__posted[0]);
  assert.equal(posted.courseId,'22222222-2222-4222-8222-222222222222');
  assert.equal(posted.externalKnowledgePointIds.length,2);
  assert.equal(posted.localKnowledgePointIds.length,2);
  assert.deepEqual(errors,[]);
  console.log('PASS: 用户名与课程筛选、上传资料显示、双侧知识点多选及管理员映射筛选');
}finally{await browser.close()}
