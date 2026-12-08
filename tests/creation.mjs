import assert from 'node:assert/strict';import pg from 'pg';
const db=new pg.Client({connectionString:process.env.DATABASE_URL});await db.connect();const users=(await db.query("SELECT email,role FROM users WHERE role IN ('admin','student') ORDER BY created_at")).rows;
async function call(path,{method='GET',body,auth}={}){const r=await fetch('http://127.0.0.1:4317/api'+path,{method,headers:{'Content-Type':'application/json',...(auth?{Cookie:auth.cookie,'X-CSRF-Token':auth.csrf}:{})},body:body?JSON.stringify(body):undefined});const raw=await r.text();let data;try{data=JSON.parse(raw)}catch{data={raw:raw.slice(0,300)}}return {status:r.status,data,cookie:r.headers.get('set-cookie')?.split(';')[0]}}
async function login(email){const r=await call('/auth/login',{method:'POST',body:{email,password:'test-only-password-0f2b8a41'}});assert.equal(r.status,200);return {cookie:r.cookie,csrf:r.data.csrfToken}}
const admin=await login(users.find(x=>x.role==='admin').email),student=await login(users.find(x=>x.role==='student').email);
let r=await call('/creation/projects',{method:'POST',auth:student,body:{prompt:'制作一个四道题的分数比较闯关小游戏，调整两个分数进行预测。',source:'TEMPLATE',type:'fraction'}});assert.equal(r.status,201);assert.equal(r.data.source,'TEMPLATE');const id=r.data.id;assert.equal(r.data.plan.taskCount,4);
r=await call(`/creation/projects/${id}/generate`,{method:'POST',auth:student,body:{expectedPlanVersion:1}});assert.equal(r.status,202);const job=r.data.job_id;
for(let i=0;i<30;i++){r=await call('/creation/jobs/'+job,{auth:student});if(['SUCCEEDED','FAILED'].includes(r.data.status))break;await new Promise(resolve=>setTimeout(resolve,100))}assert.equal(r.data.status,'SUCCEEDED',JSON.stringify(r.data));
r=await call('/creation/projects/'+id,{auth:student});assert.equal(r.data.versions[0].definition.definition.constraints.taskCount,4);assert.notEqual(r.data.versions[0].definition.title,'分数大小比较');
r=await call(`/creation/projects/${id}/preview/evaluate`,{method:'POST',auth:student,body:{a:2,b:3,c:3,d:5,prediction:'左边更大'}});assert.equal(r.data.result,'correct');
r=await call(`/creation/projects/${id}/modify`,{method:'POST',auth:student,body:{instruction:'把分数比较改为六道题',expectedVersion:1}});assert.equal(r.status,200);assert.equal(r.data.version,2);assert.equal(r.data.asset.definition.constraints.taskCount,6);
r=await call(`/creation/projects/${id}/restore`,{method:'POST',auth:student,body:{version:1,expectedVersion:2}});assert.equal(r.status,200);assert.equal(r.data.version,3);
r=await call(`/creation/projects/${id}/submit-review`,{method:'POST',auth:student,body:{}});assert.equal(r.status,200);const reviewId=r.data.review_id;
r=await call('/creation/reviews',{auth:admin});assert.ok(r.data.items.some(x=>x.id===reviewId));
r=await call(`/creation/reviews/${reviewId}/decision`,{method:'POST',auth:admin,body:{decision:'approved'}});assert.equal(r.status,200,JSON.stringify(r));const assetId=r.data.asset_id;
r=await call('/assets/'+assetId);assert.equal(r.status,200);assert.equal(r.data.definition.constraints.taskCount,4);
r=await call('/learning/sessions',{method:'POST',auth:student,body:{assetId}});assert.equal(r.status,201);const session=r.data.id;
r=await call(`/learning/sessions/${session}/events`,{method:'POST',auth:student,body:{eventKey:'new-work-1',type:'prediction_submitted',payload:{a:2,b:3,c:3,d:5,prediction:'左边更大'}}});assert.equal(r.data.evaluation.result,'correct');
r=await call(`/learning/sessions/${session}/complete`,{method:'POST',auth:student,body:{}});assert.equal(r.status,200);
const count=await db.query('SELECT count(*)::int AS n FROM asset_publication_records WHERE project_id=$1',[id]);assert.equal(count.rows[0].n,1);await db.end();console.log('PASS: 模板创作、任务、局部修改、恢复、预览、审核、公开学习与持久化');
