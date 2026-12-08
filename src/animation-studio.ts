import {modelRequest} from './model-transport.js';
import {randomUUID} from 'node:crypto';
import {mkdir,rm,writeFile,readdir,unlink} from 'node:fs/promises';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import sharp from 'sharp';

export type VideoShape='circle'|'square'|'rect'|'ellipse'|'line'|'path'|'text'|'connector'|'group';
export type VideoFrame={at:number;x:number;y:number;scale?:number;rotate?:number;opacity?:number;label?:string};
export type VideoPart={shape:'circle'|'ellipse'|'rect'|'line'|'path';color:string;x:number;y:number;width:number;height:number;path?:string};
export type VideoObject={id:string;shape:VideoShape;color:string;label?:string;path?:string;parts?:VideoPart[];from?:string;to?:string;width?:number;height?:number;layer:number;frames:VideoFrame[]};
export type VideoScene={at:number;title:string;narration:string;focus:string};
export type AnimationSpec={title:string;subject:string;engine:'vector_math'|'svg_scene';duration:number;background:string;objects:VideoObject[];scenes:VideoScene[]};
const id=/^[a-z][a-z0-9_]{0,29}$/i,color=/^#[0-9a-f]{6}$/i;
const finite=(n:unknown,lo:number,hi:number)=>typeof n==='number'&&Number.isFinite(n)&&n>=lo&&n<=hi;
const safeText=(x:unknown,max:number)=>typeof x==='string'&&x.trim().length>0&&x.length<=max&&!/[\u0000-\u001f]/.test(x);
const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const visibleFill=(hex:string)=>{const rgb=hex.match(/\w\w/g)?.map(part=>parseInt(part,16));return rgb&&rgb[0]!*.2126+rgb[1]!*.7152+rgb[2]!*.0722>235?'#E8F2FB':hex};
export function normalizeVideoSpec(value:any,{existingPixels=false}:{existingPixels?:boolean}={}):unknown{
 if(!value||typeof value!=='object'||Array.isArray(value)||!Array.isArray(value.objects))return value;
 const scenes=Array.isArray(value.scenes)?value.scenes:[],originalDuration=Number(value.duration),lastAt=Math.max(0,...scenes.map((s:any)=>Number(s.at)||0));
 const lastFrameAt=Math.max(0,...value.objects.flatMap((object:any)=>Array.isArray(object?.frames)?object.frames.map((frame:any)=>Number(frame?.at)||0):[]));
 const extended=Number.isFinite(originalDuration)?Math.max(originalDuration,lastAt+3,lastFrameAt):originalDuration;
 const times=[...scenes.map((s:any)=>Number(s.at)),extended].filter(Number.isFinite).sort((a,b)=>a-b),gaps=times.slice(1).map((t,i)=>t-times[i]! ).filter(g=>g>0);
 const factor=gaps.length?Math.max(1,3/Math.min(...gaps)):1,duration=Math.ceil(extended*factor);
 return {...value,duration,scenes:scenes.map((scene:any)=>({...scene,focus:typeof scene.focus==='string'&&scene.focus.trim()?scene.focus:scene.title,at:Math.round(Number(scene.at)*factor*10)/10})),objects:value.objects.map((object:any)=>{
  if(!object||typeof object!=='object'||Array.isArray(object))return object;
  const result={...object};
  if(result.shape==='text'&&!result.label&&Array.isArray(result.frames))result.label=result.frames.find((frame:any)=>safeText(frame?.label,50))?.label;
  if(result.shape==='group'){
   if(result.color===undefined)result.color=Array.isArray(result.parts)&&color.test(result.parts[0]?.color)?result.parts[0].color:'#667799';
   if(Array.isArray(result.parts))result.parts=result.parts.map((part:any)=>{
    if(!part||typeof part!=='object'||Array.isArray(part))return part;
    const item={...part};if(item.color===undefined)item.color=result.color;
    if(item.shape==='path'){if(item.x===undefined)item.x=0;if(item.y===undefined)item.y=0;if(item.width===undefined)item.width=100;if(item.height===undefined)item.height=100}
    if(item.shape==='circle'&&item.height===undefined&&typeof item.width==='number')item.height=item.width;
    if(item.shape==='line'&&item.height===undefined)item.height=1;
    return item;
   });
  }
  if(result.shape==='connector'&&!existingPixels)result.frames=[{at:0,x:50,y:45,opacity:1},{at:extended,x:50,y:45,opacity:1}];
  for(const [key,limit,unit] of [['width',1800,1920],['height',900,1080]] as const){const n=result[key];if(n===null||n===0){delete result[key];continue}if(typeof n==='number'&&Number.isFinite(n)&&n>0)result[key]=Math.max(4,Math.round(Math.min(limit,!existingPixels&&n<=100?n/100*unit:n)));}
  if((result.shape==='circle'||result.shape==='square')&&typeof result.width==='number')result.width=result.height=Math.min(900,result.width);
  if(result.layer===undefined)result.layer=5;
  if(Array.isArray(result.frames)&&result.frames.length&&Number.isFinite(originalDuration)){
   const frames=result.frames.map((frame:any)=>{const next={...frame,at:factor===1?Number(frame.at):Math.round(Number(frame.at)*factor*10)/10};for(const [key,low,high] of [['x',3,97],['y',8,82],['scale',0,2.5],['rotate',-1080,1080],['opacity',0,1]] as const)if(typeof next[key]==='number'&&Number.isFinite(next[key]))next[key]=Math.max(low,Math.min(high,next[key]));return next}).sort((a:any,b:any)=>a.at-b.at);
   const unique=frames.filter((frame:any,i:number)=>i===0||frame.at>frames[i-1]!.at);
   if(unique[0]?.at>0)unique.unshift({...unique[0],at:0,opacity:0});
   if(unique.length===1)unique.push({...unique[0],at:duration});else unique[unique.length-1]={...unique.at(-1),at:duration};
   result.frames=unique;
  }
  return result;
 })};
}
export function validateVideoSpec(value:unknown):asserts value is AnimationSpec{
 const s=value as AnimationSpec;
 if(!s||typeof s!=='object'||!safeText(s.title,80)||!safeText(s.subject,30)||!['vector_math','svg_scene'].includes(s.engine)||!finite(s.duration,4,90)||!Number.isInteger(s.duration)||!color.test(s.background))throw Error('动画基本信息无效');
 if(!Array.isArray(s.scenes)||s.scenes.length<2||s.scenes.length>8||s.scenes[0]?.at!==0)throw Error('动画须包含从 0 秒开始的 2–8 个分镜');
 if(!Array.isArray(s.objects)||s.objects.length<2||s.objects.length>48)throw Error('动画对象数量须为 2–48 个');
 const ids=new Set<string>(),seenScene=new Set<number>();
 for(const [i,scene] of s.scenes.entries()){if(!finite(scene.at,0,s.duration-3)||seenScene.has(scene.at)||!safeText(scene.title,40)||!safeText(scene.narration,100)||!safeText(scene.focus,80)||((s.scenes[i+1]?.at??s.duration)-scene.at)<3)throw Error('分镜时间或讲解文本无效：每段至少 3 秒，讲解不超过 100 字');seenScene.add(scene.at)}
 if(s.scenes.some((scene,i)=>i>0&&scene.at<=s.scenes[i-1]!.at))throw Error('分镜须按时间递增');
 let moving=0;
 for(const o of s.objects){
  if(!id.test(o.id)||ids.has(o.id)||!['circle','square','rect','ellipse','line','path','text','connector','group'].includes(o.shape)||!color.test(o.color)||!finite(o.layer,0,20)||!Number.isInteger(o.layer))throw Error('动画对象标识、图形或颜色无效');ids.add(o.id);
  if(o.label!==undefined&&!safeText(o.label,50))throw Error('对象文字无效');
  if(o.shape==='text'&&!o.label)throw Error('文字对象缺少内容');
  if(o.shape==='path'&&(!o.path||o.path.length>500||!/^[MmLlHhVvCcSsQqTtAaZz0-9.,+\-\s]+$/.test(o.path)))throw Error('自定义路径无效');
  if(o.path!==undefined&&o.shape!=='path')throw Error('只有路径图形能设置路径');
  if(o.shape==='group'){
   if(!Array.isArray(o.parts)||o.parts.length<2||o.parts.length>12)throw Error('组合图形须包含 2–12 个安全部件');
   for(const part of o.parts){if(!part||!['circle','ellipse','rect','line','path'].includes(part.shape)||!color.test(part.color)||!finite(part.x,0,100)||!finite(part.y,0,100)||!finite(part.width,1,100)||!finite(part.height,1,100)||part.shape==='path'&&(!part.path||part.path.length>500||!/^[MmLlHhVvCcSsQqTtAaZz0-9.,+\-\s]+$/.test(part.path))||part.shape!=='path'&&part.path!==undefined)throw Error('组合图形部件无效');}
  }else if(o.parts!==undefined)throw Error('只有组合图形能包含部件');
  if(o.shape==='connector'&&(!o.from||!o.to||o.from===o.to)||o.shape!=='connector'&&(o.from!==undefined||o.to!==undefined))throw Error('连接对象须指定两个不同端点');
  if(o.width!==undefined&&!finite(o.width,4,1800)||o.height!==undefined&&!finite(o.height,4,900))throw Error('图形尺寸越界');
  if(!Array.isArray(o.frames)||o.frames.length<2||o.frames.length>12||o.frames[0]?.at!==0||o.frames.at(-1)?.at!==s.duration)throw Error('关键帧须覆盖完整动画');
  for(const [i,f] of o.frames.entries()){
   if(!finite(f.at,0,s.duration)||i>0&&f.at<=o.frames[i-1]!.at||!finite(f.x,3,97)||!finite(f.y,8,82)||f.scale!==undefined&&!finite(f.scale,0,2.5)||f.rotate!==undefined&&!finite(f.rotate,-1080,1080)||f.opacity!==undefined&&!finite(f.opacity,0,1)||f.label!==undefined&&!safeText(f.label,50))throw Error('关键帧时间、坐标或文字越界：'+o.id+' 第'+(i+1)+'帧');
  }
  if(o.frames.some((f,i)=>i>0&&['x','y','scale','rotate','opacity'].some(k=>(f as any)[k]!== (o.frames[i-1] as any)[k])))moving++;
 }
 for(const o of s.objects)if(o.shape==='connector'&&(!ids.has(o.from!)||!ids.has(o.to!)||s.objects.some(target=>target.shape==='connector'&&(target.id===o.from||target.id===o.to))))throw Error('连接对象端点无效');
 if(moving<2)throw Error('画面缺少足够的可见运动或状态变化');
 for(const [i,scene] of s.scenes.entries()){
  if(i===0)continue;
  const changed=s.objects.some(o=>o.shape!=='text'&&o.frames.some(f=>f.at>=scene.at&&f.at<=(s.scenes[i+1]?.at??s.duration)&&o.frames.some(p=>p.at<scene.at&&JSON.stringify(p)!==JSON.stringify(f))));
  if(!changed)throw Error(`第 ${i+1} 幕「${scene.title}」只有讲解文字，没有对应的图形变化`);
 }
}

const interpolate=(o:VideoObject,time:number)=>{
 const bIndex=Math.max(1,o.frames.findIndex(f=>f.at>=time));const b=o.frames[bIndex]??o.frames.at(-1)!,a=o.frames[bIndex-1]!,ratio=Math.max(0,Math.min(1,(time-a.at)/(b.at-a.at)));
 const get=(key:keyof VideoFrame,defaultValue:number)=>{const av=(a[key] as number|undefined)??defaultValue,bv=(b[key] as number|undefined)??defaultValue;return av+(bv-av)*ratio};
 return {x:get('x',0),y:get('y',0),scale:get('scale',1),rotate:get('rotate',0),opacity:get('opacity',1)};
};
function collectVideoVisualOverlaps(spec:AnimationSpec){
 const overlaps=new Map<string,string>(),sampleTimes=new Set<number>([0,spec.duration,...spec.scenes.flatMap((scene,index)=>[scene.at,Math.min(spec.duration,(scene.at+(spec.scenes[index+1]?.at??spec.duration))/2)])]);
 for(const time of sampleTimes){
  const boxes=spec.objects.filter(object=>!['text','line','connector'].includes(object.shape)).map(object=>{const frame=interpolate(object,time),label=[...object.frames].reverse().find(item=>item.at<=time&&item.label!==undefined)?.label??object.label;return {id:object.id,label,opacity:frame.opacity,x:frame.x*19.2,y:frame.y*10.8,w:(object.width??100)*frame.scale,h:(object.height??65)*frame.scale}}).filter(box=>box.opacity>.65&&box.label&&box.w>0&&box.h>0);
  for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){
   const a=boxes[i]!,b=boxes[j]!,areaA=a.w*a.h,areaB=b.w*b.h,similar=Math.min(areaA,areaB)/Math.max(areaA,areaB);
   if(a.label===b.label||similar<.6)continue;
   const overlapWidth=Math.max(0,Math.min(a.x+a.w/2,b.x+b.w/2)-Math.max(a.x-a.w/2,b.x-b.w/2)),overlapHeight=Math.max(0,Math.min(a.y+a.h/2,b.y+b.h/2)-Math.max(a.y-a.h/2,b.y-b.h/2));
   if(overlapWidth*overlapHeight/Math.min(areaA,areaB)>.72)overlaps.set([a.id,b.id].sort().join('|'),`第 ${time.toFixed(1)} 秒两个不同标注的主体图形重叠：${a.id} 与 ${b.id}`);
  }
 }
 return overlaps;
}
export function validateVideoVisualRelations(spec:AnimationSpec,base?:AnimationSpec){
 const existing=base?collectVideoVisualOverlaps(base):new Map<string,string>();
 for(const [key,issue] of collectVideoVisualOverlaps(spec))if(!existing.has(key))throw Error(issue);
}
export function validateVideoGenerationReadiness(spec:AnimationSpec,{illustrationRequired=false}={}){
 validateVideoVisualRelations(spec);
 if(spec.objects.some(object=>['path','group'].includes(object.shape)&&(object.width===undefined||object.height===undefined)))throw Error('主体路径或组合图形缺少明确尺寸，无法保证画面可读');
 if(illustrationRequired&&!spec.objects.some(object=>object.shape==='group'))throw Error('教学目标需要可辨认的实物图形，画面缺少多部件组合主体');
}
export function renderVideoSvg(spec:AnimationSpec,time:number,{caption=true}={}){
 validateVideoSpec(spec);const t=Math.max(0,Math.min(spec.duration,time)),scene=spec.scenes.reduce((current,item)=>item.at<=t?item:current,spec.scenes[0]!);
 const placed:{x:number;y:number;w:number;h:number}[]=[],labels:string[]=[],seenLabels=new Set<string>(),byId=new Map(spec.objects.map(object=>[object.id,object]));
 const visualBoxes=spec.objects.filter(object=>!['text','line','connector'].includes(object.shape)).map(object=>{const frame=interpolate(object,t),width=(object.width??100)*frame.scale,height=(object.height??65)*frame.scale;return {x:frame.x*19.2,y:frame.y*10.8,w:width,h:height,opacity:frame.opacity}}).filter(box=>box.opacity>.15);
 const objects=[...spec.objects].sort((a,b)=>a.layer-b.layer).map(o=>{
  const f=interpolate(o,t),w=o.width??100,h=o.height??65,scale=Math.min(f.scale,1700/w,550/h),x=Math.max(80+w*scale/2,Math.min(1840-w*scale/2,f.x*19.2)),y=Math.max(190+h*scale/2,Math.min(760-h*scale/2,f.y*10.8));
  const label=[...o.frames].reverse().find(frame=>frame.at<=t&&frame.label!==undefined)?.label??o.label;
  if(label&&f.opacity>.12&&!seenLabels.has(label)){
   seenLabels.add(label);
   const text=label.slice(0,24),labelWidth=Math.min(580,Math.max(84,[...text].reduce((n,char)=>n+(/[\u0000-\u007f]/.test(char)?17:31),36))),labelHeight=44;
   const anchorY=o.shape==='text'?y:y+h*scale/2>665?y-Math.min(h*scale/2+34,95):y+Math.min(h*scale/2+32,95);
   const candidates=[0,56,-56,112,-112,168,-168].flatMap(yOffset=>[0,190,-190,380,-380].map(xOffset=>({x:Math.max(88+labelWidth/2,Math.min(1832-labelWidth/2,x+xOffset)),y:Math.max(178,Math.min(772,anchorY+yOffset))})));
   const overlap=(p:{x:number;y:number},box:{x:number;y:number;w:number;h:number})=>Math.max(0,Math.min(p.x+labelWidth/2,box.x+box.w/2)-Math.max(p.x-labelWidth/2,box.x-box.w/2))*Math.max(0,Math.min(p.y+labelHeight/2,box.y+box.h/2)-Math.max(p.y-labelHeight/2,box.y-box.h/2));
   const penalty=(p:{x:number;y:number})=>placed.reduce((sum,box)=>sum+overlap(p,box),0)+visualBoxes.reduce((sum,box)=>sum+overlap(p,box)*.28,0)+Math.abs(p.x-x)*.7+Math.abs(p.y-anchorY)*.35;
   const position=candidates.sort((a,b)=>penalty(a)-penalty(b))[0]!;placed.push({...position,w:labelWidth,h:labelHeight});
   labels.push(`<g opacity="${Math.min(1,f.opacity+.12).toFixed(2)}"><rect x="${(position.x-labelWidth/2).toFixed(1)}" y="${(position.y-23).toFixed(1)}" width="${labelWidth}" height="46" rx="14" fill="#ffffff" opacity=".94"/><text x="${position.x.toFixed(1)}" y="${(position.y+10).toFixed(1)}" text-anchor="middle" font-family="Noto Sans CJK SC, PingFang SC, sans-serif" font-size="27" font-weight="600" fill="#263452">${escape(text)}</text></g>`);
  }
  if(o.shape==='text')return '';
  if(o.shape==='connector'){
   const from=byId.get(o.from!)!,to=byId.get(o.to!)!,a=interpolate(from,t),b=interpolate(to,t);
   return `<path data-connector="${o.id}" d="M${(a.x*19.2).toFixed(2)} ${(a.y*10.8).toFixed(2)} L${(b.x*19.2).toFixed(2)} ${(b.y*10.8).toFixed(2)}" fill="none" stroke="${o.color}" stroke-width="7" stroke-linecap="round" opacity="${Math.min(f.opacity,a.opacity,b.opacity).toFixed(3)}"/>`;
  }
  if(o.shape==='group'){
   const parts=o.parts!.map(part=>{const outline=part.color.toLowerCase()==='#ffffff'?' stroke="#9EB1C9" stroke-width="2.5"':'';switch(part.shape){case 'circle':return `<circle cx="${part.x+part.width/2}" cy="${part.y+part.height/2}" r="${part.width/2}" fill="${visibleFill(part.color)}"${outline}/>`;case 'ellipse':return `<ellipse cx="${part.x+part.width/2}" cy="${part.y+part.height/2}" rx="${part.width/2}" ry="${part.height/2}" fill="${visibleFill(part.color)}"${outline}/>`;case 'rect':return `<rect x="${part.x}" y="${part.y}" width="${part.width}" height="${part.height}" rx="2" fill="${visibleFill(part.color)}"${outline}/>`;case 'line':return `<path d="M${part.x} ${part.y} L${part.x+part.width} ${part.y+part.height}" fill="none" stroke="${part.color}" stroke-width="3" stroke-linecap="round"/>`;case 'path':{const closed=/[Zz]/.test(part.path||'');return `<svg x="${part.x}" y="${part.y}" width="${part.width}" height="${part.height}" viewBox="0 0 100 100" preserveAspectRatio="none" overflow="visible"><path d="${part.path}" fill="${closed?visibleFill(part.color):'none'}"${closed?outline:` stroke="${part.color}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"`}/></svg>`}}}).join('');
   return `<g transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${f.rotate.toFixed(2)}) scale(${scale.toFixed(3)})" opacity="${f.opacity.toFixed(3)}"><svg x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" viewBox="0 0 100 100">${parts}</svg></g>`;
  }
  const numbers=o.shape==='path'?(o.path!.match(/[+-]?(?:\d+\.?\d*|\.\d+)/g)||[]).map(Number):[];
  const xs=numbers.filter((_,i)=>i%2===0),ys=numbers.filter((_,i)=>i%2===1),minX=Math.min(0,...xs),maxX=Math.max(1,...xs),minY=Math.min(0,...ys),maxY=Math.max(1,...ys);
  const rgb=o.color.match(/\w\w/g)!.map(component=>parseInt(component,16)),contrast=rgb[0]!*.2126+rgb[1]!*.7152+rgb[2]!*.0722>220?' stroke="#8898B5" stroke-width="4"':'';
  const pathBody=o.shape==='path'?`<svg x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" viewBox="${minX-1} ${minY-1} ${Math.max(2,maxX-minX+2)} ${Math.max(2,maxY-minY+2)}" preserveAspectRatio="xMidYMid meet" overflow="visible"><path d="${o.path}" fill="${visibleFill(o.color)}"${contrast}/></svg>`:'';
  const linePath=o.height!==undefined&&h>w*1.3?`M0 ${-h/2} V${h/2}`:o.height!==undefined&&w/h<1.3?`M${-w/2} ${h/2} L${w/2} ${-h/2}`:`M${-w/2} 0 H${w/2}`;
  const body=o.shape==='circle'?`<circle r="${w/2}" fill="${visibleFill(o.color)}"${contrast}/>`:o.shape==='ellipse'?`<ellipse rx="${w/2}" ry="${h/2}" fill="${visibleFill(o.color)}"${contrast}/>`:o.shape==='rect'||o.shape==='square'?`<rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" rx="12" fill="${visibleFill(o.color)}"${contrast}/>`:o.shape==='line'?`<path d="${linePath}" stroke="${contrast?'#8898B5':o.color}" stroke-width="8" stroke-linecap="round"/>`:pathBody;
  return `<g transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${f.rotate.toFixed(2)}) scale(${scale.toFixed(3)})" opacity="${f.opacity.toFixed(3)}">${body}</g>`;
 }).join('');
 const footer=caption?`<rect x="72" y="874" width="1776" height="174" rx="24" fill="#ffffff" opacity=".94"/><text x="116" y="923" font-family="Noto Sans CJK SC, PingFang SC, sans-serif" font-size="28" fill="#5948ba" font-weight="700">${escape(scene.title)}</text><text x="116" y="973" font-family="Noto Sans CJK SC, PingFang SC, sans-serif" font-size="30" fill="#263452">${escape(scene.narration.slice(0,48))}</text>${scene.narration.length>48?`<text x="116" y="1017" font-family="Noto Sans CJK SC, PingFang SC, sans-serif" font-size="30" fill="#263452">${escape(scene.narration.slice(48,96))}</text>`:''}`:'';
 const grid=spec.engine==='vector_math'?`<g stroke="#dae0f5" stroke-width="2" opacity=".44">${Array.from({length:9},(_,i)=>`<path d="M${190+i*190} 165 V790"/>`).join('')}${Array.from({length:4},(_,i)=>`<path d="M110 ${255+i*155} H1810"/>`).join('')}</g>`:'';
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" width="1920" height="1080"><rect width="1920" height="1080" fill="${spec.background}"/><rect x="70" y="58" width="1780" height="760" rx="40" fill="#fff" opacity=".9"/>${grid}<rect x="88" y="72" width="1744" height="76" rx="20" fill="#ffffff" opacity=".92"/><text x="112" y="123" font-family="Noto Sans CJK SC, PingFang SC, sans-serif" font-size="40" font-weight="700" fill="#263452">${escape(spec.title.length>35?spec.title.slice(0,34)+'…':spec.title)}</text>${objects}${labels.join('')}${footer}</svg>`;
}

const system=`你是跨学科中文教学动画导演。只输出 JSON 对象，不输出代码、HTML、Markdown 或外链。先理解创意的知识目标，再设计 2–6 个分镜，每个分镜必须有实际对象运动、形状/大小/位置/透明度变化，文字不能代替演示。对象使用 circle/square/rect/ellipse/line/path/text 这些基础矢量图形自由组合，禁止使用未定义图标。圆和正方形必须分别用 circle、square，width 是直径或边长的画面宽百分比，不填 height；其他对象 width/height 为画面宽高百分比，例如圆点宽度 3、横线宽度 70。坐标 x 为画面宽百分比 3–97，y 为高度百分比 8–82；底部字幕区 82–100 不放图形。主要教学对象应安排在 x=15–85、y=25–70 的中央区域，画面要有清晰的主次和足够大的可辨认对象，避免上方角落堆小图形、大片空白或图形相互遮挡。存在物理连接的图形必须在每个关键帧保持端点相接并共同运动；支撑线、导线或流路不能静止悬空，不能只用文字声称连接。重复对象用少量概括标签，勿给每一个相同的小图形重复命名。浅色物体需与背景形成可辨轮廓。公式与科学事实必须准确；涉及面积、数量、质量等守恒或相等关系时，不能靠缩放对应图形来伪造等量，必须保持比例和数值一致。讲解只能描述实际呈现的对象和变化；微观或不可见过程用准确的“简化示意”表述，不把对象淡入淡出说成真实连续形变。不确定的现象注明示意。根字段 title,subject,engine,duration,background,objects,scenes；engine 数学图形/公式选 vector_math，其余选 svg_scene。duration 为 12–30 整数。objects 每项 {id,shape,color,label?,path?,width?,height?,layer,frames:[{at,x,y,scale?,rotate?,opacity?}]}；id 仅英文数字下划线，首字母英文，颜色 #RRGGBB，path 仅 SVG 路径命令数字，所有对象 frames 从 0 到 duration 严格递增。scenes 每项 {at,title,narration,focus}，从 0 开始严格递增，每段至少 3 秒，narration 为不超过 45 字的简短中文，focus 为该阶段的视觉重点，配合该时刻实际画面变化。每个分镜至少一个图形变化，整片至少两个对象发生变化。保留用户要求的具体对象、关系、顺序和数值；不要做静态图片轮播或简单文字堆砌。`;
const relationProtocol='若两对象存在连接关系，必须使用 shape="connector" 的对象，并设置 from/to 为两个已有非连接对象 id；该线会自动跟随两端运动，connector 不需要设计自己的运动轨迹，frames 可用从 0 到 duration 的静止 x=50,y=45。不要用静止 line 冒充摆线、导线或血流连接。';
const visualProtocol='绘制花草、动物、人体器官、实验器材等可辨认实物时，优先用安全的 shape="group" 组合图形，而不是单个圆点、矩形或文字标签。group 需有 width/height（画面百分比）及 2–12 个 parts；每个部件含 shape(circle/ellipse/rect/line/path)、color、x、y、width、height，坐标与大小在对象内部 0–100 的局部画布中。所有部件 x/y 都是部件包围盒左上角，不是圆心；圆和椭圆由左上角与宽高推导中心。开放 path 不填色、只绘制线条，闭合 path 须以 Z 结尾才填色。path 仅用数字与安全 SVG 路径命令。多个部件必须在画面里连接成可辨认的同一物体：花瓣围绕花蕊、花朵连接枝干、支架接触器材；不要把部件分散漂浮。group 的外层 frames 控制整体运动。严格按照规划中的 visualSubjects 绘制：每个主体的组合部件应对应 recognition 与 parts，主体尺寸要足以在 1080P 画面中清楚辨认。画面应让学生看得出物体是什么，避免只用文字宣称它是花、云或实验器材。';
const stateProtocol='所有 path 和 group 对象必须明确填写 width、height（画面百分比），不能省略；否则路径会缩成难以辨认的小图形。路径本身使用局部坐标，外层尺寸决定画面大小。对象的数值、公式或文字会随过程变化时，在相应关键帧设置 label 字段；渲染器会在该时刻更新文字。不要让旧数字在画面变化后仍停留，也不要让文字先于实际图形变化。所有说明必须与同一时刻可见的图形状态一致。若一个阶段只展示部分对象，其他对象应以 opacity=0 隐藏，避免整片所有对象同时堆叠。连接物体用 connector 维持关系，局部放大用 scale，角度变化须让对应主体同步旋转，不能只改变标注。';
async function planTeachingVideo(prompt:string,signal?:AbortSignal){
 const request={messages:[{role:'system',content:'你是跨学科教学动画策划。先确定用户真正要理解的知识关系，再写可以被安全矢量图形准确展示的分镜计划。只输出 JSON：{"subject":"学科","objective":"学习目标","illustrationRequired":布尔值,"visualPlan":"整体构图、主要实物的可识别轮廓、局部部件、色彩层级和动作路径；不要用圆点或文字代替实物","visualSubjects":[{"name":"主体名称","recognition":"学生凭哪几个结构特征认出主体","parts":["部件一","部件二"],"relativeSize":"主或次"}],"constraints":["应保持的事实/比例/先后关系"],"stages":[{"title":"标题","observable":"学生在画面上实际看到的图形变化，包括主体形状和位置","narration":"与可见变化完全一致的简短中文讲解"}]}。阶段数 2–6，每段必须有对象状态变化，不能只切换文字。需要让学生辨认具体实物、自然景物或人物的，illustrationRequired 设为 true；纯数轴、公式、抽象关系图可设为 false。这是通用图形表达要求，不按学科固定判断。若为 true，visualSubjects 至少列出一个主体，并写出不少于三项可识别结构；生成时须将其绘制成大尺寸多部件组合图形。visualPlan 要说明主体之间的空间关系和视觉层级。视觉计划应写出主体的结构和层次，并预留字幕空间；不能要求凭空调用图标或图片。数学数值关系必须在坐标和尺寸上保持比例；守恒关系不能用缩放伪造；无法连续表现的微观过程应明说“简化示意”。不要生成坐标、代码或外链。'},{role:'user',content:prompt}],temperature:.15,max_tokens:1700,response_format:{type:'json_object'}};
 for(let attempt=0;attempt<3;attempt++){
  try{
   const response=await modelRequest('teaching_animation_plan',request,signal);if(!response.ok)throw Error(`教学规划服务响应 ${response.status}`);
   const data:any=await response.json(),content=data.choices?.[0]?.message?.content;if(typeof content!=='string'||content.length>12000)throw Error('教学规划无效');
   const plan=JSON.parse(content.replace(/^```(?:json)?\s*/i,'').replace(/```\s*$/,'').trim());
   if(!safeText(plan.subject,30)||!safeText(plan.objective,100)||!Array.isArray(plan.stages)||plan.stages.length<2||plan.stages.length>6||plan.stages.some((stage:any)=>!safeText(stage.title,40)||!safeText(stage.observable,140)||!safeText(stage.narration,100)))throw Error('教学规划缺少可观察的分镜变化');
   const visualSubjects=Array.isArray(plan.visualSubjects)?plan.visualSubjects.filter((item:any)=>safeText(item?.name,40)&&safeText(item?.recognition,160)&&Array.isArray(item.parts)).slice(0,5).map((item:any)=>({name:item.name,recognition:item.recognition,parts:item.parts.filter((part:unknown)=>safeText(part,80)).slice(0,8),relativeSize:item.relativeSize==='次'?'次':'主'})):[];
   if(plan.illustrationRequired===true&&!visualSubjects.some((item:any)=>item.parts.length>=3))throw Error('教学规划缺少可辨认主体的部件设计');
   return {subject:plan.subject,objective:plan.objective,illustrationRequired:plan.illustrationRequired===true,visualPlan:safeText(plan.visualPlan,700)?plan.visualPlan:'主体应可辨认，主次清晰，动作路径和讲解同步。',visualSubjects,constraints:Array.isArray(plan.constraints)?plan.constraints.filter((item:unknown)=>safeText(item,140)).slice(0,8):[],stages:plan.stages};
  }catch(error){if(signal?.aborted||attempt===2)throw error;await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)))}
 }
 throw Error('教学规划未完成');
}
async function reviewVideoSpec(prompt:string,spec:AnimationSpec,base?:AnimationSpec,signal?:AbortSignal,visualContext?:{visualPlan?:string;visualSubjects?:unknown[]}){
 const reviewRequest={messages:[{role:'system',content:'你是独立的教学动画质量审查员。只输出 JSON：{"pass":布尔值,"issues":最多3条中文具体问题}。pass=false 只用于会误导学生的明确事实/公式错误、核心请求没有实现、纯静态轮播、关键对象完全被遮挡或无法辨认。必须用关键帧的真实尺寸和坐标核对所描述的物理连接、位置关系与因果变化：若线与其声称连接的运动物体明显分离，或关键过程只有标签没有主体图形，属于阻断问题。注意单位：x/y 是百分比坐标，实际画面 x 乘 19.2、y 乘 10.8 才是像素；width/height 已是像素，禁止直接把百分比坐标差和像素半径比较。connector 的 from/to 在渲染时自动连两端，不要根据自身静止 frames 误判断开。轻微构图不足、抽象意象、简化示意、转场淡入淡出、数量未按严格物理守恒的示意画面，不作为阻断问题；这些可在后续人工美术审查中评价。数轴应比较“像素距离÷数值差”的单位长度，不要求不同数值区间总距离相等，先计算再判断。circle 和 square 的 width 即直径/边长，height 已由系统设为相同数值。如果有 base，这是二次修改：只拒绝新版本引入的新错误、未按修改要求变更或误改未指定内容，不因 base 原有缺陷阻止这次修改。不要凭推测否定看不见的最终渲染；只报告能从 JSON 明确证明的阻断问题。'},{role:'user',content:JSON.stringify({prompt,spec,base,visualContext})}],temperature:0,max_tokens:550,response_format:{type:'json_object'}};
 reviewRequest.messages[0]!.content+='往返运动的瞬时方向要由当前到下一关键帧的实际位移判断，不能仅凭物体位于右侧或左侧就猜测方向；如果旁白说严格为零而量条仍可见，应要求修正画面，不得降低验收标准。';
 reviewRequest.messages[0]!.content+='核对数值标注时，关键帧可用 label 覆盖对象原始 label；应按当前时刻之前最近的关键帧 label 审查，不能把已更新的文字误判为旧文字。';
 if(visualContext?.visualSubjects?.length)reviewRequest.messages[0]!.content+='若规划要求辨认具体实物，请逐项检查 visualSubjects 的 recognition 与 parts 是否在对象图形中可见。若只用单个圆点、无尺寸的路径或一段文字冒充主要实物，应判定核心请求未实现；不要把可辨认性问题当作轻微构图问题。';
 const response=await modelRequest('teaching_animation',reviewRequest,signal);if(!response.ok)throw Error(`动画质量审查服务响应 ${response.status}`);
 const data:any=await response.json(),content=data.choices?.[0]?.message?.content;if(typeof content!=='string'||content.length>5000)throw Error('动画质量审查未返回有效结论');
 const verdict=JSON.parse(content.replace(/^```(?:json)?\s*/i,'').replace(/```\s*$/,'').trim());if(typeof verdict.pass!=='boolean'||!Array.isArray(verdict.issues))throw Error('动画质量审查结果格式无效');
 return {pass:verdict.pass,issues:verdict.issues.filter((item:unknown)=>safeText(item,160)).slice(0,3) as string[]};
}
const editableObjectFields=['shape','color','label','path','parts','from','to','width','height','layer','frames'] as const;
export type VideoEditScope={objectIds:string[];objectFields:string[];sceneIndices:number[];globalFields:string[];allowNewObjects:boolean};
export function applyVideoEditScope(base:AnimationSpec,candidate:AnimationSpec,scope:VideoEditScope):AnimationSpec{
 const all=scope.objectIds.includes('*'),allowed=new Set(scope.objectIds),updated=new Map(candidate.objects.map(object=>[object.id,object]));
 const objects=base.objects.flatMap(object=>{if(!all&&!allowed.has(object.id))return [object];const replacement=updated.get(object.id);if(!replacement)return [];const merged={...object};for(const field of editableObjectFields)if(scope.objectFields.includes(field)){if(field in replacement)(merged as any)[field]=(replacement as any)[field];else delete (merged as any)[field]}return [merged]});
 if(scope.allowNewObjects)for(const object of candidate.objects)if(!base.objects.some(existing=>existing.id===object.id)&&!objects.some(existing=>existing.id===object.id))objects.push(object);
 const sceneIndices=new Set(scope.sceneIndices),scenes=base.scenes.map((scene,index)=>sceneIndices.has(index)?candidate.scenes[index]??scene:scene);
 const global=new Set(scope.globalFields),result:AnimationSpec={...base,objects,scenes};
 for(const field of ['title','subject','engine','duration','background'] as const)if(global.has(field))Object.assign(result,{[field]:candidate[field]});
 return result;
}
async function planVideoEditScope(base:AnimationSpec,edit:string,signal?:AbortSignal):Promise<VideoEditScope>{
 const request={messages:[{role:'system',content:'你是动画局部修改范围规划器。根据修改要求，只输出 JSON：{"objectIds":[需要改变的已有对象id，整个画面可用"*"],"objectFields":[确需变更的 shape/color/label/path/width/height/layer/frames],"sceneIndices":[需要修改的0起始分镜序号],"globalFields":[确需修改的 title/subject/engine/duration/background],"allowNewObjects":布尔值}。已有对象不在 objectIds 中就必须完全保留；objectFields 之外的字段也必须逐字保留。例如仅改一个点的颜色，objectIds 只有该点 id，objectFields 只有 color，sceneIndices 为空。新增对象才把 allowNewObjects 设为 true。若用户要求全局布局或所有对象联动，可以用 "*"。不要把无关刻度、其他物体列为目标。'},{role:'user',content:JSON.stringify({edit,objects:base.objects.map(({id,label,shape})=>({id,label,shape})),scenes:base.scenes.map(({title},index)=>({index,title}))})}],temperature:0,max_tokens:550,response_format:{type:'json_object'}};
 const response=await modelRequest('teaching_animation_plan',request,signal);if(!response.ok)throw Error(`修改范围规划服务响应 ${response.status}`);
 const data:any=await response.json(),raw=data.choices?.[0]?.message?.content;if(typeof raw!=='string'||raw.length>5000)throw Error('修改范围规划无效');
 const scope=JSON.parse(raw.replace(/^```(?:json)?\s*/i,'').replace(/```\s*$/,'').trim());
 const ids=new Set(base.objects.map(object=>object.id));
 if(!Array.isArray(scope.objectIds)||scope.objectIds.some((item:unknown)=>typeof item!=='string'||item!=='*'&&!ids.has(item))||!Array.isArray(scope.objectFields)||scope.objectFields.some((item:unknown)=>!editableObjectFields.includes(item as any))||scope.objectIds.length>0&&scope.objectFields.length===0||!Array.isArray(scope.sceneIndices)||scope.sceneIndices.some((item:unknown)=>!Number.isInteger(item)||Number(item)<0||Number(item)>=base.scenes.length)||!Array.isArray(scope.globalFields)||scope.globalFields.some((item:unknown)=>!['title','subject','engine','duration','background'].includes(String(item)))||typeof scope.allowNewObjects!=='boolean'||scope.objectIds.length===0&&scope.sceneIndices.length===0&&scope.globalFields.length===0&&!scope.allowNewObjects)throw Error('修改范围不明确，请具体说明要改变的对象和效果');
 return scope as VideoEditScope;
}
export async function generateVideoSpec(prompt:string,base?:AnimationSpec,edit?:string,signal?:AbortSignal){
 if(!safeText(prompt,1000)||edit!==undefined&&!safeText(edit,500))throw Error('请填写有效的中文创意或修改要求');
 if(/<\s*script|javascript:|https?:\/\//i.test(prompt+' '+(edit??'')))throw Error('创意不能包含脚本或外部链接');
 const plan=base?{subject:base.subject,objective:base.title,illustrationRequired:false,visualPlan:'保留未指定对象、画面布局和视觉风格，只改变要求修改的内容。',visualSubjects:[],constraints:['只修改指定对象或分镜，保持其他内容'],stages:base.scenes.map(scene=>({title:scene.title,observable:scene.focus,narration:scene.narration}))}:await planTeachingVideo(prompt,signal);
 const scope=base&&edit?await planVideoEditScope(base,edit,signal):undefined;
 let prior:unknown,issues:string[]=[];
 for(let attempt=0;attempt<3;attempt++){
  const request={messages:[{role:'system',content:system+relationProtocol+visualProtocol+stateProtocol+(base?'这是基于已保存版本的局部修改。base 中 width/height 已经是最终像素值，输出时逐字段原样保留；新添对象也使用像素值。只调整要求指定的对象、分镜、速度或内容；其他对象逐字段保留。':'')+(issues.length?'本次是受控修复。必须逐项解决以下错误，特别要为指出的分镜在该段时间内增加非文字图形的关键帧变化；不要重复上一版错误：'+issues.join('；'):'')},{role:'user',content:JSON.stringify({prompt,plan,base,edit,issues,prior})}],temperature:.18,max_tokens:6500,response_format:{type:'json_object'}};
  let raw:unknown;
  try{const response=await modelRequest('teaching_animation',request,signal);if(!response.ok)throw Error(`AI 服务响应异常（${response.status}）`);const data:any=await response.json();raw=data.choices?.[0]?.message?.content;if(data.choices?.[0]?.finish_reason==='length'){issues=['动画 JSON 输出被截断；减少重复图形与关键帧，保留全部教学阶段和核心对象后重新输出完整 JSON'];prior=undefined;continue}}
  catch(e){if(signal?.aborted||attempt===2)throw e;issues=[`AI 连接中断：${e instanceof Error?e.message:'未知原因'}`];await new Promise(r=>setTimeout(r,(attempt+1)*600));continue}
  if(typeof raw!=='string'||raw.length>60000){issues=['AI 未返回有效动画方案'];prior=undefined;continue}
  try{
   const normalized=normalizeVideoSpec(JSON.parse(raw.replace(/^```(?:json)?\s*/i,'').replace(/```\s*$/,'').trim()),{existingPixels:Boolean(base)});validateVideoSpec(normalized);
   const candidate=base&&scope?applyVideoEditScope(base,normalized as AnimationSpec,scope):normalized as AnimationSpec;validateVideoSpec(candidate);
   if(base)validateVideoVisualRelations(candidate,base);else validateVideoGenerationReadiness(candidate,{illustrationRequired:plan.illustrationRequired});
   if(base&&edit){const modified=new Set(candidate.objects.filter((o:VideoObject)=>JSON.stringify(base.objects.find(b=>b.id===o.id))!==JSON.stringify(o)).map((o:VideoObject)=>o.id));if(!modified.size&&JSON.stringify(candidate.scenes)===JSON.stringify(base.scenes)&&candidate.title===base.title&&candidate.background===base.background&&candidate.duration===base.duration)throw Error('修改要求未改变实际动画内容');}
   const verdict=await reviewVideoSpec(prompt+(edit?`；修改要求：${edit}`:''),candidate as AnimationSpec,base,signal,plan);if(!verdict.pass)throw Error('独立教学与画面审查未通过：'+(verdict.issues.join('；')||'请重新设计分镜'));
   return {spec:candidate as AnimationSpec,attempts:attempt+1};
  }catch(e){if(process.env.ANIMATION_DEBUG==='1'){try{const debug=JSON.parse(raw);console.error(JSON.stringify({event:'animation_validation',attempt:attempt+1,duration:debug.duration,scenes:debug.scenes?.map((s:any)=>({at:s.at,narrationLength:String(s.narration||'').length})),objects:debug.objects?.map((o:any)=>({id:o.id,shape:o.shape,color:o.color,width:o.width,height:o.height,frames:o.frames?.length,parts:o.parts?.map((part:any)=>({shape:part.shape,color:part.color,x:part.x,y:part.y,width:part.width,height:part.height,pathLength:part.path?.length}))})),issue:e instanceof Error?e.message:'结构无效'}))}catch{}}prior=raw.slice(0,40000);issues=[e instanceof Error?e.message:'结构无效'];}
 }
 throw Object.assign(Error(`动画方案经过 3 次校验仍未通过：${issues.join('；')}`),{attempts:3});
}

async function run(command:string,args:string[],signal?:AbortSignal,timeout=180000){
 await new Promise<void>((resolve,reject)=>{const child=spawn(command,args,{stdio:['ignore','ignore','pipe'],env:{PATH:process.env.PATH||'/usr/bin:/bin',HOME:'/tmp',LANG:'zh_CN.UTF-8'}}),chunks:string[]=[];const timer=setTimeout(()=>child.kill('SIGKILL'),timeout);signal?.addEventListener('abort',()=>child.kill('SIGKILL'),{once:true});child.stderr.on('data',(d:Buffer)=>{if(chunks.join('').length<3000)chunks.push(d.toString())});child.on('error',reject);child.on('close',code=>{clearTimeout(timer);code===0?resolve():reject(Error(`${command} 失败：${chunks.join('').slice(-500)}`))})});
}
async function voice(text:string,path:string,signal?:AbortSignal){
 const relay=process.env.CREATION_SKILLS_URL,token=process.env.CREATION_SKILLS_TOKEN;
 if(relay&&token){
  const base=new URL(relay);if(base.protocol!=='http:'||!['127.0.0.1','localhost','host.docker.internal'].includes(base.hostname)||token.length<32)throw Error('本地配音服务配置无效');
  for(let attempt=0;attempt<3;attempt++){
   try{const response=await fetch(new URL('/tts',base),{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({text}),signal});if(!response.ok)throw Error(`本地中文配音服务响应 ${response.status}`);const buffer=Buffer.from(await response.arrayBuffer());if(buffer.length>3000000||buffer.length<100)throw Error('中文配音音频无效');await writeFile(path,buffer);return true}
   catch(error){if(signal?.aborted||attempt===2)throw Error(`本地中文配音服务不可用：${error instanceof Error?error.message:'未知错误'}`);await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)))}
  }
 }
 if(process.platform==='darwin'){await run('say',['-v','Ting-Ting','-r','210','-o',path,'--',text],signal,30000);return true}
 return false;
}
const execFileAsync=promisify(execFile);
async function audioDuration(path:string){const {stdout}=await execFileAsync('ffprobe',['-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',path],{timeout:10000});return Number(stdout.trim())}
export function fitNarrationTimeline(old:AnimationSpec,durations:number[]):AnimationSpec{
 if(durations.length!==old.scenes.length||durations.some(d=>!finite(d,0,60)))throw Error('讲解时长无效');
 const spans=old.scenes.map((scene,i)=>Math.ceil(Math.max((old.scenes[i+1]?.at??old.duration)-scene.at,durations[i]!+.5))),starts=spans.map((_,i)=>spans.slice(0,i).reduce((a,b)=>a+b,0)),duration=spans.reduce((a,b)=>a+b,0);
 if(duration>90)throw Error('中文讲解总时长超过 90 秒，请缩短讲解');
 const mapTime=(time:number)=>{const index=Math.max(0,old.scenes.reduce((last,scene,i)=>scene.at<=time?i:last,0)),oldStart=old.scenes[index]!.at,oldSpan=(old.scenes[index+1]?.at??old.duration)-oldStart;return Math.round((starts[index]!+(time-oldStart)/oldSpan*spans[index]!)*1000)/1000};
 const fitted={...old,duration,scenes:old.scenes.map((scene,i)=>({...scene,at:starts[i]!})),objects:old.objects.map(o=>({...o,frames:o.frames.map(f=>({...f,at:mapTime(f.at)}))}))};validateVideoSpec(fitted);return fitted;
}
export function alignNarrationLabels(spec:AnimationSpec,durations:number[]):AnimationSpec{
 const plain=(text:string)=>text.replace(/\s/g,'').replace(/[−－]/g,'-').replace(/[，。！？、；：]/g,'');
 const objects=spec.objects.map(object=>{
  if(!object.label||plain(object.label).length<3)return object;
  const label=plain(object.label),visible=object.frames.findIndex(f=>(f.opacity??1)>.2);
  if(visible<1)return object;
  const sceneIndex=spec.scenes.findIndex(scene=>plain(scene.narration).includes(label));if(sceneIndex<0)return object;
  const scene=spec.scenes[sceneIndex]!,narration=plain(scene.narration),index=narration.indexOf(label),expected=scene.at+Math.min(durations[sceneIndex]??3,((index+label.length/2)/Math.max(1,narration.length))*(durations[sceneIndex]??3));
  if(object.frames[visible]!.at<=expected+.5)return object;
  const previous=object.frames[visible-1]!,next=object.frames[visible+1],before=object.frames[visible-2];
  const start=Math.max((before?.at??-1)+.2,scene.at,expected-.12),end=Math.min((next?.at??spec.duration+1)-.2,expected+.12);
  if(start>=end)return object;
  const frames=object.frames.map(f=>({...f}));frames[visible-1]={...previous,at:Math.round(start*1000)/1000};frames[visible]={...frames[visible]!,at:Math.round(end*1000)/1000};return {...object,frames};
 });
 const aligned={...spec,objects};validateVideoSpec(aligned);return aligned;
}
type RenderFaultPoint='scene2_render'|'audio_mux';
async function renderVideoOnce(spec:AnimationSpec,root:string,signal:AbortSignal|undefined,onProgress:((value:number)=>void)|undefined,id:string,attempt:number,inject?:(point:RenderFaultPoint,attempt:number)=>void){
 validateVideoSpec(spec);const dir=join(root,id);await mkdir(dir,{recursive:true});
 try{
  const paths:string[]=[],durations:number[]=[];
  if(process.platform==='darwin'||process.env.CREATION_SKILLS_URL){for(const [i,scene] of spec.scenes.entries()){const speech=join(dir,`voice-${i}.aiff`);if(!await voice(scene.narration,speech,signal))break;paths.push(speech);durations.push(await audioDuration(speech))}}
  if(paths.length!==spec.scenes.length)throw Error('中文配音服务未配置，无法导出有声动画');
  spec=alignNarrationLabels(fitNarrationTimeline(spec,durations),durations);
  const fps=24,frames=Math.ceil(spec.duration*fps);for(let i=0;i<frames;i++){
   if(signal?.aborted)throw Error('制作已取消');if(i===Math.ceil(spec.scenes[1]!.at*fps))inject?.('scene2_render',attempt);const svg=renderVideoSvg(spec,i/fps);await sharp(Buffer.from(svg),{density:72}).png().toFile(join(dir,`frame-${String(i).padStart(5,'0')}.png`));if(i%fps===0)onProgress?.(Math.round(i/frames*75));
  }
  const silent=join(dir,'visual.mp4');await run('ffmpeg',['-y','-loglevel','error','-framerate',String(fps),'-i',join(dir,'frame-%05d.png'),'-c:v','libx264','-preset','veryfast','-pix_fmt','yuv420p','-r',String(fps),silent],signal);onProgress?.(85);
  const srt=spec.scenes.map((s,i)=>{const format=(n:number)=>{const ms=Math.round(n*1000);return `${String(Math.floor(ms/3600000)).padStart(2,'0')}:${String(Math.floor(ms/60000)%60).padStart(2,'0')}:${String(Math.floor(ms/1000)%60).padStart(2,'0')},${String(ms%1000).padStart(3,'0')}`};return `${i+1}\n${format(s.at)} --> ${format(spec.scenes[i+1]?.at??spec.duration)}\n${s.narration}\n`}).join('\n');await writeFile(join(dir,'subtitles.srt'),srt);
  const audio=join(dir,'voice.wav');const inputs=paths.flatMap(p=>['-i',p]);const filters=paths.map((_,i)=>`[${i}:a]adelay=${Math.round(spec.scenes[i]!.at*1000)}|${Math.round(spec.scenes[i]!.at*1000)}[a${i}]`).join(';')+';'+paths.map((_,i)=>`[a${i}]`).join('')+`amix=inputs=${paths.length}:duration=longest:dropout_transition=0[out]`;
  await run('ffmpeg',['-y','-loglevel','error',...inputs,'-filter_complex',filters,'-map','[out]','-t',String(spec.duration),audio],signal);inject?.('audio_mux',attempt);await run('ffmpeg',['-y','-loglevel','error','-i',silent,'-i',audio,'-c:v','copy','-c:a','aac','-af','apad','-t',String(spec.duration),join(dir,'final.mp4')],signal);
  for(const name of await readdir(dir))if(/^frame-\d{5}\.png$/.test(name))await unlink(join(dir,name));
  onProgress?.(100);return {dir,video:join(dir,'final.mp4'),subtitles:join(dir,'subtitles.srt'),audioReady:true,spec};
 }catch(e){await rm(dir,{recursive:true,force:true});throw e}
}
export async function renderVideo(spec:AnimationSpec,root:string,signal?:AbortSignal,onProgress?:(value:number)=>void,id=randomUUID(),inject?:(point:RenderFaultPoint,attempt:number)=>void){
 validateVideoSpec(spec);
 for(let attempt=1;attempt<=3;attempt++){
  try{return await renderVideoOnce(spec,root,signal,onProgress,id,attempt,inject)}
  catch(error){if(signal?.aborted||attempt===3||/未配置|超过 90 秒|配音服务配置无效/.test(error instanceof Error?error.message:''))throw error;await new Promise(resolve=>setTimeout(resolve,400*attempt))}
 }
 throw Error('动画渲染已重试 3 次，仍未完成');
}
