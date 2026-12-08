import {localAdminSession,localOrigin} from './helpers/local-docker.mjs';
import {writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';

const session=localAdminSession(),base=localOrigin+'/api/animation';
async function request(path,method='GET',body){const response=await fetch(base+path,{method,headers:{cookie:'studio_session='+session.token,'X-CSRF-Token':session.csrf,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});const data=await response.json().catch(()=>({}));if(!response.ok)throw Error(`${path}: ${response.status} ${data.error||'请求失败'}`);return data}
async function wait(id){const deadline=Date.now()+300000;for(;;){const job=await request('/jobs/'+id);if(['SUCCEEDED','FAILED','CANCELLED'].includes(job.status))return job;if(Date.now()>deadline)throw Error('动画生成超过 5 分钟');await new Promise(r=>setTimeout(r,2500))}}
try{
 const capabilities=await request('/capabilities');if(!capabilities.enabled)throw Error('动画视频功能开关未开启');
 const created=process.env.ANIMATION_E2E_BASE_ID?{id:process.env.ANIMATION_E2E_BASE_ID}:await request('/jobs','POST',{prompt:'用数轴动画比较负三与二。先显示零点，再让负三和二两个点沿数轴移动到正确位置，最后出现负三小于二的关系。'});
 const first=await wait(created.id);console.log(JSON.stringify({phase:process.env.ANIMATION_E2E_BASE_ID?'reused-real-generation':'generated',id:first.id,status:first.status,progress:first.progress,attempts:first.attempts,audioReady:first.audio_ready,error:first.error||null}));
 if(first.status!=='SUCCEEDED')throw Error('首次生成失败：'+first.error);
 const video=await fetch(base+'/jobs/'+first.id+'/video',{headers:{cookie:'studio_session='+session.token}});if(!video.ok)throw Error('视频下载失败：'+video.status);
 const bytes=Buffer.from(await video.arrayBuffer());if(bytes.length<100000)throw Error('MP4 文件过小');const root=resolve('qa-artifacts/animation-upgrade-20261203');await mkdir(root,{recursive:true});await writeFile(root+'/real-number-line.mp4',bytes);
 const edited=await request('/jobs/'+first.id+'/edit','POST',{instruction:'把表示负三的点改成紫色，其他对象与教学内容保持不变。'});const second=await wait(edited.id);console.log(JSON.stringify({phase:'edited',id:second.id,status:second.status,progress:second.progress,attempts:second.attempts,audioReady:second.audio_ready,error:second.error||null}));
 if(second.status!=='SUCCEEDED')throw Error('二次修改失败：'+second.error);
 const originalAgain=await request('/jobs/'+first.id);if(originalAgain.status!=='SUCCEEDED')throw Error('修改覆盖了原版本');
 const before=new Map(originalAgain.spec.objects.map(object=>[object.id,object]));
 const after=new Map(second.spec.objects.map(object=>[object.id,object]));
 const targetIds=new Set(originalAgain.spec.objects.filter(object=>/负三|负 3|-3|neg3|neg(?:ative)?[A-Za-z_]*dot/i.test((object.label||'')+' '+object.id)&&object.shape!=='text').map(object=>object.id));
 if(!targetIds.size||![...targetIds].some(id=>after.get(id)?.color.toLowerCase()!==before.get(id)?.color.toLowerCase()))throw Error('指定对象颜色未发生变化');
 for(const [id,object] of before)if(!targetIds.has(id)&&JSON.stringify(after.get(id))!==JSON.stringify(object))throw Error('修改误改了未指定对象：'+id);
 const sceneContent=scenes=>scenes.map(({at,title,narration})=>({at,title,narration}));
 if(JSON.stringify(sceneContent(originalAgain.spec.scenes))!==JSON.stringify(sceneContent(second.spec.scenes)))throw Error('颜色修改误改了分镜顺序或讲解');
 console.log(JSON.stringify({phase:'preservation',targetIds:[...targetIds],unchangedObjects:before.size-targetIds.size,scenesUnchanged:true}));
}finally{session.cleanup()}
