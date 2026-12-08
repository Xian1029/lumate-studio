import assert from 'node:assert/strict';
import pg from 'pg';
const db=new pg.Client({connectionString:process.env.DATABASE_URL});await db.connect();
const base='http://127.0.0.1:4317/api';
async function call(path,method='GET',body,auth){const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(auth?{Cookie:auth.cookie,'X-CSRF-Token':auth.csrf}:{})},body:body===undefined?undefined:JSON.stringify(body)});const data=await r.json();return {status:r.status,data,cookie:r.headers.get('set-cookie')?.split(';')[0]}}
try{
 const login=await call('/auth/login','POST',{email:'v041-teacher@example.test',password:'test-only-password-0f2b8a41'});assert.equal(login.status,200);const auth={cookie:login.cookie,csrf:login.data.csrfToken};
 for(const [type,prompt,instruction] of [['fraction','制作一个四关的分数大小比较互动游戏','把分数游戏改成六关'],['lever','制作杠杆平衡探索实验，可调节力和力臂','把右侧力臂默认值改成4并增加观察任务'],['solar','制作太阳系互动探索作品，可选择行星','修改行星选择与互动说明']]){
  let r=await call('/creation/projects','POST',{prompt,source:'REAL_AI',type},auth);assert.equal(r.status,201,JSON.stringify(r.data));const id=r.data.id;assert.equal(r.data.plan.type,type);
  r=await call(`/creation/projects/${id}/generate`,'POST',{expectedPlanVersion:1},auth);assert.equal(r.status,202,JSON.stringify(r.data));const job=r.data.job_id;
  for(let i=0;i<120;i++){await new Promise(resolve=>setTimeout(resolve,250));r=await call('/creation/jobs/'+job,'GET',undefined,auth);if(['SUCCEEDED','FAILED','INTERRUPTED'].includes(r.data.status))break}
  assert.equal(r.data.status,'SUCCEEDED',JSON.stringify(r.data));
  r=await call('/creation/projects/'+id,'GET',undefined,auth);assert.equal(r.data.versions[0].definition.type,type);assert.equal(r.data.versions[0].creation_source,'REAL_AI');
  r=await call(`/creation/projects/${id}/modify`,'POST',{instruction,expectedVersion:1},auth);assert.equal(r.status,200,JSON.stringify(r.data));assert.equal(r.data.version,2);
  const persisted=(await db.query('SELECT count(*)::int AS n FROM creation_versions WHERE project_id=$1',[id])).rows[0].n;assert.equal(persisted,2);
  console.log('PASS REAL_AI',type,'project',id);
 }
}finally{await db.end()}
