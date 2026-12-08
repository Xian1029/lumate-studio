import {readFile} from 'node:fs/promises';
import {randomUUID,randomBytes,createHash,scryptSync} from 'node:crypto';
import pg from 'pg';
export const base=process.env.TEST_ORIGIN||'http://127.0.0.1:4317';
const env=Object.fromEntries((await readFile('/private/tmp/lumate-studio-v061.env','utf8')).split('\n').filter(x=>x.includes('=')).map(x=>x.split(/=(.*)/s).slice(0,2)));
export const db=new pg.Pool({connectionString:process.env.DATABASE_URL||`postgres://studio:${encodeURIComponent(env.POSTGRES_PASSWORD)}@127.0.0.1:55438/studio`});
export const sha=s=>createHash('sha256').update(s).digest('hex');
export const password='test-only-password-0f2b8a41';
export async function setup(){
  for(const role of ['admin','teacher','student']){const salt=randomBytes(16).toString('hex');await db.query('INSERT INTO users(id,email,display_name,password_hash,role) VALUES($1,$2,$3,$4,$5) ON CONFLICT(email) DO NOTHING',[randomUUID(),`v061-${role}@example.test`,'验收'+role,`${salt}:${scryptSync(password,salt,64).toString('hex')}`,role])}
  const id='v061-'+randomBytes(6).toString('hex'),secret=randomBytes(32).toString('base64url');
  await db.query("INSERT INTO integration_clients(id,name,secret_hash,secret_suffix,origin,webhook_url,return_urls,scopes) VALUES($1,'V061 测试',$2,$3,$4,$5,$6,$7)",[id,sha(secret),secret.slice(-4),base,'http://localhost:49999/results',[base+'/return'],['assets:read','launch:create','results:receive','sessions:read']]);
  const kp=(await db.query("SELECT l.knowledge_point_id FROM asset_knowledge_links l WHERE asset_id='11111111-1111-4111-8111-111111111111' LIMIT 1")).rows[0].knowledge_point_id;
  await db.query("INSERT INTO external_knowledge_mappings(mapping_id,external_platform,external_course_id,external_chapter_id,external_knowledge_point_id,local_knowledge_point_id,mapping_type,mapping_status,verified_at) VALUES($1,$2,'course','chapter','kp',$3,'manual','verified',now())",[randomUUID(),id,kp]);
  return {id,secret,headers:{authorization:'Basic '+Buffer.from(id+':'+secret).toString('base64'),'x-integration-origin':base}};
}
export async function json(ctx,path,method='GET',data,headers={}){const r=await ctx.fetch(base+'/api'+path,{method,data,headers,maxRedirects:0});return {status:r.status(),data:await r.json()}}
export const launchBody=(subject,extra={})=>({externalUserId:subject,externalCourseId:'course',externalChapterId:'chapter',externalKnowledgePointId:'kp',externalTaskId:'task-'+subject,assetId:'11111111-1111-4111-8111-111111111111',returnTarget:base+'/return',...extra});
