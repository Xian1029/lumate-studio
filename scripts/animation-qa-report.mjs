import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';

const root=resolve('qa-artifacts/animation-upgrade-20261203');
const read=async name=>JSON.parse(await readFile(join(root,name),'utf8'));
const initial=await read('live-results.json');
const baseline=await read('live-final-results.json');
const postDeploy=await read('post-deploy-results.json').catch(()=>({results:[]}));
const finalSelected=await read('final-selected-results.json').catch(()=>({results:[]}));
const illustration=await read('illustration-results.json').catch(()=>({results:[]}));
const visualPlanning=await read('visual-planning-results.json').catch(()=>({results:[]}));
const latest30=await read('latest-30-results.json').catch(()=>({results:[]}));
const videoInitial=await read('video-initial-results.json');
const videoRetry=await read('video-retry-results.json');
const strict=await read('strict-selected-results.json');
const regressionLog=await readFile(join(root,'regression-final.log'),'utf8'),regressionPass=Number(regressionLog.match(/# pass (\d+)/)?.[1]||0),regressionTotal=Number(regressionLog.match(/# tests (\d+)/)?.[1]||0);
const technical=new Map([...videoInitial.results,...videoRetry.results].filter(result=>result.ok).map(result=>[result.case,result]));
technical.set(1,{case:1,ok:true,video:'qa/d6785bc9-9aca-4620-857f-9b3fec5e7bc0/final.mp4'});
const strictMap=new Map(strict.results.map(result=>[result.index,result]));
const baselineMap=new Map(baseline.results.map(result=>[result.index,result]));
const postDeployMap=new Map(postDeploy.results.map(result=>[result.index,result]));
const finalSelectedMap=new Map(finalSelected.results.map(result=>[result.index,result]));
const illustrationMap=new Map(illustration.results.map(result=>[result.index,result]));
const visualPlanningMap=new Map(visualPlanning.results.map(result=>[result.index,result]));
const latest30Map=new Map(latest30.results.map(result=>[result.index,result]));
const defects=new Map([
 [2,'旧样片的勾股面积块比例与移动关系不成立；当前严格审查重试仍未生成合格方案。'],
 [7,'受控连接关系已加入，但真实 AI 重试仍未通过：速度箭头与运动方向、速度和高度量条与讲解不一致。'],
 [22,'最新三次生成均被独立审查拒绝：径流是零长度路径、降水落点和陆地关系错误。'],
 [26,'严格审查通过并导出有声视频，但实际画面仅以几何块和圆点代替春花、蜜蜂，教学表现和美术质量不合格。']
]);
const caseRows=initial.results.map(item=>{
 const issue=defects.get(item.index),current=strictMap.get(item.index),base=baselineMap.get(item.index),latest=latest30Map.get(item.index)??visualPlanningMap.get(item.index)??illustrationMap.get(item.index)??finalSelectedMap.get(item.index)??postDeployMap.get(item.index);
 return {id:`ANIM-${String(item.index).padStart(2,'0')}`,title:`${item.subject}：${item.name}`,priority:item.index<=2||[6,7,11,12,16,17,21,22,26,27].includes(item.index)?'P0':'P1',required:true,layer:'真实 AI 生成与最终视频验收',status:issue||latest&&!latest.ok||!latest&&base&&!base.ok?'FAIL':'NOT_RUN',reason:issue||(latest&&!latest.ok||!latest&&base&&!base.ok?`真实 AI 方案未通过独立审查：${(latest??base).error?.slice(0,260)||'原因未记录'}`:'已有真实 AI 生成及视频格式证据，但最新版尚未完成逐帧知识与画面质量、完整配音同步的独立验收，不能计作最终通过。'),evidence:[technical.has(item.index)?'video-initial-results.json / video-retry-results.json':'无完整视频证据','live-final-results.json',...(illustrationMap.has(item.index)?['illustration-results.json']:finalSelectedMap.has(item.index)?['final-selected-results.json']:postDeployMap.has(item.index)?['post-deploy-results.json']:[]),...(current?['strict-selected-results.json']:[]),...(item.index===22?['final-water-sample.mp4','final-case-22-frame.png']:[]),...(item.index===26?['final-case-26-frame.png','chinese-spring-strict.mp4']:[])],technicalVideo:technical.has(item.index)?'旧版已导出 H.264/AAC 1080P':'未确认',strictGeneration:latest?latest.ok?'新版本方案通过':'新版本方案失败':base?.ok?'严格基线方案通过':'严格基线方案失败'};
});
for(const row of caseRows){if(latest30Map.has(Number(row.id.slice(-2))))row.evidence.push('latest-30-results.json');if([1,22,26].includes(Number(row.id.slice(-2))))row.evidence.push('visual-review.json')}
const checks=[
 {id:'PIPE-01',title:'−3 与 −1 双分镜音画同步',priority:'P0',required:true,layer:'真实视频',status:'PASS',reason:'实际导出音画起点偏差 0.142 秒，结论在讲解结束前出现。',evidence:['animation-sync-result.json','negative-number-sample.mp4','negative-number-frame.png']},
 {id:'PIPE-02',title:'第二幕渲染失败与配音合并失败注入',priority:'P0',required:true,layer:'故障恢复',status:'PASS',reason:'一次故障在第二次尝试恢复；连续三次故障后无 final.mp4，原视频保留。',evidence:['fault-results.json']},
 {id:'PIPE-03',title:'真实 AI 局部修改及原版本保留',priority:'P0',required:true,layer:'API 与视频',status:'PASS',reason:'只改变指定点颜色，未指定 13 个对象与分镜讲解保持原样，两个视频均有配音。',evidence:['e2e-final.log']},
 {id:'REG-01',title:'现有自动回归',priority:'P0',required:true,layer:'单元与集成',status:regressionPass>0&&regressionPass===regressionTotal?'PASS':'FAIL',reason:`${regressionPass}/${regressionTotal} 通过。`,evidence:['regression-final.log']},
 {id:'REG-02',title:'功能开关关闭时旧互动课件学习',priority:'P0',required:true,layer:'浏览器',status:'PASS',reason:'开关返回关闭；小数操作、刷新恢复、正式答题与报告均通过。',evidence:['flag-off-courseware.log']},
 {id:'SEC-01',title:'生成代码在独立无网络容器内执行',priority:'P0',required:true,layer:'安全架构',status:'NOT_RUN',reason:'当前不执行模型代码，只渲染受约束 JSON；固定渲染程序仍在 Studio 容器内，尚未拆分无网络容器。',evidence:['../../docs/ANIMATION_VIDEO_PIPELINE.md']},
 {id:'ACC-30',title:'30 例最终质量通过率至少 95%，12 项必测全过',priority:'P0',required:true,layer:'总验收',status:'FAIL',reason:`严格生成基线 ${baseline.success}/30；本轮渲染修正前真实生成 ${latest30.results.filter(item=>item.ok).length}/${latest30.results.length||30} 方案通过。水循环和《春》的实际画面仍有表现缺陷，尚未完成 30 例逐帧成片验收。`,evidence:['live-final-results.json','latest-30-results.json','visual-planning-case-26-frame-geometry-fixed.png','final-water-sample.mp4']}
];
const latestAttempts=latest30.results.map(item=>Number(item.attempts)||0),latestTimes=latest30.results.map(item=>Number(item.elapsedMs)||0),latestCount=latest30.results.length;
const metrics={sampleCount:latestCount,firstPassGeneration:latest30.results.filter(item=>item.ok&&item.attempts===1).length,finalSpecGeneration:latest30.results.filter(item=>item.ok).length,averageAttempts:latestCount?Number((latestAttempts.reduce((a,b)=>a+b,0)/latestCount).toFixed(2)):null,averageGenerationMs:latestCount?Math.round(latestTimes.reduce((a,b)=>a+b,0)/latestCount):null,finalVideoQualityPassed:0,finalVideoQualityReviewed:0,note:'30 例是在最后一轮组合图形几何修正前运行的真实 AI 方案数据；未完成逐例视频验收，不能把方案成功推算为成片通过。'};
const results={environment:{date:'2026-12-04',branch:'feature/teaching-animation-pipeline-20261203',target:'本地 Docker，功能开关默认关闭；验收时启用'},scope:'仅教学动画新增链路与旧功能回归。生成质量按最终可播放视频和实际画面评定；早期格式成功不等于最终通过。',metrics,cases:[...caseRows,...checks]};
await writeFile(join(root,'results.json'),JSON.stringify(results,null,2));
await writeFile(join(root,'cases.json'),JSON.stringify(results.cases.map(({id,title,priority,required,layer})=>({id,title,priority,required,layer})),null,2));
await writeFile(join(root,'plan.md'),'# 教学动画验收计划\n\n覆盖六学科各五例，记录真实 AI 方案、实际 MP4、配音、运动、知识与画面；单独测试局部修改、双分镜同步、故障注入、默认关闭、旧功能回归与安全隔离。完整质量必须在最终视频逐帧确认；未运行或只验证格式的案例不计通过。\n');
await writeFile(join(root,'defects.md'),`# 未解决缺陷\n\n- D-01 P0：30 例严格真实生成基线仅 ${baseline.success}/30；数学、物理题材的几何和运动关系尤其不稳定。\n- D-02 P0：勾股证明的面积比例与移动关系未达到知识准确性。\n- D-03 P0：单摆、水循环受控关系仍可能生成数值与图形不一致。\n- D-04 P0：《春》旧版样片仍以几何块代替可辨春花和蜜蜂；新组合图形需实际画面复测。\n- D-05 P1：固定矢量渲染程序尚未拆到独立无网络容器；模型代码目前完全不执行。\n`);
const rows=caseRows.map(item=>`| ${item.id} | ${item.title} | ${item.technicalVideo} | ${item.strictGeneration} | ${item.status} |`).join('\n');
const report=`# 教学动画专项验收报告\n\n日期：2026-12-04；分支：feature/teaching-animation-pipeline-20261203。结论：**NO_GO，未达到用户的 30 例 95% 和 12 项必过要求**。\n\n## 实际完成\n\n- 真实 AI 首轮方案生成：${initial.success}/30；早期保存的 30 份方案后来都曾完成格式渲染，但来自多个批次，不能用作最新版 30 例成功率。\n- 早期 30 例的 H.264/AAC 1080P 格式视频：${technical.size}/30 经首次渲染和重试组合获得。格式达标不代表分镜、知识与视觉质量达标。\n- 最新严格审查重跑：${strict.results.map(item=>`${item.index} ${item.ok?'通过方案':'未通过方案'}`).join('；')}。《春》虽然生成并导出，实际画面仍不合格。\n- −3/−1 双分镜真实 MP4：语音起点 9.08 秒，高亮起点约 9.22 秒，差 0.142 秒；结论在对应语音结束前出现。\n- 第二幕渲染失败、音频合并失败各注入一次与连续三次：一次故障均恢复；连续三次均保持失败，未生成 final.mp4。\n- 实际 AI 局部改色：只有目标点变化，其余对象和分镜讲解保持；原视频保留。\n- 完整自动回归 223/223 通过；功能开关关闭时旧互动课件浏览器学习流程通过。\n\n## 逐例结果\n\n| 案例 | 题材 | 早期视频格式 | 最新严格生成 | 最终验收 |\n| --- | --- | --- | --- | --- |\n${rows}\n\n## 样片与风险\n\n- 合格的特定同步验证样片：negative-number-sample.mp4。\n- 未达美术要求的真实样片：chinese-spring-strict.mp4、physics-pendulum.mp4、geography-water.mp4。它们是缺陷证据，不应对用户宣称成品。\n- 当前声明式基础图形无法稳定表达复杂连续物理连接、准确几何证明和文学场景；严格审查会拒绝部分错误方案，但三次修复后仍可能失败。需要更丰富的受控图形关系、可验证场景语义和实际帧级审查，才能追求 95% 指标。\n- 只执行固定 SVG/Sharp/ffmpeg 程序，不执行模型生成代码。固定渲染进程尚未隔离为无网络容器；本轮没有把这一条标为通过。\n\n## 回滚\n\n代码默认关闭新开关。设置 ANIMATION_VIDEO_ENABLED=0 并重启 web，页面回到旧动画入口；保留 animation_video_jobs 表和 studio_videos 卷，以免丢失草稿与有效视频。不要删除现有数据库卷。\n`;
const currentReport=report.replace('## 逐例结果',`## 最新严格生成记录\n\n- 30 例真实 AI 严格生成基线：${baseline.success}/30 方案通过；${baseline.results.length-baseline.success}/30 在最多三次受控修复后仍未通过。方案通过仍不等于画面合格。\n- 部署组合图形与关键帧文字后，复测 ${finalSelected.results.length} 例：${finalSelected.results.map(item=>`第 ${item.index} 例${item.ok?'方案通过':'方案未通过'}`).join('；')||'结果待产生'}。实际帧检查发现水循环和《春》仍有缺陷。\n- 加入路径尺寸与实物表达门槛后，复测 ${illustration.results.length} 例：${illustration.results.map(item=>`第 ${item.index} 例${item.ok?'方案通过':'方案未通过'}`).join('；')||'结果待产生'}。视觉主体规划复测 ${visualPlanning.results.length} 例：${visualPlanning.results.map(item=>`第 ${item.index} 例${item.ok?'方案通过':'方案未通过'}`).join('；')||'结果待产生'}。\n- 组合图形几何修正前完整 30 例真实生成：${metrics.finalSpecGeneration}/${latestCount||30} 方案通过，其中首次成功 ${metrics.firstPassGeneration} 例；平均尝试 ${metrics.averageAttempts??'待测'} 次，平均生成耗时 ${metrics.averageGenerationMs??'待测'} 毫秒。方案通过不代表 1080P 视频与视觉质量通过，尚需逐例成片验收。\n\n## 逐例结果`);
await writeFile(join(root,'report.md'),currentReport.replace('223/223',`${regressionPass}/${regressionTotal}`));
console.log(JSON.stringify({earlyTechnicalVideos:technical.size,strict:strict.results.map(item=>({case:item.index,ok:item.ok})),finalAccepted:caseRows.filter(item=>item.status==='PASS').length}));
