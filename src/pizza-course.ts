import {fractionObjectKey,fractionObject,type FractionObject} from './fraction-objects.js';
import {editContract,requestsFractionAnswer} from './edit-contract.js';
export {requestsFractionAnswer} from './edit-contract.js';
export type FractionFood=FractionObject;
export const wantsPizza=(prompt:string)=>/披萨|比萨|pizza/i.test(prompt)&&/分数|等分|切|拖|份/.test(prompt);
export const wantsFractionFood=(prompt:string)=>!!fractionObjectKey(prompt)&&/分数|等分|切|拖|份/.test(prompt);
export const fractionFood=(prompt:string):FractionFood=>fractionObjectKey(prompt)||'pizza';
const foodNoun=(food:FractionFood)=>fractionObject({food}).label;
export function fractionFoodCourse(food:FractionFood='pizza'){const noun=foodNoun(food);return {parameters:{pieces:{min:1,max:12,default:4,unit:'等份'},taken:{min:0,max:12,default:0,unit:'块'}},board:{version:1,widgets:[{id:'food_fraction',kind:'pizza_fraction',food,title:`拖动${noun}块，认识几分之几`,leftVariable:'taken',rightVariable:'pieces'},{id:'food_note',kind:'note',title:'每块一样大，才能数分数',text:`整块${noun}是一个整体。先选平均分成几份，再把${noun}块拖到盘子。取出的块数是分子，整块${noun}平均分的份数是分母。拖回去或点击同一块可放回。`}],tasks:[{id:'pizza_fraction_answer',kind:'number',prompt:`拖动${noun}到盘中，用分数表示取出的部分占整块${noun}的几分之几（如 1/4）`,value:{op:'div',args:[{var:'taken'},{var:'pieces'}]}},{id:'numerator',kind:'number',prompt:`先取出至少一块${noun}，再填写取出部分的分子（盘中的块数）`,value:{var:'taken'},target:{min:1,max:12}},{id:'denominator',kind:'number',prompt:`整块${noun}平均分成几份？填写分母`,value:{var:'pieces'}}]}}}
export const pizzaCourse=()=>fractionFoodCourse('pizza');

// Explicit answer-format requests must update the executable evaluator, not just prompts.

export function applyPizzaFractionTaskEdit(asset:any,instruction:string){
 if(asset.type!=='interactive'||!requestsFractionAnswer(instruction))return false;
 const contract=editContract(instruction);if(contract.taskId)return false;
 const board=asset.definition.board,pizza=board?.widgets?.find((w:any)=>w.kind==='pizza_fraction');
 if(!pizza)return false;
 const noun=fractionObject(pizza).label;
 const fraction={id:'pizza_fraction_answer',kind:'number',prompt:`拖动${noun}到盘中，用分数表示取出的部分占整块${noun}的几分之几（如 1/4）`,value:{op:'div',args:[{var:pizza.leftVariable},{var:pizza.rightVariable}]},explanation:`取出的${noun}块数作分子，整块${noun}的等份数作分母；等值分数也表示相同的部分。`};
 board.tasks=[fraction,...board.tasks.filter((t:any)=>t.id!==fraction.id)];
 if(board.tasks.length>8)throw Error('课件已达到8个任务，请先选择要替换的任务再增加分数题。');
 if(board.steps){const step=board.steps.find((s:any)=>s.widgets?.includes(pizza.id))||board.steps[0];if(step&&!step.tasks.includes(fraction.id))step.tasks=[fraction.id,...step.tasks];}
 asset.definition.learning_tasks=board.tasks.map((t:any)=>t.prompt);
 asset.definition.constraints.taskCount=board.tasks.length;
 return true;
}
