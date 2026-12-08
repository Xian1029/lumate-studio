// Deterministic local model stub; no billable model calls. Uses only the isolated test DB.
import assert from 'node:assert/strict';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import pg from 'pg';
import {chromium} from 'playwright';
const e=Object.fromEntries((await readFile('/private/tmp/lumate-studio-v061.env','utf8')).split('\n').filter(x=>x.includes('=')).map(x=>x.split(/=(.*)/s).slice(0,2)));
const database=`postgres://studio:${encodeURIComponent(e.POSTGRES_PASSWORD)}@127.0.0.1:55438/studio`,db=new pg.Client({connectionString:database});await db.connect();
const users=(await db.query("SELECT id,email,role FROM users WHERE active=true AND email NOT LIKE '%@integration.local' ORDER BY created_at")).rows,student=users.find(x=>x.role==='student'),teacher=users.find(x=>x.role==='teacher');assert.ok(student&&teacher);
const captured=[];let hold=false,release,started;
const model=http.createServer(async(req,res)=>{let raw='';for await(const part of req)raw+=part;const body=JSON.parse(raw),input=JSON.parse(body.messages[1].content);captured.push(input);const planet=input.focus?.selected_planet||'当前实验';const reply=()=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify({choices:[{message:{content:JSON.stringify({content:`当前选中的是${planet}，观察${planet}的外观与特点，你发现了什么？`,strategy:'观察'})}}],usage:{prompt_tokens:10,completion_tokens:10}}))};if(hold){hold=false;release=reply;started?.()}else reply()});
await new Promise(resolve=>model.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:4318',child=spawn(process.execPath,['build/server.js'],{env:{...process.env,DATABASE_URL:database,PORT:'4318',HOST:'127.0.0.1',AI_API_KEY:'local-test-model-only',AI_BASE_URL:`http://127.0.0.1:${model.address().port}`,AI_TIMEOUT_MS:'20000',AI_SETTINGS_FILE:'/private/tmp/studio-context-missing-'+randomUUID(),AI_SETTINGS_ENCRYPTION_KEY:'',INTEGRATION_MODE:'standalone',SESSION_COOKIE_SECURE:'false',LEARNING_HEARTBEAT_SECONDS:'1',LEARNING_LEASE_SECONDS:'3'},stdio:['ignore','pipe','pipe']});let log='';child.stdout.on('data',b=>log+=b);child.stderr.on('data',b=>log+=b);
let browser;await mkdir('test-artifacts/tutor-context',{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function call(path,{auth,method='GET',body,csrf=true}={}){const r=await fetch(origin+'/api'+path,{method,headers:{'Content-Type':'application/json',...(auth?{Cookie:auth.cookie,...(csrf?{'X-CSRF-Token':auth.csrf}:{})}:{})},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]}}
async function login(user){const r=await call('/auth/login',{method:'POST',body:{email:user.email,password:'test-only-password-0f2b8a41'}});assert.equal(r.status,200);return {cookie:r.cookie,csrf:r.data.csrfToken}}
async function session(auth){const r=await call('/learning/sessions',{auth,method:'POST',body:{assetId:'33333333-3333-4333-8333-333333333333'}});assert.equal(r.status,201);return r.data.id}
async function event(id,auth,type,payload){const r=await call(`/learning/sessions/${id}/events`,{auth,method:'POST',body:{eventKey:randomUUID(),type,payload}});assert.equal(r.status,202,JSON.stringify(r));return r}
try{
 for(let i=0;i<100;i++){try{if((await fetch(origin+'/health')).ok)break}catch{}await sleep(100);if(i===99)throw Error('test server did not start: '+log.slice(-300))}
 const own=await login(student),other=await login(teacher),id=await session(own);
 await event(id,own,'option_selected',{planet:'土星'});await event(id,own,'option_selected',{planet:'地球'});await event(id,own,'prediction_submitted',{planet:'地球',answer:'目前已知存在生命'});await event(id,own,'option_selected',{planet:'土星'});
 assert.equal((await call(`/learning/sessions/${id}/context`,{auth:own})).data.scene_state.selected_planet,'土星');
 assert.equal((await call(`/learning/sessions/${id}/tutor/hints`,{auth:own,method:'POST',body:{expectedPlanet:'地球'}})).status,409);assert.equal(captured.length,0);
 const hint=await call(`/learning/sessions/${id}/tutor/hints`,{auth:own,method:'POST',body:{expectedPlanet:'土星'}});assert.equal(hint.status,200);assert.equal(hint.data.context.planet,'土星');assert.match(hint.data.content,/土星/);assert.equal(captured.at(-1).predictions.length,0);
 assert.equal((await call(`/learning/sessions/${id}/tutor/history`,{auth:own})).data.items[0].context.planet,'土星');
 const before=(await db.query('SELECT (SELECT count(*) FROM interaction_events WHERE session_id=$1)::int AS events,(SELECT count(*) FROM tutor_interventions WHERE session_id=$1)::int AS hints',[id])).rows[0];
 assert.equal((await call(`/learning/sessions/${id}/tutor/history`,{auth:other,method:'DELETE',body:{}})).status,404);
 assert.equal((await call(`/learning/sessions/${id}/tutor/history`,{auth:own,method:'DELETE',body:{},csrf:false})).status,403);
 assert.equal((await call(`/learning/sessions/${id}/tutor/history`,{method:'DELETE',body:{}})).status,401);
 assert.equal((await call(`/learning/sessions/${id}/tutor/history`,{auth:own,method:'DELETE',body:{}})).status,200);
 assert.equal((await call(`/learning/sessions/${id}/tutor/history`,{auth:own})).data.items.length,0);
 const after=(await db.query('SELECT (SELECT count(*) FROM interaction_events WHERE session_id=$1)::int AS events,(SELECT count(*) FROM tutor_interventions WHERE session_id=$1)::int AS hints',[id])).rows[0];assert.deepEqual(after,before);
 const race=await session(own);await event(race,own,'option_selected',{planet:'火星'});
 hold=true;const ready=new Promise(r=>started=r),pending=call(`/learning/sessions/${race}/tutor/hints`,{auth:own,method:'POST',body:{expectedPlanet:'火星'}});await ready;
 await call(`/learning/sessions/${race}/tutor/history`,{auth:own,method:'DELETE',body:{}});release();assert.equal((await pending).status,409);
 assert.equal((await call(`/learning/sessions/${race}/tutor/history`,{auth:own})).data.items.length,0);assert.equal((await db.query('SELECT status FROM ai_usage_records WHERE session_id=$1',[race])).rows[0].status,'discarded');
 console.log('PASS: 最新行星上下文、旧预测隔离、清空权限/CSRF、学习记录及额度保留、生成中清空无旧回复回写');
 const uiSession=await session(own);
 browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});const page=await browser.newPage({viewport:{width:1280,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin);await page.locator('nav [data-page=login]').click();await page.locator('#login-email').fill(student.email);await page.locator('#login-password').fill('test-only-password-0f2b8a41');await page.locator('.login-submit').click();await page.locator('#account').getByText('已登录').waitFor();await page.goto(origin+'/?test='+uiSession+'#session/'+uiSession);await page.locator('#planetSelect').waitFor();
 const hintUI=async()=>{const response=page.waitForResponse(r=>r.url().endsWith('/tutor/hints'));await page.locator('#hint').click();const r=await response;assert.equal(r.status(),200,await r.text());await page.waitForFunction(()=>!document.querySelector('#hint').disabled)};
 await page.locator('#planetSelect').selectOption('地球');await page.locator('[data-answer="目前已知存在生命"]').click();await page.locator('#submit').click();await page.locator('#status.good').waitFor();await hintUI();
 await sleep(3100);hold=true;const switchedReady=new Promise(r=>started=r),oldHint=hintUI();await switchedReady;await page.locator('#planetSelect').selectOption('土星');release();await oldHint;assert.doesNotMatch(await page.locator('#tutorCurrent').innerText(),/地球/);assert.match(await page.locator('#tutorStatus').innerText(),/较早对话/);
 await page.locator('#planetSelect').selectOption('土星');await page.locator('#planetSelect').selectOption('地球');await page.locator('#planetSelect').selectOption('土星');await sleep(3100);await hintUI();assert.match(await page.locator('#tutorFocus').innerText(),/土星/);assert.match(await page.locator('#tutorCurrent').innerText(),/土星/);assert.doesNotMatch(await page.locator('#tutorCurrent').innerText(),/地球/);assert.equal(await page.locator('#tutorOlder').getAttribute('open'),null);
 for(const question of ['怎样观察行星环？','还可以比较哪些特点？']){await sleep(3100);await page.locator('#question').fill(question);const r=page.waitForResponse(r=>r.url().endsWith('/tutor/messages'));await page.locator('#askForm button').click();assert.equal((await r).status(),200);await page.waitForFunction(()=>!document.querySelector('#hint').disabled)}
 assert.ok(captured.at(-1).dialogue.length>0,'同一行星的追问携带近期对话');assert.ok(captured.at(-1).dialogue.every(m=>!m.content.includes('地球')),'其他行星的旧对话不进入当前模型上下文');
 assert.equal(await page.locator('#tutorCurrent .bubble').count(),4);assert.ok(await page.locator('#tutorOlder .bubble').count()>=2);assert.ok((await page.locator('#tutorCurrent').boundingBox()).height<=361);
 await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:'test-artifacts/tutor-context/desktop-current-saturn.png',fullPage:true});await page.setViewportSize({width:390,height:844});await page.locator('.tutor-panel').scrollIntoViewIfNeeded();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);await page.screenshot({path:'test-artifacts/tutor-context/mobile-conversation.png'});
 const countBefore=await page.locator('#tutorHistory .bubble').count();await page.locator('#clearTutor').click();await page.getByRole('dialog').getByRole('button',{name:'取消',exact:true}).click();assert.equal(await page.locator('#tutorHistory .bubble').count(),countBefore);
 await sleep(3100);hold=true;const uiReady=new Promise(r=>started=r);await page.locator('#hint').click();await uiReady;
 await page.locator('#clearTutor').click();await page.getByRole('dialog').getByRole('button',{name:'确认清空',exact:true}).click();release();await page.locator('#tutorStatus').getByText(/对话已清空/).waitFor();assert.equal(await page.locator('#tutorHistory .bubble').count(),0);assert.equal(await page.locator('#clearTutor').isDisabled(),true);
 await page.reload();await page.locator('#planetSelect').waitFor();await page.locator('#tutorCurrent').getByText(/点击/).waitFor();assert.equal(await page.locator('#planetSelect').inputValue(),'土星');assert.equal(await page.locator('#tutorHistory .bubble').count(),0);await sleep(3500);await page.locator('#finish').click();await page.getByRole('heading',{name:/学习反馈/}).waitFor();const report=(await call(`/learning/sessions/${uiSession}/report`,{auth:own})).data;assert.equal(report.result.facts.correct,1);assert.equal(report.result.rule.taskCompleted,true);assert.match(await page.locator('#view').innerText(),/导师对话已清空/);assert.deepEqual(errors,[]);
 await writeFile('test-artifacts/tutor-context/result.json',JSON.stringify({model:'local deterministic mock',apiSession:id,inFlightClearSession:race,browserSession:uiSession,context:'土星',multiTurnCurrentLimit:4,clearPersisted:true,learningEvidencePreserved:true,permissions:true,inFlightDiscarded:true,pageErrors:errors},null,2));console.log('PASS: 浏览器重复切换行星、即时提示、四条当前消息/折叠历史、手机布局、取消清空/确认清空、刷新及学习报告');
}finally{if(browser)await browser.close();child.kill('SIGTERM');if(child.exitCode===null)await new Promise(r=>child.once('exit',r));model.closeAllConnections();await new Promise(r=>model.close(r));await db.end()}
