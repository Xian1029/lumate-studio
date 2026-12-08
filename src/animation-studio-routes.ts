import type {Express,Request,Response,NextFunction} from 'express';
import type pg from 'pg';
import {randomUUID} from 'node:crypto';
import {resolve,basename} from 'node:path';
import {access} from 'node:fs/promises';
import {generateVideoSpec,renderVideo,renderVideoSvg,validateVideoSpec,type AnimationSpec} from './animation-studio.js';

const enabled=()=>process.env.ANIMATION_VIDEO_ENABLED==='1';
const root=()=>resolve(process.env.ANIMATION_VIDEO_DIR||'/tmp/lumate-animation-videos');
const controllers=new Map<string,AbortController>();
let pumping=false;
const errorText=(error:unknown)=>error instanceof Error?error.message.slice(0,300):'动画制作失败，请手动重试';
export function registerAnimationStudioRoutes(app:Express,db:pg.Pool,need:(roles?:string[])=>(r:Request,s:Response,n:NextFunction)=>void){
 const wrap=(fn:(r:Request,s:Response)=>Promise<void>)=>(r:Request,s:Response,n:NextFunction)=>{fn(r,s).catch(n)};
 const available=(r:Request,s:Response,n:NextFunction)=>{if(!enabled()){s.status(404).json({error:'动画视频功能尚未启用'});return}n()};
 const own=async(id:string|undefined,user:string)=>{if(!id||!/^[0-9a-f-]{36}$/i.test(id))return null;return (await db.query('SELECT * FROM animation_video_jobs WHERE id=$1 AND owner_id=$2',[id,user])).rows[0]??null};
 async function pump(){
  if(pumping||!enabled())return;pumping=true;
  try{for(;;){
   const q=await db.query("UPDATE animation_video_jobs SET status='PLANNING',updated_at=now() WHERE id=(SELECT id FROM animation_video_jobs WHERE status='QUEUED' ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING *");const job=q.rows[0];if(!job)break;
   const controller=new AbortController();controllers.set(job.id,controller);
   try{
    const base=job.parent_id?(await db.query('SELECT spec FROM animation_video_jobs WHERE id=$1 AND owner_id=$2 AND status=$3',[job.parent_id,job.owner_id,'SUCCEEDED'])).rows[0]?.spec as AnimationSpec|undefined:undefined;
    if(job.parent_id&&!base)throw Error('原版本不存在或尚未制作完成');
    const result=await generateVideoSpec(job.prompt,base,job.edit_instruction??undefined,controller.signal);
    if(controller.signal.aborted)throw Error('制作已取消');
    await db.query("UPDATE animation_video_jobs SET status='RENDERING',progress=10,attempts=$2,spec=$3,updated_at=now() WHERE id=$1 AND status='PLANNING'",[job.id,result.attempts,JSON.stringify(result.spec)]);
    const output=await renderVideo(result.spec,root(),controller.signal,progress=>{void db.query("UPDATE animation_video_jobs SET progress=$2,updated_at=now() WHERE id=$1 AND status='RENDERING'",[job.id,Math.min(99,10+Math.round(progress*.89))]).catch(()=>{})},job.id);
    if(!output.audioReady||basename(output.video)!=='final.mp4')throw Error('完整配音视频未生成，请手动重试');
    await db.query("UPDATE animation_video_jobs SET status='SUCCEEDED',progress=100,video_path=$2,audio_ready=true,spec=$3,updated_at=now() WHERE id=$1 AND status='RENDERING'",[job.id,output.video,JSON.stringify(output.spec)]);
   }catch(e){await db.query("UPDATE animation_video_jobs SET status='FAILED',error=$2,attempts=GREATEST(attempts,$3),updated_at=now() WHERE id=$1 AND status NOT IN ('CANCELLED','SUCCEEDED')",[job.id,errorText(e),Number((e as any)?.attempts)||0]).catch(()=>{})}
   finally{controllers.delete(job.id)}
  }}finally{pumping=false;void db.query("SELECT 1 FROM animation_video_jobs WHERE status='QUEUED' LIMIT 1").then(q=>{if(q.rowCount)void pump()}).catch(e=>console.error('animation queue check failed',errorText(e)))}
 }
 app.get('/api/animation/capabilities',need(),(_r,s)=>s.json({enabled:enabled(),video:'1080p MP4',narration:process.platform==='darwin'||process.env.CREATION_SKILLS_URL?'本机中文语音':'未配置中文语音服务'}));
 app.get('/api/animation/jobs',need(),available,wrap(async(r,s)=>{const q=await db.query('SELECT id,parent_id,prompt,edit_instruction,status,progress,attempts,error,audio_ready,created_at,updated_at FROM animation_video_jobs WHERE owner_id=$1 ORDER BY created_at DESC LIMIT 50',[r.identity!.id]);s.json({jobs:q.rows})}));
 app.post('/api/animation/jobs',need(['teacher','admin']),available,wrap(async(r,s)=>{const prompt=r.body?.prompt;if(typeof prompt!=='string'||prompt.trim().length<4||prompt.length>1000){s.status(400).json({error:'请输入 4–1000 字中文创意'});return}const id=randomUUID();await db.query("INSERT INTO animation_video_jobs(id,owner_id,prompt,status) VALUES($1,$2,$3,'QUEUED')",[id,r.identity!.id,prompt.trim()]);void pump();s.status(202).json({id,status:'QUEUED'})}));
 app.get('/api/animation/jobs/:id',need(),available,wrap(async(r,s)=>{const job=await own(r.params.id,r.identity!.id);if(!job){s.status(404).json({error:'任务不存在'});return}const {video_path,...safe}=job;s.json(safe)}));
 app.get('/api/animation/jobs/:id/frame',need(),available,wrap(async(r,s)=>{const job=await own(r.params.id,r.identity!.id);if(!job?.spec){s.status(404).json({error:'分镜尚未生成'});return}try{validateVideoSpec(job.spec)}catch{s.status(422).json({error:'分镜数据无效'});return}const time=Number(r.query.t??0);if(!Number.isFinite(time)){s.status(400).json({error:'时间无效'});return}s.type('image/svg+xml');s.setHeader('Cache-Control','private, no-store');s.send(renderVideoSvg(job.spec,Math.max(0,Math.min(job.spec.duration,time))))}));
 app.post('/api/animation/jobs/:id/edit',need(['teacher','admin']),available,wrap(async(r,s)=>{const original=await own(r.params.id,r.identity!.id),instruction=r.body?.instruction;if(!original||original.status!=='SUCCEEDED'){s.status(409).json({error:'原动画尚未完成'});return}if(typeof instruction!=='string'||instruction.trim().length<3||instruction.length>500){s.status(400).json({error:'请填写 3–500 字修改要求'});return}const id=randomUUID();await db.query("INSERT INTO animation_video_jobs(id,owner_id,parent_id,prompt,edit_instruction,status) VALUES($1,$2,$3,$4,$5,'QUEUED')",[id,r.identity!.id,original.id,original.prompt,instruction.trim()]);void pump();s.status(202).json({id,status:'QUEUED',parent_id:original.id})}));
 app.post('/api/animation/jobs/:id/retry',need(['teacher','admin']),available,wrap(async(r,s)=>{const original=await own(r.params.id,r.identity!.id);if(!original||!['FAILED','CANCELLED'].includes(original.status)&&!(original.status==='SUCCEEDED'&&!original.audio_ready)){s.status(409).json({error:'只能重试失败、取消或缺少配音的任务'});return}const id=randomUUID();await db.query("INSERT INTO animation_video_jobs(id,owner_id,parent_id,prompt,edit_instruction,status) VALUES($1,$2,$3,$4,$5,'QUEUED')",[id,r.identity!.id,original.parent_id,original.prompt,original.edit_instruction]);void pump();s.status(202).json({id,status:'QUEUED'})}));
 app.post('/api/animation/jobs/:id/cancel',need(['teacher','admin']),available,wrap(async(r,s)=>{const job=await own(r.params.id,r.identity!.id);if(!job){s.status(404).json({error:'任务不存在'});return}if(!['QUEUED','PLANNING','RENDERING'].includes(job.status)){s.status(409).json({error:'任务已经结束'});return}await db.query("UPDATE animation_video_jobs SET status='CANCELLED',error='用户取消制作',updated_at=now() WHERE id=$1",[job.id]);controllers.get(job.id)?.abort();s.json({status:'CANCELLED'})}));
 app.get('/api/animation/jobs/:id/video',need(),available,wrap(async(r,s)=>{const job=await own(r.params.id,r.identity!.id);if(!job||job.status!=='SUCCEEDED'||typeof job.video_path!=='string'){s.status(404).json({error:'视频尚未生成'});return}if(!job.audio_ready){s.status(409).json({error:'此版本缺少配音，不能导出；请手动重试'});return}const base=resolve(root(),job.id),path=resolve(job.video_path);if(!path.startsWith(base+'/')||basename(path)!=='final.mp4'){s.status(403).json({error:'视频路径无效'});return}try{await access(path)}catch{s.status(410).json({error:'视频文件暂不可用，请重试制作'});return}s.type('video/mp4');s.sendFile(path)}));
 // A process restart cannot make a task disappear: resume queued and interrupted work.
 if(enabled())void db.query("UPDATE animation_video_jobs SET status='QUEUED',progress=0,updated_at=now() WHERE status IN ('PLANNING','RENDERING')").then(()=>pump()).catch(e=>console.error('animation recovery failed',errorText(e)));
}
