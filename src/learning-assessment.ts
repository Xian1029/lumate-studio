import {requiredTasks} from './scene-catalog.js';
// Only server-persisted rule evaluations are accepted by callers, never frontend completion flags.
export function summarizeLearning(stored:any,evaluations:any[]){
 const correct=evaluations.filter(x=>x.result==='correct').length,required=requiredTasks(stored?.scene,stored);
 const completed=[...new Set(evaluations.filter(x=>x.result==='correct').map(x=>x.task_id))];
 return {facts:{attempts:evaluations.length,correct,evaluations},rule:{completedTasks:completed,remainingTasks:required.filter(x=>!completed.includes(x)),taskCompleted:required.every(x=>completed.includes(x)),accuracy:evaluations.length?correct/evaluations.length:null},note:'规则仅评价提交的预测；知识理解待验证'};
}
