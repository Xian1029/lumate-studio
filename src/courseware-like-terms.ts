import {linearTerms,isLikeTermSorting} from './courseware-plan-bounds.js';
import type {CoursewareModule,CoursewareDesign} from './courseware-runtime.js';
import type {Plan} from './creation-engine.js';

// A small, bounded algebra interaction with an exact mathematical model.
// The source expression supplies the cards; the Worker computes basket totals.
export function likeTermsModule(plan:Plan,spec:CoursewareDesign['modules'][number]):CoursewareModule|null{
 const prompt=plan.creatorPrompt||'';
 if(!isLikeTermSorting(prompt)||!/篮子|分类|归类/.test(spec.interaction))return null;
 const parsed=linearTerms(prompt);if(!parsed||parsed.length>16)return null;
 const items=parsed.map((term,i)=>({id:i,display:term.display,group:term.letter||'const',coefficient:term.coefficient}));
 const groups=[...new Set(items.map(x=>x.group))];
 if(groups.some(group=>!plan.parameters?.[group+'Count']||!plan.parameters?.[group+'Sum']))return null;
 const js=`
const items=${JSON.stringify(items)};
const groups=${JSON.stringify(groups)};
const heading=${JSON.stringify(spec.title)};
const goal=${JSON.stringify(spec.goal)};
let selected=-1,placed=items.map(()=>null),feedback='';
const escapeText=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
function draw(){
 const stats={};
 for(const group of groups){stats[group+'Count']=0;stats[group+'Sum']=0;}
 for(let i=0;i<items.length;i++){const group=placed[i];if(group!==null){stats[group+'Count']++;stats[group+'Sum']+=items[i].coefficient;}}
 Studio.set(stats);
 const cards=items.map((item,i)=>'<button type="button" class="term '+(placed[i]!==null?'placed':selected===i?'selected':'')+'" data-action="pick" data-value="'+i+'" '+(placed[i]!==null?'disabled':'')+'>'+escapeText(item.display)+'</button>').join('');
 const baskets=groups.map(group=>{
  const label=group==='const'?'常数':group;
  const contents=items.filter((item,i)=>placed[i]===group).map(item=>'<span class="placed-term">'+escapeText(item.display)+'</span>').join('')||'<span class="empty">点选代数项后放到这里</span>';
  return '<section class="basket"><button type="button" data-action="place" data-value="'+group+'">'+escapeText(label)+' 篮子</button><div class="contents">'+contents+'</div><p>项数 <strong id="'+group+'-count">'+stats[group+'Count']+'</strong> · '+(group==='const'?'数值':'系数')+'和 <strong id="'+group+'-sum">'+stats[group+'Sum']+'</strong></p></section>';
 }).join('');
 Studio.render('<div id="algebra-lesson"><header><span class="eyebrow">同类项探索</span><h2>'+escapeText(heading)+'</h2><p>'+escapeText(goal)+'</p></header><div class="formula">'+items.map((item,i)=>(i&&item.display[0]!=='-'&&item.display[0]!=='+'?'+':'')+escapeText(item.display)).join(' ').replaceAll('+-','-')+'</div><p class="instruction">先点一个项，再点对应的篮子。字母部分相同的项才能合并；没有字母的数放入常数篮子。</p><div class="terms">'+cards+'</div><p id="selection" class="selection">'+(selected<0?'未选择项':'已选中 '+escapeText(items[selected].display))+'</p><div class="baskets">'+baskets+'</div><p class="feedback" aria-live="polite">'+escapeText(feedback)+'</p><button type="button" class="reset" data-action="reset">重新分类</button></div>');
}
Studio.on('action',event=>{
 if(event.id==='pick'){
  const i=Number(event.value);
  if(Number.isInteger(i)&&i>=0&&i<items.length&&placed[i]===null){selected=i;feedback='请为 '+items[i].display+' 选择篮子。';}
 }else if(event.id==='place'){
  if(selected<0)feedback='请先选择一个代数项。';
  else if(items[selected].group!==event.value)feedback='再看看字母部分；不同字母的项不能合并。';
  else{placed[selected]=event.value;feedback=items[selected].display+' 已放入对应篮子。';selected=-1;}
 }else if(event.id==='reset'){placed=items.map(()=>null);selected=-1;feedback='已清空篮子，可以重新尝试。';}
 draw();
});
draw();`;
 const checks:CoursewareModule['checks']=[],count:Record<string,number>={};
 const sample=items.length<=5?items:items.slice(0,4).concat(items.at(-1)!);
 for(const item of sample){count[item.group]=(count[item.group]||0)+1;checks.push({action:'click',target:`[data-action="pick"][data-value="${item.id}"]`,expect:'#selection',text:'已选中 '+item.display});checks.push({action:'click',target:`[data-action="place"][data-value="${item.group}"]`,expect:`#${item.group}-count`,text:String(count[item.group])});}
 checks.push({action:'click',target:'[data-action="reset"]',expect:`#${sample[0]!.group}-count`,text:'0'});
 return {id:spec.id,title:spec.title,goal:spec.goal,html:'<div id="algebra-lesson"></div>',css:'#algebra-lesson{max-width:860px;margin:auto;color:#28324b;font:16px/1.6 system-ui,"PingFang SC",sans-serif}#algebra-lesson header{background:#f3f1ff;border-radius:22px;padding:18px 22px}#algebra-lesson h2{margin:3px 0;font-size:1.45rem}#algebra-lesson .eyebrow{color:#5d50be;font-weight:700;font-size:.85rem}#algebra-lesson .formula{font-size:1.5rem;font-weight:750;text-align:center;background:#fff;border:2px solid #ded9ff;border-radius:18px;padding:16px;margin:16px 0}#algebra-lesson .instruction{margin:10px 0;color:#57617b}#algebra-lesson .terms{display:flex;flex-wrap:wrap;gap:10px;padding:12px 0}#algebra-lesson .term{min-width:66px;background:#fff;color:#33286e;font-size:1.25rem;font-weight:700;border:2px solid #b8adf8}#algebra-lesson .term.selected{background:#e8e2ff;border-color:#6a56df}#algebra-lesson .term.placed{opacity:.45}#algebra-lesson .selection{min-height:30px;font-weight:700;color:#5545b0}#algebra-lesson .baskets{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr));gap:12px}#algebra-lesson .basket{border:2px solid #d9d4f5;border-radius:18px;padding:12px;background:#fbfaff}#algebra-lesson .basket button{width:100%;background:#6552d5;color:#fff;font-weight:700}#algebra-lesson .contents{min-height:54px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:10px 0}#algebra-lesson .placed-term{background:#eeeaff;border-radius:10px;padding:3px 9px;font-weight:700}#algebra-lesson .empty{color:#777f96;font-size:.82rem}#algebra-lesson .basket p{margin:4px 0}#algebra-lesson .feedback{min-height:28px;color:#415581}#algebra-lesson .reset{background:#f0edff;color:#4937a9;font-weight:700}@media(max-width:480px){#algebra-lesson .formula{font-size:1.2rem}}',js,checks};
}
