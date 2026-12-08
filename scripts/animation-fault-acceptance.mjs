import {access,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {renderVideo,validateVideoSpec} from '/app/build/animation-studio.js';

// Run inside the local Docker renderer. Faults are test-only callbacks, never model output.
const root='/data/animation-videos/qa-fault',spec={title:'负数数轴示意',subject:'数学',engine:'vector_math',duration:6,background:'#EAF4FF',scenes:[{at:0,title:'落点',narration:'先观察数轴和两个负数的位置。',focus:'数轴'},{at:3,title:'比较',narration:'负一在负三的右边，因此负三小于负一。',focus:'负一高亮'}],objects:[{id:'axis',shape:'line',color:'#6655CC',width:900,height:8,layer:1,frames:[{at:0,x:50,y:45},{at:6,x:50,y:45,scale:1.1}]},{id:'neg3',shape:'circle',color:'#EF6B64',label:'−3',width:70,layer:2,frames:[{at:0,x:50,y:43,opacity:0},{at:3,x:35,y:43,opacity:1},{at:6,x:35,y:43,opacity:1}]},{id:'neg1',shape:'circle',color:'#6B5BDD',label:'−1',width:70,layer:2,frames:[{at:0,x:50,y:43,opacity:0},{at:3,x:45,y:43,opacity:1},{at:6,x:45,y:43,scale:1.25}]}]};
validateVideoSpec(spec);
const results=[];
async function runCase(name,point,permanent){
 const id=randomUUID(),calls=[];let success=false,error='';
 try{const value=await renderVideo(spec,root,undefined,undefined,id,(stage,attempt)=>{if(stage===point){calls.push(attempt);if(permanent||attempt===1)throw Error(`注入${point}失败`)}});success=value.audioReady;await access(value.video)}catch(e){error=e instanceof Error?e.message:String(e)}
 let leaked=false;try{await access(join(root,id,'final.mp4'));leaked=true}catch{}
 const ok=permanent?!success&&!leaked&&calls.length===3:success&&leaked&&calls.length===2;
 const result={name,point,permanent,ok,calls,error,video:leaked?join(root,id,'final.mp4'):null};results.push(result);console.log(JSON.stringify(result));
}
await runCase('第二幕失败一次后恢复','scene2_render',false);
const retained=results[0]?.video;
await runCase('第二幕持续失败不得导出','scene2_render',true);
await runCase('配音合并失败一次后恢复','audio_mux',false);
await runCase('配音合并持续失败不得导出','audio_mux',true);
if(retained)await access(retained);
await writeFile('/tmp/animation-fault-results.json',JSON.stringify({passed:results.filter(x=>x.ok).length,total:results.length,retainedOriginal:!!retained,results},null,2));
if(results.some(x=>!x.ok))process.exitCode=1;
