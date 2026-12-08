import type {CoursewareModule} from './courseware-runtime.js';

type ClockPlan={creatorPrompt?:string;parameters?:Record<string,{min:number;max:number;default:number;label?:string}>};
type ClockSpec={id:string;title:string;goal:string;interaction:string;observable:string};

// A bounded rescue implementation for a clock lesson whose generated Worker code
// repeatedly uses the browser DOM. It is only selected for an unambiguous time
// parameter; unrelated lessons continue through the normal model pipeline.
export function clockRescueModule(plan:ClockPlan,spec:ClockSpec):CoursewareModule|null{
 const domain=[plan.creatorPrompt,spec.title,spec.goal,spec.interaction,spec.observable].join(' ');
 if(!/钟表|钟面|表盘/.test(domain)||!/秒针|分秒|时分秒/.test(domain))return null;
 const entry=Object.entries(plan.parameters||{}).find(([key,p])=>/totalSeconds|elapsedSeconds/i.test(key)||/累计秒数/.test(p.label||''));
 if(!entry)return null;
 const [key,p]=entry;
 if(!/^[A-Za-z][A-Za-z0-9_]{0,29}$/.test(key)||![p.min,p.max,p.default].every(Number.isFinite)||p.min!==0||p.max<61||p.max>1000||p.default<p.min||p.default>p.max-61)return null;
 const max=Math.floor(p.max),min=Math.ceil(p.min);
 const hourEntry=Object.entries(plan.parameters||{}).find(([name,value])=>name!==key&&(/^(?:hour|clockHour|currentHour|baseHour)$/i.test(name)||/小时|时针/.test(value.label||''))&&Number.isInteger(value.min)&&Number.isInteger(value.max)&&Number.isInteger(value.default)&&value.min>=0&&value.max<=12&&value.max-value.min>=10);
 const hourKey=hourEntry?.[0]||'';
 const initialHour=hourEntry?hourEntry[1].default%12:0;
 const js=`const key=${JSON.stringify(key)},hourKey=${JSON.stringify(hourKey)},low=${min},high=${max};
let dragStart=null,localHour=${initialHour},baseMinute=0;
const clamp=n=>Math.max(low,Math.min(high,Math.round(n)));
function angle(x,y){let a=Math.atan2(y-200,x-200)*180/Math.PI+90;return (a+360)%360}
function hourBase(){return hourKey?Number(Studio.state[hourKey]||0)%12:localHour}
function put(n,force=false){const next=clamp(n);if(next===Number(Studio.state[key])){if(force)draw();return}Studio.set({[key]:next});draw()}
function stepHour(){const next=(hourBase()+1)%12;if(hourKey){const range=hourKey&&${JSON.stringify(hourEntry?hourEntry[1].min:0)}===1?next||12:next;Studio.set({[hourKey]:range})}else localHour=next;draw()}
function draw(){
 const total=clamp(Number(Studio.state[key]||0));
 const all=baseMinute*60+total,seconds=all%60,minutes=Math.floor(all/60)%60,hour=(hourBase()+Math.floor(all/3600))%12;
 const secondAngle=seconds*6,minuteAngle=all/60*6,hourAngle=(hourBase()+all/3600)*30;
 let ticks='';for(let i=0;i<60;i++){const a=(i*6-90)*Math.PI/180,outer=178,inner=i%5===0?157:168;ticks+='<line x1="'+(200+inner*Math.cos(a))+'" y1="'+(200+inner*Math.sin(a))+'" x2="'+(200+outer*Math.cos(a))+'" y2="'+(200+outer*Math.sin(a))+'" stroke="'+(i%5===0?'#6354c7':'#aab4d4')+'" stroke-width="'+(i%5===0?3:1.5)+'"/>'}
 let numerals='';for(let i=1;i<=12;i++){const a=(i*30-90)*Math.PI/180;numerals+='<text x="'+(200+138*Math.cos(a))+'" y="'+(204+138*Math.sin(a))+'" text-anchor="middle" font-size="18" font-weight="700" fill="#24314e">'+i+'</text>'}
 const s=(secondAngle-90)*Math.PI/180,tipX=200+126*Math.cos(s),tipY=200+126*Math.sin(s);
 Studio.render('<section class="clock-lesson"><header><h2>钟面上的时、分、秒</h2><p>拖动红色秒针，观察紫色分针与青色时针。试试“整点演示”，再前进 1 秒看进位。</p></header><div class="clock-layout"><svg data-surface viewBox="0 0 400 400" role="img" aria-label="可操作的时分秒钟表"><circle cx="200" cy="200" r="188" fill="#fff" stroke="#d9dcf5" stroke-width="6"/>'+ticks+numerals+'<line data-clock-hand="hour" x1="200" y1="210" x2="200" y2="122" stroke="#199b91" stroke-width="13" stroke-linecap="round" transform="rotate('+hourAngle+' 200 200)"/><line data-clock-hand="minute" x1="200" y1="212" x2="200" y2="82" stroke="#6758c9" stroke-width="9" stroke-linecap="round" transform="rotate('+minuteAngle+' 200 200)"/><line data-clock-hand="second" x1="200" y1="220" x2="200" y2="74" stroke="#e25a66" stroke-width="5" stroke-linecap="round" transform="rotate('+secondAngle+' 200 200)"/><circle cx="200" cy="200" r="8" fill="#25314c"/><circle data-drag="second" tabindex="0" role="button" aria-label="拖动秒针" cx="'+tipX+'" cy="'+tipY+'" r="20" fill="#e25a66" fill-opacity="0.92"/></svg><aside class="clock-readings"><output data-clock-time id="clock-time">现在是 '+(hour||12)+' 时 '+minutes+' 分 '+seconds+' 秒</output><output id="clock-total">累计秒数：'+total+' 秒</output><output id="clock-minute">已过 '+Math.floor(total/60)+' 分 '+(total%60)+' 秒</output><p>秒针一圈是 60 秒，分针前进一小格；分针一圈是 60 分，时针前进一大格。</p><label>拖动进度<input data-input="'+key+'" type="range" min="'+low+'" max="'+high+'" value="'+total+'"></label><div class="clock-actions"><button data-action="second">前进 1 秒</button><button data-action="minute">前进 1 分</button><button data-action="hour">前进 1 时</button><button data-action="boundary">整点演示：59 分 59 秒</button><button data-action="reset">回到起点</button></div></aside></div></section>')
}
Studio.on('input',e=>{if(e.id===key&&Number.isFinite(Number(e.value)))put(Number(e.value))});
Studio.on('action',e=>{const n=Number(Studio.state[key]||0);if(e.id==='second')put(n+1);else if(e.id==='minute')put(n+60);else if(e.id==='hour')stepHour();else if(e.id==='boundary'){baseMinute=59;put(59,true)}else if(e.id==='reset'){baseMinute=0;if(hourKey)Studio.set({[hourKey]:${hourEntry?hourEntry[1].default:0}});else localHour=${initialHour};put(low,true)}});
Studio.on('drag',e=>{if(e.id!=='second')return;const a=angle(e.x,e.y);if(e.phase==='start'){dragStart={angle:a,total:Number(Studio.state[key]||0)};return}if(!dragStart)return;let delta=a-dragStart.angle;if(delta>180)delta-=360;if(delta< -180)delta+=360;dragStart.total+=delta/6;dragStart.angle=a;put(dragStart.total);if(e.phase==='end')dragStart=null});
draw();`;
 return {id:spec.id,title:spec.title,goal:spec.goal,html:'<section class="clock-lesson">正在绘制钟表…</section>',css:'.clock-lesson{max-width:960px;margin:auto;background:#fff;border:1px solid #e0e4f6;border-radius:20px;padding:20px;color:#263453}.clock-lesson h2{margin:0 0 8px;font-size:1.4rem}.clock-lesson header p{margin:0;color:#53617e}.clock-layout{display:grid;grid-template-columns:minmax(0,420px) minmax(0,1fr);gap:24px;align-items:center}.clock-layout svg{width:100%;height:auto;display:block}.clock-readings{display:grid;gap:12px}.clock-readings output{display:block;padding:10px 14px;border-radius:12px;background:#f3f2ff;font-weight:700}.clock-readings [data-clock-time]{background:#e8f8f5;color:#126f69;font-size:1.1rem}.clock-readings p{margin:0}.clock-readings label{display:grid;gap:6px}.clock-readings input{width:100%}.clock-actions{display:flex;gap:8px;flex-wrap:wrap}.clock-actions button{background:#6354c7;color:white;border:0}.clock-actions [data-action="boundary"]{background:#168b83}@media(max-width:700px){.clock-layout{grid-template-columns:1fr}.clock-lesson{padding:14px}}',js,checks:[{action:'click',target:'[data-action="minute"]',expect:'#clock-total',text:`累计秒数：${clampValue(p.default+60,min,max)} 秒`},{action:'click',target:'[data-action="second"]',expect:'#clock-total',text:`累计秒数：${clampValue(p.default+61,min,max)} 秒`},{action:'click',target:'[data-action="reset"]',expect:'#clock-total',text:`累计秒数：${min} 秒`},{action:'click',target:'[data-action="hour"]',expect:'#clock-time',text:`现在是 ${(initialHour+1)%12||12} 时 0 分 0 秒`},{action:'click',target:'[data-action="boundary"]',expect:'#clock-time',text:`现在是 ${(initialHour+1)%12||12} 时 59 分 59 秒`},{action:'click',target:'[data-action="second"]',expect:'#clock-time',text:`现在是 ${(initialHour+2)%12||12} 时 0 分 0 秒`}]};
}
function clampValue(value:number,min:number,max:number){return Math.max(min,Math.min(max,Math.round(value)))}
