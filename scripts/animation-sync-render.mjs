import {readFile,writeFile,stat} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {randomUUID} from 'node:crypto';
import sharp from 'sharp';
import {renderVideo,validateVideoSpec} from '/app/build/animation-studio.js';

const exec=promisify(execFile),spec=JSON.parse(await readFile('/tmp/negative-number-sync.json','utf8'));validateVideoSpec(spec);
const answer=spec.objects.find(o=>o.label?.replace(/\s/g,'').replace(/−/g,'-')==='-3<-1');
const ticks=spec.objects.filter(o=>/^tick_/.test(o.id));
const x=(id)=>ticks.find(o=>o.id===id)?.frames.at(-1)?.x;
if(spec.scenes.length!==2||!spec.scenes[1].narration.includes('负一在负三的右边')||!answer||!(x('tick_m3')<x('tick_m1')&&x('tick_m1')<x('tick_0'))||Math.abs((x('tick_m1')-x('tick_m3'))/2-(x('tick_0')-x('tick_m1')))>0.1)throw Error('双分镜、数轴落点或结论不符合验收要求');
const id=randomUUID(),output=await renderVideo(spec,'/data/animation-videos/qa-sync',undefined,undefined,id),scene=output.spec.scenes[1],highlight=output.spec.objects.find(o=>/highlight/.test(o.id));
if(!highlight)throw Error('缺少负一高亮对象');
const a=highlight.frames.findLast(f=>f.at<=scene.at),b=highlight.frames.find(f=>f.at>scene.at&&(f.opacity??1)>.1);
const visualOnset=a&&b&&b.opacity!==a.opacity?scene.at+(.1-(a.opacity??1))/((b.opacity??1)-(a.opacity??1))*(b.at-a.at):NaN;
const audioOutput=await exec('ffmpeg',['-v','error','-i',output.video,'-vn','-ac','1','-ar','16000','-f','s16le','pipe:1'],{encoding:'buffer',maxBuffer:4000000,timeout:30000});const pcm=audioOutput.stdout;
const rms=(start)=>{const from=Math.floor(start*16000),to=Math.min(pcm.length/2,from+320);let sum=0;for(let i=Math.max(0,from);i<to;i++){const v=pcm.readInt16LE(i*2);sum+=v*v}return Math.sqrt(sum/Math.max(1,to-from))};
let voiceOnset=NaN;for(let t=scene.at-.2;t<scene.at+1;t+=.02)if(rms(t)>400){voiceOnset=Math.round(t*100)/100;break}
const frame=async(time)=>{const {stdout}=await exec('ffmpeg',['-v','error','-i',output.video,'-ss',String(time),'-frames:v','1','-f','image2pipe','-vcodec','png','pipe:1'],{encoding:'buffer',maxBuffer:10000000,timeout:30000});return sharp(stdout).extract({left:830,top:440,width:300,height:300}).resize(96,96).raw().toBuffer()};
const before=await frame(scene.at-.2),after=await frame(scene.at+.4);let visualDelta=0;for(let i=0;i<before.length;i++)visualDelta+=Math.abs(before[i]-after[i]);visualDelta=Math.round(visualDelta/before.length*100)/100;
const {stdout:voiceProbe}=await exec('ffprobe',['-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',`${output.dir}/voice-1.aiff`]);const narrationLength=Number(voiceProbe.trim());const reveal=answer.frames.find(f=>(f.opacity??1)>.2)?.at??Infinity;
const actualAnswer=output.spec.objects.find(o=>o.id===answer.id),answerReveal=actualAnswer?.frames.find(f=>(f.opacity??1)>.2)?.at??Infinity;
const result={ok:Number.isFinite(voiceOnset)&&Number.isFinite(visualOnset)&&Math.abs(voiceOnset-visualOnset)<=.5&&visualDelta>.3&&answerReveal<=scene.at+narrationLength+.5,audioOnset:voiceOnset,highlightOnset:visualOnset,offsetSeconds:Math.round(Math.abs(voiceOnset-visualOnset)*1000)/1000,visualDelta,answerReveal,narrationEnd:scene.at+narrationLength,video:output.video,bytes:(await stat(output.video)).size,sceneAt:scene.at};
await writeFile('/tmp/animation-sync-result.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));if(!result.ok)process.exitCode=1;
