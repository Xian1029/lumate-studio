import {editContract,verifyTaskEdit,taskRuleSet,requiresTaskRuleChange} from './edit-contract.js';
import {isDeepStrictEqual as equal} from 'node:util';
const visual=(a:any)=>{const d=a.definition||{},b=d.board;return {courseware:d.courseware?.modules?.map((m:any)=>({id:m.id,html:m.html,css:m.css,js:m.js})),type:a.type,parameters:d.parameters,widgets:b?.widgets?.filter((w:any)=>w.kind!=='note').map(({id,title,text,...w}:any)=>w),animation:b?.animation?{duration:b.animation.duration,connections:b.animation.connections,objects:b.animation.objects?.map((o:any)=>({shape:o.shape,color:o.color,frames:o.frames,followPath:o.followPath}))}:undefined}};
const tasks=(a:any)=>a.type==='quiz'?a.definition.questions:a.type==='interactive'?a.definition.board?.tasks:a.definition.learning_tasks;
const playable=(a:any)=>({visual:visual(a),tasks:tasks(a)});
export function verifyModification(before:any,after:any,instruction:string,metadataOnly=false){
 const changes:string[]=[];
 if(!equal(before.title,after.title))changes.push('作品名称');
 if(!equal(before.description,after.description))changes.push('作品介绍');
 if(!equal(before.knowledgePointIds,after.knowledgePointIds))changes.push('教学知识点');
 if(!equal(before.difficulty,after.difficulty))changes.push('难度标签');
 if(!equal(before.learningObjectives,after.learningObjectives))changes.push('学习目标');
 if(!equal(before.definition.cover,after.definition.cover))changes.push('作品封面');
 if(!equal(before.definition.tutor,after.definition.tutor))changes.push('学习引导师');
 if(!equal(visual(before),visual(after)))changes.push('画面或操作参数');
 if(!equal(tasks(before),tasks(after)))changes.push(before.type==='interactive'&&equal(taskRuleSet(tasks(before)),taskRuleSet(tasks(after)))?'任务文案':'学习任务与评价');
 if(!equal(before.definition.board?.animation?.stages,after.definition.board?.animation?.stages))changes.push('分段教学说明');
 if(!changes.length)throw Error('修改没有改变可展示或可操作的内容，未创建新版本。');
 if(metadataOnly)return changes;
 const contract=editContract(instruction);verifyTaskEdit(before,after,instruction);instruction=contract.goal;
 const wordingOnlyTask=!!contract.taskId&&/只.*(?:文案|措辞|题干|错别字)|(?:润色|改写|修正).*(?:题干|文案|措辞)/.test(instruction);
 const wantsVisual=!wordingOnlyTask&&/画面|布局|位置|移动|轨迹|流向|方向|转一圈|长方形|矩形|颜色|背景|动画效果|旋转|缩放/.test(instruction);
 const wantsMotion=!wordingOnlyTask&&/移动|轨迹|流向|转一圈|运动|旋转|缩放/.test(instruction);const motion=(a:any)=>a.definition.board?.animation?.objects?.map((o:any)=>({frames:o.frames,followPath:o.followPath}));if(wantsMotion&&!after.definition.courseware&&equal(motion(before),motion(after))&&equal(before.definition.parameters,after.definition.parameters))throw Error('运动修改没有改变轨迹、关键帧或控制参数，未创建新版本。');
 const taskRules=(a:any)=>a.type==='interactive'?taskRuleSet(a.definition.board?.tasks):tasks(a);
 const moduleScoped=contract.target.startsWith('module:')&&!!after.definition.courseware;
 const answerChange=!moduleScoped&&requiresTaskRuleChange(instruction)&&!/只.*(?:文案|措辞|题干|错别字)|(?:润色|改写|修正).*(?:题干|文案|措辞)/.test(instruction);
 if(answerChange&&equal(taskRules(before),taskRules(after)))throw Error('本次只修改了任务文案，答案计算与评价规则未变化，未创建新版本。');
 const wantsTasks=!moduleScoped&&/题目|题量|关卡|任务|答案|选项/.test(instruction);
 if(wantsVisual&&equal(visual(before),visual(after)))throw Error('修改要求涉及画面或运动，但实际图形、参数和轨迹未变化，未创建新版本。');
 if(wantsTasks&&equal(tasks(before),tasks(after)))throw Error('修改要求涉及任务，但实际题目或评价任务未变化，未创建新版本。');
 const titleOnly=/^(?:请|把|将|只|仅|帮我|修改|更改|作品|的|一下|\s)*(?:标题|名称|介绍|简介|描述|难度)/.test(instruction)&&!wantsVisual&&!wantsTasks;
 if(!titleOnly&&!wantsVisual&&!wantsTasks&&equal(playable(before),playable(after))&&equal(before.definition.board?.animation?.stages,after.definition.board?.animation?.stages))throw Error('本次仅改变了文案，未改变玩法或画面。请明确需要调整的对象和操作，未创建新版本。');
 const seconds=instruction.match(/(?:时长|改为|改成|在|用)?\s*(\d+)\s*秒/);
 if(seconds&&after.definition.board?.animation&&after.definition.board.animation.duration!==Number(seconds[1]))throw Error('动画时长未达到要求的 '+seconds[1]+' 秒，未创建新版本。');
 const count=instruction.match(/(?:改成|改为|调整为|增加到|减少到)\s*([一二三四五六七八1-8])\s*(?:道|题|关|个任务)/);
 if(count){const requested=Number(count[1]!.replace(/[一二三四五六七八]/,x=>String('一二三四五六七八'.indexOf(x)+1)));const actual=after.type==='quiz'?after.definition.questions?.length:after.type==='interactive'?after.definition.board?.tasks.length:null;if(actual!==requested)throw Error('实际题目/任务数量没有达到 '+requested+' 项；只修改题量标记不会生效，未创建新版本。');}
 return changes;
}
