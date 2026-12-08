import {parseNumericAnswer} from './numeric-answer.js';
import {evalExpr,graphicParameters,signOf} from './graphic-engine.js';
import {validParameters,type Scene} from './scene-catalog.js';
export type AssetType=Scene;
export type Verdict={task_id:string;result:'correct'|'incorrect'|'pending';evidence:Record<string,unknown>;feedback:string;evaluator_type:'rule';evaluated_at:string};
const integer=(v:unknown,min:number,max:number)=>Number.isInteger(v)&&Number(v)>=min&&Number(v)<=max;
export function evaluate(type:AssetType,payload:Record<string,unknown>,definition?:any):Verdict {
  const at=new Date().toISOString();
  const result=(task_id:string,correct:boolean,evidence:Record<string,unknown>,feedback:string):Verdict=>({task_id,result:correct?'correct':'incorrect',evidence,feedback,evaluator_type:'rule',evaluated_at:at});
  if(type==='interactive'){
    const task=definition?.board?.tasks?.find((t:any)=>t.id===payload.taskId);if(!task)throw new Error('图形任务不存在');
    const parameters=graphicParameters(definition,payload);
    if(definition.courseware&&task.ready)for(const [key,bounds]of Object.entries(task.ready) as [string,any][])if(parameters[key]!<bounds.min||parameters[key]!>bounds.max)return {task_id:'graphic_'+task.id,result:'pending',evidence:{parameters,ready:task.ready},feedback:'请先完成本题所需的实验操作，再提交判断。',evaluator_type:'rule',evaluated_at:at};
    const value=evalExpr(task.value,parameters),sign=signOf(value);
    const signNames={positive:'正数',negative:'负数',zero:'0'};
    if(task.target&&(value<task.target.min||value>task.target.max))return {task_id:'graphic_'+task.id,result:'pending',evidence:{parameters,value,target:task.target},feedback:'请先调整到 '+task.target.min+' 至 '+task.target.max+'（含端点），再提交。',evaluator_type:'rule',evaluated_at:at};
    if(task.requireSign&&task.requireSign!==sign)return {task_id:'graphic_'+task.id,result:'pending',evidence:{parameters,value,required_sign:task.requireSign},feedback:'请先操作图形，让当前值成为'+signNames[task.requireSign as keyof typeof signNames]+'，再提交判断。',evaluator_type:'rule',evaluated_at:at};
    let expected:number|string;
    if(task.kind==='choice')expected=task.answer;else if(task.kind==='sign')expected=signNames[sign];else if(task.kind==='compare'){const right=evalExpr(task.right,parameters);expected=value>right?'大于':value<right?'小于':'等于'}else expected=value;
    const numericAnswer=task.kind==='number'?parseNumericAnswer(payload.answer):null;
    if(task.kind==='choice'?!task.choices.includes(payload.answer):task.kind==='number'?numericAnswer===null:!['正数','负数','0','大于','小于','等于'].includes(String(payload.answer)))throw new Error('请提交有效的判断或数值答案');
    const correct=task.kind==='number'?Math.abs(numericAnswer!-Number(expected))<=(typeof payload.answer==='string'&&/[／⁄/]/.test(payload.answer)?1e-9:0.011):payload.answer===expected;
    const feedback=task.displayPair&&!correct?'再看数轴上两个数字球的位置：哪个更靠右？试着换一个符号。':task.kind==='choice'?(correct?'观察判断正确。':'再回看对应阶段。')+task.explanation:correct?'判断正确！结合图形和参照点，说说数值变化的含义。':'再观察图形和参照点。本次值为 '+value+'，正确答案是 '+expected+'。';
    return result('graphic_'+task.id,correct,{parameters,value,answer:payload.answer,expected},feedback);
  }
  if(type==='fraction'){

    const {a,b,c,d,prediction}=payload;
    if(!integer(a,0,20)||!integer(b,1,20)||!integer(c,0,20)||!integer(d,1,20)||!['左边更大','一样大','右边更大'].includes(String(prediction)))throw new Error('分数参数无效');
    const left=Number(a)*Number(d),right=Number(c)*Number(b);
    const expected=left>right?'左边更大':left<right?'右边更大':'一样大';
    return result(Number(b)===Number(d)?'same_denominator':'different_denominator',prediction===expected,{a,b,c,d,prediction,expected,cross_products:[left,right]},prediction===expected?'判断正确。比较不同分母时可用交叉相乘。':`再看看两条分数条；正确关系是${expected}。`);
  }
  if(type==='lever'){
    const {leftForce,leftArm,rightForce,rightArm,prediction}=payload;
    if(![leftForce,leftArm,rightForce,rightArm].every(x=>integer(x,1,10))||!['平衡','左侧下沉','右侧下沉'].includes(String(prediction)))throw new Error('杠杆参数无效');
    const left=Number(leftForce)*Number(leftArm),right=Number(rightForce)*Number(rightArm);
    const expected=left===right?'平衡':left>right?'左侧下沉':'右侧下沉';
    return result(expected==='平衡'?'find_balance':'predict_tilt',prediction===expected,{leftForce,leftArm,rightForce,rightArm,leftTorque:left,rightTorque:right,prediction,expected},prediction===expected?'预测正确：比较两侧力矩。':`本次左侧 ${left} N·格，右侧 ${right} N·格，结果为${expected}。`);
  }
  if(['geometry','function','circuit'].includes(type)){
    if(!validParameters(type,payload,definition))throw new Error('实验参数超出范围');
    const answer=payload.answer;
    if(type==='geometry'){
      if(!['area','perimeter'].includes(String(payload.task))||typeof answer!=='number'||!Number.isFinite(answer))throw new Error('请提交有限数字答案');
      const w=Number(payload.width),h=Number(payload.height),triangle=payload.shape===1;
      const expected=payload.task==='area'?w*h/(triangle?2:1):triangle?w+h+Math.hypot(w,h):2*(w+h);
      const ok=Math.abs(answer-expected)<=0.051;
      return result('geometry_'+payload.task,ok,{...payload,expected},ok?'计算正确，试着改变尺寸再验证一次。':`再算一算：${payload.task==='area'?(triangle?'直角三角形面积 = 底 × 高 ÷ 2':'矩形面积 = 长 × 宽'):(triangle?'周长 = 两直角边 + 斜边，斜边由勾股定理求得':'矩形周长 = 2 × (长 + 宽)')}。本次结果约为 ${expected.toFixed(2)} ${payload.task==='area'?'cm²':'cm'}。`);
    }
    if(type==='function'){
      const task=payload.task;
      if(!['value','trend'].includes(String(task)))throw new Error('函数任务无效');
      const expected=task==='value'?Number(payload.slope)*Number(payload.x)+Number(payload.intercept):Number(payload.slope)>0?'递增':Number(payload.slope)<0?'递减':'不变';
      if(task==='value'?(typeof answer!=='number'||!Number.isFinite(answer)):!['递增','递减','不变'].includes(String(answer)))throw new Error('函数答案无效');
      const ok=answer===expected;
      return result('function_'+task,ok,{...payload,expected},ok?'判断正确！斜率决定增减趋势，截距决定与 y 轴的交点。':`本次${task==='value'?'函数值':'趋势'}为 ${expected}。将 x 代入 y = kx + b，或观察斜率 k 的符号。`);
    }
    if(typeof answer!=='number'||!Number.isFinite(answer))throw new Error('电流答案无效');
    const resistance=Number(payload.resistance1)+Number(payload.resistance2),expected=payload.closed===1?Number(payload.voltage)/resistance:0,ok=Math.abs(answer-expected)<=0.011;
    return result('circuit_current',ok,{...payload,totalResistance:resistance,expected},ok?'正确！闭合回路用 I = U ÷ 总电阻，断开时电流为 0。':`本次电流约为 ${expected.toFixed(2)} A。串联电阻先相加，再使用欧姆定律；断路电流为 0。`);
  }
  if(type==='quiz'){
    const question=definition?.questions?.find((q:any)=>q.id===payload.questionId);
    if(!question||typeof payload.answer!=='string'||!question.choices.includes(payload.answer))throw new Error('问题或答案无效');
    const ok=question.answer===payload.answer;
    return result('quiz_'+question.id,ok,{questionId:question.id,answer:payload.answer,expected:question.answer},`${ok?'回答正确。':'再想一想。'}${question.explanation}`);
  }
  if(type!=='solar')throw new Error('课件类型不受支持');
  const {planet,answer}=payload;
  const facts:Record<string,string>={水星:'离太阳最近',金星:'自转方向与多数行星相反',地球:'目前已知存在生命',火星:'表面呈红色',木星:'太阳系最大行星',土星:'拥有显著的行星环',天王星:'自转轴倾斜显著',海王星:'距离太阳最远'};
  if(typeof planet!=='string'||!facts[planet]||typeof answer!=='string')throw new Error('行星参数无效');
  return result('planet_exploration',answer===facts[planet],{planet,answer,expected:facts[planet]},answer===facts[planet]?'探索正确。':`${planet}：${facts[planet]}。`);
}
