import {validParameters} from './scene-catalog.js';
import type pg from 'pg';

const config=(name:string,value:number,min:number,max:number)=>{
  const n=Number(process.env[name]??value);
  if(!Number.isFinite(n)||n<min||n>max)throw new Error(`${name} 配置无效`);
  return n;
};
export const timeConfig={heartbeatSeconds:config('LEARNING_HEARTBEAT_SECONDS',15,1,60),maxIntervalSeconds:config('LEARNING_MAX_INTERVAL_SECONDS',45,1,120),idleSeconds:config('LEARNING_IDLE_SECONDS',60,1,300),leaseSeconds:config('LEARNING_LEASE_SECONDS',45,1,120)};
export const sessionStatus=(s:any,now=Date.now())=>s.completed_at?'completed':s.cancelled_at?'cancelled':now-new Date(s.started_at).getTime()>=7*86400000?'expired':'learning';
export class SessionConflict extends Error{constructor(public status:number,message:string){super(message)}}

// 调用方必须已在事务中锁定对应 learning_sessions 行。
export async function lockWritable(client:pg.PoolClient,id:string,userId:string,writer:string,expectedRevision?:unknown){
  const s=(await client.query(`SELECT l.*,a.status AS asset_status,a.deleted_at FROM learning_sessions l JOIN assets a ON a.id=l.asset_id WHERE l.id=$1 AND l.user_id=$2 FOR UPDATE OF l`,[id,userId])).rows[0];
  if(!s)throw new SessionConflict(404,'学习会话不存在');
  const denied=await client.query(`SELECT 1 FROM integration_task_links t LEFT JOIN external_identity_links i ON i.provider_id=t.client_id AND i.external_subject=t.external_subject LEFT JOIN integration_clients c ON c.id=t.client_id WHERE t.studio_session_id=$1 AND (i.link_status IS DISTINCT FROM 'active' OR c.enabled IS DISTINCT FROM true OR EXISTS(SELECT 1 FROM integration_access_revocations v WHERE v.client_id=t.client_id AND v.external_subject=t.external_subject AND v.external_course_id=t.external_course_id))`,[id]);
  if(denied.rowCount)throw new SessionConflict(403,'外部学习授权已撤销');
  if(sessionStatus(s)!=='learning')throw new SessionConflict(409,'学习会话已结束、取消或过期');
  if(s.asset_status!=='published'||s.deleted_at)throw new SessionConflict(403,'课件已下架，学习记录仍可只读查看');
  if(s.writer_id&&s.writer_id!==writer&&new Date(s.writer_lease_expires_at).getTime()>Date.now())throw new SessionConflict(409,'另一个页面正在学习，请关闭该页面或等待写入租约到期后重试');
  if(expectedRevision!==undefined&&(!Number.isInteger(expectedRevision)||expectedRevision!==s.revision))throw new SessionConflict(409,'学习状态已更新，请刷新后继续');
  const changed=s.writer_id!==writer;
  await client.query(`UPDATE learning_sessions SET writer_id=$2,writer_lease_expires_at=clock_timestamp()+($3::float*interval '1 second'),last_heartbeat_at=CASE WHEN $4 THEN NULL ELSE last_heartbeat_at END,heartbeat_visible=CASE WHEN $4 THEN false ELSE heartbeat_visible END WHERE id=$1`,[id,writer,timeConfig.leaseSeconds,changed]);
  if(changed){s.last_heartbeat_at=null;s.heartbeat_visible=false}
  return s;
}

export function creditedSeconds(s:any,now:number,visible:boolean){
  if(!visible||!s.heartbeat_visible||!s.last_heartbeat_at||!s.last_activity_at)return 0;
  const gap=(now-new Date(s.last_heartbeat_at).getTime())/1000;
  if(gap<=0||gap>timeConfig.maxIntervalSeconds)return 0;
  const activeUntil=new Date(s.last_activity_at).getTime()+timeConfig.idleSeconds*1000;
  return Math.max(0,Math.min(gap,(activeUntil-new Date(s.last_heartbeat_at).getTime())/1000,timeConfig.maxIntervalSeconds));
}

export async function heartbeat(client:pg.PoolClient,id:string,userId:string,writer:string,key:string,visible:boolean){
  // 锁行后再检查幂等键，抵抗两个同时到达的相同心跳。
  const owner=(await client.query('SELECT id FROM learning_sessions WHERE id=$1 AND user_id=$2 FOR UPDATE',[id,userId])).rowCount;
  if(!owner)throw new SessionConflict(404,'学习会话不存在');
  const prior=(await client.query('SELECT response FROM learning_heartbeats WHERE session_id=$1 AND heartbeat_key=$2',[id,key])).rows[0];
  if(prior)return {...prior.response,duplicate:true};
  const s=await lockWritable(client,id,userId,writer);
  const now=Number((await client.query('SELECT extract(epoch FROM clock_timestamp())*1000 AS ms')).rows[0].ms);
  const increment=creditedSeconds(s,now,visible);
  const q=await client.query(`UPDATE learning_sessions SET active_seconds=CASE WHEN time_source IS NOT NULL THEN COALESCE(active_seconds,0)+$2 ELSE active_seconds END,last_heartbeat_at=to_timestamp($3/1000.0),heartbeat_visible=$4,writer_lease_expires_at=CASE WHEN $4 THEN writer_lease_expires_at ELSE clock_timestamp() END WHERE id=$1 RETURNING active_seconds,time_source,revision`,[id,increment,now,visible]);
  const response={...q.rows[0],heartbeat_interval_seconds:timeConfig.heartbeatSeconds,duplicate:false};
  await client.query('INSERT INTO learning_heartbeats(session_id,heartbeat_key,response) VALUES($1,$2,$3)',[id,key,JSON.stringify(response)]);
  return response;
}

export async function recordActivity(client:pg.PoolClient,id:string){
  await client.query(`UPDATE learning_sessions SET last_activity_at=clock_timestamp(),active_seconds=COALESCE(active_seconds,0),time_source=COALESCE(time_source,'server_activity_window_v1'),revision=revision+1 WHERE id=$1`,[id]);
}
export function activityEvidence(type:string,payload:Record<string,unknown>,assetType:string,definition?:any){
  if(assetType==='interactive'&&['parameter_changed','object_dragged'].includes(type))return validParameters(assetType,payload,definition);
  if(type==='prediction_submitted')return true; // 仅在 evaluate() 已成功校验后调用。
  if(type==='option_selected')return assetType==='solar'&&['水星','金星','地球','火星','木星','土星','天王星','海王星'].includes(String(payload.planet));
  if(type!=='parameter_changed')return false;
  if(['geometry','function','circuit'].includes(assetType))return validParameters(assetType,payload);
  const fields=assetType==='fraction'?['a','b','c','d']:assetType==='lever'?['leftForce','leftArm','rightForce','rightArm']:[];
  return fields.length>0&&fields.every(k=>Number.isInteger(payload[k])&&Number(payload[k])>=(assetType==='fraction'&&['a','c'].includes(k)?0:1)&&Number(payload[k])<=(assetType==='fraction'?20:10));
}
export async function stopClock(client:pg.PoolClient,s:any){
  const now=Number((await client.query('SELECT extract(epoch FROM clock_timestamp())*1000 AS ms')).rows[0].ms);
  await client.query('UPDATE learning_sessions SET active_seconds=CASE WHEN time_source IS NULL THEN active_seconds ELSE COALESCE(active_seconds,0)+$2 END,heartbeat_visible=false,writer_lease_expires_at=clock_timestamp() WHERE id=$1',[s.id,creditedSeconds(s,now,true)]);
}
