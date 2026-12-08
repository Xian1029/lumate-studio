// Idempotent local repair for the reviewed 春 reading asset. Defaults to preview; --apply is scoped to the named asset and two active textbook chapters.
import {execFileSync} from 'node:child_process';
const apply=process.argv.includes('--apply');
const assetId='d1cde97d-0102-462d-b5dc-4797b52fcc54';
const labels=['春草图景物特点','春花图修辞赏析','春风图多感官描写','春雨图意境理解','迎春图情感体会'];
const targets=[{course:'b54e2a87-d94f-48b3-b58b-162632e6761b',chapter:'51b153c5-6081-464f-b903-a3f7a4289c51'},{course:'43582d59-eddb-429f-bbcd-bd899501ccf9',chapter:'6ba0de04-1765-4336-9dc6-871695d86745'}];
const cf=['compose','--env-file','.local/combined/compose.env','-f','compose.yaml','-f','compose.integrated.yaml'];
const exec=(service,cmd,input)=>execFileSync('docker',[...cf,'exec','-T',service,...cmd],{input,encoding:'utf8'}).trim();
const lumate=`import sqlite3,json,uuid,unicodedata
c=sqlite3.connect('/app/data/lumate.db');c.row_factory=sqlite3.Row
targets=${JSON.stringify(targets)};apply=${apply?'True':'False'};out=[]
with c:
 for target in targets:
  course=c.execute("select id,name from courses where id=? and status='ACTIVE' and deleted_at is null",(target['course'],)).fetchone()
  chapter=c.execute("select id,title,content from course_content_tree where id=? and course_id=?",(target['chapter'],target['course'])).fetchone()
  if not course or not chapter or chapter['title']!='1 春' or '朱自清' not in (chapter['content'] or ''):raise SystemExit('课程或课文正文核验失败')
  point=c.execute("select id,name,content_node_id from knowledge_nodes where course_id=? and name='春'",(target['course'],)).fetchone()
  if point and point['content_node_id']!=target['chapter']:raise SystemExit('已有“春”节点属于其他章节')
  pid=point['id'] if point else str(uuid.uuid4())
  if not point and apply:c.execute('insert into knowledge_nodes(id,course_id,name,description,content_node_id,metadata) values(?,?,?,?,?,?)',(pid,target['course'],'春','对应课文《春》的阅读理解与五幅画卷内容；节点创建不代表学生已掌握。',target['chapter'],json.dumps({'source':'reviewed_spring_reading_match_repair','mastery_inferred':False})))
  out.append({'course':course['name'],'course_id':target['course'],'chapter_id':target['chapter'],'point_id':pid,'action':'exists' if point else ('created' if apply else 'would_create')})
print(json.dumps(out,ensure_ascii=False))`;
const nodes=JSON.parse(exec('lumate_api',['python','-'],lumate));
const studio=`import pg from 'pg';import {randomUUID} from 'node:crypto';
const db=new pg.Client({connectionString:process.env.DATABASE_URL});await db.connect();try{const labels=${JSON.stringify(labels)},nodes=${JSON.stringify(nodes)},apply=${apply};await db.query('BEGIN');
const a=(await db.query("select a.id,a.title,a.subject,a.grade,a.status,a.deleted_at,a.knowledge_point_ids,v.definition from assets a join asset_versions v on v.asset_id=a.id and v.version=a.current_version where a.id=$1",[${JSON.stringify(assetId)}])).rows[0];
if(!a||a.deleted_at||a.status!=='published'||a.subject!=='语文'||a.title!=='《春》五幅画卷·阅读理解闯关'||JSON.stringify([...a.knowledge_point_ids].sort())!==JSON.stringify([...labels].sort()))throw Error('Studio课件信息与审核清单不一致');
if(!a.definition?.learning_tasks?.length&&!a.definition?.questions?.length)throw Error('课件缺少有效学习任务');
const mappings=[];for(const n of nodes){for(const label of labels){const lp=(await db.query('select id from knowledge_points where subject=$1 and label=$2',['语文',label])).rows[0];if(!lp)throw Error('本地知识点不存在：'+label);if(apply)await db.query("insert into external_knowledge_mappings(mapping_id,external_platform,external_course_id,external_chapter_id,external_knowledge_point_id,local_knowledge_point_id,mapping_type,mapping_status,verified_at) values($1,'lumate-combined-local',$2,$3,$4,$5,'manual','verified',now()) on conflict(external_platform,external_course_id,external_chapter_id,external_knowledge_point_id,local_knowledge_point_id) do update set mapping_status='verified',verified_at=now(),updated_at=now()",[randomUUID(),n.course_id,n.chapter_id,n.point_id,lp.id]);mappings.push({course:n.course,chapter:n.chapter_id,externalPoint:n.point_id,localLabel:label})}}
if(apply)await db.query('commit');else await db.query('rollback');console.log(JSON.stringify({asset:a.title,labels,mappings,applied:apply}))}catch(e){await db.query('rollback');throw e}finally{await db.end()}`;
console.log(exec('web',['node','--input-type=module'],studio));
