import {readFile,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const env=Object.fromEntries((await readFile('.local/combined/compose.env','utf8')).split('\n').filter(x=>x.includes('=')).map(x=>x.split(/=(.*)/s).slice(0,2)));
const args=['compose','--env-file','.local/combined/compose.env','-f','compose.yaml','-f','compose.integrated.yaml'];
const config={id:'lumate-combined-local',hash:createHash('sha256').update(env.COMBINED_CLIENT_SECRET).digest('hex'),suffix:env.COMBINED_CLIENT_SECRET.slice(-4)};
const program=`import pg from 'pg';const c=new pg.Client({connectionString:process.env.DATABASE_URL});await c.connect();const x=${JSON.stringify(config)};
await c.query("INSERT INTO integration_clients(id,name,secret_hash,secret_suffix,origin,webhook_url,return_urls,scopes) VALUES($1,'本地 Lumate',$2,$3,'http://127.0.0.1:3003','https://combined_gateway:4443/api/integrations/studio/v1/learning-results',ARRAY['http://127.0.0.1:3003/studio-return'],ARRAY['assets:read','launch:create','results:receive','sessions:read']) ON CONFLICT(id) DO UPDATE SET origin=EXCLUDED.origin,secret_hash=EXCLUDED.secret_hash,secret_suffix=EXCLUDED.secret_suffix,webhook_url=EXCLUDED.webhook_url,return_urls=EXCLUDED.return_urls",[x.id,x.hash,x.suffix]);await c.end();console.log('本地 Lumate 客户端已配置');`;
console.log(execFileSync('docker',[...args,'exec','-T','web','node','--input-type=module'],{input:program,encoding:'utf8'}).trim());
// 仅更新该本地客户端的导航目标，保留历史会话、评价和外发事件。
execFileSync('docker',[...args,'exec','-T','web','node','--input-type=module'],{input:"import pg from 'pg';const c=new pg.Client({connectionString:process.env.DATABASE_URL});await c.connect();await c.query(\"UPDATE integration_task_links SET return_target='http://127.0.0.1:3003/studio-return' WHERE client_id='lumate-combined-local' AND return_target='https://localhost:4443/studio-return'\");await c.end();",stdio:['pipe','pipe','pipe']});
if(process.argv.includes('--demo')){
 const file='.local/combined/demo.json';let fixture;
 try{fixture=JSON.parse(await readFile(file,'utf8'))}catch{
  const source=`import asyncio,json,uuid,secrets
from database import async_session
from models.user import User
from models.course import Course
from models.content import CourseContentTree
from models.knowledge_graph import KnowledgeNode
from models.learning_plan import LearningPlan
from models.learning_task import LearningTask
from services.auth.password import hash_password
async def run():
 ids={name:str(uuid.uuid4()) for name in ('user','course','chapter','point','plan','task')}
 password=secrets.token_urlsafe(24)
 username='studio_demo_'+secrets.token_hex(3)
 async with async_session() as db:
  db.add(User(id=uuid.UUID(ids['user']),username=username,name='本地集成演示学习者',role='student',hashed_password=hash_password(password),must_change_password=False))
  await db.flush()
  db.add(Course(id=uuid.UUID(ids['course']),user_id=uuid.UUID(ids['user']),name='Studio 分数互动演示',status='ACTIVE'))
  await db.flush()
  db.add(CourseContentTree(id=uuid.UUID(ids['chapter']),course_id=uuid.UUID(ids['course']),title='分数比较互动实验',content='通过互动课件完成同分母和异分母比较。',level=2,source_type='manual'))
  await db.flush()
  db.add(KnowledgeNode(id=uuid.UUID(ids['point']),course_id=uuid.UUID(ids['course']),name='分数大小比较',content_node_id=uuid.UUID(ids['chapter'])))
  await db.flush()
  db.add(LearningPlan(id=uuid.UUID(ids['plan']),user_id=uuid.UUID(ids['user']),course_id=uuid.UUID(ids['course']),title='Studio 互动演示计划',status='ACTIVE'))
  await db.flush()
  db.add(LearningTask(id=uuid.UUID(ids['task']),plan_id=uuid.UUID(ids['plan']),course_id=uuid.UUID(ids['course']),content_node_id=uuid.UUID(ids['chapter']),task_type='LEARN',title='完成分数比较互动实验',sequence=1,status='IN_PROGRESS'))
  await db.commit()
 print(json.dumps({**ids,'username':username,'password':password}))
asyncio.run(run())`;
  const output=execFileSync('docker',[...args,'exec','-T','lumate_api','python','-'],{input:source,encoding:'utf8'});fixture=JSON.parse(output.trim().split('\n').at(-1));await writeFile(file,JSON.stringify(fixture,null,2),{mode:0o600});
 }
 const mapping=`import pg from 'pg';import {randomUUID} from 'node:crypto';const c=new pg.Client({connectionString:process.env.DATABASE_URL});await c.connect();const f=${JSON.stringify({course:fixture.course,chapter:fixture.chapter,point:fixture.point})};
const kp=(await c.query("SELECT knowledge_point_id FROM asset_knowledge_links WHERE asset_id='11111111-1111-4111-8111-111111111111' LIMIT 1")).rows[0].knowledge_point_id;
await c.query("INSERT INTO external_knowledge_mappings(mapping_id,external_platform,external_course_id,external_chapter_id,external_knowledge_point_id,local_knowledge_point_id,mapping_type,mapping_status,verified_at) VALUES($1,'lumate-combined-local',$2,$3,$4,$5,'manual','verified',now()) ON CONFLICT DO NOTHING",[randomUUID(),f.course,f.chapter,f.point,kp]);await c.end();`;
 execFileSync('docker',[...args,'exec','-T','web','node','--input-type=module'],{input:mapping,stdio:['pipe','pipe','pipe']});
 console.log('演示账号、学习空间和显式知识点映射已就绪；凭证保存在 .local/combined/demo.json');
}
