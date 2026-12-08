import assert from 'node:assert/strict';
import pg from 'pg';
import {randomUUID} from 'node:crypto';
import {writeFile,readFile} from 'node:fs/promises';
const db=new pg.Client({connectionString:process.env.DATABASE_URL});await db.connect();
const marker='test-artifacts/recovery-jobs.json';
try{
 if(process.argv[2]==='prepare'){
  const user=(await db.query("SELECT id FROM users WHERE role='student' ORDER BY created_at LIMIT 1")).rows[0];
  const jobs=[];
  for(const [source,status] of [['TEMPLATE','QUEUED'],['TEMPLATE','PROCESSING'],['REAL_AI','PROCESSING']]){
   const projectId=randomUUID(),jobId=randomUUID();
   await db.query("INSERT INTO creation_projects(id,owner_id,title,user_prompt,target_grade,subject,creation_type,status,creation_source) VALUES($1,$2,'恢复测试','创建分数比较互动课件','小学','数学','fraction','GENERATING',$3)",[projectId,user.id,source]);
   await db.query("INSERT INTO creation_plans(id,project_id,version,plan,source) VALUES($1,$2,1,$3,$4)",[randomUUID(),projectId,JSON.stringify({title:'恢复测试',description:'创建分数比较互动课件',type:'fraction',subject:'数学',grade:'小学',difficulty:'基础',learningObjectives:['比较分数'],knowledgePointIds:['分数'],interactions:['预测'],tasks:['分数比较'],components:['fraction_bar','choice'],limitations:[],taskCount:2,theme:'探索蓝'}),source]);
   await db.query("INSERT INTO creation_jobs(id,project_id,kind,status,source,user_id,input_version,lease_expires_at) VALUES($1,$2,'generate_interactive_asset',$3,$4,$5,1,now()-interval '1 minute')",[jobId,projectId,status,source,user.id]);jobs.push({jobId,status,source});
  }
  await writeFile(marker,JSON.stringify(jobs));console.log('PREPARED',jobs.length);
 }else{
  const jobs=JSON.parse(await readFile(marker,'utf8'));
  for(let i=0;i<40;i++){const rows=(await db.query('SELECT id,status FROM creation_jobs WHERE id=ANY($1)',[jobs.map(x=>x.jobId)])).rows;if(rows.filter(x=>x.status==='SUCCEEDED').length===2&&rows.some(x=>x.status==='INTERRUPTED'))break;await new Promise(r=>setTimeout(r,250))}
  const rows=(await db.query('SELECT id,status,attempts,error_code FROM creation_jobs WHERE id=ANY($1)',[jobs.map(x=>x.jobId)])).rows;
  assert.equal(rows.filter(x=>x.status==='SUCCEEDED').length,2);assert.equal(rows.filter(x=>x.status==='INTERRUPTED').length,1);assert.equal(rows.find(x=>x.status==='INTERRUPTED').attempts,0);
  console.log('PASS: 排队任务续跑，过期模板任务重试，已发出 AI 请求的任务标记中断且未自动重复付费');
 }
}finally{await db.end()}
