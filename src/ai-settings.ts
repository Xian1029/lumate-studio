import type {Express,Request,Response,NextFunction} from 'express';
import type pg from 'pg';
import {createCipheriv,createDecipheriv,randomBytes,randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {SessionConflict} from './session-reliability.js';

const providers={deepseek:{base:'https://api.deepseek.com',model:'deepseek-chat'},openai:{base:'https://api.openai.com/v1',model:'gpt-4o-mini'}};
type Config={provider:keyof typeof providers;model:string;apiKey:string;enabled:boolean;timeoutMs:number;revision:number};
let current:Config;
const filename=()=>process.env.AI_SETTINGS_FILE||resolve('var/ai-settings.enc');
const encryptionKey=()=>/^[0-9a-f]{64}$/i.test(process.env.AI_SETTINGS_ENCRYPTION_KEY||'')?Buffer.from(process.env.AI_SETTINGS_ENCRYPTION_KEY!,'hex'):null;
export function encryptSettings(value:Config,key:Buffer){const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv),data=Buffer.concat([c.update(JSON.stringify(value),'utf8'),c.final()]);return JSON.stringify({v:1,iv:iv.toString('base64'),tag:c.getAuthTag().toString('base64'),data:data.toString('base64')})}
export function decryptSettings(value:string,key:Buffer):Config{const x=JSON.parse(value);if(x.v!==1)throw new Error('Unsupported settings');const d=createDecipheriv('aes-256-gcm',key,Buffer.from(x.iv,'base64'));d.setAuthTag(Buffer.from(x.tag,'base64'));return JSON.parse(Buffer.concat([d.update(Buffer.from(x.data,'base64')),d.final()]).toString('utf8'))}
function apply(c:Config){current=c;process.env.AI_API_KEY=c.enabled?c.apiKey:'';process.env.AI_PROVIDER=c.provider;process.env.AI_MODEL=c.model;process.env.AI_BASE_URL=providers[c.provider].base;process.env.AI_TIMEOUT_MS=String(c.timeoutMs)}
export async function initializeAiSettings(db:pg.Pool){
 current={provider:process.env.AI_PROVIDER==='openai'?'openai':'deepseek',model:process.env.AI_MODEL||'deepseek-chat',apiKey:process.env.AI_API_KEY||'',enabled:!!process.env.AI_API_KEY,timeoutMs:Number(process.env.AI_TIMEOUT_MS)||20000,revision:0};
 const stored=await db.query("SELECT encrypted_value FROM system_settings WHERE key='ai'");
 let raw=stored.rows[0]?.encrypted_value;
 if(!raw){try{raw=await readFile(filename(),'utf8')}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e}}
 if(raw){
  const key=encryptionKey();if(!key)throw new Error('AI 配置需要原加密密钥');
  const value=decryptSettings(raw,key);if(!providers[value.provider]||typeof value.apiKey!=='string')throw new Error('AI 配置无效');
  await db.query("INSERT INTO system_settings(key,encrypted_value,revision) VALUES('ai',$1,$2) ON CONFLICT(key) DO NOTHING",[raw,value.revision]);
  const latest=await db.query("SELECT encrypted_value FROM system_settings WHERE key='ai'");
  apply(decryptSettings(latest.rows[0].encrypted_value,key));
 }

}
export const publicSettings=()=>({provider:current.provider,model:current.model,enabled:current.enabled,timeoutMs:current.timeoutMs,revision:current.revision,keyConfigured:!!current.apiKey,keyMasked:current.apiKey?'••••••••'+current.apiKey.slice(-4):'',storageReady:!!encryptionKey()});
function candidate(body:any):Config{
 if(!body||!['deepseek','openai'].includes(body.provider)||typeof body.enabled!=='boolean'||typeof body.model!=='string'||!/^[\w.:/\-]{1,100}$/.test(body.model)||!Number.isInteger(body.timeoutMs)||body.timeoutMs<3000||body.timeoutMs>20000||typeof body.apiKey!=='string'||body.apiKey.length>512||/[\r\n\s]/.test(body.apiKey))throw new SessionConflict(400,'请检查服务商、模型、Key 和等待时间');
 const apiKey=body.clearKey?'':body.apiKey|| (body.provider===current.provider?current.apiKey:'');
 if(body.enabled&&apiKey.length<8)throw new SessionConflict(400,'启用 AI 前请输入有效 Key');
 return {provider:body.provider,model:body.model,enabled:body.enabled,apiKey,timeoutMs:body.timeoutMs,revision:current.revision+1};
}
async function verify(c:Config){
 if(!c.apiKey)throw new SessionConflict(400,'请输入 Key 后再测试连接');
 try{const r=await fetch(providers[c.provider].base+'/models',{headers:{authorization:'Bearer '+c.apiKey},redirect:'error',signal:AbortSignal.timeout(10000)});if(!r.ok)throw new SessionConflict(400,r.status===401||r.status===403?'Key 未通过服务商验证，请检查后重试':r.status===429?'服务商请求频繁，请稍后重试':'服务商暂时不可用，请稍后重试');await r.body?.cancel()}catch(e){if(e instanceof SessionConflict)throw e;throw new SessionConflict(502,'无法连接模型服务，请稍后重试')}
}
export function registerAiSettings(app:Express,db:pg.Pool,need:(roles?:string[])=>(r:Request,s:Response,n:NextFunction)=>void){
 const wrap=(fn:(r:Request,s:Response)=>Promise<void>)=>(r:Request,s:Response,n:NextFunction)=>{s.set('Cache-Control','no-store');fn(r,s).catch(n)};
 const attempts=new Map<string,{start:number,count:number}>();let saving=false;
 const rate=(r:Request,s:Response,n:NextFunction)=>{const now=Date.now(),id=r.identity!.id,old=attempts.get(id),next=old&&now-old.start<60000?{...old,count:old.count+1}:{start:now,count:1};attempts.set(id,next);if(next.count>10){s.status(429).json({error:'配置操作较频繁，请一分钟后重试'});return}n()};
 app.get('/api/admin/ai-settings',need(['admin']),wrap(async(_r,s)=>{s.json(publicSettings())}));
 app.post('/api/admin/ai-settings/test',need(['admin']),rate,wrap(async(r,s)=>{await verify(candidate(r.body));await db.query('INSERT INTO audit_logs(id,actor_id,action,target_id) VALUES($1,$2,$3,$4)',[randomUUID(),r.identity!.id,'ai.settings.test','ai-settings']);s.json({ok:true,message:'连接成功，Key 已通过服务商验证。'})}));
 app.put('/api/admin/ai-settings',need(['admin']),rate,wrap(async(r,s)=>{
  if(saving)throw new SessionConflict(409,'另一项配置正在保存，请稍后重试');
  if(r.body?.expectedRevision!==current.revision)throw new SessionConflict(409,'配置已更新，请重新加载后编辑');
  const key=encryptionKey();if(!key)throw new SessionConflict(503,'当前服务尚未启用安全配置保存，请联系运维');
  const next=candidate(r.body);saving=true;
  try{
   if(next.enabled)await verify(next);
   const client=await db.connect();
   try{
    await client.query('BEGIN');
    const result=await client.query("INSERT INTO system_settings(key,encrypted_value,revision) VALUES('ai',$1,$2) ON CONFLICT(key) DO UPDATE SET encrypted_value=EXCLUDED.encrypted_value,revision=EXCLUDED.revision,updated_at=now() WHERE system_settings.revision=$3 RETURNING key",[encryptSettings(next,key),next.revision,r.body.expectedRevision]);
    if(!result.rowCount)throw new SessionConflict(409,'配置已更新，请重新加载后编辑');
    await client.query('INSERT INTO audit_logs(id,actor_id,action,target_id) VALUES($1,$2,$3,$4)',[randomUUID(),r.identity!.id,'ai.settings.save','ai-settings']);
    await client.query('COMMIT');
   }catch(e){await client.query('ROLLBACK');throw e}finally{client.release()}
   apply(next);s.json({...publicSettings(),message:'已保存到数据库，新的 AI 设置立即生效。'});
  }finally{saving=false}
 }));
}
