const ctx=window.communityContext,{api,esc,view}=ctx;
async function open(){
 window.setActivePage?.('ai-settings');
 if(ctx.user()?.role!=='admin'){view.innerHTML='<section class="panel"><h1>AI 设置</h1><p class="error">仅管理员可以管理 AI 设置。</p></section>';return}
 view.innerHTML='<section class="panel ai-settings"><h1>AI 设置</h1><p role="status">正在读取设置…</p></section>';
 try{
  const settings=await api('/admin/ai-settings');
  view.innerHTML=`<section class="panel ai-settings"><span class="pill">管理员设置</span><h1>AI 学习服务</h1><p class="muted">管理 Studio 学习引导和 AI 创作使用的服务。保存后立即生效。</p><div class="ai-settings-summary"><b>${settings.enabled&&settings.keyConfigured?'AI 引导已启用':'AI 引导未启用'}</b><span>${settings.keyConfigured?'Key 已配置 '+esc(settings.keyMasked):'尚未配置 Key'}</span></div><form id="aiSettingsForm"><label class="ai-settings-toggle"><input name="enabled" type="checkbox" ${settings.enabled?'checked':''}>启用 AI 服务</label><div class="ai-settings-fields"><label>模型服务商<select name="provider"><option value="deepseek">DeepSeek</option><option value="openai">OpenAI</option></select></label><label>模型名称<input name="model" value="${esc(settings.model)}" required maxlength="100"></label></div><label>API Key<input name="apiKey" type="password" autocomplete="off" spellcheck="false" maxlength="512" placeholder="${settings.keyConfigured?'已配置；留空保留原 Key，输入新 Key 可更换':'输入服务商提供的 API Key'}"></label><p class="muted">完整 Key 不会回显。仅在测试或保存时提交给服务器，不写入浏览器存储。</p><label>最长等待时间<select name="timeoutMs"><option value="8000">8 秒</option><option value="15000">15 秒</option><option value="20000">20 秒</option></select></label><div class="row"><button id="testAiConnection" type="button">测试连接</button><button id="saveAiSettings" class="primary" ${settings.storageReady?'':'disabled'}>保存并生效</button></div><p id="aiSettingsStatus" role="status" aria-live="polite"></p></form>${settings.storageReady?'':'<p class="error">当前服务尚未启用安全配置保存，请联系运维。</p>'}</section>`;
  const form=view.querySelector('#aiSettingsForm'),status=form.querySelector('#aiSettingsStatus');
  form.elements.provider.value=settings.provider;form.elements.timeoutMs.value=String(settings.timeoutMs);
  form.elements.provider.onchange=()=>{form.elements.model.value=form.elements.provider.value==='deepseek'?'deepseek-chat':'gpt-4o-mini';form.elements.apiKey.value=''};
  const values=()=>({provider:form.elements.provider.value,model:form.elements.model.value.trim(),apiKey:form.elements.apiKey.value.trim(),enabled:form.elements.enabled.checked,timeoutMs:Number(form.elements.timeoutMs.value),expectedRevision:settings.revision});
  async function run(save){const buttons=[...form.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);status.className='muted';status.textContent=save?'正在验证并保存…':'正在测试连接…';
   try{const result=await api('/admin/ai-settings'+(save?'':'/test'),{method:save?'PUT':'POST',body:JSON.stringify(values())});if(save){form.elements.apiKey.value='';await open();const next=view.querySelector('#aiSettingsStatus');next.className='good';next.textContent=result.message}else{status.className='good';status.textContent=result.message}}
   catch(e){status.className='error';status.textContent=e.message}
   finally{buttons.forEach(b=>b.disabled=false);if(!settings.storageReady&&form.isConnected)form.querySelector('#saveAiSettings').disabled=true}
  }
  form.onsubmit=e=>{e.preventDefault();run(true)};form.querySelector('#testAiConnection').onclick=()=>run(false);
 }catch(e){view.innerHTML=`<section class="panel ai-settings"><h1>AI 设置</h1><p class="error">${esc(e.message)}</p><button id="retryAiSettings">重新加载</button></section>`;view.querySelector('#retryAiSettings').onclick=open}
}
export {open};
