// Regression: a verdict from one task must not remain after selecting another task.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {browserPath,localOrigin as origin} from './helpers/local-docker.mjs';
const browser=await chromium.launch({headless:true,executablePath:browserPath});
try{
 const page=await browser.newPage();await page.goto(origin);
 await page.evaluate(async()=>{
  const {renderCourseware}=await import('/courseware-player.js');
  document.querySelector('#view').innerHTML='<p id="status"></p><div id="verdict-test"></div>';
  const module={id:'demo',title:'测试页',goal:'测试反馈',html:'<div>测试互动</div>',css:'',js:"Studio.render('<div>测试互动</div>')",checks:[]};
  const task=(id,prompt)=>({id,prompt,kind:'choice',value:0,choices:['是','否'],answer:'是',explanation:'根据观察作答。'});
  const showMessage=(text,ok=false)=>{const el=document.querySelector('#status');el.textContent=text;el.className=ok?'good':'error'};
  renderCourseware({root:document.querySelector('#verdict-test'),asset:{definition:{courseware:{modules:[module]},parameters:{},board:{tasks:[task('one','第一题'),task('two','第二题')]}}},params:{},event:async()=>({}),submit:async()=>showMessage('判断正确！结合图形和参照点，说说数值变化的含义。',true),message:showMessage});
 });
 await page.locator('#status').waitFor();await page.locator('[data-answer-field] select').selectOption('是');await page.locator('[data-courseware-answer]').evaluate(form=>form.requestSubmit());await page.waitForFunction(()=>document.querySelector('#status').classList.contains('good'));
 assert.match(await page.locator('#status').textContent(),/判断正确/);
 await page.locator('[data-task]').selectOption('two');
 await page.waitForFunction(()=>document.querySelector('#status').textContent===''&&!document.querySelector('#status').classList.contains('good'));
 assert.equal(await page.locator('[data-task-prompt]').textContent(),'第二题');
 await page.locator('[data-task]').selectOption('one');
 await page.waitForFunction(()=>document.querySelector('#status').textContent==='');
 console.log(JSON.stringify({checks:['答对后切换下一题立即清除旧判定','返回已答题目不会恢复旧判定'],status:await page.locator('#status').textContent()}));
}finally{await browser.close()}
