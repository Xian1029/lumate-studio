// Real local AI/API acceptance. Creates private example projects, never publishes automatically.
import {execFileSync} from 'node:child_process';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {evalExpr,signOf} from '../build/graphic-engine.js';
const origin='http://127.0.0.1:4320',out=process.env.COURSEWARE_E2E_OUT||'test-artifacts/courseware-upgrade';
await mkdir(out,{recursive:true});
const auth=JSON.parse(execFileSync('docker',['exec','-i','lumate-studio-web-1','node','--input-type=module'],{encoding:'utf8',input:"import pg from 'pg';import {randomUUID,randomBytes,createHash} from 'node:crypto';const db=new pg.Pool({connectionString:process.env.DATABASE_URL});const u=(await db.query(\"SELECT id FROM users WHERE role='admin' AND active=true ORDER BY created_at LIMIT 1\")).rows[0];const id=randomUUID(),token=randomBytes(32).toString('hex'),csrf=randomBytes(24).toString('hex');await db.query(\"INSERT INTO sessions(id,user_id,token_hash,csrf_token,expires_at) VALUES($1,$2,$3,$4,now()+interval '2 hours')\",[id,u.id,createHash('sha256').update(token).digest('hex'),csrf]);console.log(JSON.stringify({id,token,csrf}));await db.end();"}));
const browser=await chromium.launch({headless:true,executablePath:'/Users/xian/Library/Caches/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell'});
const context=await browser.newContext({viewport:{width:1280,height:1000}});await context.addCookies([{name:'studio_session',value:auth.token,url:origin}]);
const cases=[
 ['rational','有理数大小比较：同一动态数轴上两个数字小球可以拖拽，实时显示数值和大于、小于、等于关系。包括正数、负数、零、小数。提供随机互动练习、正确错误反馈、重置。一页，初中一年级。'],
 ['triangle','三角形内角和：三个顶点可以自由拖拽，实时计算并显示三个内角和内角和，支持锐角、直角、钝角形状，拒绝退化。按钮将三个角移动拼成平角解释180度。一个页面，初中。'],
 ['spring','朱自清《春》互动阅读：使用原创概述，不摘抄未提供的原文。春草、春花、春风、春雨四场景可点击探索，景物与比喻、拟人等修辞作用关联，文章结构探索与阅读判断。两页，七年级。'],
 ['lever','杠杆平衡：支点位置可调，两边重物可以拖动，力和力臂可调，力矩实时计算，杠杆按力矩差倾斜，展示平衡条件。自主实验加判断，一页，初中。'],
 ['solar','太阳系探索：行星运动动画，速度可调，点击行星介绍，暂停、重置，标注大小距离速度均简化处理，提供行星知识挑战。小学高年级。'],
 ['open','学生创意：做一个可以自定义两种颜色扇区比例的幸运转盘概率实验，滑块改变绿色区域占比，可以连续抽取并比较实测频率与理论概率，保留历史试验条形图。能清零重新探索，一页，初中。']
];
let existing={};if(process.argv.includes('--resume'))try{existing=JSON.parse(await readFile(out+'/live-results.json','utf8'))}catch{}
const reused=process.argv.includes('--reuse-existing')?JSON.parse(await readFile('test-artifacts/courseware-upgrade/live-results.json','utf8')):{results:[]};
const results=existing.results||[];const selected=process.argv.find(x=>x.startsWith('--case='))?.slice(7);
async function call(path,method='GET',data){const response=await context.request.fetch(origin+'/api'+path,{method,headers:{'X-CSRF-Token':auth.csrf},data,timeout:220000});const json=await response.json();if(!response.ok())throw Error(response.status()+': '+JSON.stringify(json));return json}
try{
 const caps=await call('/creation/capabilities');if(!caps.aiAvailable)throw Error('本地未配置真实AI服务');
 for(const [name,prompt]of cases){if(selected&&selected!==name)continue;if(process.argv.includes('--resume')&&results.find(x=>x.name===name&&x.success))continue;const started=Date.now(),result={name,prompt,realAi:true,success:false};try{
  const fresh=process.argv.find(x=>x.startsWith('--fresh='))?.slice(8).split(',')||[];let id=fresh.includes(name)?undefined:(existing.results?.find(x=>x.name===name)?.projectId||reused.results?.find(x=>x.name===name)?.projectId);
  if(!id){const created=await call('/creation/projects','POST',{prompt,source:'REAL_AI',outputMode:'courseware',type:'auto'});id=created.id;}
  result.projectId=id;const project=await call('/creation/projects/'+id);result.engine=project.plans[0].plan.runtime?.engine||'standard';await writeFile(out+'/'+name+'-plan.json',JSON.stringify(project.plans[0].plan,null,2));
  let status=project.project.status;
  if(!['PREVIEW_READY','UNDER_REVIEW','PUBLISHED'].includes(status)){const job=await call('/creation/projects/'+id+'/generate','POST',{expectedPlanVersion:project.plans[0].version});for(let i=0;i<260;i++){await new Promise(r=>setTimeout(r,1500));const j=await call('/creation/jobs/'+job.job_id);status=j.status;if(['FAILED','INTERRUPTED','CANCELLED'].includes(j.status))throw Error(j.error_code);if(j.status==='SUCCEEDED')break;}if(status!=='SUCCEEDED')throw Error('验收等待超时');}
  const data=await call('/creation/projects/'+id),asset=data.versions[0].definition;await writeFile(out+'/'+name+'-asset.json',JSON.stringify(asset,null,2));result.moduleCount=asset.definition.courseware?.modules.length||0;result.browserVerified=asset.definition.courseware?.verification||null;
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(origin);await page.waitForFunction(()=>typeof window.creationOpenProject==='function');await page.evaluate(id=>window.creationOpenProject(id),id);await page.locator('#playCreation').click();await page.locator('#stage').waitFor();
  if(asset.definition.courseware){await page.waitForFunction(()=>document.querySelector('[data-runtime-status]')?.textContent==='',{},{timeout:12000});for(const width of[1280,768,390]){await page.setViewportSize({width,height:1000});await page.screenshot({path:out+'/'+name+'-'+width+'.png',fullPage:true});if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2))throw Error(width+'宽度页面溢出');}}
  else for(const width of[1280,768,390]){await page.setViewportSize({width,height:1000});await page.screenshot({path:out+'/'+name+'-'+width+'.png',fullPage:true});if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2))throw Error(width+'宽度页面溢出');}
  if(asset.definition.courseware){if(asset.definition.board.animation)throw Error('自由课件混入了独立动画时间轴');for(let i=1;i<asset.definition.courseware.modules.length;i++){await page.locator('[data-module="'+i+'"]').click();await page.waitForFunction(()=>document.querySelector('[data-runtime-status]')?.textContent==='',{},{timeout:10000});await page.screenshot({path:out+'/'+name+'-page-'+(i+1)+'.png',fullPage:true});}}
  const parameters=Object.fromEntries(Object.entries(asset.definition.parameters).map(([k,p])=>[k,p.default]));let checked=0;
  if(asset.definition.courseware)for(const task of asset.definition.board.tasks){const values={...parameters};for(const[k,v]of Object.entries(task.ready||{}))values[k]=Math.max(v.min,Math.min(v.max,values[k]));const value=evalExpr(task.value,values),answer=task.kind==='choice'?task.answer:task.kind==='compare'?(value>evalExpr(task.right,values)?'大于':value<evalExpr(task.right,values)?'小于':'等于'):task.kind==='sign'?({positive:'正数',negative:'负数',zero:'0'})[signOf(value)]:String(value);const evaluation=await call('/creation/projects/'+id+'/preview/evaluate','POST',{...values,taskId:task.id,answer});if(evaluation.result!=='correct')throw Error('服务端评价未通过：'+JSON.stringify(evaluation));checked++;}result.serverAssessmentChecks=checked;
  if(errors.length)throw Error(errors.join(';'));await page.close();result.success=true;
 }catch(e){result.error=e.message}result.durationMs=Date.now()-started;const oldIndex=results.findIndex(x=>x.name===name);if(oldIndex>=0)results.splice(oldIndex,1);results.push(result);await writeFile(out+'/live-results.json',JSON.stringify({at:new Date().toISOString(),results},null,2));console.log(JSON.stringify(result));}
}finally{await browser.close();execFileSync('docker',['exec','-i','lumate-studio-web-1','node','--input-type=module'],{input:"import pg from 'pg';const db=new pg.Pool({connectionString:process.env.DATABASE_URL});await db.query('DELETE FROM sessions WHERE id=$1',['"+auth.id+"']);await db.end();"});}
if(results.some(x=>!x.success))process.exitCode=1;
