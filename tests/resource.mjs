import assert from 'node:assert/strict';import pg from 'pg';
const db=new pg.Client({connectionString:process.env.DATABASE_URL});await db.connect();const users=await db.query("SELECT email,role FROM users WHERE role IN ('admin','student') ORDER BY created_at");await db.end();const admin=users.rows.find(x=>x.role==='admin'),student=users.rows.find(x=>x.role==='student');assert.ok(admin&&student);
async function call(path,method='GET',body,auth){const r=await fetch('http://127.0.0.1:4317/api'+path,{method,headers:{'Content-Type':'application/json',...(auth?{Cookie:auth.cookie,'X-CSRF-Token':auth.csrf}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]}}
async function login(email){const r=await call('/auth/login','POST',{email,password:'test-only-password-0f2b8a41'});assert.equal(r.status,200);return {cookie:r.cookie,csrf:r.data.csrfToken}}
const a=await login(admin.email),u=await login(student.email);
const definition={scene:'fraction',components:[],parameters:{},constraints:{},interactions:[],learning_tasks:[],validation_rules:{},feedback_rules:{}};
const body={title:'测试课件',description:'资源接口测试',subject:'数学',grade:'小学',type:'fraction',knowledgePointIds:[],learningObjectives:['比较分数'],definition};
let r=await call('/assets','POST',body,u);assert.equal(r.status,403);
r=await call('/assets','POST',body,a);assert.equal(r.status,201);const id=r.data.id;
r=await call('/assets/'+id,'PATCH',{...body,title:'测试课件第二版'},a);assert.equal(r.status,200);assert.equal(r.data.version,2);
r=await call('/assets/'+id,'PATCH',body,u);assert.equal(r.status,403);
r=await call('/assets/'+id,'DELETE',undefined,a);assert.equal(r.status,200);
r=await call('/assets/'+id);assert.equal(r.status,404);
console.log('PASS: 资源创建、版本递增、学生禁止修改、软删除');
