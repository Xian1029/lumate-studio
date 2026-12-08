import {wantsFractionFood} from './pizza-course.js';
import {needsComposition} from './creation-capabilities.js';
import {wantsAnimation} from './animation-engine.js';
import {graphicParameters} from './graphic-engine.js';
export const solarPlanets=['水星','金星','地球','火星','木星','土星','天王星','海王星'];
// Registered engines, never executable model-supplied code.
export const sceneTypes=['fraction','lever','solar','geometry','function','circuit','quiz','interactive'] as const;
export type Scene=typeof sceneTypes[number];
export type Parameter={min:number;max:number;default:number;unit?:string};
export type Question={id:string;prompt:string;choices:string[];answer:string;explanation:string};
export const catalog:Record<Scene,{label:string;subject:string;description:string;parameters:Record<string,Parameter>;components:string[];tasks:string[];taskIds:string[];limitations:string[]}>= {
 fraction:{label:'分数比较',subject:'数学',description:'调整两个分数，比较同分母和不同分母分数。',parameters:{a:{min:0,max:20,default:1},b:{min:1,max:20,default:4},c:{min:0,max:20,default:2},d:{min:1,max:20,default:3}},components:['fraction_bar','choice'],tasks:['同分母比较','异分母比较'],taskIds:['same_denominator','different_denominator'],limitations:[]},
 lever:{label:'杠杆平衡',subject:'物理',description:'调节两侧力和力臂，预测静态平衡与倾斜。',parameters:{leftForce:{min:1,max:10,default:2},leftArm:{min:1,max:10,default:3},rightForce:{min:1,max:10,default:3},rightArm:{min:1,max:10,default:2}},components:['lever','slider','choice'],tasks:['找到平衡','预测倾斜'],taskIds:['find_balance','predict_tilt'],limitations:['静态力矩示意，非完整动力学仿真']},
 solar:{label:'太阳系探索',subject:'科学',description:'旋转、缩放观察太阳系，选择行星并回答知识问题。',parameters:{},components:['solar_view','choice'],tasks:['行星知识探索'],taskIds:['planet_exploration'],limitations:['大小、距离和速度为非真实比例的示意模型']},
 geometry:{label:'几何图形探索',subject:'数学',description:'调节矩形或直角三角形的尺寸，计算面积与周长。',parameters:{width:{min:1,max:12,default:4,unit:'cm'},height:{min:1,max:12,default:3,unit:'cm'},shape:{min:0,max:1,default:0}},components:['geometry_view','slider'],tasks:['计算图形面积','计算图形周长'],taskIds:['geometry_area','geometry_perimeter'],limitations:['支持矩形和直角三角形；长度单位 cm，图形按统一比例显示']},
 function:{label:'函数图像探索',subject:'数学',description:'调整一次函数 y = kx + b，观察图像并计算函数值。',parameters:{slope:{min:-5,max:5,default:2},intercept:{min:-10,max:10,default:1},x:{min:-5,max:5,default:2}},components:['function_view','slider','choice'],tasks:['计算指定 x 对应的 y','判断函数增减趋势'],taskIds:['function_value','function_trend'],limitations:['支持 y = kx + b，包括 k = 0 的常数函数；坐标窗口 -10 至 10，超出部分裁切并提示']},
 circuit:{label:'简单电路实验',subject:'物理',description:'控制开关、电压及串联电阻，用欧姆定律计算电流。',parameters:{voltage:{min:1,max:12,default:6,unit:'V'},resistance1:{min:1,max:20,default:3,unit:'Ω'},resistance2:{min:0,max:20,default:3,unit:'Ω'},closed:{min:0,max:1,default:1}},components:['circuit_view','slider'],tasks:['计算串联回路电流'],taskIds:['circuit_current'],limitations:['理想直流串联电路，忽略导线电阻、电源内阻与瞬态过程；仅作教学示意']},
 interactive:{label:'自由组合图形与动画',subject:'跨学科',description:'按描述组合数学操作、物理/化学/生物观察模型与二维关键帧动画；画面对象、任务、封面和学习引导师共用同一主题定义。',parameters:{},components:['pizza_fraction','thermometer','number_line','number_line_pair','tokens','value_card','text','note','animation_view','series_circuit','concept_lab'],tasks:['亲手调整图形并解释数值变化'],taskIds:[],limitations:['数学支持等分食物、数轴、数量变化、几何和函数；物理支持受控电路、力与运动、反射光路；化学支持物态、指示剂与扩散示意；生物支持光合作用、细胞、食物链和植物生长。复杂过程均为明确标注的二维教学示意，不执行任意脚本或伪造实验数据。']},
 quiz:{label:'跨学科知识问答',subject:'综合',description:'用阅读卡和选择题探索语文、英语、历史、生物、地理等主题。',parameters:{},components:['quiz_view','choice'],tasks:['完成全部知识选择题'],taskIds:[],limitations:['支持结构化单选题和解析，不模拟任意实验；AI 内容需人工审核。示例模板仅提供基础科学示例题']}
};
export function inferScene(prompt:string,requested?:unknown):Scene {
 if(typeof requested==='string'&&sceneTypes.includes(requested as Scene))return requested as Scene;
 if(prompt.startsWith('【互动课件】')&&/太阳系|行星公转/.test(prompt)&&!/月相|日食|月食|自由搭建/.test(prompt))return 'solar';
 if(wantsFractionFood(prompt)&&(!requested||requested==='auto'))return 'interactive';
 if(/有理数.{0,12}(?:加法|减法|相加|运算)|同号两数|异号两数|减法转化为加法/.test(prompt))return 'interactive';
 if(wantsAnimation(prompt)&&!/太阳系|行星公转/.test(prompt))return 'interactive';
 if(needsComposition(prompt)&&!/问答|选择题|quiz/i.test(prompt))return 'interactive';
 if(/温度计|数轴|正负数|正数.*负数|负数.*正数|搬.*苹果|移.*苹果|拖.*苹果|搬入|搬出|计数器|数值卡|说明卡|楼层|电梯/.test(prompt)&&!/选择题|问答|quiz/i.test(prompt))return 'interactive';
 if(/分数|分子|分母/.test(prompt))return 'fraction';
 if(/杠杆|力臂|力矩/.test(prompt))return 'lever';
 if(/太阳系|行星|公转/.test(prompt))return 'solar';
 if(/几何|矩形|三角形|周长|面积/.test(prompt))return 'geometry';
 if(/函数|斜率|坐标|y\s*=/.test(prompt))return 'function';
 if(/电路|电流|电压|电阻|欧姆/.test(prompt))return 'circuit';
 if(/图形|拖动|可视化|搬动|动态演示/.test(prompt))return 'interactive';
 return 'quiz';
}
export const sampleQuestions:Question[]=[{id:'q1',prompt:'植物进行光合作用的主要场所是什么？',choices:['叶绿体','细胞核','线粒体'],answer:'叶绿体',explanation:'叶绿体含有叶绿素，是植物光合作用的主要场所。'},{id:'q2',prompt:'在通常大气压下，纯水凝固的温度约为多少？',choices:['0℃','50℃','100℃'],answer:'0℃',explanation:'在通常大气压下，纯水的凝固点约为 0℃。'},{id:'q3',prompt:'地球围绕哪颗恒星公转？',choices:['太阳','北极星','月球'],answer:'太阳',explanation:'太阳是恒星，地球围绕太阳公转。'}];
export function requiredTasks(type:string,definition?:any):string[]{return type==='interactive'?(definition?.board?.tasks||[]).map((t:any)=>'graphic_'+t.id):type==='quiz'?(definition?.questions||[]).map((q:Question)=>'quiz_'+q.id):(catalog[type as Scene]?.taskIds||[])}
export function validParameters(type:string,payload:Record<string,unknown>,definition?:any){
 if(type==='interactive'){try{if(!definition)return false;graphicParameters(definition,payload);return true}catch{return false}}
 const limits=catalog[type as Scene]?.parameters;if(!limits)return false;
 return Object.entries(limits).every(([key,rule])=>{const v=payload[key],r=definition?.parameters?.[key]||rule;return Number.isInteger(v)&&Number(v)>=Math.max(rule.min,r.min)&&Number(v)<=Math.min(rule.max,r.max)})
}
