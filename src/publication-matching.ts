import type {Express} from 'express';
import type pg from 'pg';
import {randomUUID} from 'node:crypto';
let publicationReady:()=>void=()=>{};
export function notifyPublicationMatchingReady(){setImmediate(()=>publicationReady())}
export function registerPublicationMatching(app:Express,db:pg.Pool,need:any){
 const provider=process.env.LUMATE_STUDIO_CLIENT_ID||'',base=process.env.LUMATE_API_BASE_URL||'',secret=process.env.LUMATE_STUDIO_CLIENT_SECRET||'';
 let busy=false;
 async function pump(){
  if(busy||!base||!provider||!secret)return;busy=true;
  try{
   const jobs=await db.query("SELECT j.*,a.title,a.subject,a.knowledge_point_ids FROM publication_matching_jobs j JOIN assets a ON a.id=j.asset_id WHERE j.next_attempt_at<=now() AND a.status='published' AND a.deleted_at IS NULL ORDER BY j.next_attempt_at LIMIT 5");
   for(const job of jobs.rows){
    try{
     const response=await fetch(base.replace(/\/$/,'')+'/api/integrations/studio/published-asset-matches',{method:'POST',headers:{Authorization:'Basic '+Buffer.from(provider+':'+secret).toString('base64'),'Content-Type':'application/json'},body:JSON.stringify({title:job.title,subject:job.subject,concepts:job.knowledge_point_ids}),signal:AbortSignal.timeout(10000)});
     if(!response.ok)throw Error('知识树服务返回 '+response.status);
     const result:any=await response.json();if(!Array.isArray(result.matches))throw Error('知识树响应无效');
     const c=await db.connect();try{await c.query('BEGIN');const current=await c.query('SELECT current_version,status FROM assets WHERE id=$1 FOR UPDATE',[job.asset_id]);if(current.rows[0]?.current_version!==job.asset_version||current.rows[0]?.status!=='published'){await c.query('ROLLBACK');continue}
      for(const match of result.matches)for(const label of match.concepts){
       if(!job.knowledge_point_ids.includes(label))continue;
       const local=(await c.query('SELECT k.id FROM knowledge_points k JOIN asset_knowledge_links l ON l.knowledge_point_id=k.id WHERE l.asset_id=$1 AND k.label=$2 AND k.subject=$3',[job.asset_id,label,job.subject])).rows[0];if(!local)continue;
       await c.query("INSERT INTO external_knowledge_mappings(mapping_id,external_platform,external_course_id,external_chapter_id,external_knowledge_point_id,local_knowledge_point_id,mapping_type,mapping_status,verified_at) VALUES($1,$2,$3,$4,$5,$6,'publication_auto','verified',now()) ON CONFLICT(external_platform,external_course_id,external_chapter_id,external_knowledge_point_id,local_knowledge_point_id) DO UPDATE SET mapping_status=CASE WHEN external_knowledge_mappings.mapping_status='deleted' THEN 'deleted' WHEN external_knowledge_mappings.mapping_type='publication_auto' THEN 'verified' ELSE external_knowledge_mappings.mapping_status END,updated_at=now()",[randomUUID(),provider,match.course_id,match.chapter_id,match.point_id,local.id]);
      }
      const verified=await c.query("SELECT m.external_course_id AS course_id,m.external_chapter_id AS chapter_id,m.external_knowledge_point_id AS point_id,k.label FROM external_knowledge_mappings m JOIN asset_knowledge_links l ON l.knowledge_point_id=m.local_knowledge_point_id JOIN knowledge_points k ON k.id=l.knowledge_point_id WHERE l.asset_id=$1 AND m.external_platform=$2 AND m.mapping_status='verified'",[job.asset_id,provider]);
      for(const row of verified.rows)if(!result.matches.some((m:any)=>m.course_id===row.course_id&&m.point_id===row.point_id&&m.concepts.includes(row.label)))result.matches.push({...row,concepts:[row.label],evidence:'existing_verified_mapping'});
      result.unmatched=job.knowledge_point_ids.filter((label:string)=>!result.matches.some((m:any)=>m.concepts.includes(label)));
      await c.query("UPDATE publication_matching_jobs SET status=$3,attempts=attempts+1,result=$4,next_attempt_at=now()+interval '10 minutes',updated_at=now() WHERE asset_id=$1 AND asset_version=$2",[job.asset_id,job.asset_version,result.matches.length?'matched':'unmatched',JSON.stringify(result)]);await c.query('COMMIT');
     }catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
    }catch(e){await db.query("UPDATE publication_matching_jobs SET status='failed',attempts=attempts+1,result=$3,next_attempt_at=now()+interval '1 minute',updated_at=now() WHERE asset_id=$1 AND asset_version=$2",[job.asset_id,job.asset_version,JSON.stringify({error:e instanceof Error?e.message:'匹配失败'})])}
   }
  }finally{busy=false}
 }
 app.get('/api/admin/integrations/publication-matches',need(['admin']),async(_r:any,s:any,n:any)=>{try{s.json({items:(await db.query('SELECT j.*,a.title FROM publication_matching_jobs j JOIN assets a ON a.id=j.asset_id ORDER BY j.updated_at DESC LIMIT 100')).rows})}catch(e){n(e)}});
 app.post('/api/admin/integrations/publication-matches/retry',need(['admin']),async(_r:any,s:any,n:any)=>{try{await db.query("UPDATE publication_matching_jobs SET next_attempt_at=now() WHERE status IN ('failed','unmatched','matched')");void pump();s.json({queued:true})}catch(e){n(e)}});
 publicationReady=()=>void pump().catch(()=>{});
 setTimeout(()=>void pump().catch(()=>{}),1000).unref();setInterval(()=>void pump().catch(()=>{}),10000).unref();
}
