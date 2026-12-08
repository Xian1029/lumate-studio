// Reviewed, idempotent local repair. Preview is read-only; --apply writes only the named asset and 1.2 chapter mapping.
import {execFileSync} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';

const apply=process.argv.includes('--apply');
const assetId='89770e8f-e208-4653-9217-cf88cab960fb';
const projectId='fb26d5dc-4402-44c8-b5f7-db77c5b41aba';
const courseId='52cec3c6-0081-44b8-bace-c0e4fe371edf';
const chapterId='5d287de8-357a-4288-ac9c-50d3e9c030c6';
const expected=['数轴','有理数大小比较','分数与小数的等值表示'];
const compose=['compose','--env-file','.local/combined/compose.env','-f','compose.yaml','-f','compose.integrated.yaml'];
function container(service,command,input){return execFileSync('docker',[...compose,'exec','-T',service,...command],{input,encoding:'utf8'}).trim()}
const inspectStudio=`import pg from 'pg';import {creationKnowledgePoints} from './build/creation-knowledge.js';
const db=new pg.Client({connectionString:process.env.DATABASE_URL});await db.connect();try{
 const q=await db.query("SELECT a.id,a.title,a.subject,a.type,a.status,a.deleted_at,a.knowledge_point_ids,v.definition,p.id project_id,p.user_prompt FROM assets a JOIN asset_versions v ON v.asset_id=a.id AND v.version=a.current_version JOIN creation_projects p ON p.published_asset_id=a.id WHERE a.id=$1 AND p.id=$2",[${JSON.stringify(assetId)},${JSON.stringify(projectId)}]);
 const a=q.rows[0];if(!a||a.deleted_at||a.status!=='published'||a.type!=='interactive'||a.subject!=='数学'||a.title!=='数轴上的有理数大小比较'||!/数轴/.test(a.user_prompt)||!/比较/.test(a.user_prompt))throw Error('目标作品证据不符，停止修复');
 const tags=creationKnowledgePoints({type:a.type,knowledgePointIds:a.knowledge_point_ids,board:a.definition.board});
 if(JSON.stringify(tags)!==JSON.stringify(${JSON.stringify(expected)}))throw Error('实际任务知识点与审核清单不一致：'+JSON.stringify(tags));
 console.log(JSON.stringify({assetId:a.id,title:a.title,previousTags:a.knowledge_point_ids,tags}));
}finally{await db.end()}`;
const studio=JSON.parse(container('web',['node','--input-type=module'],inspectStudio));
const lumateProgram=`import sqlite3,json,uuid,unicodedata
c=sqlite3.connect('/app/data/lumate.db');c.row_factory=sqlite3.Row
course_id=${JSON.stringify(courseId)};chapter_id=${JSON.stringify(chapterId)};labels=${JSON.stringify(expected,undefined,0)};apply=${apply?'True':'False'}
chapter=c.execute("SELECT t.id,t.title,t.content FROM course_content_tree t JOIN courses co ON co.id=t.course_id WHERE t.id=? AND t.course_id=? AND co.status='ACTIVE' AND co.deleted_at IS NULL",(chapter_id,course_id)).fetchone()
if not chapter or chapter['title']!='1.2 有理数及其大小比较':raise SystemExit('Lumate 1.2 章节证据不符')
content=unicodedata.normalize('NFKC',chapter['content'] or '')
if not all(term in content for term in ['有理数','数轴','大小比较']):raise SystemExit('Lumate 1.2 正文证据不足')
result=[]
with c:
 for label in labels:
  row=c.execute('SELECT id,content_node_id FROM knowledge_nodes WHERE course_id=? AND name=?',(course_id,label)).fetchone()
  if row and row['content_node_id']!=chapter_id:raise SystemExit('已有同名知识点属于其他章节：'+label)
  point_id=row['id'] if row else str(uuid.uuid4())
  if not row and apply:
   c.execute('INSERT INTO knowledge_nodes(id,course_id,name,description,content_node_id,metadata) VALUES(?,?,?,?,?,?)',(point_id,course_id,label,'基于1.2正文及已发布数轴课件审核登记；不代表学生已掌握。',chapter_id,json.dumps({'source':'reviewed_rational_number_line_repair','mastery_inferred':False})))
  result.append({'id':point_id,'name':label,'action':'existing' if row else ('created' if apply else 'would_create')})
print(json.dumps(result,ensure_ascii=False))`;
const nodes=JSON.parse(container('lumate_api',['python','-'],lumateProgram));
const repairStudio=`import pg from 'pg';import {randomUUID} from 'node:crypto';import {creationKnowledgePoints} from './build/creation-knowledge.js';
const db=new pg.Client({connectionString:process.env.DATABASE_URL});await db.connect();try{
 const nodes=${JSON.stringify(nodes)},expected=${JSON.stringify(expected)},apply=${apply};
 await db.query('BEGIN');
 const q=await db.query("SELECT a.*,v.definition,p.id project_id,p.user_prompt FROM assets a JOIN asset_versions v ON v.asset_id=a.id AND v.version=a.current_version JOIN creation_projects p ON p.published_asset_id=a.id WHERE a.id=$1 AND p.id=$2 FOR UPDATE OF a",[${JSON.stringify(assetId)},${JSON.stringify(projectId)}]);
 const a=q.rows[0];if(!a||a.deleted_at||a.status!=='published'||a.type!=='interactive'||a.subject!=='数学'||a.title!=='数轴上的有理数大小比较'||!/数轴/.test(a.user_prompt)||!/比较/.test(a.user_prompt))throw Error('目标作品已变化，停止修复');
 const tags=creationKnowledgePoints({type:a.type,knowledgePointIds:a.knowledge_point_ids,board:a.definition.board});if(JSON.stringify(tags)!==JSON.stringify(expected))throw Error('任务标签已变化，停止修复');
 if(apply){
  let changed=false;
  if(JSON.stringify(a.knowledge_point_ids)!==JSON.stringify(tags)){await db.query('UPDATE assets SET knowledge_point_ids=$2,updated_at=now() WHERE id=$1',[a.id,tags]);changed=true}
  for(const node of nodes){
   const point=(await db.query('SELECT id FROM knowledge_points WHERE subject=$1 AND label=$2',[a.subject,node.name])).rows[0];
   if(!point)throw Error('本地知识点缺失：'+node.name);
   const mapping=await db.query("INSERT INTO external_knowledge_mappings(mapping_id,external_platform,external_course_id,external_chapter_id,external_knowledge_point_id,local_knowledge_point_id,mapping_type,mapping_status,verified_at) VALUES($1,'lumate-combined-local',$2,$3,$4,$5,'manual','verified',now()) ON CONFLICT(external_platform,external_course_id,external_chapter_id,external_knowledge_point_id,local_knowledge_point_id) DO UPDATE SET mapping_status='verified',verified_at=now(),updated_at=now() WHERE external_knowledge_mappings.mapping_status<>'verified' RETURNING mapping_id",[randomUUID(),${JSON.stringify(courseId)},${JSON.stringify(chapterId)},node.id,point.id]);if(mapping.rowCount)changed=true;
  }
  if(changed)await db.query('INSERT INTO audit_logs(id,actor_id,action,target_id) VALUES($1,NULL,$2,$3)',[randomUUID(),'integration.reviewed_rational_number_line_repair',a.id]);
  await db.query('COMMIT');
 }else await db.query('ROLLBACK');
 console.log(JSON.stringify({assetId:a.id,tags,mappings:nodes.map(n=>({chapterId:${JSON.stringify(chapterId)},...n})),applied:apply}));
}catch(e){await db.query('ROLLBACK');throw e}finally{await db.end()}`;
const result=JSON.parse(container('web',['node','--input-type=module'],repairStudio));
await mkdir('test-artifacts/knowledge-matching',{recursive:true});
await writeFile(`test-artifacts/knowledge-matching/rational-number-line-${apply?'applied':'preview'}.json`,JSON.stringify({before:studio,...result},null,2)+'\n');
console.log(JSON.stringify(result,null,2));
