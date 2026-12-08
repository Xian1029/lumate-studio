import type {GraphicBoard,GraphicTask} from './graphic-engine.js';

// A small, declarative library of cross-subject diagrams.  These are not a
// substitute for a scientific simulator: every model has one observable
// variable, bounded stages and a server-evaluated question.  Keeping the
// registry here lets the planner, renderer, cover and tutor refer to the same
// teaching object instead of choosing unrelated templates from the title.
export const conceptLabModels=[
 'force_motion','light_reflection',
 'state_change','indicator_color','particle_diffusion',
 'photosynthesis','cell_structure','food_chain','plant_growth'
] as const;
export type ConceptLabModel=typeof conceptLabModels[number];

export type ConceptLabMeta={label:string;subject:'物理'|'化学'|'生物';title:string;note:string;stages:string[];prompt:string;choices:string[];answer:string;explanation:string;knowledge:string[]};

export const conceptLabCatalog:Record<ConceptLabModel,ConceptLabMeta>={
 force_motion:{label:'力与运动',subject:'物理',title:'小车运动与受力示意',note:'这是二维教学示意：用相同时间内的位移和受力箭头帮助观察关系，不替代真实测量。',stages:['起点与参照','施加方向明确的力','比较相同时间内的位移','总结运动状态'],prompt:'图中用什么办法比较这段示意中的运动快慢？',choices:['比较相同时间内通过的路程','只看小车颜色','只看起点名称'],answer:'比较相同时间内通过的路程',explanation:'比较运动快慢时，需要在相同时间内比较路程，或在相同路程内比较时间。',knowledge:['机械运动','速度与路程']},
 light_reflection:{label:'光的反射',subject:'物理',title:'平面镜反射光路',note:'光线、法线和角度均为教学示意；可观察入射光线与反射光线相对法线的关系。',stages:['建立镜面与法线','光线射向镜面','观察反射光线','比较两个角'],prompt:'在平面镜反射的示意中，应把哪个角作为比较参照？',choices:['相对法线的入射角和反射角','镜面外框的长短','光线颜色'],answer:'相对法线的入射角和反射角',explanation:'反射规律比较的是光线与法线形成的角，入射角等于反射角。',knowledge:['光的反射','入射角与反射角']},
 state_change:{label:'物态变化',subject:'化学',title:'加热与冷却中的物态变化',note:'温度和粒子状态均为教学示意，不代表具体物质的真实沸点或熔点。',stages:['固态：粒子排列紧密','液态：粒子可流动','气态：粒子间距增大','回顾加热与冷却'],prompt:'加热示意中，哪项变化最能说明物质由液态趋向气态？',choices:['粒子间距增大、运动更自由','容器名称改变','粒子数量自动增加'],answer:'粒子间距增大、运动更自由',explanation:'加热时粒子运动更剧烈，液态趋向气态时粒子间距会增大；物质的粒子数并不会凭空增加。',knowledge:['物态变化','粒子运动']},
 indicator_color:{label:'酸碱指示剂',subject:'化学',title:'溶液与指示剂颜色变化',note:'颜色仅用于说明“指示剂在不同酸碱环境下可能呈现不同颜色”，具体试剂与颜色须以实验条件为准。',stages:['中性参照','酸性环境示意','碱性环境示意','比较颜色与条件'],prompt:'为什么不能只凭一种颜色就断定所有溶液的酸碱性？',choices:['不同指示剂和实验条件可能不同，需要结合所用指示剂判断','所有溶液颜色永远相同','颜色与实验无关'],answer:'不同指示剂和实验条件可能不同，需要结合所用指示剂判断',explanation:'指示剂的颜色变化依赖所用试剂和条件；课堂示意应先说明所用指示剂，再解释观察结果。',knowledge:['酸碱指示剂','溶液酸碱性']},
 particle_diffusion:{label:'分子运动与扩散',subject:'化学',title:'粒子扩散过程',note:'彩色点表示示意粒子，不显示真实分子大小、数量或速度。',stages:['两种粒子初始分区','粒子无规则运动','逐渐混合','达到更均匀的分布'],prompt:'扩散示意最终更均匀，主要说明了什么？',choices:['粒子在不停地无规则运动','粒子被固定在原处','粒子数量消失'],answer:'粒子在不停地无规则运动',explanation:'扩散体现粒子持续的无规则运动，结果是不同区域的分布趋向更均匀。',knowledge:['分子运动','扩散现象']},
 photosynthesis:{label:'光合作用',subject:'生物',title:'叶片中的光合作用',note:'图示只呈现光合作用的基本条件与产物关系，未展示细胞和化学反应的全部细节。',stages:['叶片接收光能','二氧化碳和水进入','形成有机物并释放氧气','回顾条件与结果'],prompt:'这张示意图中，植物进行光合作用需要吸收哪两类原料？',choices:['二氧化碳和水','氧气和土壤颗粒','只有阳光'],answer:'二氧化碳和水',explanation:'绿色植物在光照条件下利用二氧化碳和水制造有机物，并释放氧气。',knowledge:['光合作用','绿色植物的生活']},
 cell_structure:{label:'细胞基本结构',subject:'生物',title:'细胞的基本结构',note:'这是简化结构图：不同种类细胞的结构并不完全相同。',stages:['观察细胞边界','找到细胞核','辨认细胞质区域','联系结构与生命活动'],prompt:'在简化细胞图中，哪个结构通常负责储存遗传信息并参与生命活动调控？',choices:['细胞核','细胞膜外的背景','图例边框'],answer:'细胞核',explanation:'细胞核内含遗传物质，并在细胞生命活动中起重要调控作用。',knowledge:['细胞的基本结构','细胞核']},
 food_chain:{label:'食物链',subject:'生物',title:'生态系统中的食物链',note:'箭头表示能量和物质在取食关系中的传递方向，不表示动物移动路线。',stages:['生产者获取能量','初级消费者取食','更高营养级取食','沿箭头梳理关系'],prompt:'食物链图中的箭头通常表示什么方向？',choices:['能量和物质在取食关系中的传递方向','动物每天行走的方向','天气变化方向'],answer:'能量和物质在取食关系中的传递方向',explanation:'食物链箭头由被取食者指向取食者，用来表示能量和物质传递的方向。',knowledge:['食物链','生态系统']},
 plant_growth:{label:'植物生长',subject:'生物',title:'种子萌发与幼苗生长',note:'生长时长被压缩为几个观察阶段；不同植物的实际条件和时间会不同。',stages:['种子吸水','长出根和芽','形成幼苗','回顾适宜条件'],prompt:'种子萌发需要的基本条件中，哪一项不能被“只看外形”代替？',choices:['适宜的水分、空气和温度','只要种子颜色鲜艳','只要容器足够大'],answer:'适宜的水分、空气和温度',explanation:'种子萌发需要适宜的水分、空气和温度；不同植物对条件的要求会有所差异。',knowledge:['种子萌发','植物生长条件']}
};

export function conceptLabForPrompt(prompt:string):ConceptLabModel|null{
 if(/光合作用|叶绿体|二氧化碳.{0,10}(?:水|氧气)|释放氧气/.test(prompt))return 'photosynthesis';
 if(/细胞核|细胞膜|细胞质|观察细胞|细胞结构/.test(prompt))return 'cell_structure';
 if(/食物链|生产者|消费者|营养级|捕食关系/.test(prompt))return 'food_chain';
 if(/种子.{0,8}(?:萌发|发芽)|植物.{0,8}(?:生长|发芽)/.test(prompt))return 'plant_growth';
 if(/酸碱|指示剂|石蕊|酚酞|pH|变色溶液/.test(prompt))return 'indicator_color';
 if(/扩散|分子运动|布朗运动|粒子.{0,8}(?:混合|运动)/.test(prompt))return 'particle_diffusion';
 if(/物态变化|熔化|凝固|汽化|沸腾|液化|升华|凝华/.test(prompt))return 'state_change';
 if(/光的反射|反射角|入射角|平面镜|光路/.test(prompt))return 'light_reflection';
 if(/机械运动|匀速运动|速度|路程|位移|小车.{0,8}(?:运动|受力)|摩擦力|惯性/.test(prompt))return 'force_motion';
 return null;
}

export function conceptLabDraft(prompt:string){
 const model=conceptLabForPrompt(prompt);if(!model)return null;
 const meta=conceptLabCatalog[model];
 const task:GraphicTask={id:`${model}_check`,kind:'choice',prompt:meta.prompt,value:{var:'stage'},target:{min:2,max:3},choices:meta.choices,answer:meta.answer,explanation:meta.explanation};
 const board:GraphicBoard={version:1,widgets:[
  {id:'concept_lab',kind:'concept_lab',model,variable:'stage',title:meta.title},
  {id:'concept_note',kind:'note',title:'模型说明',text:meta.note}
 ],tasks:[task]};
 return {model,meta,parameters:{stage:{min:0,max:3,default:0,unit:'阶段'}},board};
}
