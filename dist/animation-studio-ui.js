const escapeText=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let ready=false,boundForm=null,timer=null;
async function api(path,method='GET',body){
 const me=await fetch('/api/auth/me',{credentials:'same-origin'}).then(r=>r.json());
 const response=await fetch('/api/animation'+path,{method,credentials:'same-origin',headers:{...(body?{'Content-Type':'application/json'}:{}),...(me.csrfToken?{'X-CSRF-Token':me.csrfToken}:{})},body:body?JSON.stringify(body):undefined});
 const result=await response.json();if(!response.ok)throw Error(result.error||'请求失败');return result;
}
function statusLabel(value){return ({QUEUED:'排队中',PLANNING:'设计分镜',RENDERING:'渲染视频',SUCCEEDED:'制作完成',FAILED:'制作失败',CANCELLED:'已取消'})[value]||value}
function renderJob(panel,job){
 if(!panel.isConnected)return;
 const waiting=['QUEUED','PLANNING','RENDERING'].includes(job.status),view=job.spec?`<div class="animation-video-preview"><img data-animation-frame src="/api/animation/jobs/${job.id}/frame?t=0" alt="动画分镜预览"><label>预览分镜<input type="range" min="0" max="${job.spec.duration}" step="0.5" value="0" data-frame-time></label></div>`:'';
 const complete=job.status==='SUCCEEDED'&&job.audio_ready===true;
 panel.innerHTML=`<div class="animation-video-status" role="status"><b>${escapeText(complete?'制作完成':job.status==='SUCCEEDED'?'配音缺失':statusLabel(job.status))}</b><span>${job.progress||0}%</span></div><progress max="100" value="${job.progress||0}"></progress>${job.error?`<p class="error">${escapeText(job.error)}</p>`:''}${view}${complete?`<video controls playsinline preload="metadata" src="/api/animation/jobs/${job.id}/video"></video><p class="muted">已合成中文配音与同步字幕。</p><a class="button primary" href="/api/animation/jobs/${job.id}/video" download="教学动画.mp4">下载 1080P MP4</a><form data-animation-edit><label>按自然语言修改动画<input name="instruction" maxlength="500" required placeholder="例如：把第二幕的地球改为蓝色，放慢公转速度"></label><button type="submit">生成修改版本</button></form>`:''}${job.status==='SUCCEEDED'&&!complete?'<p class="error">此版本缺少配音，不能导出。请手动重试。</p>':''}${waiting?'<button type="button" data-animation-cancel>取消制作</button>':''}${['FAILED','CANCELLED'].includes(job.status)||job.status==='SUCCEEDED'&&!complete?'<button type="button" data-animation-retry>手动重试</button>':''}`;
 panel.querySelector('[data-frame-time]')?.addEventListener('input',event=>{panel.querySelector('[data-animation-frame]').src=`/api/animation/jobs/${job.id}/frame?t=${encodeURIComponent(event.target.value)}`});
 panel.querySelector('[data-animation-cancel]')?.addEventListener('click',async()=>{try{await api(`/jobs/${job.id}/cancel`,'POST',{});await showJob(panel,job.id)}catch(e){panel.insertAdjacentHTML('beforeend',`<p class="error">${escapeText(e.message)}</p>`)}});
 panel.querySelector('[data-animation-retry]')?.addEventListener('click',async()=>{try{const next=await api(`/jobs/${job.id}/retry`,'POST',{});await showJob(panel,next.id)}catch(e){panel.insertAdjacentHTML('beforeend',`<p class="error">${escapeText(e.message)}</p>`)}});
 panel.querySelector('[data-animation-edit]')?.addEventListener('submit',async event=>{event.preventDefault();const form=event.currentTarget;const button=form.querySelector('button');button.disabled=true;try{const next=await api(`/jobs/${job.id}/edit`,'POST',{instruction:new FormData(form).get('instruction')});await showJob(panel,next.id)}catch(e){form.insertAdjacentHTML('beforeend',`<p class="error">${escapeText(e.message)}</p>`);button.disabled=false}});
 if(waiting){clearTimeout(timer);timer=setTimeout(()=>showJob(panel,job.id),2500)}
}
async function showJob(panel,id){try{renderJob(panel,await api(`/jobs/${id}`))}catch(e){if(panel.isConnected)panel.innerHTML=`<p class="error">${escapeText(e.message)}</p>`}}
async function mount(form){
 if(form===boundForm)return;boundForm=form;
 const caps=await api('/capabilities');if(!caps.enabled||!form.isConnected)return;
 const button=document.createElement('button');button.type='button';button.className='primary animation-video-create';button.textContent='制作教学动画视频';
 const panel=document.createElement('section');panel.className='animation-video-panel';panel.innerHTML='<h3>本次教学动画视频</h3><p class="muted">根据当前创意制作分镜、动画和 1080P 视频。可预览、取消或修改；任务状态会保存。</p><div data-animation-video-status></div>';
 form.querySelector('.studio-form-controls')?.append(button);form.after(panel);
 const original=form.querySelector('.studio-submit');
 let visible=false;
 const update=()=>{const selected=form.querySelector('[name="outputMode"]:checked')?.value==='animation';button.hidden=!selected;panel.hidden=!selected||!visible;if(original)original.hidden=selected};
 form.addEventListener('change',update);update();
 button.onclick=async()=>{const prompt=form.querySelector('[name="prompt"]')?.value?.trim()||'';const target=panel.querySelector('[data-animation-video-status]');button.disabled=true;visible=true;update();panel.querySelector('h3').textContent='本次教学动画视频';target.textContent='正在保存创意并排队制作…';try{const job=await api('/jobs','POST',{prompt});sessionStorage.setItem('studioAnimationActiveJob',job.id);await showJob(target,job.id)}catch(e){target.innerHTML=`<p class="error">${escapeText(e.message)}</p>`}finally{button.disabled=false}};
 try{const list=await api('/jobs'),last=list.jobs?.[0],active=sessionStorage.getItem('studioAnimationActiveJob');
  if(last){const history=document.createElement('button');history.type='button';history.className='secondary animation-video-history';history.textContent='查看上次制作的动画';history.hidden=form.querySelector('[name="outputMode"]:checked')?.value!=='animation';form.querySelector('.studio-form-controls')?.append(history);form.addEventListener('change',()=>{history.hidden=form.querySelector('[name="outputMode"]:checked')?.value!=='animation'});history.onclick=async()=>{visible=true;update();panel.querySelector('h3').textContent='上次制作的教学动画';await showJob(panel.querySelector('[data-animation-video-status]'),last.id)};
   if(active===last.id&&['QUEUED','PLANNING','RENDERING'].includes(last.status)){visible=true;update();await showJob(panel.querySelector('[data-animation-video-status]'),last.id)}
  }
 }catch{}
}
const observer=new MutationObserver(()=>{const form=document.querySelector('#make');if(form&&!ready){ready=true;mount(form).catch(()=>{}).finally(()=>{ready=false})}});
observer.observe(document.querySelector('#view')||document.body,{childList:true,subtree:true});
const existing=document.querySelector('#make');if(existing)mount(existing).catch(()=>{});
