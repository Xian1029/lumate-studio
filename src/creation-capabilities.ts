import {wantsFractionFood} from './pizza-course.js';
import {conceptLabForPrompt} from './concept-lab.js';
// Route unsupported specialist experiments explicitly, rather than silently reusing
// a similar-looking experiment with different rules (parallel != series, etc.).
export const flexibleTopic=/分数(?:加|减|乘|除)|分数.{0,4}运算|圆的面积|圆周|圆锥|正方体|多边形|抛物线|二次函数|并联|多(?:个|支点).*杠杆|磁场|光路|光的反射|光合作用|水循环|食物链|细胞|机械运动|升降机|月相|日食|月食|酸碱|指示剂|石蕊|酚酞|pH|扩散|分子运动|物态变化|熔化|凝固|汽化|沸腾|液化|种子.*(?:萌发|发芽)|植物.*(?:生长|发芽)/;
export function needsComposition(prompt:string){return flexibleTopic.test(prompt)||!!conceptLabForPrompt(prompt)}
export function supportsTemplateComposition(prompt:string){
 if(wantsFractionFood(prompt))return true;
 if(prompt.startsWith('【互动课件】')&&conceptLabForPrompt(prompt))return true;
 if(/有理数.{0,12}(?:加法|减法|相加|运算)|同号两数|异号两数|减法转化为加法/.test(prompt))return true;
 if((/天平/.test(prompt)&&/比较|数据|数量|苹果|物品|重量|更重/.test(prompt)&&!/力矩|力臂|杠杆|动力学/.test(prompt))||/相同物品.{0,8}(?:数量|质量)|数量越多.{0,8}越重/.test(prompt))return true;
 if(/水循环|植物.{0,4}(?:生长|发芽)|种子.{0,4}(?:生长|发芽)|几何.{0,4}(?:平移|旋转)|三角形.{0,6}(?:平移|旋转)|小车.{0,6}(?:运动|匀速)|匀速运动/.test(prompt))return true;
 if(/温度计|温度|正数.*负数|负数.*正数|数轴/.test(prompt)&&!/水循环/.test(prompt))return true;
 if(/搬.*(?:苹果|星星|方块)|(?:苹果|星星|方块).*(?:搬|移入|移出)|原有\s*\d+\s*个/.test(prompt))return true;
 return false;
}
export function assertSpecialistCompatibility(prompt:string,type:string){
 if(wantsFractionFood(prompt)&&type!=='interactive')throw Error('切分食物认识分数需要可拖动等分组件，不能用分数比较条代替。请选择按描述自动组合。');
 if(/动画|动起来|运动轨迹|分步演示|过程演示/.test(prompt)&&type!=='interactive'&&!(type==='solar'&&/太阳系|行星|公转/.test(prompt)))throw Error('这条创意需要动画呈现。请将“呈现方式”设为自动组合或自由组合图形与动画。');
 const conflicts:Record<string,RegExp>={fraction:/分数(?:加|减|乘|除)|分数.{0,4}运算/,geometry:/圆的面积|圆周|圆锥|正方体|多边形/,function:/抛物线|二次函数|三角函数/,circuit:/并联|交流|磁场/,solar:/月相|日食|月食/,lever:/多支点|动力学|多个力/};
 if(conflicts[type]?.test(prompt))throw Error('选择的专用实验不支持这项规则。请将呈现方式改为“按描述自动组合”，先设计二维教学示意动画；需要精确计算的专用仿真仍需对应引擎，不能用相似实验冒充。');
}
