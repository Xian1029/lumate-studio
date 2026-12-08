// Exercises the deployed task-edit route against a disposable copy of an
// existing locally generated courseware project. No learner data is changed.
import assert from 'node:assert/strict';
import {request} from 'playwright';
import {localAdminSession,localOrigin} from './helpers/local-docker.mjs';

const auth=localAdminSession();
const api=await request.newContext({baseURL:localOrigin,extraHTTPHeaders:{Cookie:`studio_session=${auth.token}`,'X-CSRF-Token':auth.csrf}});
let copyId;
async function call(path,method='GET',data){const response=await api.fetch('/api'+path,{method,data,timeout:30000});const body=await response.json();assert.ok(response.ok(),`${response.status()}: ${body.error||'请求失败'}`);return body}
try{
 const listing=await call('/creation/projects');let original;
 for(const item of listing.items){if(!item.current_version||item.status==='GENERATING')continue;const detail=await call('/creation/projects/'+item.id);const asset=detail.versions.find(v=>v.version===detail.project.current_version)?.definition;if(asset?.definition?.courseware&&asset.definition.board.tasks.length>=2){original={id:item.id,asset};break}}
 assert.ok(original,'当前管理账号未找到可复制的多任务互动课件');
 const copy=await call('/creation/projects/'+original.id+'/copy','POST',{});copyId=copy.id;
 const before=await call('/creation/projects/'+copyId),asset=before.versions[0].definition,task=asset.definition.board.tasks[0];
 const instruction=`修改类别：学习任务与反馈\n修改对象：task:${task.id}\n目标：取消任务：${task.prompt}`;
 const changed=await call('/creation/projects/'+copyId+'/modify','POST',{expectedVersion:1,instruction});
 assert.equal(changed.version,2);assert.equal(changed.asset.definition.board.tasks.length,asset.definition.board.tasks.length-1);
 assert.deepEqual(changed.asset.definition.courseware,asset.definition.courseware);
 assert.deepEqual(changed.asset.definition.board.tasks,asset.definition.board.tasks.slice(1));
 const saved=await call('/creation/projects/'+copyId);assert.deepEqual(saved.versions.find(v=>v.version===1).definition,asset);
 assert.deepEqual(saved.versions.find(v=>v.version===2).definition,changed.asset);
 console.log(JSON.stringify({passed:true,sourceProject:original.id,removedTask:task.id,version:2,originalVersionPreserved:true,coursewareUnchanged:true}));
}finally{if(copyId)await api.delete('/api/creation/projects/'+copyId).catch(()=>{});await api.dispose();auth.cleanup()}
