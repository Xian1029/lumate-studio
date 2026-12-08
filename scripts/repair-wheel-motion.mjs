// Targeted local repair. Creates a new immutable version; leaves published assets untouched.
import {execFileSync} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {verifyCoursewareModule} from '../build/courseware-validation.js';
import {validateAsset} from '../build/asset-schema.js';
const id=process.env.WHEEL_PROJECT_ID||'7dd5ccad-09da-413f-aa9f-4adc4352125a',out='output/playwright/wheel-motion-20261130';await mkdir(out,{recursive:true});
function sql(query,values=[]){return JSON.parse(execFileSync('docker',['exec','-i','lumate-studio-web-1','node','--input-type=module'],{encoding:'utf8',input:"import pg from 'pg';const db=new pg.Pool({connectionString:process.env.DATABASE_URL});console.log(JSON.stringify((await db.query("+JSON.stringify(query)+','+JSON.stringify(values)+")).rows));await db.end();"}))}
const record=sql('SELECT p.*,v.definition FROM creation_projects p JOIN creation_versions v ON v.project_id=p.id AND v.version=p.current_version WHERE p.id=$1 AND p.deleted_at IS NULL',[id])[0];if(!record)throw Error('Target work missing');
const asset=structuredClone(record.definition),module=asset.definition.courseware.modules[0];
if(module.js.includes('Studio.animate(')){if(module.js.includes('let angle=0,pending=null,batch=null')){const prior=sql('SELECT definition FROM creation_versions WHERE project_id=$1 AND version=$2',[id,2])[0];if(!prior)throw Error('Original wheel version missing');module.js=prior.definition.definition.courseware.modules[0].js}else{console.log('Wheel motion already present; no new version created');process.exit(0)}}
const start=module.js.indexOf('function doSpin(count)'),end=module.js.indexOf("Studio.on('input'");if(start<0||end<start||!module.js.includes('buildWheelSVG'))throw Error('Unexpected wheel module; not modified');
let prefix=module.js.slice(0,start).replace('let angle=0,pending=null,batch=null;','');
let js=prefix.replace('const state = Studio.state;','const state = Studio.state;\nlet wheelAngle=0,pending=null,batch=null;');
const chartStart=js.indexOf('function buildChartSVG');const wheel=js.slice(0,chartStart).replace('<svg viewBox="0 0 200 200"','<svg data-motion="wheel" style="transform:rotate(${wheelAngle}deg)" viewBox="0 0 200 200"').replaceAll('fill="#00b894"','data-wheel-color="green" fill="#00b894"').replaceAll('fill="#e17055"','data-wheel-color="red" fill="#e17055"').replace('<circle cx="${cx}" cy="${cy}" r="8"','<circle cx="${cx}" cy="${cy-r+7}" r="3" fill="white" stroke="#4b3fbf" stroke-width="1"/><circle cx="${cx}" cy="${cy}" r="8"');js=wheel+js.slice(chartStart);
module.css+='\n.main-grid{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.main-grid>*{min-width:0}.wheel-wrap{width:min(100%,280px)}.wheel-wrap svg{max-width:100%}@media(max-width:640px){.main-grid{grid-template-columns:minmax(0,1fr)}.main-grid,.main-grid>*,.stats-section,.wheel-section,.chart-section,.chart-area{min-width:0;width:100%;max-width:100%}.stat-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.compare-item{min-width:0}}';
js=js.replace('const lastText = state.lastResult','const lastText = batch ? "转动中…" : state.lastResult').replaceAll('state.trials >= maxTrials;','state.trials >= maxTrials || !!batch;');
js=js.replace('<div class="wheel-wrap">','<div class="wheel-wrap" data-wheel-frame aria-busy="${!!batch}">').replace('<div class="pointer"></div>','<div class="pointer" data-wheel-pointer aria-label="固定指针"></div>').replace('<span id="ratioLabel">','<span id="ratioLabel" data-wheel-ratio="${state.greenRatio}">').replace('aria-label="绿色扇区占比" />','aria-label="绿色扇区占比" ${batch ? "disabled" : ""} />').replace('>转动一次</button>','>${batch ? "转动中…" : "转动一次"}</button>').replace('>连续转动10次</button>','>${batch && batch.total > 1 ? "连转 " + (batch.done+1) + "/" + batch.total : "连续转动10次"}</button>').replace('id="lastResult">','id="lastResult" data-wheel-result="${state.trials ? state.lastResult===1 ? "green" : "red" : "none"}" aria-live="polite">').replace('id="trialsVal">','id="trialsVal" data-wheel-trials>');
js+=`
function cancelBatch(){pending=null;batch=null;Studio.cancelAnimation('wheel')}
function nextSpin(){
 if(!batch)return;
 const p=getProb(),sample=Studio.math.wheelSpin([p,1-p],Math.random(),wheelAngle,batch.total===1?3:2);
 pending=sample;render();pending.request=Studio.animate('wheel',wheelAngle,sample.to,batch.total===1?1000:320);
}
function doSpin(count){
 if(batch)return;
 const total=Math.min(count,200-state.trials);
 if(total<=0){Studio.set({notice:'已达到最大试验次数200次，请清零后重试'});render();return}
 batch={total,left:total,done:0};nextSpin();
}
Studio.on('animationend',e=>{
 if(!pending||e.request!==pending.request)return;
 if(e.cancelled){pending=null;batch=null;render();return}
 const samples=[pending];wheelAngle=pending.angle;pending=null;
 if(e.reducedMotion){for(let i=1;i<batch.left;i++){const p=getProb(),s=Studio.math.wheelSpin([p,1-p],Math.random(),wheelAngle,2);samples.push(s);wheelAngle=s.angle}}
 const trials=state.trials+samples.length,greenCount=state.greenCount+samples.filter(s=>s.index===0).length,lastResult=samples[samples.length-1].index===0?1:0;
 batch.left-=samples.length;batch.done+=samples.length;
 const patch={trials,greenCount,lastResult,notice:''};
 if(batch.left===0){const batches=(state.batches||[]).slice();batches.push({trials,green:greenCount,freq:greenCount/trials});patch.batches=batches.slice(-20)}
 Studio.set(patch);
 if(batch.left>0)nextSpin();else{batch=null;render()}
});
Studio.on('input',e=>{
 if(e.id==='greenRatio'){cancelBatch();wheelAngle=0;const val=Math.max(0,Math.min(100,parseInt(e.value,10)||0));Studio.set({greenRatio:val,trials:0,greenCount:0,lastResult:0,batches:[],notice:'概率已改变，开始新一组试验'});render()}
});
Studio.on('action',e=>{
 if(e.id==='spin1')doSpin(1);else if(e.id==='spin10')doSpin(10);else if(e.id==='reset'){cancelBatch();wheelAngle=0;Studio.set({trials:0,greenCount:0,lastResult:0,batches:[],notice:''});render()}
});
render();
`;
module.js=js;const validated=validateAsset(asset);if(!validated.ok)throw Error('Asset validation: '+JSON.stringify(validated.errors));
const result=await verifyCoursewareModule(module,asset.definition.parameters,{motion:true});asset.definition.courseware.verification={static:true,browser:true,checkedAt:new Date().toISOString(),checks:result.checks};await writeFile(out+'/candidate.json',JSON.stringify(asset,null,2));
if(!process.argv.includes('--apply')){console.log(JSON.stringify({verified:result,apply:false}));process.exit(0)}
const change='人工修复：增加减速旋转、连续转动、停位与随机结果一致、清零中断及减少动态效果支持';
const input="import pg from 'pg';import{randomUUID}from'node:crypto';const db=new pg.Pool({connectionString:process.env.DATABASE_URL}),c=await db.connect();try{await c.query('BEGIN');const p=(await c.query('SELECT current_version,status FROM creation_projects WHERE id=$1 FOR UPDATE',"+JSON.stringify([id])+")).rows[0];if(p.current_version!=="+record.current_version+"||p.status==='UNDER_REVIEW')throw Error('Version changed or under review');await c.query('INSERT INTO creation_versions(project_id,version,parent_version,definition,change_summary,creation_source) VALUES($1,$2,$3,$4,$5,$6)',"+JSON.stringify([id,record.current_version+1,record.current_version,JSON.stringify(asset),change,record.creation_source])+");await c.query(\"UPDATE creation_projects SET current_version=$2,status='PREVIEW_READY',updated_at=now() WHERE id=$1\","+JSON.stringify([id,record.current_version+1])+");await c.query('INSERT INTO audit_logs(id,actor_id,action,target_id) VALUES($1,NULL,$2,$3)',[randomUUID(),'creation.motion_repair',"+JSON.stringify(id)+"]);await c.query('COMMIT');console.log(JSON.stringify({version:"+(record.current_version+1)+",previousVersion:"+record.current_version+",publishedUnchanged:true}));}catch(e){await c.query('ROLLBACK');throw e}finally{c.release();await db.end()}";
const saved=JSON.parse(execFileSync('docker',['exec','-i','lumate-studio-web-1','node','--input-type=module'],{input,encoding:'utf8'}));await writeFile(out+'/repair.json',JSON.stringify(saved,null,2));console.log(JSON.stringify(saved));
