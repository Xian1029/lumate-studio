import {isPublicBrowse} from './public-browse.js';
import {registerPublicationMatching} from './publication-matching.js';
import {summarizeLearning} from './learning-assessment.js';
import {registerCoverRoutes,mayUseCover} from './cover-routes.js';
import {requiredTasks} from './scene-catalog.js';
import express,{type Request,type Response,type NextFunction} from 'express';
import helmet from 'helmet';
import pg from 'pg';
import {randomBytes,randomUUID,scryptSync,timingSafeEqual,createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {evaluate,type AssetType} from './rules.js';
import {deriveState} from './learning-state.js';
import {preset,modelGuide} from './tutor.js';
import {validateAsset} from './asset-schema.js';
import {registerCreationRoutes} from './creation-routes.js';
import {registerAnimationStudioRoutes} from './animation-studio-routes.js';
import {unsafeCreationContent} from './creation-engine.js';
import {registerCommunityRoutes} from './community-routes.js';
import {initializeAiSettings,registerAiSettings} from './ai-settings.js';
import {registerIntegrationRoutes,enqueueIntegrationResult,notifyIntegrationResultReady} from './integration.js';
import {SessionConflict,lockWritable,recordActivity,activityEvidence,heartbeat,stopClock,timeConfig} from './session-reliability.js';

const db=new pg.Pool({connectionString:process.env.DATABASE_URL});
await initializeAiSettings(db);
// 联合部署仅信任指定网关地址提供的协议头；默认不信任代理。
const app=express();app.disable('x-powered-by');app.use(helmet({contentSecurityPolicy:false}));
// Only registered integration clients may embed the application.
app.use(async(req,res,next)=>{if(req.path!=='/'){next();return}try{const origins=await db.query('SELECT DISTINCT origin FROM integration_clients WHERE enabled=true');const allowed=origins.rows.map(x=>x.origin).filter(x=>typeof x==='string'&&/^https?:\/\/[^\s;\"']+$/.test(x));res.removeHeader('X-Frame-Options');res.setHeader('Content-Security-Policy',"frame-ancestors 'self' "+allowed.join(' '));next()}catch{next()}});app.use(express.json({limit:'64kb'}));app.use(express.urlencoded({extended:false,limit:'4kb'}));
if(process.env.STUDIO_TRUST_PROXY){
  const trust=process.env.STUDIO_TRUST_PROXY;
  app.set('trust proxy',/^\d+$/.test(trust)?Number(trust):trust);
}
type Identity={id:string;role:string;csrf:string;grantScope?:string;reportSessionId?:string};
declare global {namespace Express {interface Request {identity?:Identity}}}
const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
const passwordHash=(p:string)=>{const salt=randomBytes(16).toString('hex');return `${salt}:${scryptSync(p,salt,64).toString('hex')}`};
const verifyPassword=(p:string,h:string)=>{const [salt,digest]=h.split(':');if(!salt||!digest)return false;const a=Buffer.from(digest,'hex'),b=scryptSync(p,salt,64);return a.length===b.length&&timingSafeEqual(a,b)};
const cookie=(r:Request,n:string)=>r.headers.cookie?.split(';').map(s=>s.trim()).find(s=>s.startsWith(n+'='))?.slice(n.length+1);
const wrap=(fn:(r:Request,s:Response)=>Promise<void>)=>(r:Request,s:Response,n:NextFunction)=>{fn(r,s).catch(n)};
const need=(roles?:string[])=>(r:Request,s:Response,n:NextFunction)=>{if(!r.identity){s.status(401).json({error:'请先登录'});return}if(roles&&!roles.includes(r.identity.role)){s.status(403).json({error:'没有权限'});return}n()};
const validAsset=(x:unknown)=>validateAsset(x).ok&&!unsafeCreationContent(x);
const loginAttempts=new Map<string,{count:number,until:number}>();
app.use((r,_s,n)=>{(async()=>{const token=cookie(r,'studio_session');if(token){const q=await db.query('SELECT s.csrf_token,s.grant_scope,s.report_session_id,u.id,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now() AND u.active=true',[hash(token)]);if(q.rows[0])r.identity={id:q.rows[0].id,role:q.rows[0].role,csrf:q.rows[0].csrf_token,grantScope:q.rows[0].grant_scope,reportSessionId:q.rows[0].report_session_id}}n()})().catch(n)});
// Public browsing has guest semantics even when a report-only cookie is present.
app.use((r,_s,n)=>{if(r.identity?.grantScope==='report'&&isPublicBrowse(r.method,r.path,r.query.mine))r.identity=undefined;n()});
app.use((r,s,n)=>{(async()=>{if(r.identity?.grantScope==='report'&&r.path.startsWith('/api/')&&!['/api/auth/login','/api/auth/logout','/api/integrations/v1/launches/exchange'].includes(r.path)){
  const allowed=await db.query(`SELECT 1 FROM integration_task_links t JOIN external_identity_links i ON i.provider_id=t.client_id AND i.external_subject=t.external_subject AND i.studio_user_id=$2 JOIN integration_clients c ON c.id=t.client_id WHERE t.studio_session_id=$1 AND i.link_status='active' AND c.enabled=true AND NOT EXISTS(SELECT 1 FROM integration_access_revocations v WHERE v.client_id=t.client_id AND v.external_subject=t.external_subject AND v.external_course_id=t.external_course_id)`,[r.identity.reportSessionId,r.identity.id]);
  if(!allowed.rowCount){s.status(403).json({error:'历史报告授权已撤销'});return}
}n()})().catch(n)});
app.use((r,s,n)=>{if(['POST','PUT','PATCH','DELETE'].includes(r.method)&&r.identity&&!['/api/integrations/v1/launches/exchange','/api/auth/login'].includes(r.path)&&r.headers['x-csrf-token']!==r.identity.csrf){s.status(403).json({error:'请求校验失败'});return}n()});
app.use((r,s,n)=>{if(r.identity?.grantScope==='report'&&r.path.startsWith('/api/')&&!['/api/auth/login','/api/auth/me','/api/auth/logout','/api/integrations/v1/launches/exchange',`/api/learning/sessions/${r.identity.reportSessionId}/report`,`/api/integrations/v1/sessions/${r.identity.reportSessionId}`,'/api/integrations/v1/status'].includes(r.path)){s.status(403).json({error:'当前授权仅允许查看指定历史报告'});return}n()});
const writerFor=(r:Request)=>{const value=r.get('x-learning-writer')||r.identity!.csrf;if(!/^[a-zA-Z0-9_-]{8,100}$/.test(value))throw new SessionConflict(400,'写入标识无效');return value};
app.post('/api/learning/sessions/:id/heartbeat',need(),wrap(async(r,s)=>{
  if(typeof r.body?.heartbeatKey!=='string'||!/^[a-zA-Z0-9_-]{8,100}$/.test(r.body.heartbeatKey)||typeof r.body.visible!=='boolean'){s.status(400).json({error:'心跳参数无效'});return}
  const c=await db.connect();try{await c.query('BEGIN');const result=await heartbeat(c,r.params.id!,r.identity!.id,writerFor(r),r.body.heartbeatKey,r.body.visible);await c.query('COMMIT');s.json(result)}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
}));
app.post('/api/learning/sessions/:id/cancel',need(),wrap(async(r,s)=>{const c=await db.connect();try{await c.query('BEGIN');const row=await lockWritable(c,r.params.id!,r.identity!.id,writerFor(r),r.body?.expectedRevision);await stopClock(c,row);await c.query('UPDATE learning_sessions SET cancelled_at=clock_timestamp(),revision=revision+1 WHERE id=$1',[r.params.id]);await c.query('COMMIT');s.json({cancelled:true})}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}}));
app.get('/api/learning/time-config',need(),(_r,s)=>s.json(timeConfig));
app.get('/health',wrap(async(_r,s)=>{await db.query('SELECT 1');s.json({status:'ok'})}));
app.get('/api/auth/me',(r,s)=>s.json(r.identity?{id:r.identity.id,role:r.identity.role,csrfToken:r.identity.csrf,reportOnly:r.identity.grantScope==='report'}:{authenticated:false}));
app.get('/api/ai/status',need(),(_r,s)=>s.json({tutor_configured:!!process.env.AI_API_KEY}));
app.post('/api/auth/bootstrap',wrap(async(r,s)=>{const count=await db.query('SELECT COUNT(*)::int AS n FROM users');if(count.rows[0].n!==0){s.status(409).json({error:'管理员已初始化'});return}const {email,password,name}=r.body;if(typeof email!=='string'||!/^\S+@\S+\.\S+$/.test(email)||typeof password!=='string'||password.length<12||typeof name!=='string'||name.length<2){s.status(400).json({error:'请使用有效邮箱、姓名和至少 12 位密码'});return}try{const id=randomUUID();await db.query("INSERT INTO users(id,email,display_name,password_hash,role) VALUES($1,$2,$3,$4,'admin')",[id,email.toLowerCase(),name,passwordHash(password)]);s.status(201).json({id})}catch(e){s.status(409).json({error:'初始化失败，请检查是否已有管理员'})}}));
app.post('/api/auth/login',wrap(async(r,s)=>{const origin=r.get('origin');if(origin){let sameOrigin=false;try{sameOrigin=new URL(origin).host===r.get('host')}catch{}if(!sameOrigin){s.status(403).json({error:'请从本站登录页面提交账号和密码'});return}}const {email,password}=r.body;if(typeof email!=='string'||typeof password!=='string'){s.status(400).json({error:'请输入邮箱和密码'});return}const rateKey=`${r.ip}:${email.toLowerCase()}`,now=Date.now(),prior=loginAttempts.get(rateKey);if(prior&&prior.until>now&&prior.count>=5){s.status(429).json({error:'尝试次数过多，请 15 分钟后重试'});return}const q=await db.query('SELECT id,password_hash,active,role FROM users WHERE email=$1',[email.toLowerCase()]);const u=q.rows[0];if(!u||!u.active||!verifyPassword(password,u.password_hash)){const count=prior&&prior.until>now?prior.count+1:1;loginAttempts.set(rateKey,{count,until:now+15*60_000});s.status(401).json({error:'账号或密码错误'});return}loginAttempts.delete(rateKey);const token=randomBytes(32).toString('hex'),csrf=randomBytes(24).toString('hex'),client=await db.connect();let firstLogin=false;try{await client.query('BEGIN');firstLogin=!!(await client.query('UPDATE users SET first_login_at=now() WHERE id=$1 AND first_login_at IS NULL RETURNING id',[u.id])).rows[0];await client.query("INSERT INTO sessions(id,user_id,token_hash,csrf_token,expires_at) VALUES($1,$2,$3,$4,now()+interval '7 days')",[randomUUID(),u.id,hash(token),csrf]);await client.query('COMMIT')}catch(e){await client.query('ROLLBACK');throw e}finally{client.release()}s.cookie('studio_session',token,{httpOnly:true,secure:process.env.NODE_ENV==='production'&&process.env.SESSION_COOKIE_SECURE!=='false',sameSite:'strict',maxAge:7*86400000,path:'/'});s.json({id:u.id,role:u.role,csrfToken:csrf,firstLogin})}));
app.post('/api/auth/logout',need(),wrap(async(r,s)=>{await db.query('DELETE FROM sessions WHERE token_hash=$1',[hash(cookie(r,'studio_session')||'')]);s.clearCookie('studio_session',{path:'/'});s.json({ok:true})}));

const lumateBase=(process.env.LUMATE_API_BASE_URL||'').replace(/\/$/,'');
const lumateClientId=process.env.LUMATE_STUDIO_CLIENT_ID||'';
const lumateClientSecret=process.env.LUMATE_STUDIO_CLIENT_SECRET||'';
const lumateProvisionEnabled=!!(lumateBase&&lumateClientId&&lumateClientSecret);
const lumateAuth=()=>'Basic '+Buffer.from(lumateClientId+':'+lumateClientSecret).toString('base64');
async function lumateRequest(path:string,body:unknown,method='POST'){
  if(!lumateProvisionEnabled)throw new Error('Lumate 账号同步服务未配置');
  const response=await fetch(lumateBase+path,{method,headers:{'Authorization':lumateAuth(),...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(8000)});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(typeof data.detail==='string'?data.detail:typeof data.error==='string'?data.error:'Lumate 账号服务暂不可用');
  return data;
}
app.get('/api/admin/users',need(['admin']),wrap(async(r,s)=>{
  const parsedPage=Number.parseInt(String(r.query.page??'1'),10),parsedPageSize=Number.parseInt(String(r.query.pageSize??'20'),10);
  const requestedPage=Number.isFinite(parsedPage)&&parsedPage>0?parsedPage:1,pageSize=Number.isFinite(parsedPageSize)?Math.min(100,Math.max(1,parsedPageSize)):20;
  const search=typeof r.query.search==='string'?r.query.search.trim().slice(0,80):'';
  const provider=lumateClientId||'lumate-combined-local';
  const filter="WHERE ($1::text='' OR POSITION(lower($1::text) IN lower(u.email))>0 OR POSITION(lower($1::text) IN lower(COALESCE(u.display_name,'')))>0)";
  const count=await db.query(`SELECT count(*)::int AS total FROM users u ${filter}`,[search]),total=count.rows[0].total as number,totalPages=Math.ceil(total/pageSize);
  const page=totalPages?Math.min(requestedPage,totalPages):1,offset=(page-1)*pageSize;
  const q=await db.query(`SELECT u.id,u.email,u.display_name,u.role,u.grade,u.active,u.created_at,EXISTS(SELECT 1 FROM external_identity_links i WHERE i.studio_user_id=u.id AND i.provider_id=$2 AND i.link_status='active') AS lumate_linked,(SELECT i.external_subject FROM external_identity_links i WHERE i.studio_user_id=u.id AND i.provider_id=$2 AND i.link_status='active' LIMIT 1) AS lumate_user_id FROM users u ${filter} ORDER BY u.created_at DESC,u.id LIMIT $3 OFFSET $4`,[search,provider,pageSize,offset]);
  s.json({items:q.rows,page,pageSize,total,totalPages,lumateSyncConfigured:lumateProvisionEnabled});
}));
app.patch('/api/admin/users/:id/status',need(['admin']),wrap(async(r,s)=>{
  if(typeof r.body?.active!=='boolean'){s.status(400).json({error:'账号状态无效'});return}
  if(r.params.id===r.identity!.id){s.status(400).json({error:'不能停用当前登录的管理员账号'});return}
  const user=(await db.query('SELECT id,active,role FROM users WHERE id=$1',[r.params.id])).rows[0];if(!user){s.status(404).json({error:'账号不存在'});return}
  if(!r.body.active&&user.role==='admin'&&Number((await db.query("SELECT count(*)::int AS total FROM users WHERE role='admin' AND active=true")).rows[0].total)<=1){s.status(409).json({error:'不能停用最后一个启用中的管理员账号'});return}
  const linked=await db.query("SELECT external_subject FROM external_identity_links WHERE studio_user_id=$1 AND provider_id=$2 AND link_status='active' LIMIT 1",[r.params.id,lumateClientId||'lumate-combined-local']);
  let lumateSynced=true,syncWarning:string|undefined;
  if(linked.rows[0]){try{await lumateRequest(`/api/integrations/studio/provision-account/${encodeURIComponent(linked.rows[0].external_subject)}/status`,{active:r.body.active},'PATCH')}catch(e){if(r.body.active){s.status(502).json({error:e instanceof Error?e.message:'Lumate 账号状态同步失败'});return}lumateSynced=false;syncWarning=e instanceof Error?e.message:'Lumate 账号状态同步失败'}}
  const client=await db.connect();try{await client.query('BEGIN');await client.query('UPDATE users SET active=$2 WHERE id=$1',[r.params.id,r.body.active]);if(!r.body.active)await client.query('DELETE FROM sessions WHERE user_id=$1',[r.params.id]);await client.query('INSERT INTO audit_logs(id,actor_id,action,target_id) VALUES($1,$2,$3,$4)',[randomUUID(),r.identity!.id,r.body.active?'user.activate':'user.deactivate',r.params.id]);await client.query('COMMIT');s.json({id:r.params.id,active:r.body.active,lumateSynced,...(syncWarning?{warning:'Studio 账号已停用并撤销本地会话；Lumate 端未同步：'+syncWarning}:{})})}catch(e){await client.query('ROLLBACK');throw e}finally{client.release()}
}));
app.delete('/api/admin/users/:id',need(['admin']),wrap(async(r,s)=>{
  if(r.params.id===r.identity!.id){s.status(400).json({error:'不能删除当前登录的管理员账号'});return}
  const client=await db.connect();let remoteId:string|undefined;let deleted=false;let transferred={projects:0,assets:0,collections:0};let purgedLearningSessions=0;
  try{
    await client.query('BEGIN');const user=await client.query('SELECT id,role,active FROM users WHERE id=$1 FOR UPDATE',[r.params.id]);if(!user.rows[0]){await client.query('ROLLBACK');s.status(404).json({error:'账号不存在'});return}
    if(user.rows[0].role==='admin'&&user.rows[0].active&&Number((await client.query("SELECT count(*)::int AS total FROM users WHERE role='admin' AND active=true")).rows[0].total)<=1){await client.query('ROLLBACK');s.status(409).json({error:'不能删除最后一个启用中的管理员账号'});return}
    remoteId=(await client.query("SELECT external_subject FROM external_identity_links WHERE studio_user_id=$1 AND provider_id=$2 AND link_status='active' LIMIT 1",[r.params.id,lumateClientId||'lumate-combined-local'])).rows[0]?.external_subject;

    // Hand authored work to the administrator performing the deletion, then
    // remove the account's learning data and de-identify retained audit trails.
    const [projects,assets,collections]=await Promise.all([
      client.query('UPDATE creation_projects SET owner_id=$2,updated_at=now() WHERE owner_id=$1 RETURNING id',[r.params.id,r.identity!.id]),
      client.query('UPDATE assets SET author_id=$2 WHERE author_id=$1 RETURNING id',[r.params.id,r.identity!.id]),
      client.query('UPDATE content_collections SET creator_id=$2,updated_at=now() WHERE creator_id=$1 RETURNING id',[r.params.id,r.identity!.id])
    ]);transferred={projects:projects.rowCount||0,assets:assets.rowCount||0,collections:collections.rowCount||0};
    await client.query('UPDATE creation_jobs SET user_id=$2 WHERE user_id=$1',[r.params.id,r.identity!.id]);
    await client.query('UPDATE cover_images SET owner_id=$2 WHERE owner_id=$1',[r.params.id,r.identity!.id]);

    const learning=(await client.query('SELECT id FROM learning_sessions WHERE user_id=$1',[r.params.id])).rows.map((x:any)=>x.id as string);purgedLearningSessions=learning.length;
    if(learning.length){
      await client.query('DELETE FROM integration_deliveries WHERE event_id IN (SELECT id FROM outbound_integration_events WHERE studio_session_id=ANY($1::uuid[]))',[learning]);
      await client.query('DELETE FROM outbound_integration_events WHERE studio_session_id=ANY($1::uuid[])',[learning]);
      await client.query('DELETE FROM integration_task_links WHERE studio_session_id=ANY($1::uuid[])',[learning]);
      await client.query('DELETE FROM tutor_interventions WHERE session_id=ANY($1::uuid[])',[learning]);
      await client.query('DELETE FROM assessment_results WHERE session_id=ANY($1::uuid[])',[learning]);
      await client.query('DELETE FROM tutor_messages WHERE session_id=ANY($1::uuid[])',[learning]);
      await client.query('DELETE FROM ai_usage_records WHERE session_id=ANY($1::uuid[])',[learning]);
      await client.query('DELETE FROM learning_heartbeats WHERE session_id=ANY($1::uuid[])',[learning]);
      await client.query('DELETE FROM interaction_events WHERE session_id=ANY($1::uuid[])',[learning]);
    }
    await client.query('DELETE FROM sessions WHERE user_id=$1 OR report_session_id=ANY($2::uuid[])',[r.params.id,learning]);
    if(learning.length)await client.query('DELETE FROM learning_sessions WHERE id=ANY($1::uuid[])',[learning]);
    await client.query('DELETE FROM asset_favorites WHERE user_id=$1',[r.params.id]);await client.query('DELETE FROM asset_views WHERE user_id=$1',[r.params.id]);
    await client.query('DELETE FROM guardian_student_links WHERE guardian_id=$1 OR student_id=$1',[r.params.id]);
    await client.query('UPDATE content_reviews SET reviewer_id=NULL WHERE reviewer_id=$1',[r.params.id]);
    await client.query('UPDATE asset_publication_records SET reviewer_id=NULL WHERE reviewer_id=$1',[r.params.id]);
    await client.query('UPDATE collection_publications SET reviewer_id=NULL WHERE reviewer_id=$1',[r.params.id]);
    await client.query('UPDATE community_featured SET selected_by=NULL WHERE selected_by=$1',[r.params.id]);
    await client.query('UPDATE content_reports SET reporter_id=NULL,reviewed_by=CASE WHEN reviewed_by=$1 THEN NULL ELSE reviewed_by END WHERE reporter_id=$1 OR reviewed_by=$1',[r.params.id]);
    await client.query('UPDATE asset_remix_relations SET original_creator_id=NULL WHERE original_creator_id=$1',[r.params.id]);
    await client.query('UPDATE audit_logs SET actor_id=NULL WHERE actor_id=$1',[r.params.id]);
    await client.query('DELETE FROM external_identity_links WHERE studio_user_id=$1',[r.params.id]);
    await client.query('DELETE FROM users WHERE id=$1',[r.params.id]);
    await client.query('INSERT INTO audit_logs(id,actor_id,action,target_id) VALUES($1,$2,$3,$4)',[randomUUID(),r.identity!.id,'user.delete.handoff_and_purge',r.params.id]);
    await client.query('COMMIT');deleted=true;
  }catch(e){await client.query('ROLLBACK');throw e}finally{client.release()}
  if(deleted){let warning:string|undefined;if(remoteId){try{await lumateRequest(`/api/integrations/studio/provision-account/${encodeURIComponent(remoteId)}`,undefined,'DELETE')}catch(e){warning='Studio 账号已删除，作品已移交；关联的 Lumate 账号未删除：'+(e instanceof Error?e.message:'同步失败')}}s.json({id:r.params.id,deleted:true,transferred,purgedLearningSessions,...(warning?{warning}:{})})}
}));
app.post('/api/admin/users',need(['admin']),wrap(async(r,s)=>{
  const {email,password,name,role,grade,createLumateAccount}=r.body;
  if(typeof email!=='string'||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>255||typeof password!=='string'||password.length<12||password.length>128||typeof name!=='string'||name.trim().length<2||name.length>100||!['admin','teacher','student','guardian'].includes(role)||grade!==undefined&&grade!==null&&typeof grade!=='string'||createLumateAccount!==undefined&&typeof createLumateAccount!=='boolean'){
    s.status(400).json({error:'用户资料无效；密码至少 12 位'});return
  }
  if(createLumateAccount&&(!['teacher','student'].includes(role)||!lumateProvisionEnabled)){s.status(400).json({error:!lumateProvisionEnabled?'Lumate 账号同步尚未配置':'只有学生和教师身份可以同步创建 Lumate 账号'});return}
  const normalized=email.trim().toLowerCase();
  if(createLumateAccount&&normalized.length>64){s.status(400).json({error:'同步到 Lumate 的邮箱不能超过 64 个字符'});return}
  if((await db.query('SELECT 1 FROM users WHERE email=$1',[normalized])).rowCount){s.status(409).json({error:'Studio 邮箱已被使用'});return}
  let lumateUserId:string|undefined;
  const client=await db.connect();const id=randomUUID();
  try{
    await client.query('BEGIN');
    await client.query('INSERT INTO users(id,email,display_name,password_hash,role,grade) VALUES($1,$2,$3,$4,$5,$6)',[id,normalized,name.trim(),passwordHash(password),role,grade||null]);
    if(createLumateAccount){
      try{const created=await lumateRequest('/api/integrations/studio/provision-account',{username:normalized,password,name:name.trim(),role});lumateUserId=String(created.id);if(!/^[0-9a-f-]{36}$/i.test(lumateUserId))throw new Error('Lumate 返回了无效的账号标识')}
      catch(e){await client.query('ROLLBACK');const detail=e instanceof Error?e.message:'Lumate 账号创建失败';s.status(detail.includes('存在')?409:502).json({error:detail});return}
    }
    if(lumateUserId){
      await client.query('INSERT INTO integration_clients(id,name,secret_hash,secret_suffix,origin,webhook_url,return_urls,scopes) VALUES($1,\'Lumate 联合账号\',$2,$3,\'http://127.0.0.1:3003\',\'http://lumate_api:8000/api/integrations/studio/results\',ARRAY[\'http://127.0.0.1:3003/studio-return\'],ARRAY[\'assets:read\',\'launch:create\',\'results:receive\']) ON CONFLICT(id) DO NOTHING',[lumateClientId,hash(lumateClientSecret),lumateClientSecret.slice(-4)]);
      await client.query('INSERT INTO external_identity_links(id,provider_id,external_subject,studio_user_id,link_status) VALUES($1,$2,$3,$4,\'active\')',[randomUUID(),lumateClientId,lumateUserId,id]);
    }
    await client.query('INSERT INTO audit_logs(id,actor_id,action,target_id) VALUES($1,$2,$3,$4)',[randomUUID(),r.identity!.id,lumateUserId?'user.create_with_lumate':'user.create',id]);
    await client.query('COMMIT');s.status(201).json({id,lumateLinked:!!lumateUserId,lumateUserId:lumateUserId||null});
  }catch(e){await client.query('ROLLBACK');if((e as {code?:string})?.code==='23505'){s.status(409).json({error:'邮箱已存在，或 Lumate 身份已关联到其他账号'});return}throw e}finally{client.release()}
}));
app.post('/api/admin/users/:id/reset-password',need(['admin']),wrap(async(r,s)=>{
  const id=String(r.params.id||'').toLowerCase(),newPassword=r.body?.newPassword;
  if(!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id||'')||typeof newPassword!=='string'||newPassword.length<12||newPassword.length>128){s.status(400).json({error:'请选择有效账号，新密码须为12至128位'});return}
  if(id===r.identity!.id){s.status(400).json({error:'请在个人中心修改当前登录账号的密码'});return}
  const client=await db.connect();let synced=false;
  try{
    await client.query('BEGIN');
    const user=(await client.query('SELECT id FROM users WHERE id=$1 FOR UPDATE',[id])).rows[0];
    if(!user){await client.query('ROLLBACK');s.status(404).json({error:'账号不存在'});return}
    const link=(await client.query("SELECT external_subject FROM external_identity_links WHERE studio_user_id=$1 AND provider_id=$2 AND link_status='active' LIMIT 1",[id,lumateClientId||'lumate-combined-local'])).rows[0];
    await client.query('UPDATE users SET password_hash=$2 WHERE id=$1',[id,passwordHash(newPassword)]);
    await client.query('DELETE FROM sessions WHERE user_id=$1',[id]);
    await client.query('INSERT INTO audit_logs(id,actor_id,action,target_id) VALUES($1,$2,$3,$4)',[randomUUID(),r.identity!.id,'user.password.reset',id]);
    if(link){try{await lumateRequest('/api/integrations/studio/provision-account/'+encodeURIComponent(link.external_subject)+'/password',{password:newPassword});synced=true}catch{await client.query('ROLLBACK');s.status(502).json({error:'Lumate 密码同步未确认，Studio 密码未修改。请稍后核对并重试。'});return}}
    await client.query('COMMIT');s.json({id,reset:true,lumateSynced:synced,sessionsRevoked:true});
  }catch(e){await client.query('ROLLBACK');throw e}finally{client.release()}
}));
app.post('/api/auth/change-password',need(),wrap(async(r,s)=>{
  const {currentPassword,newPassword}=r.body;
  if(typeof currentPassword!=='string'||typeof newPassword!=='string'||newPassword.length<12||newPassword.length>128){s.status(400).json({error:'请输入当前密码；新密码至少 12 位'});return}
  const user=(await db.query('SELECT password_hash,email FROM users WHERE id=$1 AND active=true',[r.identity!.id])).rows[0];
  if(!user||!verifyPassword(currentPassword,user.password_hash)){s.status(403).json({error:'当前密码不正确'});return}
  const link=(await db.query('SELECT external_subject FROM external_identity_links WHERE studio_user_id=$1 AND provider_id=$2 AND link_status=\'active\'',[r.identity!.id,lumateClientId||'lumate-combined-local'])).rows[0];
  if(link){
    try{await lumateRequest('/api/integrations/studio/provision-account/'+encodeURIComponent(link.external_subject)+'/password',{password:newPassword})}
    catch(e){s.status(502).json({error:'Lumate 密码同步失败，Studio 密码未修改。'+(e instanceof Error?e.message:'')});return}
  }
  const currentHash=hash(cookie(r,'studio_session')||'');
  const client=await db.connect();
  try{
    await client.query('BEGIN');
    await client.query('UPDATE users SET password_hash=$2 WHERE id=$1',[r.identity!.id,passwordHash(newPassword)]);
    await client.query('DELETE FROM sessions WHERE user_id=$1 AND token_hash<>$2',[r.identity!.id,currentHash]);
    await client.query('INSERT INTO audit_logs(id,actor_id,action,target_id) VALUES($1,$2,$3,$4)',[randomUUID(),r.identity!.id,'user.password.change',r.identity!.id]);
    await client.query('COMMIT');
  }catch(e){
    await client.query('ROLLBACK');
    if(link){try{await lumateRequest('/api/integrations/studio/provision-account/'+encodeURIComponent(link.external_subject)+'/password',{password:currentPassword})}catch{console.error('Linked Lumate password compensation failed')}}
    throw e;
  }finally{client.release()}
  s.json({changed:true,lumateSynced:!!link});
}));

app.get('/api/assets',wrap(async(r,s)=>{const page=Math.max(1,Math.min(1000,Number(r.query.page)||1)),limit=12;const params=[`%${String(r.query.search||'').slice(0,100)}%`,String(r.query.subject||''),String(r.query.grade||''),String(r.query.type||'')];const where="deleted_at IS NULL AND status='published' AND ($1='%%' OR title ILIKE $1 OR description ILIKE $1) AND ($2='' OR subject=$2) AND ($3='' OR grade=$3) AND ($4='' OR type=$4)";const q=await db.query(`SELECT id,title,description,subject,grade,type,difficulty,knowledge_point_ids,learning_objectives,current_version FROM assets WHERE ${where} ORDER BY created_at DESC LIMIT ${limit} OFFSET ${(page-1)*limit}`,params);const count=await db.query(`SELECT count(*)::int AS total FROM assets WHERE ${where}`,params);s.json({items:q.rows,total:count.rows[0].total,page,limit})}));
app.get('/api/assets/:id',wrap(async(r,s)=>{const q=await db.query("SELECT a.id,a.title,a.description,a.subject,a.grade,a.type,a.difficulty,a.knowledge_point_ids,a.learning_objectives,v.version,v.definition FROM assets a JOIN asset_versions v ON v.asset_id=a.id AND v.version=a.current_version WHERE a.id=$1 AND a.status='published' AND a.deleted_at IS NULL",[r.params.id]);if(!q.rows[0]){s.status(404).json({error:'资源不存在'});return}s.json(q.rows[0])}));
app.post('/api/assets',need(['admin','teacher']),wrap(async(r,s)=>{const x=r.body;if(!validAsset(x)){s.status(400).json({error:'课件结构无效'});return}if(!await mayUseCover(db,r.identity!.id,x.definition.cover||{mode:'auto'})){s.status(400).json({error:'封面无效或没有使用权限'});return}const id=randomUUID(),status=r.identity!.role==='admin'&&x.publishStatus==='published'?'published':'draft';const client=await db.connect();try{await client.query('BEGIN');await client.query('INSERT INTO assets(id,title,description,subject,grade,difficulty,type,status,author_id,knowledge_point_ids,learning_objectives) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',[id,x.title.trim(),x.description,x.subject,x.grade,x.difficulty||'基础',x.type,status,r.identity!.id,x.knowledgePointIds,x.learningObjectives]);await client.query('INSERT INTO asset_versions(asset_id,version,definition) VALUES($1,1,$2)',[id,JSON.stringify(x.definition)]);await client.query('INSERT INTO audit_logs(id,actor_id,action,target_id) VALUES($1,$2,$3,$4)',[randomUUID(),r.identity!.id,status==='published'?'asset.admin_publish':'asset.create_draft',id]);await client.query('COMMIT');s.status(201).json({id,version:1,status})}catch(e){await client.query('ROLLBACK');throw e}finally{client.release()}}));
app.patch('/api/assets/:id',need(['admin','teacher']),wrap(async(r,s)=>{const x=r.body;if(!validAsset(x)){s.status(400).json({error:'课件结构无效'});return}const client=await db.connect();try{await client.query('BEGIN');const q=await client.query('SELECT author_id,current_version,status FROM assets WHERE id=$1 AND deleted_at IS NULL FOR UPDATE',[r.params.id]);if(!q.rows[0]){await client.query('ROLLBACK');s.status(404).json({error:'课件不存在'});return}if(r.identity!.role!=='admin'&&q.rows[0].author_id!==r.identity!.id){await client.query('ROLLBACK');s.status(403).json({error:'不能编辑他人的课件'});return}const previous=(await client.query('SELECT definition FROM asset_versions WHERE asset_id=$1 AND version=$2',[r.params.id,q.rows[0].current_version])).rows[0]?.definition.cover;if(!await mayUseCover(db,r.identity!.id,x.definition.cover||{mode:'auto'},previous)){await client.query('ROLLBACK');s.status(400).json({error:'封面无效或没有使用权限'});return}const version=q.rows[0].current_version+1,status=r.identity!.role==='admin'&&x.publishStatus==='published'?'published':'draft';await client.query('INSERT INTO asset_versions(asset_id,version,definition) VALUES($1,$2,$3)',[r.params.id,version,JSON.stringify(x.definition)]);await client.query('UPDATE assets SET title=$2,description=$3,subject=$4,grade=$5,difficulty=$6,type=$7,status=$8,knowledge_point_ids=$9,learning_objectives=$10,current_version=$11,updated_at=now() WHERE id=$1',[r.params.id,x.title.trim(),x.description,x.subject,x.grade,x.difficulty||'基础',x.type,status,x.knowledgePointIds,x.learningObjectives,version]);await client.query('INSERT INTO audit_logs(id,actor_id,action,target_id) VALUES($1,$2,$3,$4)',[randomUUID(),r.identity!.id,'asset.update',r.params.id]);await client.query('COMMIT');s.json({id:r.params.id,version,status})}catch(e){await client.query('ROLLBACK');throw e}finally{client.release()}}));
app.delete('/api/assets/:id',need(['admin','teacher']),wrap(async(r,s)=>{const q=await db.query("UPDATE assets SET deleted_at=now(),status='withdrawn',updated_at=now() WHERE id=$1 AND deleted_at IS NULL AND ($2='admin' OR author_id=$3) RETURNING id",[r.params.id,r.identity!.role,r.identity!.id]);if(!q.rows[0]){s.status(404).json({error:'课件不存在或没有权限'});return}await db.query('INSERT INTO audit_logs(id,actor_id,action,target_id) VALUES($1,$2,$3,$4)',[randomUUID(),r.identity!.id,'asset.withdraw',q.rows[0].id]);s.json({id:q.rows[0].id,deleted:true})}));
app.post('/api/learning/sessions',need(),wrap(async(r,s)=>{const expected=r.body?.expectedAssetVersion;if(expected!==undefined&&(!Number.isInteger(expected)||expected<1)){s.status(400).json({error:'课件版本无效'});return}const client=await db.connect();try{await client.query('BEGIN');const q=await client.query("SELECT a.id,a.current_version FROM assets a WHERE a.id=$1 AND a.status='published' AND a.deleted_at IS NULL FOR SHARE",[r.body.assetId]);if(!q.rows[0]){await client.query('ROLLBACK');s.status(404).json({error:'资源不存在'});return}if(expected!==undefined&&expected!==q.rows[0].current_version){await client.query('ROLLBACK');s.status(409).json({error:'课件已更新，请刷新后开始最新版本'});return}const id=randomUUID();await client.query('INSERT INTO learning_sessions(id,user_id,asset_id,asset_version) VALUES($1,$2,$3,$4)',[id,r.identity!.id,q.rows[0].id,q.rows[0].current_version]);await client.query('COMMIT');s.status(201).json({id,assetVersion:q.rows[0].current_version})}catch(e){await client.query('ROLLBACK');throw e}finally{client.release()}}));
app.post('/api/learning/sessions/:id/events',need(),wrap(async(r,s)=>{
  const {eventKey,type,payload,expectedRevision}=r.body;
  if(typeof eventKey!=='string'||!eventKey||eventKey.length>100||!['parameter_changed','prediction_submitted','object_dragged','option_selected'].includes(type)||typeof payload!=='object'||!payload||Array.isArray(payload)){s.status(400).json({error:'事件无效'});return}
  const client=await db.connect();try{
    await client.query('BEGIN');
    const own=(await client.query('SELECT id FROM learning_sessions WHERE id=$1 AND user_id=$2 FOR UPDATE',[r.params.id,r.identity!.id])).rowCount;
    if(!own)throw new SessionConflict(404,'学习会话不存在');
    const prior=(await client.query('SELECT evaluated_result FROM interaction_events WHERE session_id=$1 AND event_key=$2',[r.params.id,eventKey])).rows[0];
    if(prior){await client.query('COMMIT');s.json({accepted:true,duplicate:true,evaluation:prior.evaluated_result});return}
    const row=await lockWritable(client,r.params.id!,r.identity!.id,writerFor(r),expectedRevision);
    const stored=(await client.query('SELECT definition FROM asset_versions WHERE asset_id=$1 AND version=$2',[row.asset_id,row.asset_version])).rows[0]?.definition;if(!stored)throw new SessionConflict(404,'课件版本不存在');const assetType=stored.scene;
    let verdict=null;if(type==='prediction_submitted'){try{verdict=evaluate(assetType as AssetType,payload,stored)}catch{throw new SessionConflict(400,'预测参数无效')}}
    await client.query('INSERT INTO interaction_events(id,session_id,event_key,type,payload,evaluated_result) VALUES($1,$2,$3,$4,$5,$6)',[randomUUID(),r.params.id,eventKey,type,JSON.stringify(payload),verdict?JSON.stringify(verdict):null]);
    if(activityEvidence(type,payload,assetType,stored))await recordActivity(client,r.params.id!);else await client.query('UPDATE learning_sessions SET revision=revision+1 WHERE id=$1',[r.params.id]);await client.query('COMMIT');s.status(202).json({accepted:true,duplicate:false,evaluation:verdict,revision:row.revision+1});
  }catch(e){await client.query('ROLLBACK');throw e}finally{client.release()}
}));
app.post('/api/learning/sessions/:id/complete',need(),wrap(async(r,s)=>{
  const client=await db.connect();try{
    await client.query('BEGIN');
    const q=await client.query("SELECT l.asset_id,l.completed_at,a.type FROM learning_sessions l JOIN assets a ON a.id=l.asset_id WHERE l.id=$1 AND l.user_id=$2 AND l.started_at>now()-interval '7 days' FOR UPDATE OF l",[r.params.id,r.identity!.id]);
    if(!q.rows[0]){await client.query('ROLLBACK');s.status(404).json({error:'学习会话不存在或已过期'});return}
    if(q.rows[0].completed_at){const existing=await client.query('SELECT result FROM assessment_results WHERE session_id=$1',[r.params.id]);await client.query('COMMIT');s.json(existing.rows[0]?.result||{error:'学习已结束'});return}
    const writable=await lockWritable(client,r.params.id!,r.identity!.id,writerFor(r),r.body?.expectedRevision);
    await stopClock(client,writable);
    const events=await client.query("SELECT evaluated_result FROM interaction_events WHERE session_id=$1 AND type='prediction_submitted' AND evaluated_result IS NOT NULL ORDER BY created_at",[r.params.id]);
    const evaluations=events.rows.map(x=>x.evaluated_result);
    const stored=(await client.query('SELECT v.definition FROM asset_versions v JOIN learning_sessions l ON v.asset_id=l.asset_id AND v.version=l.asset_version WHERE l.id=$1',[r.params.id])).rows[0]?.definition;
    const result=summarizeLearning(stored,evaluations);
    await client.query('INSERT INTO assessment_results(session_id,result) VALUES($1,$2) ON CONFLICT(session_id) DO UPDATE SET result=EXCLUDED.result',[r.params.id,JSON.stringify(result)]);
    await client.query('UPDATE learning_sessions SET completed_at=now() WHERE id=$1',[r.params.id]);
    await enqueueIntegrationResult(client,r.params.id!,result);
    await client.query('COMMIT');notifyIntegrationResultReady();s.json(result);
  }catch(e){await client.query('ROLLBACK');throw e}finally{client.release()}
}));
app.get('/api/learning/sessions/:id/report',need(),wrap(async(r,s)=>{const q=await db.query('SELECT l.id,l.asset_id,l.asset_version,l.started_at,l.completed_at,l.active_seconds,l.time_source,l.tutor_epoch,asset.title,a.result FROM learning_sessions l JOIN assets asset ON asset.id=l.asset_id LEFT JOIN assessment_results a ON a.session_id=l.id WHERE l.id=$1 AND l.user_id=$2',[r.params.id,r.identity!.id]);if(!q.rows[0]){s.status(404).json({error:'学习记录不存在'});return}const [hints,evidence]=await Promise.all([db.query("SELECT id,content,source,created_at FROM tutor_messages WHERE session_id=$1 AND role='tutor' ORDER BY created_at LIMIT 20",[r.params.id]),db.query("SELECT id,type,evaluated_result,created_at FROM interaction_events WHERE session_id=$1 AND type='prediction_submitted' ORDER BY created_at LIMIT 30",[r.params.id])]);const guided_followups=hints.rows.map(h=>{const next=evidence.rows.find(e=>new Date(e.created_at).getTime()>new Date(h.created_at).getTime());return {hint_id:h.id,next_event_id:next?.id||null,next_result:next?.evaluated_result?.result||null}});s.json({...q.rows[0],tutor_guidance:hints.rows,learning_evidence:evidence.rows,guided_followups,ai_analysis:null})}));
app.get('/api/learning/sessions',need(),wrap(async(r,s)=>{const q=await db.query('SELECT l.id,l.asset_id,l.asset_version,l.started_at,l.completed_at,l.cancelled_at,l.active_seconds,l.time_source,a.title,ar.result FROM learning_sessions l JOIN assets a ON a.id=l.asset_id LEFT JOIN assessment_results ar ON ar.session_id=l.id WHERE l.user_id=$1 ORDER BY l.started_at DESC LIMIT 50',[r.identity!.id]);s.json(q.rows)}));
app.get('/api/learning/sessions/:id',need(),wrap(async(r,s)=>{const q=await db.query('SELECT l.*,a.title,a.description,v.definition->>\'scene\' AS type,a.learning_objectives,v.definition FROM learning_sessions l JOIN assets a ON a.id=l.asset_id JOIN asset_versions v ON v.asset_id=l.asset_id AND v.version=l.asset_version WHERE l.id=$1 AND l.user_id=$2',[r.params.id,r.identity!.id]);if(!q.rows[0]){s.status(404).json({error:'学习会话不存在'});return}const events=await db.query('SELECT event_key,type,payload,evaluated_result,created_at FROM interaction_events WHERE session_id=$1 ORDER BY created_at',[r.params.id]);s.json({...q.rows[0],events:events.rows})}));
async function contextFor(id:string|undefined,userId:string){if(!id)return null;const q=await db.query('SELECT l.*,v.definition->>\'scene\' AS type,a.title,a.knowledge_point_ids,a.learning_objectives,v.definition,ar.result FROM learning_sessions l JOIN assets a ON a.id=l.asset_id JOIN asset_versions v ON v.asset_id=l.asset_id AND v.version=l.asset_version LEFT JOIN assessment_results ar ON ar.session_id=l.id WHERE l.id=$1 AND l.user_id=$2',[id,userId]);if(!q.rows[0])return null;const [events,hints]=await Promise.all([db.query('SELECT id,type,payload,evaluated_result,created_at FROM interaction_events WHERE session_id=$1 ORDER BY created_at DESC',[id]),db.query('SELECT strategy,hint_level,created_at FROM tutor_interventions WHERE session_id=$1 ORDER BY created_at DESC LIMIT 20',[id])]);return deriveState(q.rows[0],events.rows,hints.rows,q.rows[0].result)}
app.get('/api/learning/sessions/:id/context',need(),wrap(async(r,s)=>{const state=await contextFor(r.params.id,r.identity!.id);if(!state){s.status(404).json({error:'学习会话不存在'});return}s.json(state)}));
app.get('/api/learning/sessions/:id/tutor/history',need(),wrap(async(r,s)=>{
  const state=await contextFor(r.params.id,r.identity!.id);if(!state){s.status(404).json({error:'学习会话不存在'});return}
  const q=await db.query('SELECT id,role,content,source,context,created_at FROM tutor_messages WHERE session_id=$1 ORDER BY created_at,CASE role WHEN \'student\' THEN 0 ELSE 1 END,id LIMIT 100',[r.params.id]);
  s.json({items:q.rows,retention_days:30,conversation_epoch:state.conversation_epoch});
}));
app.delete('/api/learning/sessions/:id/tutor/history',need(),wrap(async(r,s)=>{
  const client=await db.connect();try{
    await client.query('BEGIN');
    const own=await client.query('SELECT id FROM learning_sessions WHERE id=$1 AND user_id=$2 FOR UPDATE',[r.params.id,r.identity!.id]);
    if(!own.rows[0]){await client.query('ROLLBACK');s.status(404).json({error:'学习会话不存在'});return}
    const deleted=await client.query('DELETE FROM tutor_messages WHERE session_id=$1',[r.params.id]);
    const changed=await client.query('UPDATE learning_sessions SET tutor_epoch=tutor_epoch+1 WHERE id=$1 RETURNING tutor_epoch',[r.params.id]);
    await client.query('INSERT INTO audit_logs(id,actor_id,action,target_id) VALUES($1,$2,$3,$4)',[randomUUID(),r.identity!.id,'tutor.clear_conversation',r.params.id]);
    await client.query('COMMIT');s.json({cleared:true,deleted_messages:deleted.rowCount,conversation_epoch:changed.rows[0].tutor_epoch});
  }catch(e){await client.query('ROLLBACK');throw e}finally{client.release()}
}));
async function tutorResponse(r:Request,s:Response,trigger:'hint'|'question'|'summary'){
  const state=await contextFor(r.params.id,r.identity!.id);
  if(!state){s.status(404).json({error:'学习会话不存在'});return}
  if(state.tutor_enabled===false){s.status(403).json({error:'此课件未启用学习引导师'});return}
  if(state.expired){s.status(409).json({error:'学习会话已过期，请重新开始'});return}
  if(state.completed_at&&trigger!=='summary'){s.status(409).json({error:'学习已结束'});return}
  const planet=state.scene==='solar'?state.scene_state.selected_planet:null;
  if(r.body?.expectedPlanet!==undefined&&r.body.expectedPlanet!==planet){s.status(409).json({error:'当前行星尚未同步，请重新选择行星后再请求提示'});return}
  const question=trigger==='question'?r.body?.question:undefined;
  if(trigger==='question'&&(typeof question!=='string'||!question.trim()||question.length>500)){s.status(400).json({error:'问题须为 1–500 字'});return}
  if(r.body?.taskId){const active=state.course_context.graphic_tasks.find((t:any)=>t.id===r.body.taskId);if(!active){s.status(400).json({error:'当前学习任务不存在'});return}(state as any).active_task=active}
  if(r.body?.questionId){const active=state.course_context.questions.find((q:any)=>q.id===r.body.questionId);if(!active){s.status(400).json({error:'当前题目不存在'});return}(state as any).active_question=active}
  const count=await db.query("SELECT count(*)::int AS n,max(created_at) AS last FROM tutor_interventions WHERE session_id=$1",[r.params.id]);
  if(count.rows[0].n>=20){s.status(429).json({error:'本次学习的引导额度已用完'});return}
  if(count.rows[0].last&&Date.now()-new Date(count.rows[0].last).getTime()<3000){s.status(429).json({error:'请稍等几秒再请求提示'});return}
  const recentErrors=state.predictions.filter(x=>state.scene!=='solar'||x.planet===planet).slice(-3).filter(x=>x.result==='incorrect').length;
  const level=Math.min(3,1+(recentErrors>=2?1:0)+(count.rows[0].n>=3?1:0));
  const dialogue=await db.query("SELECT role,content FROM tutor_messages WHERE session_id=$1 AND context->>'conversation_epoch'=$2 AND ($3::text IS NULL OR context->>'planet'=$3) AND COALESCE(context->>'scope','related')='related' ORDER BY created_at DESC,CASE role WHEN 'tutor' THEN 0 ELSE 1 END,id DESC LIMIT 8",[r.params.id,String(state.conversation_epoch),planet]);
  const request={scene:state.scene,state:{...state,dialogue:dialogue.rows.reverse()},trigger,question,level};let answer:any,failed:null|string=null;
  const started=Date.now(),cancel=new AbortController();s.on('close',()=>cancel.abort());
  try{answer=await modelGuide(request,cancel.signal)}catch(e){failed=e instanceof Error?e.message:'model_error'}
  if(!answer)answer=preset(request);
  const context={scene:state.scene,planet,asset_version:state.asset_version,requested_at:new Date(started).toISOString(),conversation_epoch:state.conversation_epoch,scope:answer.scope||'related'};
  const client=await db.connect();let discarded=false;try{
    await client.query('BEGIN');
    const live=(await client.query('SELECT tutor_epoch,completed_at FROM learning_sessions WHERE id=$1 AND user_id=$2 FOR UPDATE',[r.params.id,r.identity!.id])).rows[0];
    discarded=!live||live.tutor_epoch!==state.conversation_epoch||!!live.completed_at&&trigger!=='summary';
    if(!discarded){
      if(question)await client.query("INSERT INTO tutor_messages(id,session_id,role,content,source,context) VALUES($1,$2,'student',$3,'student',$4)",[randomUUID(),r.params.id,question.trim(),JSON.stringify(context)]);
      await client.query("INSERT INTO tutor_messages(id,session_id,role,content,source,context) VALUES($1,$2,'tutor',$3,$4,$5)",[randomUUID(),r.params.id,answer.content,answer.source,JSON.stringify(context)]);
    }
    // Clearing text must not reset quota or conceal a model request already issued.
    await client.query('INSERT INTO tutor_interventions(id,session_id,trigger_type,strategy,hint_level) VALUES($1,$2,$3,$4,$5)',[randomUUID(),r.params.id,trigger,answer.strategy,level]);
    await client.query('INSERT INTO ai_usage_records(id,session_id,provider,model,request_type,status,input_tokens,output_tokens,duration_ms,error_code) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[randomUUID(),r.params.id,answer.provider||'none',answer.model||'preset',trigger,discarded?'discarded':answer.scope==='off_topic'?'redirected':answer.scope==='clarify'?'clarified':answer.source==='model'?'ok':failed?'fallback':'no_key',answer.usage?.prompt_tokens||null,answer.usage?.completion_tokens||null,Date.now()-started,discarded?'conversation_changed':failed]);
    await client.query('COMMIT');
  }catch(e){await client.query('ROLLBACK');throw e}finally{client.release()}
  if(discarded){s.status(409).json({error:'对话已清空或学习已结束，这条旧回复已取消'});return}
  s.json({content:answer.content,strategy:answer.strategy,hint_level:level,source:answer.source,scope:answer.scope||'related',context,ai_available:answer.source==='model',model_error:failed?'模型暂不可用，已使用预设教学提示':null});
}
app.post('/api/learning/sessions/:id/tutor/messages',need(),wrap(async(r,s)=>tutorResponse(r,s,'question')));
app.post('/api/learning/sessions/:id/tutor/hints',need(),wrap(async(r,s)=>tutorResponse(r,s,'hint')));
app.post('/api/learning/sessions/:id/tutor/summary',need(),wrap(async(r,s)=>tutorResponse(r,s,'summary')));
app.get('/vendor/three.js',wrap(async(_r,s)=>{s.type('application/javascript').send(await readFile(resolve('node_modules/three/build/three.module.js'),'utf8'))}));
registerCoverRoutes(app,db,need);
registerCreationRoutes(app,db,need);
registerAnimationStudioRoutes(app,db,need);
registerPublicationMatching(app,db,need);
registerCommunityRoutes(app,db,need);
registerIntegrationRoutes(app,db,need);
registerAiSettings(app,db,need);
app.get('/vendor/three.core.js',wrap(async(_r,s)=>{s.type('application/javascript').send(await readFile(resolve('node_modules/three/build/three.core.js'),'utf8'))}));
app.get('/task-contract.js',wrap(async(_r,s)=>{s.type('application/javascript').send(await readFile(resolve('build/task-contract.js'),'utf8'))}));
app.get('/browser-id.js',wrap(async(_r,s)=>{s.type('application/javascript').send(await readFile(resolve('dist/browser-id.js'),'utf8'))}));
app.get('/select-ui.js',wrap(async(_r,s)=>{s.type('application/javascript').send(await readFile(resolve('dist/select-ui.js'),'utf8'))}));
app.get('/vendor/gsap.js',wrap(async(_r,s)=>{s.type('application/javascript').send(await readFile(resolve('node_modules/gsap/dist/gsap.min.js'),'utf8'))}));
app.get('/hyperframes-timeline.js',wrap(async(_r,s)=>{s.type('application/javascript').send(await readFile(resolve('dist/hyperframes-timeline.js'),'utf8'))}));
app.get('/creation-progress.js',wrap(async(_r,s)=>{s.type('application/javascript').send(await readFile(resolve('dist/creation-progress.js'),'utf8'))}));
app.get('/numeric-answer.js',wrap(async(_r,s)=>{s.type('application/javascript').send(await readFile(resolve('build/numeric-answer.js'),'utf8'))}));
app.get('/fraction-objects.js',wrap(async(_r,s)=>{s.type('application/javascript').send(await readFile(resolve('build/fraction-objects.js'),'utf8'))}));
app.get('/courseware-sandbox.js',wrap(async(_r,s)=>{s.type('application/javascript').send(await readFile(resolve('build/courseware-sandbox.js'),'utf8'))}));
app.get('/courseware-math.js',wrap(async(_r,s)=>{s.type('application/javascript').send(await readFile(resolve('build/courseware-math.js'),'utf8'))}));
app.get('/courseware-motion.js',wrap(async(_r,s)=>{s.type('application/javascript').send(await readFile(resolve('build/courseware-motion.js'),'utf8'))}));
app.get('/courseware-player.js',wrap(async(_r,s)=>{s.type('application/javascript').send(await readFile(resolve('dist/courseware-player.js'),'utf8'))}));
app.get('/pizza-fraction.js',wrap(async(_r,s)=>{s.type('application/javascript').send(await readFile(resolve('dist/pizza-fraction.js'),'utf8'))}));
app.get('/concept-lab.js',wrap(async(_r,s)=>{s.type('application/javascript').send(await readFile(resolve('dist/concept-lab.js'),'utf8'))}));
app.get('/animation-player.js',wrap(async(_r,s)=>{s.type('application/javascript').send(await readFile(resolve('dist/animation-player.js'),'utf8'))}));
app.get('/animation-studio-ui.js',wrap(async(_r,s)=>{s.type('application/javascript').send(await readFile(resolve('dist/animation-studio-ui.js'),'utf8'))}));
app.get('/series-circuit.js',wrap(async(_r,s)=>{s.type('application/javascript').send(await readFile(resolve('dist/series-circuit.js'),'utf8'))}));
app.get('/graphic-scenes.js',wrap(async(_r,s)=>{s.type('application/javascript').send(await readFile(resolve('dist/graphic-scenes.js'),'utf8'))}));
app.get('/number-line-pair.js',wrap(async(_r,s)=>{s.type('application/javascript').send(await readFile(resolve('dist/number-line-pair.js'),'utf8'))}));
app.get('/extra-scenes.js',wrap(async(_r,s)=>{s.type('application/javascript').send(await readFile(resolve('dist/extra-scenes.js'),'utf8'))}));
app.get('/cover-art.js',wrap(async(_r,s)=>{s.type('application/javascript').send(await readFile(resolve('build/cover-art.js'),'utf8'))}));
app.get('/cover-ui.js',wrap(async(_r,s)=>{s.type('application/javascript').send(await readFile(resolve('dist/cover-ui.js'),'utf8'))}));
app.get('/work-edit-ui.js',wrap(async(_r,s)=>{s.type('application/javascript').send(await readFile(resolve('dist/work-edit-ui.js'),'utf8'))}));
app.get('/creation-ui.js',wrap(async(_r,s)=>{s.type('application/javascript').send(await readFile(resolve('dist/creation-ui.js'),'utf8'))}));
app.get('/task-plan-editor.js',wrap(async(_r,s)=>{s.type('application/javascript').send(await readFile(resolve('dist/task-plan-editor.js'),'utf8'))}));
app.get('/community-ui.js',wrap(async(_r,s)=>{s.type('application/javascript').send(await readFile(resolve('dist/community-ui.js'),'utf8'))}));
app.get('/integration-ui.js',wrap(async(_r,s)=>{s.type('application/javascript').send(await readFile(resolve('dist/integration-ui.js'),'utf8'))}));
app.get('/ai-settings-ui.js',wrap(async(_r,s)=>{s.type('application/javascript').send(await readFile(resolve('dist/ai-settings-ui.js'),'utf8'))}));
app.get('/theme.css',wrap(async(_r,s)=>{s.type('text/css').send(await readFile(resolve('dist/theme.css'),'utf8'))}));
app.get('/',wrap(async(_r,s)=>{s.type('html').send(await readFile(resolve('dist/app.html'),'utf8'))}));
app.use((err:Error,_r:Request,s:Response,_n:NextFunction)=>{if((err as any).type==='entity.too.large'){s.status(413).json({error:'内容超过大小限制，图片最大4MB'});return}if(err instanceof SessionConflict){s.status(err.status).json({error:err.message});return}console.error(err.message);s.status(500).json({error:'服务暂时不可用'})});
const port=Number(process.env.PORT||4317),host=process.env.HOST||'127.0.0.1';app.listen(port,host,()=>console.log(`Lumate Studio on ${host}:${port}`));
