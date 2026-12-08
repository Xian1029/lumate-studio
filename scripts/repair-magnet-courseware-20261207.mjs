// One-time, versioned repair for the saved magnet lesson. No external AI call.
// Dry run by default; --apply writes only if version 2 still matches.
import pg from 'pg';
import {validateAsset} from '../build/asset-schema.js';
import {verifyCoursewareModule} from '../build/courseware-validation.js';

const id='64f8b407-cb02-48cd-bef2-e27b57061612';
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL});
const client=await pool.connect();
try{
 await client.query('BEGIN');
 const r=await client.query('SELECT p.current_version,p.status,v.definition FROM creation_projects p JOIN creation_versions v ON v.project_id=p.id AND v.version=p.current_version WHERE p.id=$1 FOR UPDATE OF p',[id]);
 if(r.rows.length!==1||r.rows[0].current_version!==2||r.rows[0].status!=='PREVIEW_READY')throw Error('作品版本或状态已变化，停止修复');
 const asset=structuredClone(r.rows[0].definition),tasks=asset.definition.board.tasks,module=asset.definition.courseware.modules[0];
 if(tasks.length!==3||module.id!=='module1'||!module.js.includes('任务1：吸引3个物体')||!module.js.includes('任务3：测试磁极3次'))throw Error('作品内容与预期不一致，停止修复');
 const makeChoice=(old,prompt,choices,answer,explanation,ready)=>({id:old.id,kind:'choice',prompt,choices,answer,explanation,value:0,ready});
 asset.definition.board.tasks=[
  makeChoice(tasks[0],'拖动磁铁分别靠近铁钉、铜钥匙和塑料尺。哪种物体会被磁铁吸引？',['铁钉','铜钥匙','塑料尺'],'铁钉','铁是铁磁性材料；铜和塑料通常不会被普通磁铁吸引。',{attractedCount:{min:1,max:3}}),
  makeChoice(tasks[1],'让两块磁铁的同名磁极相对，观察到什么现象？',['相互排斥','相互吸引','没有变化'],'相互排斥','同名磁极相互排斥；异名磁极相互吸引。',{repelCount:{min:1,max:2}}),
  makeChoice(tasks[2],'主磁铁两端标有 N 和 S，这两个位置称为什么？',['磁极','磁铁的中点','电极'],'磁极','N 极和 S 极位于磁铁两端，称为磁极。',{poleTestCount:{min:1,max:3}})
 ];
 asset.definition.learning_tasks=asset.definition.board.tasks.map(t=>t.prompt);
 module.js=module.js.replace(/\n\s*const task1Ready = attracted >= 3;\n\s*const task2Ready = repel >= 2;\n\s*const task3Ready = poleTest >= 3;\n/,'\n');
 const panel=/\n\s*<div class="task-panel">[\s\S]*?<\/div>\n\s*`;\n/;
 if(!panel.test(module.js))throw Error('未定位到模块内的伪任务面板');
 module.js=module.js.replace(panel,'\n  `;\n');
 module.js=module.js.replace("feedback = '用磁铁的一端靠近铁钉，铁钉被吸引了！磁极磁力最强。';","feedback = 'N 和 S 是磁铁的两个磁极。比较磁力强弱需要分别测试两端和中间。';");
 module.js=module.js.replace("feedback = '已经测试3次了，磁极磁力最强！';","feedback = '已经观察磁极。继续比较不同位置，或重置后重新探索。';");
 module.css=module.css.replace(/\.task-panel\{[^}]*\}\.task-panel p\{[^}]*\}\.task-panel \.done\{[^}]*\}/,'')+'#app{margin-inline:auto;}';
 const valid=validateAsset(asset);if(!valid.ok)throw Error('作品结构验收失败：'+valid.error);
 const verified=await verifyCoursewareModule(module,asset.definition.parameters,{sourceContract:true,objectDrag:true,tasks:asset.definition.board.tasks});
 if(verified.checks<3)throw Error('交互浏览器验收不足');
 if(process.argv.includes('--apply')){
  await client.query('INSERT INTO creation_versions(project_id,version,parent_version,definition,change_summary,creation_source) VALUES($1,3,2,$2,$3,$4)',[id,JSON.stringify(asset),'修正磁铁知识任务，移除重复的本地完成面板，并保留原有交互','AI']);
  await client.query('UPDATE creation_projects SET current_version=3 WHERE id=$1 AND current_version=2',[id]);
  await client.query('COMMIT');
  console.log(JSON.stringify({project:id,version:3,checks:verified.checks,applied:true}));
 }else{await client.query('ROLLBACK');console.log(JSON.stringify({project:id,fromVersion:2,checks:verified.checks,readyToApply:true}));}
}catch(error){await client.query('ROLLBACK');console.error(error);process.exitCode=1}finally{client.release();await pool.end()}
