const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const extraSceneLabels={geometry:'几何图形探索',function:'函数图像探索',circuit:'简单电路实验',quiz:'跨学科知识问答',interactive:'组合图形课件'};
export function renderExtraScene({root,asset,params,event,submit,message}){
 const type=asset.type,definition=asset.definition;
 let task=type==='geometry'?'area':'value',questionIndex=0,answer='';
 const questions=definition.questions||[];
 const descriptions={geometry:'支持矩形与直角三角形。长度以 cm 为单位，图形使用统一比例；面积单位 cm²。三角形周长可保留两位小数。',function:'探索 y = kx + b（k = 0 时为常数函数）。坐标窗口 -10 至 10，超出窗口的图线裁切显示。',circuit:'理想直流串联模型：总电阻为两电阻之和，忽略内阻、导线电阻与瞬态。电流答案可保留两位小数，单位 A。',quiz:'阅读题目后选择答案，再提交查看规则评价与解析。内容来自当前作品版本，AI 内容需经人工审核发布。'};
 const parameterNames={width:'长 / 底边（cm）',height:'宽 / 高（cm）',slope:'斜率 k',intercept:'截距 b',x:'观察点 x',voltage:'电源电压（V）',resistance1:'电阻 R₁（Ω）',resistance2:'电阻 R₂（Ω，0 表示导线）'};
 function parameters(){return Object.entries(definition.parameters).map(([key,r])=>{
  if(key==='shape'||key==='closed')return `<label>${key==='shape'?'图形':'开关'}<select data-extra-param="${key}" aria-label="${key==='shape'?'图形':'开关'}">${(key==='shape'?[[0,'矩形'],[1,'直角三角形']]:[[0,'断开'],[1,'闭合']]).filter(([v])=>v>=r.min&&v<=r.max).map(([v,label])=>`<option value="${v}" ${params[key]===v?'selected':''}>${label}</option>`).join('')}</select></label>`;
  return `<label>${parameterNames[key]||esc(key)}<span class="extra-range"><input data-extra-param="${key}" type="range" min="${r.min}" max="${r.max}" step="1" value="${params[key]}" aria-label="${parameterNames[key]||esc(key)}"><output data-extra-output="${key}">${params[key]}</output></span></label>`;
 }).join('')}
 root.innerHTML=`<div class="extra-lesson"><h2>${extraSceneLabels[type]}</h2><p class="muted">${descriptions[type]}</p>${type==='quiz'?'':'<div class="extra-visual" id="extraVisual"></div><div class="extra-parameters">'+parameters()+'</div>'}<form id="extraAnswerForm"><div class="answer-group" id="extraTask"></div><div class="lesson-actions"><button id="submit" class="primary" type="submit">提交答案</button><button id="reset" class="lesson-reset" type="button">重置实验</button></div></form></div>`;
 function visual(){const el=root.querySelector('#extraVisual');if(!el)return;
  if(type==='geometry'){
   const w=params.width*23,h=params.height*23,left=(350-w)/2+20,top=(300-h)/2+24,triangle=params.shape===1;
   el.innerHTML=`<svg viewBox="0 0 400 360" role="img" aria-label="${triangle?'直角三角形':'矩形'}，底 ${params.width} cm，高 ${params.height} cm"><defs><pattern id="geometryGrid" width="23" height="23" patternUnits="userSpaceOnUse"><path d="M23 0H0V23" fill="none" stroke="#d8dced" stroke-width="1"/></pattern></defs><rect width="400" height="330" rx="18" fill="url(#geometryGrid)"/>${triangle?`<path d="M${left} ${top}v${h}h${w}Z" fill="#c1b9f4" stroke="#5946bc" stroke-width="3"/>`:`<rect x="${left}" y="${top}" width="${w}" height="${h}" fill="#c1b9f4" stroke="#5946bc" stroke-width="3"/>`}<text x="200" y="350" text-anchor="middle" fill="#27324b">底 / 长 ${params.width} cm · 高 / 宽 ${params.height} cm</text></svg>`;
  }else if(type==='function'){
   const x=v=>220+v*18,y=v=>220-v*18,point=params.slope*params.x+params.intercept;
   const grid=Array.from({length:21},(_,i)=>{const p=40+i*18;return `<path d="M40 ${p}H400M${p} 40V400" stroke="#e0e4f0"/>`}).join('');
   el.innerHTML=`<svg viewBox="0 0 440 440" role="img" aria-label="y = ${params.slope}x + ${params.intercept}，观察点 (${params.x}, ${point})"><defs><clipPath id="functionWindow"><rect x="40" y="40" width="360" height="360"/></clipPath></defs>${grid}<path d="M40 220H405M220 405V35" stroke="#626e86" stroke-width="2"/><g fill="#43506d" font-size="13"><text x="410" y="215">x</text><text x="228" y="30">y</text><text x="225" y="236">0</text><text x="386" y="236">10</text><text x="37" y="236">-10</text><text x="225" y="50">10</text><text x="225" y="400">-10</text></g><g clip-path="url(#functionWindow)"><path d="M40 ${y(params.slope*(-10)+params.intercept)}L400 ${y(params.slope*10+params.intercept)}" stroke="#6550c9" stroke-width="4"/><circle cx="${x(params.x)}" cy="${y(point)}" r="7" fill="#bf4e6f" stroke="white" stroke-width="2"/></g><text x="220" y="429" text-anchor="middle" fill="#27324b">y = ${params.slope}x ${params.intercept>=0?'+':'−'} ${Math.abs(params.intercept)}</text></svg><p class="muted">观察点：(${params.x}, ${point})${Math.abs(point)>10?'，当前点在坐标窗口之外，可调整参数观察。':''}</p>`;
  }else{
   const r=params.resistance1+params.resistance2,current=params.closed?params.voltage/r:0;
   el.innerHTML=`<svg viewBox="0 0 500 270" role="img" aria-label="${params.closed?'闭合':'断开'}串联电路，电压 ${params.voltage} V，总电阻 ${r} Ω"><path d="M80 110V50H210M270 50H420V210H80V160" fill="none" stroke="${params.closed?'#6550c9':'#8491a5'}" stroke-width="5"/><path d="M210 50L270 ${params.closed?50:22}" stroke="#bf4e6f" stroke-width="5"/><circle cx="210" cy="50" r="5" fill="#27324b"/><circle cx="270" cy="50" r="5" fill="#27324b"/><path d="M55 115h50M65 150h30M80 110v5M80 150v10" stroke="#27324b" stroke-width="4"/><rect x="400" y="85" width="40" height="65" rx="5" fill="#c1b9f4" stroke="#6550c9" stroke-width="3"/><rect x="230" y="190" width="90" height="40" rx="5" fill="#bdebdc" stroke="#267b63" stroke-width="3"/><g fill="#27324b" font-size="16"><text x="20" y="188">${params.voltage} V</text><text x="330" y="78">R₁ ${params.resistance1} Ω</text><text x="235" y="260">R₂ ${params.resistance2} Ω</text><text x="140" y="137">${params.closed?'回路闭合':'回路断开'}</text></g>${params.closed?'<circle cx="350" cy="50" r="7" fill="#267b63"/>':''}</svg><p class="muted">总电阻 ${r} Ω · ${current>0?'回路中有电流，请用欧姆定律计算。':'开关断开，回路没有电流。'}</p>`;
  }
 }
 function taskForm(){const target=root.querySelector('#extraTask');answer='';
  if(type==='quiz'){
   const q=questions[questionIndex];root.dataset.currentQuestionId=q?.id||'';if(!q){target.innerHTML='<p class="error">作品题目不存在，请返回编辑。</p>';root.querySelector('#submit').disabled=true;return}
   target.innerHTML=`<p class="answer-group-title">第 ${questionIndex+1} / ${questions.length} 题 · ${esc(q.prompt)}</p><div class="answer-options">${q.choices.map((c,i)=>`<button type="button" class="answer-option" data-quiz-choice="${i}" aria-pressed="false">${esc(c)}</button>`).join('')}</div><div class="row"><button type="button" id="previousQuestion" ${questionIndex===0?'disabled':''}>上一题</button><button type="button" id="nextQuestion" ${questionIndex===questions.length-1?'disabled':''}>下一题</button></div>`;
   root.querySelectorAll('[data-quiz-choice]').forEach(b=>b.onclick=()=>{answer=q.choices[Number(b.dataset.quizChoice)];root.querySelectorAll('[data-quiz-choice]').forEach(x=>{x.classList.toggle('selected',x===b);x.setAttribute('aria-pressed',String(x===b))});event('option_selected',{questionId:q.id,answer}).catch(e=>message(e.message))});
   root.querySelector('#previousQuestion').onclick=()=>{questionIndex--;taskForm()};root.querySelector('#nextQuestion').onclick=()=>{questionIndex++;taskForm()};
  }else{
   const options=type==='geometry'?[['area','计算面积（cm²）'],['perimeter','计算周长（cm）']]:type==='function'?[['value','计算观察点的 y'],['trend','判断函数趋势']]:[['current','计算回路电流（A）']];
   target.innerHTML=`<label>学习任务<select id="extraTaskSelect" aria-label="学习任务">${options.map(([v,label])=>`<option value="${v}" ${task===v?'selected':''}>${label}</option>`).join('')}</select></label><label for="extraAnswer">我的答案</label>${type==='function'&&task==='trend'?'<select id="extraAnswer" required><option value="">请选择趋势</option><option>递增</option><option>递减</option><option>不变</option></select>':'<input id="extraAnswer" type="number" step="any" required placeholder="输入你的计算结果">'}`;
   root.querySelector('#extraTaskSelect').onchange=e=>{task=e.target.value;taskForm()};
  }
 }
 root.querySelectorAll('[data-extra-param]').forEach(control=>{
  control.oninput=()=>{const key=control.dataset.extraParam,r=definition.parameters[key],v=Number(control.value);if(!Number.isInteger(v)||v<r.min||v>r.max)return;params[key]=v;const out=root.querySelector(`[data-extra-output="${key}"]`);if(out)out.textContent=v;visual()};
  control.onchange=()=>{event('parameter_changed',Object.fromEntries(Object.keys(definition.parameters).map(k=>[k,params[k]]))).catch(e=>message(e.message))};
 });
 root.querySelector('#extraAnswerForm').onsubmit=async e=>{e.preventDefault();const button=root.querySelector('#submit');
  let payload;
  if(type==='quiz'){if(!answer){message('请先选择一个答案');return}payload={questionId:questions[questionIndex].id,answer}}
  else{const input=root.querySelector('#extraAnswer'),value=type==='function'&&task==='trend'?input.value:Number(input.value);if(value===''||typeof value==='number'&&!Number.isFinite(value)){message('请输入有效答案');return}payload={...Object.fromEntries(Object.keys(definition.parameters).map(k=>[k,params[k]])),task,answer:value}}
  button.disabled=true;try{await submit(payload)}finally{button.disabled=false}
 };
 root.querySelector('#reset').onclick=()=>{for(const [key,r] of Object.entries(definition.parameters))params[key]=r.default??r.min;renderExtraScene({root,asset,params,event,submit,message});message('已重置实验')};
 visual();taskForm();
}
