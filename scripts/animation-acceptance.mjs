import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {generateVideoSpec,renderVideo} from '../build/animation-studio.js';

// Synthetic teaching prompts only. These are real configured-model calls, not fixtures.
const cases=[
 ['数学','数轴有理数比较','在数轴上逐步标出负三、零和二，用移动的点比较负三与二的大小。'],
 ['数学','勾股定理动态证明','演示直角三角形三边外侧正方形的面积关系，移动面积块说明 a²+b²=c²。'],
 ['数学','分数等分','把一个圆逐步等分成四份，再显示其中三份，解释四分之三。'],
 ['数学','一次函数斜率','在坐标系中让直线从斜率一变化到斜率二，观察倾斜程度并解释斜率。'],
 ['数学','三角形内角和','将三角形三个角剪开并移动到同一直线上，展示内角和一百八十度。'],
 ['物理','自由落体','在忽略空气阻力的理想条件下，让小球从静止开始下落，连续标出位置间距变大。'],
 ['物理','单摆运动','演示摆球在左右极端位置与最低点之间往复运动，解释速度和高度的变化。'],
 ['物理','串联电流','用电源和两个电阻画出闭合串联回路，用一个沿导线运动的标记说明电流路径。'],
 ['物理','光的反射','让入射光线逐渐到达平面镜，再展示反射光线和法线，说明反射角等于入射角。'],
 ['物理','杠杆平衡','在杠杆两侧改变力臂长度，画出力和力臂，说明平衡时力与力臂乘积相等。'],
 ['化学','酸碱中和','以粒子示意展示氢离子与氢氧根离子结合生成水，说明酸碱中和，不夸大为可见真实粒子。'],
 ['化学','分子运动','为化学课展示气体分子在密闭容器内不断无规则运动与碰撞，说明温度升高时平均运动更快。'],
 ['化学','水的电解','以示意图展示通电后水分解，氢气与氧气体积比约二比一，标明实验条件。'],
 ['化学','溶解过程','展示少量食盐晶体进入水中，粒子逐渐分散，说明溶解后仍有溶质。'],
 ['化学','燃烧条件','用蜡烛、氧气和温度条件变化演示燃烧需要可燃物、氧气与达到着火点。'],
 ['生物','细胞分裂','按顺序示意一个细胞复制遗传物质并分裂成两个子细胞，标明为简化示意。'],
 ['生物','心脏血液循环','用红蓝两条路径示意血液从心脏到肺再回心脏及体循环方向，避免动静脉血混淆。'],
 ['生物','植物向光性','展示幼苗在单侧光照下逐渐弯向光源，说明生长方向的变化。'],
 ['生物','食物链','让草、兔和鹰逐一出现，用箭头表示能量沿草到兔到鹰传递。'],
 ['生物','呼吸运动','展示吸气时膈肌下降、胸腔容积增大，呼气时反向变化。'],
 ['地理','地球公转与四季形成','让倾斜地轴方向保持近似不变，地球绕太阳公转，说明四季主要受太阳高度与昼长变化影响。'],
 ['地理','水循环','按蒸发、凝结成云、降水、地表径流的顺序展示水循环，蒸发水汽用示意箭头。'],
 ['地理','昼夜更替','用太阳照亮地球半球，并让地球自转，说明昼夜交替。'],
 ['地理','板块运动','以示意图展示两块岩石圈板块缓慢靠近，边界处形成山脉。'],
 ['地理','海陆风','先展示白天陆地升温较快与海风，再展示夜晚陆地降温较快与陆风。'],
 ['语文','朱自清春场景','依据朱自清《春》的春草、春花和春风意象，用三个连续场景的真实物体变化表达生机，不复制原文长句。'],
 ['语文','古诗意境','以王维《山居秋暝》的山间秋雨、明月和清泉意象，展示光线、水流和人物活动的变化。'],
 ['语文','词语递进','用小树长成大树的画面展示“萌芽、成长、茁壮”三个词语的语义递进。'],
 ['语文','叙事顺序','通过人物出发、遇雨、归家三个动态场景说明故事的起因、经过和结果。'],
 ['语文','比喻修辞','从弯月图形过渡到小船形象，解释比喻中本体与喻体的相似特征。']
];
const root=resolve('qa-artifacts/animation-upgrade-20261203'),limit=Number(process.env.ANIMATION_ACCEPTANCE_LIMIT||cases.length),only=new Set(String(process.env.ANIMATION_ACCEPTANCE_ONLY||'').split(',').map(Number).filter(Boolean)),resultFile=only.size?'retry-results.json':'live-results.json';await mkdir(root,{recursive:true});
const results=[];for(const [index,[subject,name,prompt]] of cases.entries()){
 if(index>=limit)break;if(only.size&&!only.has(index+1))continue;const started=Date.now();let result={index:index+1,subject,name,prompt};
 try{const output=await generateVideoSpec(prompt);const spec=output.spec;await writeFile(join(root,`case-${String(index+1).padStart(2,'0')}.json`),JSON.stringify(spec,null,2));result={...result,ok:true,attempts:output.attempts,engine:spec.engine,duration:spec.duration,objects:spec.objects.length,scenes:spec.scenes.length};
  if(process.env.ANIMATION_ACCEPTANCE_RENDER==='1'){const rendered=await renderVideo(spec,join(root,'videos'));result.video=rendered.video;result.audioReady=rendered.audioReady}
 }catch(error){result={...result,ok:false,attempts:Number(error?.attempts)||0,error:error instanceof Error?error.message:String(error)}}
 result.elapsedMs=Date.now()-started;results.push(result);await writeFile(join(root,resultFile),JSON.stringify({startedAt:new Date().toISOString(),completed:results.length,total:only.size||cases.length,success:results.filter(r=>r.ok).length,results},null,2));console.log(JSON.stringify({case:index+1,subject,name,ok:result.ok,attempts:result.attempts||0,elapsedMs:result.elapsedMs,error:result.error||null}));
}
