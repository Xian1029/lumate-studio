import {fractionObject} from '/fraction-objects.js';
import {coursewareMath} from '/courseware-math.js';
const {sectorPath}=coursewareMath();
const point=(a,r=90)=>[Math.cos(a)*r,Math.sin(a)*r];
export function mountPizza(host,w,params,commit,state){
 const parts=params[w.rightVariable],taken=params[w.leftVariable],object=fractionObject(w),noun=object.label;
 if(state.parts!==parts||state.selected?.size!==taken){state.parts=parts;state.selected=new Set(Array.from({length:taken},(_,i)=>i))}
 const selected=state.selected;
 const slice=(i)=>{const a=-Math.PI/2+i*2*Math.PI/parts;return sectorPath(0,0,90,a,a+2*Math.PI/parts)};
 const graphic=Array.from({length:parts},(_,i)=>{const angle=-Math.PI/2+(i+.5)*2*Math.PI/parts,[px,py]=point(angle,55),[ax,ay]=point(-Math.PI/2+i*2*Math.PI/parts),[bx,by]=point(-Math.PI/2+(i+1)*2*Math.PI/parts);let shape='';
  if(object.shape==='rectangle'){const width=180/parts,x=-90+i*width;shape=`<rect x="${x}" y="-90" width="${width}" height="180" rx="3" fill="${selected.has(i)?object.selected:object.fill}" stroke="${object.edge}" stroke-width="2"/>`;if(object.decor==='chocolate')shape+=`<rect x="${x+3}" y="-85" width="${Math.max(1,width-6)}" height="170" rx="2" fill="none" stroke="#d1a58d" opacity=".6"/>`;}
  else{shape=`<path d="${slice(i)}" fill="${selected.has(i)?object.selected:object.fill}" stroke="${object.edge}" stroke-width="2" stroke-linejoin="round"/>`;
   const edge=parts===1?'<circle cx="0" cy="0" r="90"':`<path d="M${ax} ${ay}A90 90 0 0 1 ${bx} ${by}"`;
   if(object.decor==='pizza')shape+=`${edge} fill="none" stroke="${object.edge}" stroke-width="9"/><circle cx="${px}" cy="${py}" r="${Math.min(9,45/parts)}" fill="#db6c50"/><path d="m${px*.57} ${py*.57} 5-3 3 4-5 2Z" fill="#719753"/>`;
   if(object.decor==='cake')shape+=`${edge} fill="none" stroke="#f3b9d0" stroke-width="9"/><circle cx="${px}" cy="${py}" r="${Math.min(10,48/parts)}" fill="white" stroke="#d184a5"/><path d="m${px-3} ${py-3} 3-8 4 8z" fill="#e66689"/>`;
  }return `<g transform="translate(${selected.has(i)?480:160} 130)" data-piece="${i}" data-selected="${selected.has(i)}" role="button" tabindex="0" aria-pressed="${selected.has(i)}" aria-label="${selected.has(i)?'放回':'取出'}第${i+1}块${noun}">${shape}</g>`;}).join('');
 host.innerHTML=`<p>平均分成 <b>${parts}</b> 份 · 每块是 <b>1/${parts}</b></p><svg viewBox="0 0 640 270" role="group" aria-label="拖动${noun}块到右侧盘子，或点击取放"><circle cx="160" cy="130" r="103" fill="#f3eff7"/><circle cx="480" cy="130" r="104" fill="#f1f0ff" stroke="#b9afe8" stroke-dasharray="6 5"/><text x="160" y="255" text-anchor="middle" fill="#52617b">${object.whole}（一个整体）</text><text x="480" y="255" text-anchor="middle" fill="#52617b">取出的${noun}</text>${graphic}</svg><div class="pizza-fraction-readout" aria-live="polite"><strong>${taken}/${parts}</strong><span>取出 ${taken} 块 ÷ 整体平均分成 ${parts} 份</span></div><p class="muted">拖动一块到另一个盘子；也可点击${noun}块，或用 Tab 选择后按回车取放。</p>`;
 let drag=null,suppress=false;
 const move=(i,toPlate)=>{if(toPlate)selected.add(i);else selected.delete(i);commit(w.leftVariable,selected.size,{object:object.key+'_slice',piece:i,from:toPlate?'whole':'plate',to:toPlate?'plate':'whole',parts})};
 host.onclick=e=>{e.stopPropagation();if(suppress)return;const piece=e.target.closest('[data-piece]');if(piece)move(Number(piece.dataset.piece),piece.dataset.selected!=='true')};
 host.onkeydown=e=>{const piece=e.target.closest('[data-piece]');if(piece&&['Enter',' '].includes(e.key)){e.preventDefault();e.stopPropagation();move(Number(piece.dataset.piece),piece.dataset.selected!=='true')}};
 host.onpointerdown=e=>{const piece=e.target.closest('[data-piece]');if(!piece)return;e.preventDefault();e.stopPropagation();drag={piece,i:Number(piece.dataset.piece),selected:piece.dataset.selected==='true',x:e.clientX,y:e.clientY};piece.setPointerCapture(e.pointerId)};
 host.onpointermove=e=>{if(!drag)return;e.stopPropagation();const scale=640/host.querySelector('svg').getBoundingClientRect().width;drag.piece.setAttribute('transform',`translate(${(drag.selected?480:160)+(e.clientX-drag.x)*scale} ${130+(e.clientY-drag.y)*scale})`)};
 host.onpointerup=e=>{if(!drag)return;e.stopPropagation();const current=drag;drag=null;const rect=host.querySelector('svg').getBoundingClientRect(),x=(e.clientX-rect.left)*640/rect.width,y=(e.clientY-rect.top)*270/rect.height;const toPlate=x>=320;if(x>=0&&x<=640&&y>=0&&y<=270&&toPlate!==current.selected){suppress=true;move(current.i,toPlate);setTimeout(()=>suppress=false,0)}else current.piece.setAttribute('transform',`translate(${current.selected?480:160} 130)`)};
 host.onpointercancel=()=>{if(drag)drag.piece.setAttribute('transform',`translate(${drag.selected?480:160} 130)`);drag=null};
}
