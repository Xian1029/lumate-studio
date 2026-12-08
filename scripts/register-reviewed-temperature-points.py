"""Local, idempotent repair for reviewed positive/negative-number chapter content only.
Does not generate mastery, overwrite existing graph nodes, or edit chapter content.
"""
import sqlite3,json,uuid,unicodedata
c=sqlite3.connect('/app/data/lumate.db');c.row_factory=sqlite3.Row
chapters=c.execute("SELECT t.id,t.course_id,t.content FROM course_content_tree t JOIN courses c ON c.id=t.course_id WHERE c.status='ACTIVE' AND c.deleted_at IS NULL AND t.title='1.1 正数和负数'").fetchall()
changes=[]
with c:
 for chapter in chapters:
  content=unicodedata.normalize('NFKC',chapter['content'] or '')
  if not all(x in content for x in ['正数','负数','温度','既不是正数']):continue
  for label,description in [('正数','理解大于0的数及零上温度的表示。'),('负数','理解小于0的数及零下温度的表示。'),('零','理解0既不是正数也不是负数，并作为温度的分界点。')]:
   prior=c.execute('SELECT id,content_node_id FROM knowledge_nodes WHERE course_id=? AND name=?',(chapter['course_id'],label)).fetchone()
   if prior:
    # Never move an existing concept from another chapter or fill a user-cleared relation.
    changes.append({'name':label,'chapter_id':chapter['id'],'action':'preserved_existing'});continue
   point=str(uuid.uuid4());c.execute('INSERT INTO knowledge_nodes(id,course_id,name,description,content_node_id,metadata) VALUES(?,?,?,?,?,?)',(point,chapter['course_id'],label,description,chapter['id'],json.dumps({'source':'reviewed_temperature_registration_repair','evidence':'chapter definitions and zero-temperature examples','mastery_inferred':False})))
   changes.append({'id':point,'course_id':chapter['course_id'],'chapter_id':chapter['id'],'name':label,'action':'registered'})
print(json.dumps(changes,ensure_ascii=False))
