import {fractionObjectKey} from './fraction-objects.js';
// Match observable capabilities, not the title of a generated lesson.
export function interactionIntentIssues(prompt:string,type:string,board:any):string[]{
 if(prompt.startsWith('【教学动画】'))return [];
 const widgets=board?.widgets||[],issues:string[]=[];
 const requirements=[{object:/披萨|比萨|pizza/i,action:/分数|等分|切块|拖动|拖拽/,kind:'pizza_fraction',food:'pizza',label:'披萨等分与取放'}, {object:/蛋糕|cake/i,action:/分数|等分|切块|拖动|拖拽/,kind:'pizza_fraction',food:'cake',label:'蛋糕等分与取放'}, {object:/温度计/,action:/拖动|拖拽|调节|调整|升温|降温/,kind:'thermometer',label:'可调温度计'}, {object:/苹果/,action:/搬入|搬出|搬动|拖动|拖拽/,kind:'tokens',label:'可搬动的苹果'}];
 for(const rule of requirements)if(rule.object.test(prompt)&&rule.action.test(prompt)&&!widgets.some((w:any)=>w.kind===rule.kind&&(rule.kind!=='tokens'||w.object==='apple')&&(!rule.food||w.food===rule.food)))issues.push('缺少用户要求的'+rule.label+'，不能用标题或说明文字代替操作');
 const food=fractionObjectKey(prompt);if(food&&/分数|等分|切|份/.test(prompt)&&!widgets.some((w:any)=>w.kind==='pizza_fraction'&&w.food===food))issues.push('图形对象必须与原始创意匹配，不能换成其他食物或分数条');
 if(/拖动|拖拽/.test(prompt)&&type==='quiz')issues.push('用户要求实际拖动，不能生成纯问答');return issues;
}
