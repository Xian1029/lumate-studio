let resultReady:()=>void=()=>{};
export function notifyIntegrationResultReady(){setImmediate(()=>resultReady())}
import {requiredTasks} from './scene-catalog.js';
import {notifyPublicationMatchingReady} from './publication-matching.js';
import type {Express,Request,Response,NextFunction} from 'express';
import type pg from 'pg';
import {sessionStatus,SessionConflict} from './session-reliability.js';
import {createHash,createHmac,randomBytes,randomUUID,scryptSync,timingSafeEqual} from 'node:crypto';

export const integrationMode=process.env.INTEGRATION_MODE||'standalone';
if(!['standalone','mock_integration','lumate_integration'].includes(integrationMode))throw new Error('INTEGRATION_MODE 无效');
if(integrationMode==='lumate_integration'&&process.env.INTEGRATION_REAL_APPROVED!=='true')throw new Error('真实集成需要明确启用');
const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
const field=(x:unknown,max=120)=>typeof x==='string'?x.trim().slice(0,max):'';
const uuid=(x:unknown)=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const fail=(s:Response,code:number,error:string)=>s.status(code).json({error});
const wrap=(fn:(r:Request,s:Response)=>Promise<void>)=>(r:Request,s:Response,n:NextFunction)=>{fn(r,s).catch(n)};
const safeEqual=(a:string,b:string)=>{const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y)};
export const validUrl=(value:string,mode:string)=>{try{
  const u=new URL(value),loopback=['127.0.0.1','localhost'].includes(u.hostname);
  const localBrowser=loopback&&(process.env.INTEGRATION_LOCAL_BROWSER_ORIGINS||'').split(',').includes(u.origin);
  return u.username===''&&u.password===''&&u.hash===''&&(u.protocol==='https:'||u.protocol==='http:'&&(localBrowser||mode==='mock_integration'&&['127.0.0.1','localhost','mock_lumate'].includes(u.hostname)));
}catch{return false}};

// The browser submits the one-time code to Studio's public HTTPS origin. Behind a
// TLS-terminating gateway, req.protocol may be plain HTTP unless that exact
// gateway is trusted; use the configured public origin as the authority.
export const launchOriginAllowed=(
  origin:string|undefined,
  protocol:string,
  host:string,
  publicUrl=process.env.STUDIO_PUBLIC_URL
)=>{
  if(!origin)return false;
  if(publicUrl){
    try{return origin===new URL(publicUrl).origin}
    catch{return false}
  }
  return origin===`${protocol}://${host}`;
};

export async function enqueueIntegrationResult(client:pg.PoolClient,sessionId:string,result:any){
  if(integrationMode==='standalone')return;
  const link=(await client.query('SELECT * FROM integration_task_links WHERE studio_session_id=$1',[sessionId])).rows[0];
  if(!link)return;
  const session=(await client.query('SELECT asset_id,asset_version,completed_at,active_seconds,time_source FROM learning_sessions WHERE id=$1',[sessionId])).rows[0];
  const id=randomUUID(),evaluations=result.facts?.evaluations||[];
  const payload={event_id:id,event_version:1,integration_client_id:link.client_id,external_user_id:link.external_subject,external_course_id:link.external_course_id,external_chapter_id:link.external_chapter_id,external_knowledge_point_id:link.external_knowledge_point_id,external_task_id:link.external_task_id,studio_session_id:sessionId,asset_id:session.asset_id,asset_version:session.asset_version,completion_status:result.rule?.taskCompleted?'completed':'submitted',completed_tasks:result.rule?.completedTasks||[],assessment_results:evaluations.map((x:any)=>({task_id:x.task_id,result:x.result,evidence:x.evidence,evaluator_type:x.evaluator_type,evaluated_at:x.evaluated_at})),evidence_summary:{attempts:result.facts?.attempts||0,correct:result.facts?.correct||0,learning_time:{source:'lumate_studio',session_id:sessionId,active_seconds:session.active_seconds===null?null:Math.floor(session.active_seconds),method:session.time_source||'unknown',unit:'seconds'}},feedback_summary:result.note,evaluated_at:session.completed_at};
  await client.query('INSERT INTO outbound_integration_events(id,studio_session_id,client_id,payload) VALUES($1,$2,$3,$4) ON CONFLICT(studio_session_id) DO NOTHING',[id,sessionId,link.client_id,JSON.stringify(payload)]);
  await client.query("UPDATE integration_task_links SET task_status='pending_sync',local_completion_status=$2 WHERE studio_session_id=$1",[sessionId,result.rule?.taskCompleted?'completed':'submitted']);
}

export function registerIntegrationRoutes(app:Express,db:pg.Pool,need:(roles?:string[])=>(r:Request,s:Response,n:NextFunction)=>void){
  const enabled=integrationMode!=='standalone';
  const allowedScopes=['assets:read','launch:create','results:receive','sessions:read'];
  const clientRates=new Map<string,{start:number,count:number}>();
  const requireMode=(r:Request,s:Response,n:NextFunction)=>{if(!enabled){fail(s,404,'集成功能未启用');return}n()};
  const catalogProvider=process.env.LUMATE_STUDIO_CLIENT_ID||'';
  const catalogBase=(process.env.LUMATE_API_BASE_URL||'').replace(/\/$/,'');
  const catalogSecret=process.env.LUMATE_STUDIO_CLIENT_SECRET||'';
  const remoteCatalog=async(search:string,courseId:string,ownerId='',users=false)=>{
    if(!catalogBase||!catalogProvider||!catalogSecret)throw Error('请先在两端服务端配置 Lumate 集成凭据');
    const url=new URL(catalogBase+'/api/integrations/studio/catalog'+(users?'/users':''));
    if(search)url.searchParams.set('search',search);
    if(courseId)url.searchParams.set('course_id',courseId);
    if(ownerId)url.searchParams.set('owner_id',ownerId);
    const response=await fetch(url,{headers:{Authorization:'Basic '+Buffer.from(catalogProvider+':'+catalogSecret).toString('base64')},signal:AbortSignal.timeout(8000)});
    if(!response.ok)throw Error(response.status===401?'Lumate 服务凭据不匹配':response.status===404?'Lumate 尚未提供课程目录接口':'Lumate 课程目录暂不可用（'+response.status+'）');
    const raw=await response.text();if(raw.length>300000)throw Error('Lumate 课程目录响应过大');
    const data=JSON.parse(raw);
    if(!data||typeof data!=='object'||(courseId?(!data.course||!Array.isArray(data.chapters)||!Array.isArray(data.points)):!Array.isArray(data.items)))throw Error('Lumate 课程目录格式无效');
    return data;
  };
  const authenticate=(r:Request,s:Response,n:NextFunction)=>{(async()=>{
    const raw=r.headers.authorization;
    if(!raw?.startsWith('Basic ')||raw.length>1024){fail(s,401,'集成客户端认证失败');return}
    let decoded='';try{decoded=Buffer.from(raw.slice(6),'base64').toString('utf8')}catch{}
    const pos=decoded.indexOf(':'),id=decoded.slice(0,pos),secret=decoded.slice(pos+1);
    if(pos<1||!secret||!/^[a-z0-9][a-z0-9_-]{2,63}$/.test(id)){fail(s,401,'集成客户端认证失败');return}
    const now=Date.now(),key=`${r.ip}:${id}`,prior=clientRates.get(key),next=prior&&now-prior.start<60_000?{start:prior.start,count:prior.count+1}:{start:now,count:1};clientRates.set(key,next);
    if(clientRates.size>10_000)for(const [k,v] of clientRates)if(now-v.start>=60_000)clientRates.delete(k);
    if(next.count>120){fail(s,429,'集成请求过于频繁');return}
    const row=(await db.query('SELECT * FROM integration_clients WHERE id=$1 AND enabled=true',[id])).rows[0];
    if(!row||!safeEqual(digest(secret),row.secret_hash)){fail(s,401,'集成客户端认证失败');return}
    s.locals.integrationClient=row;n();
  })().catch(n)};
  const scope=(permission:string)=>(_r:Request,s:Response,n:NextFunction)=>{if(!(s.locals.integrationClient?.scopes||[]).includes(permission)){fail(s,403,'客户端缺少授权范围');return}n()};
  app.get('/api/integrations/v1/status',(_r,s)=>s.json({mode:integrationMode,real_connected:false}));
  app.get('/api/admin/integrations/clients',need(['admin']),wrap(async(_r,s)=>{if(!enabled){s.json({mode:integrationMode,items:[],catalog_provider:null,catalog_configured:false});return}const q=await db.query('SELECT id,name,secret_suffix,origin,webhook_url,return_urls,scopes,enabled,created_at FROM integration_clients ORDER BY created_at DESC');s.json({mode:integrationMode,items:q.rows,catalog_provider:catalogProvider||null,catalog_configured:!!(catalogProvider&&catalogBase&&catalogSecret)})}));
  app.post('/api/admin/integrations/clients',need(['admin']),requireMode,wrap(async(r,s)=>{
    const id=field(r.body?.id,64),name=field(r.body?.name,100),origin=field(r.body?.origin,250),webhook=field(r.body?.webhookUrl,500),returns=r.body?.returnUrls,scopes=r.body?.scopes??allowedScopes;
    if(!/^[a-z0-9][a-z0-9_-]{2,63}$/.test(id)||!name||!validUrl(origin,integrationMode)||!validUrl(webhook,integrationMode)||!Array.isArray(returns)||returns.length<1||returns.length>10||!returns.every((u:unknown)=>typeof u==='string'&&validUrl(u,integrationMode))||!Array.isArray(scopes)||scopes.length<1||scopes.length>allowedScopes.length||!scopes.every((x:unknown)=>allowedScopes.includes(x as string))||new Set(scopes).size!==scopes.length){fail(s,400,'客户端配置无效');return}
    const secret=randomBytes(32).toString('base64url');
    await db.query('INSERT INTO integration_clients(id,name,secret_hash,secret_suffix,origin,webhook_url,return_urls,scopes) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[id,name,digest(secret),secret.slice(-4),origin,webhook,returns,scopes]);
    await db.query('INSERT INTO audit_logs(id,actor_id,action,target_id) VALUES($1,$2,$3,$4)',[randomUUID(),r.identity!.id,'integration.client.create',id]);
    s.status(201).json({id,secret,notice:'密钥仅在此响应显示一次；不要放入浏览器页面或源码'});
  }));
  app.post('/api/admin/integrations/clients/:id/rotate',need(['admin']),requireMode,wrap(async(r,s)=>{const secret=randomBytes(32).toString('base64url');const q=await db.query('UPDATE integration_clients SET secret_hash=$2,secret_suffix=$3,updated_at=now() WHERE id=$1 RETURNING id',[r.params.id,digest(secret),secret.slice(-4)]);if(!q.rowCount){fail(s,404,'客户端不存在');return}await db.query('INSERT INTO audit_logs(id,actor_id,action,target_id) VALUES($1,$2,$3,$4)',[randomUUID(),r.identity!.id,'integration.client.rotate',r.params.id]);s.json({id:r.params.id,secret,notice:'旧密钥立即失效'})}));
  app.patch('/api/admin/integrations/clients/:id',need(['admin']),requireMode,wrap(async(r,s)=>{const enabled=r.body?.enabled,scopes=r.body?.scopes;if(enabled===undefined&&scopes===undefined||enabled!==undefined&&typeof enabled!=='boolean'||scopes!==undefined&&(!Array.isArray(scopes)||scopes.length<1||scopes.length>allowedScopes.length||!scopes.every((x:unknown)=>allowedScopes.includes(x as string))||new Set(scopes).size!==scopes.length)){fail(s,400,'客户端配置无效');return}const q=await db.query('UPDATE integration_clients SET enabled=COALESCE($2,enabled),scopes=COALESCE($3::text[],scopes),updated_at=now() WHERE id=$1 RETURNING id,enabled,scopes',[r.params.id,enabled??null,scopes??null]);if(!q.rowCount){fail(s,404,'客户端不存在');return}await db.query('INSERT INTO audit_logs(id,actor_id,action,target_id) VALUES($1,$2,$3,$4)',[randomUUID(),r.identity!.id,'integration.client.update',r.params.id]);s.json(q.rows[0])}));
  app.get('/api/admin/integrations/knowledge',need(['admin']),requireMode,wrap(async(r,s)=>{
    const page=Number(r.query.page??1),pageSize=Number(r.query.page_size??100);
    if(!Number.isSafeInteger(page)||page<1||!Number.isSafeInteger(pageSize)||pageSize<1||pageSize>100){fail(s,400,'分页参数无效');return}
    const q=await db.query('SELECT id,subject,label FROM knowledge_points WHERE label ILIKE $1 ORDER BY subject,label LIMIT 100',[`%${field(r.query.search,80)}%`]);
    const total=Number((await db.query("SELECT COUNT(*)::int AS total FROM external_knowledge_mappings WHERE mapping_status <> 'deleted'")).rows[0]?.total||0);
    const actualPage=Math.min(page,Math.max(1,Math.ceil(total/pageSize)));
    const m=await db.query("SELECT * FROM external_knowledge_mappings WHERE mapping_status <> 'deleted' ORDER BY updated_at DESC,mapping_id DESC LIMIT $1 OFFSET $2",[pageSize,(actualPage-1)*pageSize]);
    s.json({local_points:q.rows,mappings:m.rows,total,page:actualPage,page_size:pageSize});
  }));
  app.get('/api/admin/integrations/catalog/users',need(['admin']),requireMode,wrap(async(r,s)=>{
    const platform=field(r.query.platform,64),search=field(r.query.search,80);
    if(platform!==catalogProvider){fail(s,400,'用户目录请求无效');return}
    const client=(await db.query('SELECT enabled FROM integration_clients WHERE id=$1',[platform])).rows[0];
    if(!client?.enabled){fail(s,404,'外部平台未启用');return}
    try{s.json(await remoteCatalog(search,'','',true))}catch(error){fail(s,503,error instanceof Error?error.message:'Lumate 用户目录暂不可用')}
  }));
  app.get('/api/admin/integrations/catalog',need(['admin']),requireMode,wrap(async(r,s)=>{
    const platform=field(r.query.platform,64),search=field(r.query.search,80),courseId=field(r.query.courseId,120),ownerId=field(r.query.ownerId,120);
    if(platform!==catalogProvider||courseId&&!uuid(courseId)||ownerId&&!uuid(ownerId)){fail(s,400,'课程目录请求无效');return}
    const client=(await db.query('SELECT enabled FROM integration_clients WHERE id=$1',[platform])).rows[0];
    if(!client?.enabled){fail(s,404,'外部平台未启用');return}
    try{s.json(await remoteCatalog(search,courseId,ownerId))}catch(error){fail(s,503,error instanceof Error?error.message:'Lumate 课程目录暂不可用')}
  }));
  app.get('/api/admin/integrations/catalog/labels',need(['admin']),requireMode,wrap(async(r,s)=>{
    const platform=field(r.query.platform,64),courses=field(r.query.courseIds,4000),points=field(r.query.pointIds,4000);
    const ids=(value:string)=>value?value.split(',').filter(Boolean):[];
    if(platform!==catalogProvider||ids(courses).length>100||ids(points).length>100||[...ids(courses),...ids(points)].some(id=>!uuid(id))){fail(s,400,'映射名称查询无效');return}
    if(!(await db.query('SELECT 1 FROM integration_clients WHERE id=$1 AND enabled=true',[platform])).rowCount){fail(s,404,'外部平台未启用');return}
    try{
      const url=new URL(catalogBase+'/api/integrations/studio/catalog/labels');url.searchParams.set('course_ids',courses);url.searchParams.set('point_ids',points);
      const response=await fetch(url,{headers:{Authorization:'Basic '+Buffer.from(catalogProvider+':'+catalogSecret).toString('base64')},signal:AbortSignal.timeout(8000)});
      if(!response.ok)throw Error('Lumate 映射名称暂不可用（'+response.status+'）');
      const raw=await response.text();if(raw.length>100000)throw Error('Lumate 映射名称响应过大');
      const data=JSON.parse(raw);if(!Array.isArray(data?.courses)||!Array.isArray(data?.points))throw Error('Lumate 映射名称格式无效');
      s.json(data);
    }catch(error){fail(s,503,error instanceof Error?error.message:'Lumate 映射名称暂不可用')}
  }));
  app.post('/api/admin/integrations/knowledge',need(['admin']),requireMode,wrap(async(r,s)=>{
    const x=r.body||{},platform=field(x.platform,64),course=field(x.courseId,120),external=field(x.externalKnowledgePointId,120);
    let chapter=field(x.chapterId,120);
    const batch=Array.isArray(x.localKnowledgePointIds)||Array.isArray(x.externalKnowledgePointIds),ids=Array.isArray(x.localKnowledgePointIds)?x.localKnowledgePointIds:[x.localKnowledgePointId];
    const chapterScope=x.mappingScope==='chapter';
    if(chapterScope&&!chapter){fail(s,400,'请选择具体章节');return}
    const externals=chapterScope?['']:Array.isArray(x.externalKnowledgePointIds)?x.externalKnowledgePointIds:[external];
    if(!platform||!course||!Array.isArray(ids)||ids.length<1||ids.length>20||ids.some((id:unknown)=>!uuid(id))||new Set(ids).size!==ids.length){fail(s,400,'请选择 1 至 20 个不同的 Studio 知识点');return}
    if(!Array.isArray(externals)||externals.length<1){fail(s,400,'请至少选择 1 个 Lumate 知识点');return}
    if(externals.length>20){fail(s,400,'一次最多选择 20 个 Lumate 知识点');return}
    if(externals.some((id:unknown)=>typeof id!=='string'||(!chapterScope&&!id.trim())||id.length>120)||new Set(externals).size!==externals.length){fail(s,400,'Lumate 知识点编号无效或重复，请重新选择');return}
    if(externals.length*ids.length>100){fail(s,400,'所选知识点将产生超过 100 条映射，请缩小选择范围');return}
    const owner=(await db.query('SELECT enabled FROM integration_clients WHERE id=$1',[platform])).rows[0];
    if(!owner?.enabled){fail(s,404,'外部平台不存在或已停用');return}
    if(integrationMode==='lumate_integration'&&platform!==catalogProvider){fail(s,409,'请先在服务端配置该平台的课程目录凭据');return}
    const chapters=new Map<string,string>();
    if(integrationMode==='lumate_integration'&&platform===catalogProvider){
      let catalog:any;try{catalog=await remoteCatalog('',course)}catch(error){fail(s,503,error instanceof Error?error.message:'无法核验 Lumate 课程');return}
      if(chapterScope&&!catalog.chapters.some((item:any)=>item.id===chapter)){fail(s,400,'章节不属于所选课程');return}
      for(const pointId of chapterScope?[]:externals){
        const selectedPoint=catalog.points.find((p:any)=>p.id===pointId);
        if(!selectedPoint||chapter&&selectedPoint.chapter_id!==chapter){fail(s,400,'外部知识点与所选课程或章节不匹配');return}
        chapters.set(pointId,selectedPoint.chapter_id||'');
      }
    }
    const client=await db.connect();
    try{
      await client.query('BEGIN');
      const local=await client.query('SELECT id FROM knowledge_points WHERE id=ANY($1::uuid[])',[ids]);
      if(local.rowCount!==ids.length){await client.query('ROLLBACK');fail(s,404,'部分 Studio 知识点不存在');return}
      const mappings=[];
      for(const pointId of externals)for(const id of ids){
        const q=await client.query("INSERT INTO external_knowledge_mappings(mapping_id,external_platform,external_course_id,external_chapter_id,external_knowledge_point_id,local_knowledge_point_id,mapping_type,mapping_status,verified_at) VALUES($1,$2,$3,$4,$5,$6,'manual','verified',now()) ON CONFLICT(external_platform,external_course_id,external_chapter_id,external_knowledge_point_id,local_knowledge_point_id) DO UPDATE SET mapping_status='verified',verified_at=now(),updated_at=now() RETURNING mapping_id,mapping_status,local_knowledge_point_id",[randomUUID(),platform,course,chapters.get(pointId)??chapter,pointId,id]);
        mappings.push(q.rows[0]);
      }
      await client.query('INSERT INTO audit_logs(id,actor_id,action,target_id) VALUES($1,$2,$3,$4)',[randomUUID(),r.identity!.id,'integration.knowledge.batch_confirm',course]);
      await client.query('COMMIT');
      s.status(201).json(batch?{mappings,count:mappings.length}:mappings[0]);
    }catch(error){await client.query('ROLLBACK');throw error}finally{client.release()}
  }));
  app.patch('/api/admin/integrations/knowledge/:id',need(['admin']),requireMode,wrap(async(r,s)=>{if(!['verified','pending','cancelled'].includes(r.body?.status)){fail(s,400,'映射状态无效');return}const q=await db.query("UPDATE external_knowledge_mappings SET mapping_status=$2,verified_at=CASE WHEN $2=$3 THEN now() ELSE NULL END,updated_at=now() WHERE mapping_id=$1 AND mapping_status <> 'deleted' RETURNING *",[r.params.id,r.body.status,'verified']);if(!q.rowCount){fail(s,404,'映射不存在');return}s.json(q.rows[0])}));
  app.delete('/api/admin/integrations/knowledge/:id',need(['admin']),requireMode,wrap(async(r,s)=>{
    if(!uuid(r.params.id)){fail(s,400,'映射编号无效');return}
    const client=await db.connect();
    try{
      await client.query('BEGIN');
      const changed=await client.query("UPDATE external_knowledge_mappings SET mapping_status='deleted',verified_at=NULL,updated_at=now() WHERE mapping_id=$1 AND mapping_status <> 'deleted' RETURNING mapping_id",[r.params.id]);
      if(!changed.rowCount){await client.query('ROLLBACK');fail(s,404,'映射不存在或已删除');return}
      await client.query('INSERT INTO audit_logs(id,actor_id,action,target_id) VALUES($1,$2,$3,$4)',[randomUUID(),r.identity!.id,'integration.knowledge.delete',r.params.id]);
      await client.query('COMMIT');s.json({deleted:true,id:r.params.id});
    }catch(error){await client.query('ROLLBACK');throw error}finally{client.release()}
  }));
  app.post('/api/integrations/v1/course-reconcile',requireMode,authenticate,scope('assets:read'),wrap(async(r,s)=>{
    const courseId=field(r.body?.courseId,120);
    if(!uuid(courseId)){fail(s,400,'课程编号无效');return}
    const queued=await db.query("INSERT INTO publication_matching_jobs(asset_id,asset_version,status,next_attempt_at) SELECT id,current_version,'pending',now() FROM assets WHERE status='published' AND deleted_at IS NULL ON CONFLICT(asset_id) DO UPDATE SET status='pending',next_attempt_at=now(),updated_at=now() RETURNING asset_id");
    notifyPublicationMatchingReady();
    s.json({queued:queued.rowCount||0});
  }));
  app.get('/api/integrations/v1/assets',requireMode,authenticate,scope('assets:read'),wrap(async(r,s)=>{const c=s.locals.integrationClient,course=field(r.query.externalCourseId),chapter=field(r.query.externalChapterId),kp=field(r.query.externalKnowledgePointId);if(!course||(!kp&&!chapter)){fail(s,400,'请提供课程和知识点 ID');return}const q=await db.query("SELECT DISTINCT a.id,a.title,a.description,a.subject,a.grade,a.type,a.current_version AS asset_version FROM external_knowledge_mappings m JOIN asset_knowledge_links l ON l.knowledge_point_id=m.local_knowledge_point_id JOIN assets a ON a.id=l.asset_id WHERE m.external_platform=$1 AND m.external_course_id=$2 AND m.external_chapter_id=$3 AND (m.external_knowledge_point_id=$4 OR (m.external_knowledge_point_id='' AND m.external_chapter_id<>'')) AND m.mapping_status='verified' AND a.status='published' AND a.deleted_at IS NULL AND ($5='' OR a.subject=$5) AND ($6='' OR a.grade=$6) ORDER BY a.title LIMIT 50",[c.id,course,chapter,kp,field(r.query.subject,40),field(r.query.grade,30)]);s.json({items:q.rows})}));
  app.get('/api/integrations/v1/assets/:id',requireMode,authenticate,scope('assets:read'),wrap(async(r,s)=>{if(!uuid(r.params.id)){fail(s,404,'资源不存在');return}const q=await db.query("SELECT a.id,a.title,a.description,a.subject,a.grade,a.type,a.current_version AS asset_version FROM assets a WHERE a.id=$1 AND a.status='published' AND a.deleted_at IS NULL",[r.params.id]);if(!q.rowCount){fail(s,404,'资源不存在');return}s.json(q.rows[0])}));
  app.get('/api/integrations/v1/learning-sessions',requireMode,(r,s,n)=>{
    if(r.headers.authorization){authenticate(r,s,n)}else need()(r,s,n);
  },wrap(async(r,s)=>{
    const c=s.locals.integrationClient;
    if(c&&!c.scopes.includes('sessions:read')){fail(s,403,'客户端缺少授权范围');return}
    // 只有已认证的受信任服务端可指定外部主体；浏览器仅从自身 Studio ID 反查。
    if(!c&&r.query.externalUserId!==undefined){fail(s,403,'浏览器不能指定外部身份');return}
    const provider=c?.id||field(r.query.integrationClientId,64),subject=field(r.query.externalUserId),course=field(r.query.externalCourseId),task=field(r.query.externalTaskId),kp=field(r.query.externalKnowledgePointId),assetId=field(r.query.assetId),status=field(r.query.status);
    if(!provider||c&&!subject||assetId&&!uuid(assetId)||status&&!['learning','completed','expired','cancelled'].includes(status)){fail(s,400,'查询条件无效');return}
    const page=Math.max(1,Math.min(10000,Number(r.query.page)||1)),limit=Math.max(1,Math.min(100,Number(r.query.limit)||20));
    const q=await db.query(`SELECT l.*,a.status AS asset_status,a.type AS asset_type,a.deleted_at,t.local_completion_status,t.external_task_id FROM learning_sessions l JOIN integration_task_links t ON t.studio_session_id=l.id JOIN external_identity_links i ON i.provider_id=t.client_id AND i.external_subject=t.external_subject AND i.studio_user_id=l.user_id JOIN users u ON u.id=l.user_id JOIN assets a ON a.id=l.asset_id WHERE t.client_id=$1 AND (($2<>'' AND i.external_subject=$2) OR ($2='' AND l.user_id=$3)) AND i.link_status='active' AND u.active=true AND ($4='' OR t.external_course_id=$4) AND ($5='' OR t.external_task_id=$5) AND ($6='' OR t.external_knowledge_point_id=$6) AND ($7='' OR l.asset_id::text=$7) AND NOT EXISTS(SELECT 1 FROM integration_access_revocations v WHERE v.client_id=t.client_id AND v.external_subject=t.external_subject AND v.external_course_id=t.external_course_id) ORDER BY l.started_at DESC`,[provider,c?subject:'',c?null:r.identity!.id,course,task,kp,assetId]);
    const all=[];
    for(const row of q.rows){
      const state=sessionStatus(row);if(status&&state!==status)continue;
      const tasks=(await db.query("SELECT DISTINCT evaluated_result->>'task_id' AS task FROM interaction_events WHERE session_id=$1 AND evaluated_result->>'result'='correct'",[row.id])).rows.map(x=>x.task);
      const stored=(await db.query('SELECT definition FROM asset_versions WHERE asset_id=$1 AND version=$2',[row.asset_id,row.asset_version])).rows[0]?.definition;const required=requiredTasks(stored?.scene,stored).length;
      all.push({session_id:row.id,asset_id:row.asset_id,asset_version:row.asset_version,progress:{completed:tasks.length,total:required},completed_tasks:tasks,last_active_at:row.last_activity_at||row.started_at,expires_at:new Date(new Date(row.started_at).getTime()+7*86400000).toISOString(),resumable:state==='learning'&&row.asset_status==='published'&&!row.deleted_at,completion_status:state,local_completion_status:row.local_completion_status,external_task_id:row.external_task_id,active_seconds:row.active_seconds===null?null:Math.floor(row.active_seconds),time_source:row.time_source||'unknown'});
    }
    s.json({items:all.slice((page-1)*limit,page*limit),total:all.length,page,limit});
  }));
  app.post('/api/integrations/v1/access/revoke',requireMode,authenticate,scope('launch:create'),wrap(async(r,s)=>{
    const c=s.locals.integrationClient,subject=field(r.body?.externalUserId),course=field(r.body?.externalCourseId);
    if(!subject||!course||r.get('x-integration-origin')!==c.origin){fail(s,400,'撤销上下文无效');return}
    await db.query('INSERT INTO integration_access_revocations(client_id,external_subject,external_course_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[c.id,subject,course]);s.json({revoked:true});
  }));
  app.post('/api/integrations/v1/launches',requireMode,authenticate,scope('launch:create'),wrap(async(r,s)=>{
    const c=s.locals.integrationClient,x=r.body||{},subject=field(x.externalUserId),course=field(x.externalCourseId),kp=field(x.externalKnowledgePointId),task=field(x.externalTaskId),chapter=field(x.externalChapterId),target=field(x.returnTarget,500),purpose=x.purpose??'learning';
    if(!subject||!course||(!kp&&!chapter)||!task||!uuid(x.assetId)||!c.return_urls.includes(target)||!validUrl(target,integrationMode)||r.get('x-integration-origin')!==c.origin||!['learning','resume','report'].includes(purpose)){fail(s,400,'启动上下文无效');return}
    const revoked=await db.query('SELECT 1 FROM integration_access_revocations WHERE client_id=$1 AND external_subject=$2 AND external_course_id=$3',[c.id,subject,course]);
    if(revoked.rowCount){fail(s,403,'学习空间授权已撤销');return}
    let version=Number(x.assetVersion),sessionId=null;
    if(purpose!=='learning'){
      if(!uuid(x.sessionId)){fail(s,400,'请提供合法历史会话 ID');return}
      const q=await db.query(`SELECT l.*,t.external_task_id,t.external_course_id,t.external_chapter_id,t.external_knowledge_point_id FROM learning_sessions l JOIN integration_task_links t ON t.studio_session_id=l.id JOIN external_identity_links i ON i.provider_id=t.client_id AND i.external_subject=t.external_subject AND i.studio_user_id=l.user_id JOIN users u ON u.id=l.user_id WHERE l.id=$1 AND t.client_id=$2 AND t.external_subject=$3 AND i.link_status='active' AND u.active=true`,[x.sessionId,c.id,subject]);
      const row=q.rows[0];
      if(!row||row.external_task_id!==task||row.external_course_id!==course||row.external_chapter_id!==chapter||row.external_knowledge_point_id!==kp||row.asset_id!==x.assetId||version&&version!==row.asset_version){fail(s,403,'无权访问该历史会话');return}
      if(purpose==='resume'&&sessionStatus(row)!=='learning'){fail(s,409,'旧会话只能只读查看');return}
      version=row.asset_version;sessionId=row.id;
    }
    if(purpose!=='report'){
      const matched=await db.query(`SELECT a.current_version FROM assets a JOIN asset_knowledge_links l ON l.asset_id=a.id JOIN external_knowledge_mappings m ON m.local_knowledge_point_id=l.knowledge_point_id WHERE a.id=$1 AND a.status='published' AND a.deleted_at IS NULL AND m.external_platform=$2 AND m.external_course_id=$3 AND m.external_chapter_id=$4 AND (m.external_knowledge_point_id=$5 OR (m.external_knowledge_point_id='' AND m.external_chapter_id<>'')) AND m.mapping_status='verified' LIMIT 1`,[x.assetId,c.id,course,chapter,kp]);
      if(!matched.rowCount){fail(s,403,'资源与知识点不匹配或不可访问');return}
      if(purpose==='learning'){version=Number(x.assetVersion||matched.rows[0].current_version);if(version!==Number(matched.rows[0].current_version)){fail(s,409,'请使用当前已发布版本');return}}
    }
    const code=randomBytes(32).toString('base64url'),context={purpose,session_id:sessionId,external_subject:subject,external_course_id:course,external_chapter_id:chapter,external_knowledge_point_id:kp,external_task_id:task,asset_id:x.assetId,asset_version:version,return_target:target};
    await db.query("INSERT INTO integration_launch_codes(code_hash,client_id,context,expires_at) VALUES($1,$2,$3,now()+interval '90 seconds')",[digest(code),c.id,JSON.stringify(context)]);
    s.status(201).json({launch_code:code,expires_in:90,entry_path:`/integrations/v1/enter?code=${encodeURIComponent(code)}`});
  }));
  app.get('/integrations/v1/enter',requireMode,(r,s)=>{const code=field(r.query.code,100);if(!/^[A-Za-z0-9_-]{43}$/.test(code)){s.status(400).send('启动码无效');return}s.set('Referrer-Policy','same-origin').type('html').send(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>进入互动学习</title><form method="post" action="/api/integrations/v1/launches/exchange"><input type="hidden" name="code" value="${code}"><button>进入互动学习</button></form><script>document.forms[0].submit()</script></html>`)});
  app.post('/api/integrations/v1/launches/exchange',requireMode,wrap(async(r,s)=>{
    const code=field(r.body?.code,100);if(!launchOriginAllowed(
  r.get('origin'),
  r.protocol,
  r.get('host')||''
)){
  fail(s,403,'启动来源无效');
  return
}
    if(!/^[A-Za-z0-9_-]{43}$/.test(code)){fail(s,400,'启动码无效');return}
    const client=await db.connect();try{
      await client.query('BEGIN');
      const row=(await client.query("UPDATE integration_launch_codes SET used_at=now() WHERE code_hash=$1 AND used_at IS NULL AND expires_at>now() RETURNING client_id,context",[digest(code)])).rows[0];
      if(!row)throw new SessionConflict(410,'启动码已使用或过期');
      const x=row.context,purpose=x.purpose||'learning';
      if(!(await client.query('SELECT 1 FROM integration_clients WHERE id=$1 AND enabled=true',[row.client_id])).rowCount)throw new SessionConflict(403,'客户端已停用');
      if((await client.query('SELECT 1 FROM integration_access_revocations WHERE client_id=$1 AND external_subject=$2 AND external_course_id=$3',[row.client_id,x.external_subject,x.external_course_id])).rowCount)throw new SessionConflict(403,'学习空间授权已撤销');
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[`${row.client_id}:${x.external_subject}`]);
      let user=(await client.query('SELECT u.id,u.active,l.link_status FROM external_identity_links l JOIN users u ON u.id=l.studio_user_id WHERE l.provider_id=$1 AND l.external_subject=$2',[row.client_id,x.external_subject])).rows[0];
      if(user&&(!user.active||user.link_status!=='active'))throw new SessionConflict(403,'关联账号已停用或撤销');
      if(!user){
        if(purpose!=='learning')throw new SessionConflict(403,'历史账号关联不存在');
        const id=randomUUID(),salt=randomBytes(16).toString('hex'),pw=randomBytes(32).toString('hex');
        await client.query("INSERT INTO users(id,email,display_name,password_hash,role) VALUES($1,$2,'外部学习者',$3,'student')",[id,`ext-${digest(`${row.client_id}:${x.external_subject}`)}@integration.local`,`${salt}:${scryptSync(pw,salt,64).toString('hex')}`]);
        await client.query('INSERT INTO external_identity_links(id,provider_id,external_subject,studio_user_id) VALUES($1,$2,$3,$4)',[randomUUID(),row.client_id,x.external_subject,id]);user={id};
      }
      let sessionId=x.session_id;
      if(purpose!=='learning'){
        const saved=(await client.query('SELECT l.*,t.client_id,t.external_subject,t.external_course_id FROM learning_sessions l JOIN integration_task_links t ON t.studio_session_id=l.id WHERE l.id=$1 AND l.user_id=$2 FOR UPDATE OF l',[sessionId,user.id])).rows[0];
        if(!saved||saved.client_id!==row.client_id||saved.external_subject!==x.external_subject||saved.external_course_id!==x.external_course_id)throw new SessionConflict(403,'历史会话归属不符');
        if(purpose==='resume'&&sessionStatus(saved)!=='learning')throw new SessionConflict(409,'会话已结束或过期');
      }
      if(purpose!=='report'){
        const allowed=await client.query(`SELECT 1 FROM assets a JOIN asset_versions v ON v.asset_id=a.id JOIN asset_knowledge_links l ON l.asset_id=a.id JOIN external_knowledge_mappings m ON m.local_knowledge_point_id=l.knowledge_point_id WHERE a.id=$1 AND v.version=$2 AND a.status='published' AND a.deleted_at IS NULL AND m.external_platform=$3 AND m.external_course_id=$4 AND m.external_chapter_id=$5 AND (m.external_knowledge_point_id=$6 OR (m.external_knowledge_point_id='' AND m.external_chapter_id<>'')) AND m.mapping_status='verified'`,[x.asset_id,x.asset_version,row.client_id,x.external_course_id,x.external_chapter_id,x.external_knowledge_point_id]);
        if(!allowed.rowCount)throw new SessionConflict(403,'课件或映射已失效');
      }
      if(purpose==='learning'){
        sessionId=randomUUID();
        await client.query('INSERT INTO learning_sessions(id,user_id,asset_id,asset_version) VALUES($1,$2,$3,$4)',[sessionId,user.id,x.asset_id,x.asset_version]);
        await client.query('INSERT INTO integration_task_links(studio_session_id,client_id,external_subject,external_course_id,external_chapter_id,external_knowledge_point_id,external_task_id,return_target) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[sessionId,row.client_id,x.external_subject,x.external_course_id,x.external_chapter_id,x.external_knowledge_point_id,x.external_task_id,x.return_target]);
      }
      const token=randomBytes(32).toString('hex'),csrf=randomBytes(24).toString('hex');
      await client.query("INSERT INTO sessions(id,user_id,token_hash,csrf_token,expires_at,grant_scope,report_session_id) VALUES($1,$2,$3,$4,now()+CASE WHEN $5='report' THEN interval '15 minutes' ELSE interval '7 days' END,$5,$6)",[randomUUID(),user.id,digest(token),csrf,purpose==='report'?'report':'full',purpose==='report'?sessionId:null]);
      await client.query('COMMIT');
      s.cookie('studio_session',token,{httpOnly:true,secure:process.env.NODE_ENV==='production'&&process.env.SESSION_COOKIE_SECURE!=='false',sameSite:'lax',maxAge:purpose==='report'?15*60000:7*86400000,path:'/'});
      s.redirect(303,`/#${purpose==='report'?'report':'session'}/${sessionId}`);
    }catch(e){await client.query('ROLLBACK');throw e}finally{client.release()}
  }));
  app.get('/api/integrations/v1/sessions/:id',need(),requireMode,wrap(async(r,s)=>{const q=await db.query('SELECT t.external_task_id,t.task_status,t.local_completion_status,t.return_target,e.status AS delivery_status FROM learning_sessions l LEFT JOIN integration_task_links t ON t.studio_session_id=l.id LEFT JOIN outbound_integration_events e ON e.studio_session_id=l.id WHERE l.id=$1 AND l.user_id=$2',[r.params.id,r.identity!.id]);if(!q.rowCount){fail(s,404,'学习会话不存在');return}s.json(q.rows[0].external_task_id?{linked:true,...q.rows[0]}:{linked:false})}));
  app.get('/api/admin/integrations/deliveries',need(['admin']),requireMode,wrap(async(_r,s)=>{const q=await db.query('SELECT e.id,e.studio_session_id,e.client_id,e.status,e.attempt_count,e.next_attempt_at,e.last_error_code,d.status AS last_delivery_status,d.response_status FROM outbound_integration_events e LEFT JOIN LATERAL(SELECT status,response_status FROM integration_deliveries WHERE event_id=e.id ORDER BY attempted_at DESC LIMIT 1)d ON true ORDER BY e.created_at DESC LIMIT 100');s.json({items:q.rows})}));
  app.post('/api/admin/integrations/deliveries/:id/retry',need(['admin']),requireMode,wrap(async(r,s)=>{const q=await db.query("UPDATE outbound_integration_events SET status='pending',next_attempt_at=now(),lease_expires_at=NULL,updated_at=now() WHERE id=$1 AND status IN ('failed','dead') RETURNING id",[r.params.id]);if(!q.rowCount){fail(s,409,'此投递不可重试');return}s.json({id:r.params.id,status:'pending'})}));
  app.get('/api/admin/integrations/identities',need(['admin']),requireMode,wrap(async(_r,s)=>{const q=await db.query('SELECT l.id,l.provider_id,l.external_subject,l.studio_user_id,l.link_status,l.linked_at,u.email AS studio_email,u.display_name AS studio_name,u.role AS studio_role FROM external_identity_links l JOIN users u ON u.id=l.studio_user_id ORDER BY l.linked_at DESC LIMIT 100');s.json({items:q.rows})}));
  app.post('/api/admin/integrations/identities/link',need(['admin']),requireMode,wrap(async(r,s)=>{
    const provider=field(r.body?.providerId,64),subject=field(r.body?.externalSubject,120),studioUserId=field(r.body?.studioUserId,64);
    if(!provider||!uuid(subject)||!uuid(studioUserId)){fail(s,400,'请提供有效的平台、外部账号 ID 和 Studio 用户 ID');return}
    const client=await db.connect();try{
      await client.query('BEGIN');
      const enabled=await client.query('SELECT id FROM integration_clients WHERE id=$1 AND enabled=true FOR SHARE',[provider]);
      const user=await client.query('SELECT id FROM users WHERE id=$1 AND active=true FOR SHARE',[studioUserId]);
      if(!enabled.rowCount||!user.rowCount){await client.query('ROLLBACK');fail(s,404,'平台未启用或 Studio 账号不存在/已停用');return}
      const existing=await client.query('SELECT id,studio_user_id FROM external_identity_links WHERE provider_id=$1 AND external_subject=$2 FOR UPDATE',[provider,subject]);
      if(existing.rows[0]&&existing.rows[0].studio_user_id!==studioUserId){await client.query('ROLLBACK');fail(s,409,'该外部账号已关联其他 Studio 用户；请先核对并解除旧关联');return}
      const current=await client.query("SELECT id,external_subject FROM external_identity_links WHERE provider_id=$1 AND studio_user_id=$2 AND link_status='active' FOR UPDATE",[provider,studioUserId]);
      if(current.rows.some(row=>row.external_subject!==subject)){await client.query('ROLLBACK');fail(s,409,'该 Studio 账号已关联另一个 Lumate 用户；请先核对并解除旧关联');return}
      const id=existing.rows[0]?.id||randomUUID();
      if(existing.rows[0])await client.query("UPDATE external_identity_links SET link_status='active' WHERE id=$1",[id]);
      else await client.query("INSERT INTO external_identity_links(id,provider_id,external_subject,studio_user_id,link_status) VALUES($1,$2,$3,$4,'active')",[id,provider,subject,studioUserId]);
      await client.query('INSERT INTO audit_logs(id,actor_id,action,target_id) VALUES($1,$2,$3,$4)',[randomUUID(),r.identity!.id,'integration.identity.link',id]);
      await client.query('COMMIT');s.status(existing.rows[0]?200:201).json({id,provider_id:provider,external_subject:subject,studio_user_id:studioUserId,status:'active'});
    }catch(e){await client.query('ROLLBACK');throw e}finally{client.release()}
  }));
  app.post('/api/admin/integrations/identities/:id/revoke',need(['admin']),requireMode,wrap(async(r,s)=>{const q=await db.query("UPDATE external_identity_links SET link_status='revoked' WHERE id=$1 RETURNING id",[r.params.id]);if(!q.rowCount){fail(s,404,'关联不存在');return}s.json({id:r.params.id,status:'revoked'})}));
  if(enabled)startDeliveryWorker(db);
}

function startDeliveryWorker(db:pg.Pool){
  const secret=process.env.INTEGRATION_WEBHOOK_SECRET;
  if(!secret||secret.length<32)throw new Error('集成模式需要至少 32 字符的 INTEGRATION_WEBHOOK_SECRET');
  let busy=false;
  const tick=async()=>{if(busy)return;busy=true;let processed=false;try{const q=await db.query("UPDATE outbound_integration_events SET status='sending',lease_expires_at=now()+interval '15 seconds',updated_at=now() WHERE id=(SELECT id FROM outbound_integration_events WHERE (status IN ('pending','failed') AND next_attempt_at<=now() OR status='sending' AND lease_expires_at<now()) ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *");const event=q.rows[0];if(!event)return;processed=true;const c=(await db.query('SELECT webhook_url,enabled FROM integration_clients WHERE id=$1',[event.client_id])).rows[0];const body=JSON.stringify(event.payload),timestamp=String(Math.floor(Date.now()/1000)),signature=createHmac('sha256',secret).update(`${timestamp}.${body}`).digest('hex');let responseStatus=0,errorCode='';try{if(!c?.enabled)throw new Error('client_disabled');const response=await fetch(c.webhook_url,{method:'POST',headers:{'content-type':'application/json','x-studio-event-id':event.id,'x-studio-timestamp':timestamp,'x-studio-signature':signature},body,signal:AbortSignal.timeout(5000)});responseStatus=response.status;if(!response.ok)throw new Error(`http_${response.status}`)}catch(e){errorCode=e instanceof Error?e.message.slice(0,80):'delivery_error'}const attempt=event.attempt_count+1,delivered=!errorCode,next=delivered?'delivered':attempt>=6?'dead':'failed',delay=Math.min(300,2**attempt)+Math.floor(Math.random()*3);const client=await db.connect();try{await client.query('BEGIN');await client.query("INSERT INTO integration_deliveries(id,event_id,attempt_number,status,response_status,error_code) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(event_id,attempt_number) DO NOTHING",[randomUUID(),event.id,attempt,delivered?'delivered':'failed',responseStatus||null,errorCode||null]);await client.query("UPDATE outbound_integration_events SET status=$2,attempt_count=$3,next_attempt_at=now()+($4::int*interval '1 second'),lease_expires_at=NULL,last_error_code=$5,updated_at=now() WHERE id=$1",[event.id,next,attempt,delay,errorCode||null]);await client.query("UPDATE integration_task_links SET task_status=$2,last_synced_at=CASE WHEN $2='synced' THEN now() ELSE last_synced_at END WHERE studio_session_id=$1",[event.studio_session_id,delivered?'synced':next==='dead'?'sync_failed':'pending_sync']);await client.query('COMMIT')}catch(e){await client.query('ROLLBACK');throw e}finally{client.release()}}catch(e){console.error('Integration delivery error:',e instanceof Error?e.message:'unknown')}finally{busy=false;if(processed)setImmediate(()=>{void tick()})}};
  resultReady=()=>{void tick()};
  const timer=setInterval(tick,3000);timer.unref();setTimeout(tick,500).unref();
}
