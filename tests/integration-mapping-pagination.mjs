import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try{
  const page=await browser.newPage();
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.setContent('<main id="view"></main>');
  await page.evaluate(()=>{
    const mappings=Array.from({length:25},(_,i)=>({mapping_id:`${String(i).padStart(8,'0')}-1111-4111-8111-111111111111`,external_platform:'school-platform',external_course_id:'course',external_knowledge_point_id:'point',local_knowledge_point_id:'local',mapping_status:'verified'}));
    window.__deleted=[];window.studioDialog={confirm:async()=>true};
    window.communityContext={view:document.querySelector('#view'),user:()=>({role:'admin'}),esc:value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),api:async(path,options={})=>{
      if(path==='/integrations/v1/status')return {mode:'lumate_integration'};
      if(path==='/admin/integrations/clients')return {items:[{id:'school-platform',name:'Lumate',enabled:true,scopes:[],origin:'https://lumate.example',webhook_url:'https://lumate.example/hook',return_urls:[],secret_suffix:'test'}],catalog_provider:'school-platform'};
      if(path.startsWith('/admin/integrations/knowledge/')&&options.method==='DELETE'){const id=path.split('/').pop(),index=mappings.findIndex(item=>item.mapping_id===id);if(index>=0)mappings.splice(index,1);window.__deleted.push(id);return {deleted:true}}
      if(path.startsWith('/admin/integrations/knowledge')){const query=new URL(path,'https://studio.example').searchParams,page=Number(query.get('page')||1),size=Number(query.get('page_size')||100);return {local_points:[{id:'local',subject:'数学',label:'有理数'}],mappings:mappings.slice((page-1)*size,page*size),total:mappings.length,page,page_size:size}}
      if(path==='/admin/integrations/deliveries'||path==='/admin/integrations/identities')return {items:[]};
      if(path.startsWith('/admin/integrations/catalog/users?'))return {items:[]};
      if(path.startsWith('/admin/integrations/catalog/labels?'))return {courses:[],points:[]};
      throw Error('未预期接口 '+path);
    }};
  });
  await page.addScriptTag({path:process.env.STUDIO_INTEGRATION_UI_PATH||new URL('../dist/integration-ui.js',import.meta.url).pathname});
  await page.evaluate(()=>window.integrationOpen());
  await page.getByText('第 1 / 2 页 · 共 25 条').waitFor();
  await page.getByRole('button',{name:'下一页'}).click();
  await page.getByText('第 2 / 2 页 · 共 25 条').waitFor();
  assert.equal(await page.locator('.integration-section').filter({has:page.getByRole('heading',{name:'知识点映射'})}).locator('tbody tr').count(),5);
  await page.getByRole('button',{name:'上一页'}).click();
  await page.locator('[data-delete-mapping]').first().click();
  await page.getByText('第 1 / 2 页 · 共 24 条').waitFor();
  assert.equal(await page.evaluate(()=>window.__deleted.length),1);
  assert.deepEqual(errors,[]);
  console.log('PASS: 映射分页、删除及列表刷新');
}finally{await browser.close()}
