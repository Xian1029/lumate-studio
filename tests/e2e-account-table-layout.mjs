// Real Docker UI + synthetic list response: no user edits, resets, or deletions.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {localAdminSession,browserPath,localOrigin as origin} from './helpers/local-docker.mjs';
const out='output/playwright/account-table-20261130';await mkdir(out,{recursive:true});
const auth=localAdminSession(),browser=await chromium.launch({headless:true,executablePath:browserPath}),context=await browser.newContext({viewport:{width:1280,height:1000}});await context.addCookies([{name:'studio_session',value:auth.token,url:origin}]);
const names=['引导师短答验收','课件正式学习验收','外部学习者','姓名较长时应保持单行并能够查看完整姓名的用户','本地教师','家长测试'];
const roles=['student','student','teacher','admin','teacher','guardian'];
const items=names.map((display_name,i)=>({id:'aaaa0000-0000-4000-8000-'+String(i+1).padStart(12,'0'),display_name,email:i===2?'ext-'+('d0701c88d265d2f1509d2bd02fb6a36cc7c8830763c5e221ec0dfb2f82e1d').repeat(2)+'@integration.local':i===1?'cw-formal-2179f0158abe@example.test':'account-'+i+'@example.test',role:roles[i],active:i%2===0,created_at:'2026-11-30T06:00:00.000Z',lumate_linked:i%2===0}));
let writes=0;const errors=[],measurements=[];
try{
 await context.route('**/api/admin/users**',async route=>{const r=route.request();if(r.method()!=='GET'){writes++;await route.abort();return}const page=Number(new URL(r.url()).searchParams.get('page')||1);await route.fulfill({json:{items:page===1?items:items.slice(0,2),page,pageSize:20,total:22,totalPages:2,lumateSyncConfigured:true}})});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 for(const width of [1440,1280,1024,768,390,320]){
  await page.setViewportSize({width,height:1000});await page.goto(origin);await page.locator('nav [data-page=users]').click();const table=page.locator('#managedUsers .managed-users-table'),scroll=page.locator('.managed-users-scroll');await table.locator('tbody tr').nth(5).waitFor();await scroll.scrollIntoViewIfNeeded();await page.mouse.move(4,4);
  const stats=await table.evaluate(table=>({width:table.getBoundingClientRect().width,heads:[...table.querySelectorAll('th')].map(th=>({text:th.textContent,lines:Math.round(th.scrollHeight/parseFloat(getComputedStyle(th).lineHeight)),nowrap:getComputedStyle(th).whiteSpace})),rows:[...table.querySelectorAll('tbody tr')].map(tr=>({height:tr.getBoundingClientRect().height,cells:[...tr.querySelectorAll('td')].map(td=>({height:td.getBoundingClientRect().height,nowrap:getComputedStyle(td).whiteSpace,overflow:td.scrollWidth>td.clientWidth+1})),text:[...tr.querySelectorAll('.account-cell-text')].map(el=>({value:el.textContent,title:el.title,nowrap:getComputedStyle(el).whiteSpace,ellipsis:getComputedStyle(el).textOverflow,truncated:el.scrollWidth>el.clientWidth})),buttons:[...tr.querySelectorAll('button')].map(b=>{const r=b.getBoundingClientRect();return{x:r.x,y:r.y,height:r.height,width:r.width}})}))}));
  assert.equal(stats.heads.length,8);for(const h of stats.heads)assert.equal(h.nowrap,'nowrap');
  for(const row of stats.rows){assert.equal(row.cells.length,8);assert.ok(row.cells.every(c=>c.nowrap==='nowrap'&&!c.overflow));assert.ok(Math.abs(row.height-stats.rows[0].height)<=1);assert.equal(row.buttons.length,3);assert.ok(row.buttons.every(b=>b.height>=44));assert.ok(row.buttons.every(b=>Math.abs(b.y-row.buttons[0].y)<=1));for(const t of row.text){assert.equal(t.title,t.value);assert.equal(t.nowrap,'nowrap');assert.equal(t.ellipsis,'ellipsis')}}
  assert.ok(stats.rows[2].text[1].truncated,'long external email uses ellipsis');assert.ok(stats.rows[3].text[0].truncated,'long name uses ellipsis');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  const overflow=await scroll.evaluate(el=>({client:el.clientWidth,scroll:el.scrollWidth}));if(width<=1024)assert.ok(overflow.scroll>overflow.client);
  await scroll.screenshot({path:out+'/table-'+width+'.png',style:'header{visibility:hidden!important}'});
  if(width===1280){await scroll.evaluate(el=>el.scrollLeft=el.scrollWidth);await scroll.screenshot({path:out+'/table-actions-1280.png',style:'header{visibility:hidden!important}'})}
  if(width===390){await scroll.focus();await page.keyboard.press('ArrowRight');await page.waitForFunction(()=>document.querySelector('.managed-users-scroll').scrollLeft>0);await scroll.evaluate(el=>el.scrollLeft=el.scrollWidth);assert.ok(await scroll.evaluate(el=>el.scrollLeft>0));await scroll.screenshot({path:out+'/table-actions-mobile.png',style:'header{visibility:hidden!important}'})}
  measurements.push({width,overflow,rowHeight:stats.rows[0].height,stats});
 }
 const before=page.url();await page.locator('[data-users-page="2"]').click();await page.waitForFunction(()=>document.querySelector('#managedUsers').dataset.userPage==='2'&&document.querySelectorAll('#managedUsers tbody tr').length===2);assert.equal(await page.locator('#managedUsers tbody tr').count(),2);assert.equal(page.url(),before);
 const scroll=page.locator('.managed-users-scroll');await scroll.evaluate(el=>el.scrollLeft=el.scrollWidth);await page.locator('[data-user-reset]').first().click();await page.getByRole('dialog',{name:'重置账号密码'}).getByRole('button',{name:'取消',exact:true}).click();assert.equal(page.url(),before);assert.equal(writes,0);assert.deepEqual(errors,[]);
 await writeFile(out+'/results.json',JSON.stringify({fixture:'Synthetic API list in actual Docker UI; no real account mutation',measurements,paginationPreserved:true,resetDialogCancelPreserved:true,writes,pageErrors:errors},null,2));console.log(JSON.stringify({widths:measurements.map(x=>x.width),rowsUniform:true,actionsSingleRow:true,longTextEllipsis:true,paginationPreserved:true,writes,pageErrors:errors}));
}finally{await browser.close();auth.cleanup()}
