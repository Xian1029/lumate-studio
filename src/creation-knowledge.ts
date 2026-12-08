// Knowledge tags describe assessed subject matter. A renderer or scene is not a concept.
const presentationLabels=new Set(['组合图形课件','自由组合图形与动画','自由组合动画','教学动画','互动课件','图形互动课件']);
const knowledgeIdLabels:Record<string,string>={
 'physics.circuit.parallel':'并联电路',
 'physics.circuit.series':'串联电路',
 'physics.circuit.current-path':'电流路径与方向',
 'physics.circuit.current':'电流',
 'physics.circuit.voltage':'电压',
 'physics.circuit.resistance':'电阻',
 'physics.circuit.voltage-division':'串联电路的电压分配',
 'mathematics.rational-number-line':'数轴上的有理数',
 'math.rational-number-line':'数轴上的有理数',
 'mathematics.rational-comparison':'有理数大小比较',
 'math.rational-comparison':'有理数大小比较',
 'mathematics.fraction-equivalence':'分数与小数的等值表示',
 'math.fraction-equivalence':'分数与小数的等值表示',
 'mathematics.fraction':'分数的意义',
 'math.fraction':'分数的意义'
};
const knowledgeTerms:Record<string,string>={physics:'物理',physical:'物理',chemistry:'化学',biology:'生物',math:'数学',mathematics:'数学',science:'科学',circuit:'电路',parallel:'并联',series:'串联',current:'电流',path:'路径',direction:'方向',voltage:'电压',resistance:'电阻',division:'分配',number:'数',line:'数轴',rational:'有理数',comparison:'比较',compare:'比较',addition:'加法',subtraction:'减法',fraction:'分数',fractions:'分数',numerator:'分子',denominator:'分母',probability:'概率',frequency:'频率',lever:'杠杆',force:'力',arm:'力臂',water:'水',cycle:'循环',evaporation:'蒸发',condensation:'凝结',precipitation:'降水',plant:'植物',growth:'生长',geometry:'几何',angle:'角',triangle:'三角形',function:'函数',graph:'图像',energy:'能量',integer:'整数',negative:'负数',positive:'正数',zero:'零'};
export function knowledgePointLabel(value:unknown):string{
 const raw=String(value??'').trim();if(!raw)return '';
 // Older plans sometimes stored several internal IDs in one text field. Split
 // them before translation so the whole comma-separated string cannot leak.
 const parts=raw.split(/[、,，;；\n]+/).map(part=>part.trim()).filter(Boolean);
 if(parts.length>1)return [...new Set(parts.map(knowledgePointLabel).filter(Boolean))].join('、');
 const exact=knowledgeIdLabels[raw.toLowerCase()];if(exact)return exact;
 if(!/[a-z]/i.test(raw))return raw;
 const tokens=raw.toLowerCase().split(/[._\s/-]+/).filter(Boolean),translated=tokens.map(token=>knowledgeTerms[token]);
 if(translated.length&&translated.every(Boolean)){const values=translated.filter((term):term is string=>Boolean(term)),terms=values.filter(term=>!['物理','数学','科学'].includes(term));return [...new Set(terms.length?terms:values)].join(' · ')}
 return '待核对的教学知识点（请补充中文名称）';
}
export function creationKnowledgePoints(plan:{type:string;knowledgePointIds?:string[];board?:any}){
 const explicit=(plan.knowledgePointIds||[]).map(knowledgePointLabel).filter(label=>label.length>0&&label.length<=80&&!presentationLabels.has(label));
 const tags=new Set<string>();
 if(plan.type==='interactive'){
  if(plan.board?.widgets?.some((w:any)=>w.kind==='pizza_fraction'))for(const label of ['分数的意义','平均分','分子与分母'])tags.add(label);
  const tasks=Array.isArray(plan.board?.tasks)?plan.board.tasks:[];
  for(const task of tasks)if(task.kind==='sign'){
   const label=({positive:'正数',negative:'负数',zero:'零'} as Record<string,string>)[task.requireSign];
   if(label)tags.add(label);
  }
  const paired=Array.isArray(plan.board?.widgets)&&plan.board.widgets.some((widget:any)=>widget.kind==='number_line_pair');
  const comparisons=tasks.filter((task:any)=>task.kind==='compare'||(task.kind==='choice'&&task.displayPair&&['＞','＜','＝','>','<','='].includes(task.answer)));
  if(paired&&comparisons.length){
   tags.add('数轴');
   const rational=comparisons.some((task:any)=>['leftLabel','rightLabel'].some(key=>/[\/\.]/.test(String(task.displayPair?.[key]||''))));
   tags.add(rational?'有理数大小比较':'数轴上的数的大小比较');
   if(comparisons.some((task:any)=>{
    const pair=task.displayPair;
    return pair&&['＝','='].includes(task.answer)&&[pair.leftLabel,pair.rightLabel].some((label:any)=>String(label).includes('/'))&&[pair.leftLabel,pair.rightLabel].some((label:any)=>String(label).includes('.'));
   }))tags.add('分数与小数的等值表示');
  }
 }
 return [...new Set([...explicit,...tags])].slice(0,30);
}
