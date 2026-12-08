import {readFile,writeFile,stat} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import sharp from 'sharp';
import {renderVideo,renderVideoSvg,validateVideoSpec} from '/app/build/animation-studio.js';

// Run inside the local Docker image against specs returned by the configured AI.
const exec=promisify(execFile),root='/tmp/animation-acceptance',out='/data/animation-videos/qa';
const only=new Set(String(process.env.ANIMATION_RENDER_ONLY||'').split(',').map(Number).filter(Boolean));
const resultFile=only.size?'/tmp/animation-render-retry-results.json':'/tmp/animation-render-results.json';
const results=[];
for(let number=1;number<=30;number++){
 if(only.size&&!only.has(number))continue;
 const started=Date.now(),name=`case-${String(number).padStart(2,'0')}`;
 try{
  const spec=JSON.parse(await readFile(`${root}/${name}.json`,'utf8'));validateVideoSpec(spec);
  const samples=[];
  for(const time of [0,spec.duration*.25,spec.duration*.5,spec.duration*.75])samples.push(await sharp(Buffer.from(renderVideoSvg(spec,time,{caption:false}))).resize(256,144).raw().toBuffer());
  const first=samples[0],differences=samples.slice(1).map(sample=>{let sum=0;for(let i=0;i<first.length;i++)sum+=Math.abs(sample[i]-first[i]);return Math.round(sum/first.length*100)/100});
  if(Math.max(...differences)<.15)throw Error('画面没有可测的视觉变化');
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),300000);
  let render;try{render=await renderVideo(spec,out,controller.signal)}finally{clearTimeout(timer)}
  const {stdout}=await exec('ffprobe',['-v','error','-show_entries','stream=codec_type,codec_name,width,height','-show_entries','format=duration','-of','json',render.video],{timeout:15000});
  const probe=JSON.parse(stdout),video=probe.streams?.find(s=>s.codec_type==='video'),audio=probe.streams?.find(s=>s.codec_type==='audio'),size=(await stat(render.video)).size;
  if(video?.width!==1920||video?.height!==1080||video.codec_name!=='h264'||audio?.codec_name!=='aac'||!render.audioReady||size<100000)throw Error('导出文件音视频格式或文件大小不合格');
  const result={case:number,name,ok:true,seconds:Number(probe.format.duration),bytes:size,difference:differences,elapsedMs:Date.now()-started,video:render.video};results.push(result);console.log(JSON.stringify(result));
 }catch(error){const result={case:number,name,ok:false,error:error instanceof Error?error.message:String(error),elapsedMs:Date.now()-started};results.push(result);console.log(JSON.stringify(result))}
 await writeFile(resultFile,JSON.stringify({completed:results.length,passed:results.filter(r=>r.ok).length,results},null,2));
}
