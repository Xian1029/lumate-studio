import {normalizeLoopObservation} from './animation-engine.js';
// Compile supported geometric circuit edits into executable scene changes.
export function applyCircuitLayoutEdit(asset:any,instruction:string):boolean{
 const a=asset.definition?.board?.animation;
 if(!a||!/长方形|矩形/.test(instruction)||!/电路|回路/.test(instruction))return false;
 if(/并联|支路/.test(asset.description+' '+JSON.stringify(a.stages)))throw Error('矩形回路编辑目前只适用于单回路串联，不能把并联支路合并');
 const power=a.objects.find((o:any)=>o.shape==='battery'||/电源|电池/.test(o.label));
 const loads=a.objects.filter((o:any)=>o.shape==='resistor'||o.shape==='bulb'||/电阻/.test(o.label));
 if(!power||!loads.length||loads.length>4)throw Error('请先确认一个电源和1–4个串联负载，才能调整矩形回路');
 const duration=Number(instruction.match(/(\d+)\s*秒/)?.[1]||a.duration);if(duration<6||duration>60)throw Error('单圈演示时长须为6–60秒');
 const oldDuration=a.duration;
 const fixed=(x:number,y:number)=>[{at:0,x,y},{at:duration,x,y}];
 power.shape='battery';power.frames=fixed(25,35);power.label='电源（长线端为正极）';
 loads.forEach((o:any,i:number)=>{if(o.shape!=='bulb')o.shape='resistor';o.frames=fixed(45+i*(25/Math.max(1,loads.length-1)),35)});
 const parts=[power,...loads];
 a.connections=parts.slice(1).map((o:any,i:number)=>({from:parts[i].id,to:o.id,fromPort:'right',toPort:'left'}));
 const last=loads.at(-1);
 a.connections.push({from:last.id,to:power.id,fromPort:'right',toPort:'left',via:[{x:85,y:35},{x:85,y:75},{x:15,y:75},{x:15,y:35}]});
 // External conventional current leaves the positive (left, long-line) terminal.
 const points=[[20,35],[15,35],[15,75],[85,75],[85,35],[30,35],[20,35]];
 const lengths=points.slice(1).map((p,i)=>Math.hypot((p[0]!-points[i]![0]!)*6.4,(p[1]!-points[i]![1]!)*3.5));
 const total=lengths.reduce((x,y)=>x+y,0);let traveled=0;
 const frames=points.map((p,i)=>{if(i)traveled+=lengths[i-1]!;return {at:i===points.length-1?duration:Math.max(i,Math.min(duration-(points.length-1-i),Math.round(duration*traveled/total))),x:p[0],y:p[1],scale:.55}});
 // Keep scientific explanations as legend entries; remove every old direction/wire arrow.
 const notes=a.objects.filter((o:any)=>!parts.includes(o)&&o.shape!=='arrow'&&!/电流方向|电流路径|导线/.test(o.label));
 for(const o of notes){o.frames=fixed(50,25);o.shape='label'}
 a.objects=[...parts,...notes,{id:'current_flow',shape:'arrow',label:'电流方向：正极出发，12秒一圈（示意）'.replace('12',String(duration)),color:'#2687A4',followPath:true,frames}];
 a.duration=duration;asset.definition.parameters[a.variable]={...asset.definition.parameters[a.variable],min:0,max:duration,default:0};
 a.stages=a.stages.map((s:any)=>({...s,at:Math.round(s.at*duration/oldDuration)}));
 for(const t of asset.definition.board.tasks)if(t.target&&t.value?.var===a.variable)t.target={min:Math.round(t.target.min*duration/oldDuration),max:Math.round(t.target.max*duration/oldDuration)};
 if(a.objects.filter((o:any)=>o.shape==='arrow').length!==1)throw Error('电流方向标识数量不符合要求');
 normalizeLoopObservation(asset.definition);
 return true;
}
