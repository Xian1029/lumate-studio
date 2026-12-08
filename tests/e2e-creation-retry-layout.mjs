import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {draftPlan} from '../build/creation-engine.js';

const origin='http://127.0.0.1:4320';
const longPrompt='设计一个生动有趣的卡通教学动画，以“数字王国探险”为故事背景，将抽象的有理数变成数字小精灵。通过温度计、海平面和电梯认识正数、负数和零，在数轴上展示整数、分数和小数的位置。比较 −3 与 2、−5 与 −2，让 0.5 和 1/2 走到同一个位置。让学生播放、暂停、调速、拖动进度，并在结尾选择大于、小于或等于号。'.repeat(2);
const plan=draftPlan(longPrompt,{type:'interactive',title:'数字王国探险',grade:'初中六年级',subject:'数学'});
const data={project:{id:'layout-check',title:plan.title,user_prompt:longPrompt,status:'FAILED',creation_source:'REAL_AI',current_version:0,owner_id:'layout-user',updated_at:new Date().toISOString()},plans:[{version:2,plan,source:'REAL_AI'}],versions:[],jobs:[{id:'layout-job',status:'FAILED',error_code:'This operation was aborted'}],remix_source:null};
const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const out='test-artifacts/creation-retry-layout';await mkdir(out,{recursive:true});
try{
 for(const [name,width,height] of [['desktop',1280,850],['mobile',390,844]]){
  const page=await browser.newPage({viewport:{width,height}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/api/auth/me',route=>route.fulfill({json:{authenticated:true,id:'layout-user',role:'admin',csrfToken:'test-token'}}));
  await page.route('**/api/creation/projects/layout-check',route=>route.fulfill({json:data}));
  await page.route('**/api/creation/projects/layout-check/cover**',route=>route.fulfill({status:200,contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="#e9e5ff"/></svg>'}));
  await page.goto(origin+'/');await page.waitForFunction(()=>window.creationReady===true);await page.evaluate(()=>window.creationOpenProject('layout-check'));
  await page.locator('.generation-state.is-failed').waitFor();
  assert.equal(await page.locator('.original-prompt-card').evaluate(el=>el.open),false);
  assert.equal(await page.locator('.task-contract-item').count(),3);
  assert.equal(await page.locator('.task-contract-item').nth(0).evaluate(el=>el.open),true);
  assert.equal(await page.locator('.task-contract-item').nth(1).evaluate(el=>el.open),false);
  assert.match(await page.locator('.generation-state').innerText(),/AI 请求超时/);
  assert.match(await page.locator('.creation-steps').innerText(),/生成未完成/);
  assert.doesNotMatch(await page.locator('.creation-steps [aria-current="step"]').innerText(),/试玩/);
  const layout=await page.evaluate(()=>({scrollWidth:document.documentElement.scrollWidth,innerWidth,noticeTop:document.querySelector('.generation-state').getBoundingClientRect().top,planTop:document.querySelector('.task-plan').getBoundingClientRect().top,scrollHeight:document.documentElement.scrollHeight}));
  console.log(name,JSON.stringify(layout));
  assert.ok(layout.scrollWidth<=layout.innerWidth,`${name}: horizontal overflow ${JSON.stringify(layout)}`);
  assert.ok(layout.noticeTop<height,`${name}: error status outside initial viewport`);
  assert.ok(layout.planTop<height+200,`${name}: task plan too far below the fold`);
  assert.deepEqual(errors,[]);
  await page.screenshot({path:`${out}/${name}.png`,fullPage:true});
  await page.close();
 }
}finally{await browser.close()}
