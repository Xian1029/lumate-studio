import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {generateVideoSpec} from '../build/animation-studio.js';

const prompt='数学教学动画，严格制作两个分镜。第一幕在同一条等距数轴上让负三和负一先落到正确刻度。第二幕的中文配音必须说“负一在负三的右边”，说这句话时高亮负一，画面最后清晰显示“−3 < −1”。先正确落点，再解释比较结论。';
const root=resolve('qa-artifacts/animation-upgrade-20261203');await mkdir(root,{recursive:true});
const started=Date.now();
try{const result=await generateVideoSpec(prompt);const spec=result.spec;await writeFile(root+'/negative-number-sync.json',JSON.stringify(spec,null,2));console.log(JSON.stringify({ok:true,attempts:result.attempts,elapsedMs:Date.now()-started,scenes:spec.scenes.map(s=>({at:s.at,title:s.title,narration:s.narration})),objects:spec.objects.map(o=>({id:o.id,label:o.label,shape:o.shape}))}))}
catch(e){console.log(JSON.stringify({ok:false,elapsedMs:Date.now()-started,error:e instanceof Error?e.message:String(e)}));process.exitCode=1}
