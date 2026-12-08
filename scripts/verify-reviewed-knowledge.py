"""Read-only service verification. Uses each course's owner in the real context validator.
No user session token is created, no course/student data is printed or modified.
"""
import asyncio,json,uuid
from sqlalchemy import select
from database import async_session
from models.course import Course
from models.user import User
from models.content import CourseContentTree
from models.knowledge_graph import KnowledgeNode
from routers.studio_integration import list_assets,_validate_context
from fastapi import HTTPException
async def run():
 result=[]
 async with async_session() as db:
  rows=(await db.execute(select(KnowledgeNode,Course).join(Course,Course.id==KnowledgeNode.course_id).where(Course.status=='ACTIVE',Course.deleted_at.is_(None),KnowledgeNode.name.in_(['正数','负数','零'])))).all()
  for point,course in rows:
   owner=await db.get(User,course.user_id)
   if not point.content_node_id:continue
   data=await list_assets(course_id=course.id,chapter_id=point.content_node_id,knowledge_point_id=point.id,user=owner,db=db)
   match=[x for x in data['items'] if x['id']=='d141ab00-6eea-4358-9cad-d5d90cbc127b']
   assert len(match)==1,(point.name,data)
   result.append({'course_id':str(course.id),'chapter_id':str(point.content_node_id),'point':point.name,'asset':match[0]['title'],'matched':True})
  assert len(result)==6
  point,course=rows[0];owner=await db.get(User,course.user_id)
  try:await _validate_context(db,owner,course.id,uuid.uuid4(),point.id)
  except HTTPException as e:assert e.status_code in [404,422]
  else:raise AssertionError('wrong chapter accepted')
 print(json.dumps({'checks':result,'wrongChapterRejected':True,'browserLoginTested':False},ensure_ascii=False))
asyncio.run(run())
