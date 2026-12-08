import {fractionObject,fractionCoverArtwork} from './fraction-objects.js';
export type CoverChoice={mode:'auto';revision?:number}|{mode:'upload';imageId:string};
export const coverSchema={oneOf:[{type:'object',required:['mode'],additionalProperties:false,properties:{mode:{const:'auto'},revision:{type:'integer',minimum:0,maximum:1000000}}},{type:'object',required:['mode','imageId'],additionalProperties:false,properties:{mode:{const:'upload'},imageId:{type:'string',pattern:'^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$'}}}]};
export function validCover(x:unknown):x is CoverChoice {if(!x||typeof x!=='object'||Array.isArray(x))return false;const c=x as any;return c.mode==='auto'?Object.keys(c).every(k=>['mode','revision'].includes(k))&&(c.revision===undefined||Number.isInteger(c.revision)&&c.revision>=0&&c.revision<=1000000):c.mode==='upload'&&Object.keys(c).length===2&&typeof c.imageId==='string'&&/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(c.imageId)}
const esc=(x:unknown)=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const text=(x:unknown,n:number)=>{const chars=Array.from(String(x??''));return chars.length>n?chars.slice(0,n-1).join('')+'…':chars.join('')};
// One visual contract for automatic covers in previews, saved works and public cards.
export const coverDesign={version:'lumate-v2',width:800,height:450,background:'#F7F8FF',ink:'#27324B',muted:'#59667D',brand:'#4D40B6',font:'PingFang SC,Microsoft YaHei,system-ui,sans-serif',titleSize:32,titleLineHeight:44,titleWidth:384,art:{x:480,y:96,width:272,height:248}} as const;
const coverAccents:Record<string,string>={sea:'#E2F2FB',spring:'#E6F3E5',solar:'#E9E7FC',lever:'#E0F3EB',thermometer:'#E4EEFC',tokens:'#FCE7ED',number_line_pair:'#E7EBFC',number_line:'#E7EBFC',pizza_fraction:'#FFF0DC',fraction:'#ECE8FD',geometry:'#E3F3EE',function:'#E8EEFC',circuit:'#E2F2F2',animation:'#E6F1FC'};
export function coverTitleLines(value:unknown){
 const chars=Array.from(String(value||'').replace(/\s+/g,' ').trim()||'互动知识探索');
 const width=(char:string)=>/\s/.test(char)? .32:/[\u0000-\u007f]/.test(char)?(/[MW@#%]/.test(char)? .9:.6):1;
 const lines:string[]=[];let line='',used=0;
 for(let i=0;i<chars.length;i++){
  const char=chars[i]!,size=width(char);
  if(used+size>coverDesign.titleWidth/coverDesign.titleSize){
   if(lines.length===2){while(used+1>coverDesign.titleWidth/coverDesign.titleSize&&line){const last=Array.from(line).pop()!;line=Array.from(line).slice(0,-1).join('');used-=width(last)}lines.push(line.trimEnd()+'…');return lines}
   lines.push(line.trimEnd());line='';used=0;
  }
  line+=char;used+=size;
 }
 if(line)lines.push(line.trimEnd());return lines;
}
function animationArtwork(animation:any){
 const objects=Array.isArray(animation?.objects)?animation.objects:[];
 const chosen=objects.filter((o:any)=>o&&typeof o==='object'&&o.shape!=='label').slice(0,6);
 if(!chosen.length)return '<circle cx="610" cy="180" r="68" fill="white" opacity=".85"/><path d="m594 147 48 33-48 33z" fill="#7566e8"/>';
 return chosen.map((o:any,index:number)=>{
  const frame=Array.isArray(o.frames)?o.frames[Math.min(1,o.frames.length-1)]:null;
  const x=Number.isFinite(frame?.x)?Math.max(505,Math.min(725,505+(frame.x-15)*220/70)):535+index%3*65;
  const y=Number.isFinite(frame?.y)?Math.max(115,Math.min(270,115+(frame.y-23)*155/54)):145+Math.floor(index/3)*75;
  const color=typeof o.color==='string'&&/^#[0-9a-fA-F]{6}$/.test(o.color)?o.color:'#7566e8';
  const shape=o.shape;
  let graphic='';
  if(shape==='number_line')graphic=`<path d="M505 ${y}h220" stroke="${color}" stroke-width="5"/><path d="m505 ${y}-10v20m55-20v20m55-20v20m55-20v20m55-20v20" stroke="${color}" stroke-width="3"/>`;
  else if(shape==='balance_beam')graphic=`<path d="m${x-75} ${y+12} 150-23" stroke="${color}" stroke-width="9" stroke-linecap="round"/>`;
  else if(shape==='apple')graphic=`<circle cx="${x-12}" cy="${y+6}" r="20" fill="${color}"/><circle cx="${x+12}" cy="${y+6}" r="20" fill="${color}"/><path d="m${x} ${y-9} 3-20" stroke="#558c6e" stroke-width="5"/><ellipse cx="${x+11}" cy="${y-22}" rx="10" ry="5" fill="#69b882"/>`;
  else if(shape==='triangle')graphic=`<path d="m${x} ${y-29} 32 53h-64z" fill="${color}"/>`;
  else if(shape==='rectangle')graphic=`<rect x="${x-30}" y="${y-25}" width="60" height="50" rx="10" fill="${color}"/>`;
  else if(shape==='sun')graphic=`<circle cx="${x}" cy="${y}" r="27" fill="${color}"/><circle cx="${x}" cy="${y}" r="37" fill="none" stroke="${color}" opacity=".45" stroke-width="4"/>`;
  else if(shape==='cloud')graphic=`<ellipse cx="${x}" cy="${y+8}" rx="40" ry="20" fill="${color}"/><circle cx="${x-13}" cy="${y-5}" r="19" fill="${color}"/><circle cx="${x+14}" cy="${y-9}" r="23" fill="${color}"/>`;
  else if(shape==='drop')graphic=`<path d="M${x} ${y-30}q-24 29-24 43a24 24 0 0 0 48 0q0-14-24-43z" fill="${color}"/>`;
  else if(shape==='plant')graphic=`<path d="M${x} ${y+28}v-48" stroke="#548d63" stroke-width="6"/><ellipse cx="${x-13}" cy="${y-10}" rx="17" ry="9" transform="rotate(25 ${x-13} ${y-10})" fill="${color}"/><ellipse cx="${x+13}" cy="${y-23}" rx="17" ry="9" transform="rotate(-25 ${x+13} ${y-23})" fill="${color}"/>`;
  else if(shape==='car')graphic=`<rect x="${x-35}" y="${y-10}" width="70" height="29" rx="8" fill="${color}"/><path d="m${x-20} ${y-10} 11-19h24l13 19" fill="${color}"/><circle cx="${x-20}" cy="${y+20}" r="8" fill="#384968"/><circle cx="${x+20}" cy="${y+20}" r="8" fill="#384968"/>`;
  else if(shape==='arrow')graphic=`<path d="m${x-31} ${y} 52 0m-18-16 18 16-18 16" fill="none" stroke="${color}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>`;
  else graphic=`<circle cx="${x}" cy="${y}" r="25" fill="${color}"/>`;
  return graphic;
 }).join('');
}
function pairedNumberLineArtwork(board:any){
 const pair=Array.isArray(board?.tasks)?board.tasks.find((task:any)=>task?.displayPair)?.displayPair:null;
 const left=esc(text(pair?.leftLabel||'左侧数',7)),right=esc(text(pair?.rightLabel||'右侧数',7));
 const answer=pair&&Number(pair.left)<Number(pair.right)?'&lt;':pair&&Number(pair.left)>Number(pair.right)?'&gt;':pair?'=':'?';
 return `<path d="M500 214h235" stroke="#5967ae" stroke-width="5" stroke-linecap="round"/><path d="M525 199v30m42-30v30m42-30v30m42-30v30m42-30v30" stroke="#5967ae" stroke-width="3"/><circle cx="555" cy="176" r="23" fill="#f38c85"/><circle cx="672" cy="176" r="23" fill="#79b7e7"/><text x="515" y="268" font-size="20" fill="#4156a5">${left}</text><text x="612" y="268" font-size="23" fill="#4156a5">${answer}</text><text x="662" y="268" font-size="20" fill="#4156a5">${right}</text>`;
}
// Only repository-owned SVG shapes and escaped text; no script, external image, or model markup.
export function coverRevision(a:any){const d=a?.definition||{};return Number.isInteger(d.cover_revision)?d.cover_revision:d.cover?.mode==='auto'&&Number.isInteger(d.cover.revision)?d.cover.revision:a?.cover?.mode==='auto'&&Number.isInteger(a.cover.revision)?a.cover.revision:0}
export function autoCover(a:any){const d=a.definition||{},type=a.type||d.scene||'quiz',widgets=d.board?.widgets||[],content=String(a.title||'')+' '+String(a.description||'');const revision=coverRevision(a);let topic=type;
 if(type==='interactive')topic=widgets.some((w:any)=>w.kind==='pizza_fraction')?'pizza_fraction':widgets.some((w:any)=>w.kind==='number_line_pair')?'number_line_pair':widgets.some((w:any)=>w.kind==='thermometer')?'thermometer':widgets.some((w:any)=>w.kind==='tokens')?'tokens':d.board?.animation?'animation':'number_line';
 // Prefer the author's named teaching context over the renderer category.
 const titleTheme=(value:string)=>{
  const rules:[string,RegExp][]=[['sea',/海平面|潜水|下潜|海拔/],['spring',/《春》|春.{0,8}(?:画卷|阅读|景)|春天|春日/],['thermometer',/温度计|温度变化|气温/],['tokens',/苹果|物品搬运|搬动物品/],['solar',/太阳系|行星|宇宙/],['lever',/杠杆|天平|力矩/],['pizza_fraction',/披萨|比萨|蛋糕|巧克力|纸片|圆片/],['number_line',/数轴|正数|负数|有理数|同号|异号|相反数/],['fraction',/分数|分子|分母/],['geometry',/几何|三角形|矩形|面积|周长/],['function',/函数|斜率|截距/],['circuit',/电路|电阻|电流/]];
  return rules.find(([,pattern])=>pattern.test(value))?.[0]||null;
 };
 const namedTheme=titleTheme(String(a.title||'')),summaryTheme=titleTheme(String(a.description||''));
 topic=namedTheme||(topic==='number_line_pair'||topic==='animation'?topic:summaryTheme||topic);
 const accent=coverAccents[topic]||'#ECE8FD';
 let art='';
 if(topic==='sea')art='<rect x="490" y="110" width="240" height="190" rx="24" fill="#c7e9f8"/><path d="M495 176q20-17 40 0t40 0t40 0t40 0t40 0t30 0" fill="none" stroke="#4d9fbe" stroke-width="5"/><path d="M610 108v180m-9-153h18m-18 43h18m-18 43h18m-18 43h18" stroke="#376a94" stroke-width="3"/><circle cx="570" cy="230" r="16" fill="#7566e8"/><path d="m553 242-21 18m24-16 22 15m-5-30 18-13" stroke="#7566e8" stroke-width="7" stroke-linecap="round"/><text x="637" y="139" fill="#275d86" font-size="21">+</text><text x="637" y="184" fill="#275d86" font-size="21">0</text><text x="637" y="258" fill="#275d86" font-size="21">−</text>';
 else if(topic==='spring')art='<circle cx="685" cy="121" r="27" fill="#ffcf79"/><path d="M495 252q65-100 128-26 53-71 109 18v45H495z" fill="#a7d6ae"/><path d="M525 263V140m0 33q-35-40-25-63m25 77q39-44 49-75" stroke="#558968" stroke-width="8" fill="none" stroke-linecap="round"/><g fill="#f6a6bb"><circle cx="507" cy="127" r="15"/><circle cx="537" cy="145" r="14"/><circle cx="563" cy="120" r="16"/></g><path d="M574 218q35-16 64 0v65q-32-15-64 0zm64 0q34-16 66 0v65q-31-15-66 0z" fill="white" stroke="#81ac8b" stroke-width="3"/><path d="M638 220v61" stroke="#81ac8b" stroke-width="3"/>';
 else if(topic==='animation')art=animationArtwork(d.board?.animation);
 else if(topic==='number_line_pair')art=pairedNumberLineArtwork(d.board);
 else if(topic==='thermometer')art='<rect x="571" y="79" width="38" height="176" rx="19" fill="white" stroke="#6a67b8" stroke-width="4"/><path d="M590 170v95" stroke="#f78298" stroke-width="17"/><circle cx="590" cy="264" r="31" fill="#f78298" stroke="white" stroke-width="7"/><path d="M620 112h17m-17 35h26m-26 35h17m-17 35h26" stroke="#6a67b8" stroke-width="4"/><text x="657" y="155" font-size="21" fill="#5045a1">+</text><text x="657" y="190" font-size="21" fill="#5045a1">0</text><text x="657" y="225" font-size="21" fill="#5045a1">−</text>';
 else if(topic==='tokens'){const object=widgets.find((w:any)=>w.kind==='tokens')?.object;for(let i=0;i<5;i++){const x=542+i%3*58,y=143+Math.floor(i/3)*76;art+=object==='star'?`<path d="m${x} ${y-25} 8 16 19 3-14 13 3 19-16-9-17 9 3-19-14-13 20-3z" fill="#edb34f"/>`:object==='block'?`<rect x="${x-23}" y="${y-23}" width="46" height="46" rx="9" fill="#7ca8e0"/>`:`<circle cx="${x-8}" cy="${y}" r="23" fill="#ee8393"/><circle cx="${x+8}" cy="${y}" r="23" fill="#ee8393"/><path d="m${x} ${y-18} 5-21" stroke="#56876a" stroke-width="5"/><ellipse cx="${x+13}" cy="${y-31}" rx="11" ry="6" fill="#72ae89"/>`}}
 else if(topic==='pizza_fraction')art=fractionCoverArtwork(widgets.find((w:any)=>w.kind==='pizza_fraction'),content,revision);
 else if(topic==='fraction')art='<rect x="505" y="126" width="214" height="45" rx="12" fill="white"/><rect x="505" y="126" width="107" height="45" rx="12" fill="#8977dc"/><rect x="505" y="200" width="214" height="45" rx="12" fill="white"/><rect x="505" y="200" width="143" height="45" rx="12" fill="#74bde0"/><path d="M576 200v45m71-45v45m-35-119v45" stroke="#4b4c99" stroke-width="2"/>';
 else if(topic==='lever')art='<path d="m494 201 222-40" stroke="#6b5ed3" stroke-width="12"/><path d="m608 182-25 57h50z" fill="#5c6b88"/><circle cx="537" cy="172" r="23" fill="#f49587"/><circle cx="678" cy="148" r="17" fill="#7db9df"/>';
 else if(topic==='solar')art='<ellipse cx="611" cy="186" rx="119" ry="64" fill="none" stroke="#8276ae" stroke-width="2" transform="rotate(-20 611 186)"/><ellipse cx="611" cy="186" rx="83" ry="99" fill="none" stroke="#8276ae" stroke-width="2" transform="rotate(55 611 186)"/><circle cx="611" cy="186" r="37" fill="#ffd572"/><circle cx="710" cy="145" r="18" fill="#8acde8"/><circle cx="519" cy="222" r="12" fill="#f1a6b7"/><circle cx="605" cy="93" r="9" fill="#9cddc1"/>';
 else if(topic==='geometry')art='<rect x="501" y="115" width="118" height="92" rx="8" fill="#9fdac5"/><path d="m630 235 70-119 35 119z" fill="#ada0ed"/><path d="M502 228h113" stroke="#5c4fc1" stroke-width="4"/>';
 else if(topic==='number_line')art='<path d="M500 207h235m-12-9 12 9-12 9M522 196v22m45-22v22m45-22v22m45-22v22m45-22v22" fill="none" stroke="#66729a" stroke-width="4"/><circle cx="567" cy="177" r="19" fill="#ef9eae"/><circle cx="657" cy="177" r="19" fill="#81bce6"/><text x="514" y="252" fill="#5045a1" font-size="20">−</text><text x="605" y="252" fill="#5045a1" font-size="20">0</text><text x="695" y="252" fill="#5045a1" font-size="20">+</text>';
 else if(topic==='function')art='<path d="M505 240h212m-166 33V96" stroke="#66729a" stroke-width="4"/><path d="m522 233 166-109" stroke="#8a78db" stroke-width="8" stroke-linecap="round"/><circle cx="609" cy="176" r="10" fill="#f4b965"/>';
 else if(topic==='circuit')art='<path d="M529 116h152v123H529z" fill="none" stroke="#6584b6" stroke-width="5"/><rect x="512" y="153" width="34" height="48" rx="6" fill="white" stroke="#6584b6" stroke-width="4"/><circle cx="681" cy="173" r="27" fill="#ffdb8a"/><path d="m666 157 30 30m-30 0 30-30" stroke="#b27f45" stroke-width="3"/>';
 else art='<rect x="520" y="100" width="166" height="164" rx="22" fill="white"/><circle cx="555" cy="142" r="11" fill="#a99be9"/><path d="M580 142h77m-113 48h113m-113 36h83" stroke="#a99be9" stroke-width="10" stroke-linecap="round"/>';
 // Diagram labels use the same readable type and ink, including food fraction labels.
 art=art.replace(/font-family="[^"]*"/g,'').replace(/(<text\b[^>]*\bfill=")[^"]*"/g,(_match,start:string)=>start+coverDesign.ink+'"');
 const captions:Record<string,string>={sea:'以海平面为参照 · 观察位置变化',spring:'走进春日画卷 · 品读语言之美',animation:text(d.board?.animation?.stages?.[0]?.title||'分步观察动画',16),thermometer:'温度观察与实验',tokens:'动手搬运 · 观察变化',number_line_pair:'拖动数字 · 比较位置',number_line:'数轴与数值探索',pizza_fraction:fractionObject(widgets.find((w:any)=>w.kind==='pizza_fraction'),content).caption,fraction:'分数比较 · 观察面积',lever:'力量与平衡',solar:'太阳系探索',geometry:'图形与空间',function:'函数与坐标',circuit:'电路实验',quiz:'知识问答'};
 const title=String(a.title||'互动知识探索'),lines=coverTitleLines(title),layout=revision%4;
 // Variations stay inside the illustration well; title, badge and footer never move.
 const scale=[.88,.84,.9,.86][layout]!,artTransform=`translate(${618-617*scale} ${214-195*scale}) scale(${scale})`;
 const c=coverDesign,well=c.art;
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${c.width} ${c.height}" preserveAspectRatio="xMidYMid meet" data-cover-standard="${c.version}" role="img" aria-label="${esc(title)}"><title>${esc(title)}</title><desc>${esc(a.description||'亲手操作，发现知识的规律')}</desc><rect width="800" height="450" fill="${c.background}"/><rect x="480" y="96" width="272" height="248" rx="28" fill="${accent}"/><circle cx="726" cy="112" r="42" fill="white" opacity=".45"/><path d="m722 47 4 10 10 4-10 4-4 10-4-10-10-4 10-4z" fill="none" stroke="${c.brand}" stroke-width="2" opacity=".3"/><g font-family="${c.font}" fill="${c.ink}"><rect x="48" y="40" width="324" height="36" rx="18" fill="white"/><circle cx="66" cy="58" r="4" fill="${c.brand}"/><text x="80" y="64" font-size="18" fill="${c.muted}">${esc(text(a.subject||'互动学习',7))} · ${esc(text(a.grade||'探索课件',8))}</text><g data-cover-title="true">${lines.map((line,index)=>`<text x="48" y="${150+index*c.titleLineHeight}" font-size="${c.titleSize}" font-weight="700">${esc(line)}</text>`).join('')}</g><text x="48" y="292" font-size="20" fill="${c.brand}">${esc(text(captions[topic]||'动手探索 · 发现知识',18))}</text><path d="M48 360H752" stroke="#DFE5F4"/><text x="48" y="402" font-size="17" font-weight="600" fill="${c.brand}">Lumate Studio</text><text x="752" y="402" text-anchor="end" font-size="16" fill="${c.muted}">互动探索 · 方案 ${layout+1}</text></g><svg data-cover-art="true" aria-hidden="true" focusable="false" x="${well.x}" y="${well.y}" width="${well.width}" height="${well.height}" viewBox="${well.x} ${well.y} ${well.width} ${well.height}" overflow="hidden"><g font-family="${c.font}" transform="${artTransform}">${art}</g></svg></svg>`;
}
