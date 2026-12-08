// Match meaningful heading terms in order; wording can be refined without losing planned stages.
export function missingStoryboardStages(storyboard:{title:string}[],stages:{title:string}[]){
 const clean=(s:string)=>s.replace(/[\s，,。:：、→「」《》]/g,'');
 const generic=new Set(['动画','过程','阶段','观察','变化','说明','开始','最后','展示','一起','学生','知识']);
 let cursor=0;const missing:string[]=[];
 for(const shot of storyboard){const expected=clean(shot.title),terms=Array.from({length:Math.max(0,expected.length-1)},(_,i)=>expected.slice(i,i+2)).filter(t=>!generic.has(t));let found=-1;
  for(let i=cursor;i<stages.length;i++){const actual=clean(stages[i]!.title);if(actual===expected||terms.some(t=>actual.includes(t))){found=i;break}}
  if(found<0)missing.push(shot.title);else cursor=found+1;
 }
 return missing;
}
