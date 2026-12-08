const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function progressMarkup(phase,detail,state='active'){
 const phases=[['plan','设计方案'],['confirm','确认方案'],['build','制作课件'],['ready','可以试玩']],index=phases.findIndex(x=>x[0]===phase),active=state==='active';
 const queued=/排队|等待开始/.test(detail),title=state==='error'?'这次制作遇到了一点问题':state==='paused'?'已暂停，下次接着创作':active?(phase==='plan'?'正在把你的想法变成方案':queued?'等待开始制作':'正在把方案变成互动作品'):'准备好啦';
 const description=active&&/互动页|已通过/.test(detail)?detail:active?(phase==='plan'?'正在设计适合这个主题的画面与玩法，完成后请你确认。':queued?'任务已保存，工作器准备好后会开始。':'正在生成课件内容，返回结果后会检查结构与任务规则。'):detail;
 return `<section class="creation-progress ${active?'is-active':'is-stopped'}" aria-busy="${active}"><div class="creation-progress-symbol" aria-hidden="true">${state==='error'?'!':state==='paused'?'Ⅱ':active?'✦':'✓'}</div><div class="creation-progress-body"><strong class="creation-progress-title">${escape(title)}</strong><p role="status">${escape(description)}</p>${active?'<div class="creation-wait-track" aria-hidden="true"><span></span></div>':''}<div class="creation-progress-route" ${active?'role="progressbar" aria-label="创作正在进行，暂无可用的完成比例"':''}><ol>${phases.map(([key,label],i)=>`<li ${i===index?'aria-current="step"':''} class="${i<index?'is-done':i===index?'is-current':''}"><span aria-hidden="true">${i<index?'✓':i+1}</span>${label}</li>`).join('')}</ol></div>${active?`<small>${phase==='build'?'想晚点再做？点击上方“中断并返回”，方案会保留。':'方案完成后就可以查看和调整，不用重复提交。'}</small>`:''}</div></section>`;
}
export function showCreationProgress(target,phase,detail,state='active'){
 if(!target)return;target.hidden=true;let panel=target.nextElementSibling;if(!panel?.matches('[data-creation-progress]')){panel=document.createElement('div');panel.dataset.creationProgress='';target.after(panel)}
 const render=(message,nextState)=>{const html=progressMarkup(phase,message,nextState);if(panel._progressMarkup===html)return;panel._progressMarkup=html;panel.innerHTML=html};render(detail,state);
 return {update(message,nextState='active'){if(panel.isConnected)render(message,nextState)}};
}
