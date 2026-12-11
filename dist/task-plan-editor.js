import {taskContracts} from '/task-contract.js';
// Edits the confirmed task list before generation. The server validates the full plan.
export function mountTaskPlanEditor(host,{plan,status,workVersion,planVersion,id,call,reload,notify}){
  if(status!=='PLAN_READY'||workVersion||plan?.type!=='interactive'||!plan.board?.tasks?.length)return;
  const section=host.querySelector('.task-plan');if(!section)return;
  const wrap=document.createElement('details');wrap.className='task-advanced task-editor';wrap.open=true;
  const heading=document.createElement('summary');heading.textContent='编辑学习任务';wrap.append(heading);
  const help=document.createElement('p');help.className='muted';help.textContent='在这里统一修改提问、目标范围和答题反馈，或移除不合适的任务。保存后同步更新上方任务卡；答案与判定规则沿用当前方案。至少保留一项任务。';wrap.append(help);
  const form=document.createElement('form');form.id='taskContentEditor';wrap.append(form);
  const contracts=taskContracts({parameters:plan.parameters,board:plan.board});
  for(const [index,task] of plan.board.tasks.entries()){
    const card=document.createElement('fieldset');card.className='task-editor-card';
    const legend=document.createElement('legend');legend.textContent=`任务 ${index+1} · ${task.prompt}`;card.append(legend);
    const fields=document.createElement('div');fields.className='task-editor-fields';card.append(fields);
    const prompt=document.createElement('label');prompt.className='task-editor-field';prompt.textContent='任务提问（同步上方标题与操作说明）';
    const input=document.createElement('textarea');input.name=`prompt_${index}`;input.required=true;input.maxLength=200;input.rows=2;input.value=task.prompt;prompt.append(input);
    fields.append(prompt);
    const explanation=document.createElement('label');explanation.className='task-editor-field';explanation.textContent='答题反馈说明（同步上方验收卡）';
    const note=document.createElement('textarea');note.name=`explanation_${index}`;note.maxLength=300;note.rows=2;note.value=task.explanation||'';note.required=task.kind==='choice';if(note.required)note.minLength=2;explanation.append(note);fields.append(explanation);
    const bounds=contracts[index].bounds;
    const low=task.target?.min??(task.requireSign==='positive'?Math.max(1,bounds[0]):task.requireSign==='zero'?0:bounds[0]);
    const high=task.target?.max??(task.requireSign==='negative'?Math.min(-1,bounds[1]):task.requireSign==='zero'?0:bounds[1]);
    const range=document.createElement('div');range.className='task-editor-range';card.append(range);
    for(const [label,name,value] of (task.target||task.kind==='sign'||task.kind==='number'||task.kind==='compare')&&Number.isFinite(low)&&Number.isFinite(high)?[['目标最小值','min',low],['目标最大值','max',high]]:[]){
      const field=document.createElement('label');field.className='task-editor-field';field.textContent=label;
      const control=document.createElement('input');control.type='number';control.step='any';control.required=true;control.name=`${name}_${index}`;control.value=String(value);control.dataset.initial=String(value);field.append(control);range.append(field);
    }
    const remove=document.createElement('label');remove.className='task-editor-remove';
    const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.name=`delete_${index}`;remove.append(checkbox,document.createTextNode('移除此任务'));card.append(remove);
    checkbox.addEventListener('change',()=>{card.classList.toggle('is-removed',checkbox.checked);for(const control of card.querySelectorAll('textarea,input[type=number]'))control.disabled=checkbox.checked});
    form.append(card);
  }
  const footer=document.createElement('div');footer.className='task-editor-footer';form.append(footer);
  const feedback=document.createElement('p');feedback.className='task-editor-feedback';feedback.setAttribute('role','status');footer.append(feedback);
  const save=document.createElement('button');save.type='submit';save.className='primary';save.textContent='保存任务修改';footer.append(save);
  form.onsubmit=async event=>{
    event.preventDefault();const data=new FormData(form),next=structuredClone(plan);
    let invalidRange='';
    const kept=next.board.tasks.filter((task,index)=>{
      if(data.has(`delete_${index}`))return false;
      task.prompt=String(data.get(`prompt_${index}`)||'').trim();
      const explanation=String(data.get(`explanation_${index}`)||'').trim();
      if(explanation)task.explanation=explanation;else delete task.explanation;
      if(form.elements[`min_${index}`]){
      const min=Number(data.get(`min_${index}`)),max=Number(data.get(`max_${index}`));
      if(!Number.isFinite(min)||!Number.isFinite(max)||min>max)invalidRange=`任务 ${index+1} 的目标范围无效`;
      if(min!==Number(form.elements[`min_${index}`].dataset.initial)||max!==Number(form.elements[`max_${index}`].dataset.initial))task.target={min,max};
      }
      return true;
    });
    if(invalidRange){feedback.textContent=invalidRange;return}
    if(!kept.length){feedback.textContent='至少保留一项任务';return}
    if(kept.some(task=>task.prompt.length<2)){feedback.textContent='每项任务须有明确提问';return}
    if(JSON.stringify(kept)===JSON.stringify(plan.board.tasks)){feedback.textContent='任务内容没有变化';return}
    next.board.tasks=kept;next.tasks=kept.map(task=>task.prompt);next.taskCount=kept.length;next.taskSelectionLocked=true;
    if(next.board.steps)next.board.steps=next.board.steps.map(step=>({...step,tasks:step.tasks?.filter(taskId=>kept.some(task=>task.id===taskId))})).filter(step=>step.tasks?.length);
    save.disabled=true;feedback.textContent='正在保存任务方案…';
    try{await call('/creation/projects/'+id+'/plan','PATCH',{expectedVersion:planVersion,plan:next});await reload();notify('任务修改已保存，生成时将按当前任务列表制作。')}
    catch(error){feedback.textContent=error.message||'保存失败；原方案已保留'}
    finally{save.disabled=false}
  };
  section.append(wrap);
}
