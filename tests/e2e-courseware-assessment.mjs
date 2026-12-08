import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {request} from 'playwright';
import {evalExpr,signOf} from '../build/graphic-engine.js';
import {localAdminSession,localOrigin as origin} from './helpers/local-docker.mjs';
const out='qa-artifacts/20261130-courseware/assessment';await mkdir(out,{recursive:true});const auth=localAdminSession(),api=await request.newContext({baseURL:origin,extraHTTPHeaders:{Cookie:'studio_session='+auth.token,'X-CSRF-Token':auth.csrf}}),results=[];
const cases=JSON.parse(await readFile('qa-artifacts/20261130-courseware/experience-layout/results.json','utf8'));
try{for(const example of cases){const r=await api.get('/api/creation/projects/'+example.projectId);assert.ok(r.ok());const data=await r.json(),asset=data.versions.find(v=>v.version===data.project.current_version).definition;if(!asset.definition.courseware)continue;
 for(const task of asset.definition.board.tasks){const values=Object.fromEntries(Object.entries(asset.definition.parameters).map(([k,p])=>[k,p.default]));for(const[k,p]of Object.entries(task.ready||{}))values[k]=Math.max(p.min,Math.min(p.max,values[k]));const value=evalExpr(task.value,values),expected=task.kind==='number'?String(value):task.kind==='choice'?task.answer:task.kind==='compare'?(value>evalExpr(task.right,values)?'大于':value<evalExpr(task.right,values)?'小于':'等于'):({positive:'正数',negative:'负数',zero:'0'})[signOf(value)],wrong=task.kind==='number'?String(value+1):task.kind==='choice'?task.choices.find(x=>x!==expected):(task.kind==='compare'?['大于','等于','小于']:['正数','负数','0']).find(x=>x!==expected);
 for(const[answer,status]of[[expected,'correct'],[wrong,'incorrect']]){const response=await api.post('/api/creation/projects/'+example.projectId+'/preview/evaluate',{data:{...values,taskId:task.id,answer}});assert.ok(response.ok());assert.equal((await response.json()).result,status)}results.push({case:example.name,task:task.id,version:data.project.current_version,correct:true,incorrect:true});}
 }
 await writeFile(out+'/results.json',JSON.stringify(results,null,2));console.log('PASS '+results.length+' saved tasks, '+results.length*2+' correct/incorrect API assertions');
}finally{await api.dispose();auth.cleanup()}
