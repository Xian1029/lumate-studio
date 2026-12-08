import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {request} from 'playwright';
import {setup,db,base,json,launchBody} from './support-v061.mjs';
const c=await setup(),api=await request.newContext(),user=await request.newContext({extraHTTPHeaders:{origin:base}});
try{
 const issued=await json(api,'/integrations/v1/launches','POST',launchBody('restart-user'),c.headers),code=issued.data.launch_code;
 const entry=await user.post(base+'/api/integrations/v1/launches/exchange',{form:{code},maxRedirects:0});assert.equal(entry.status(),303);const id=entry.headers().location.split('#session/')[1];
 const me=(await json(user,'/auth/me')).data,h={'x-csrf-token':me.csrfToken,'x-learning-writer':'restart-writer'};
 assert.equal((await json(user,`/learning/sessions/${id}/events`,'POST',{eventKey:'restart-event',type:'prediction_submitted',payload:{a:1,b:2,c:2,d:3,prediction:'右边更大'}},h)).status,202);
 const path=`/learning/sessions/${id}/heartbeat`,beat={heartbeatKey:'restart-heartbeat-001',visible:true};
 await json(user,path,'POST',beat,h);await new Promise(r=>setTimeout(r,1100));beat.heartbeatKey='restart-heartbeat-002';assert.equal((await json(user,path,'POST',beat,h)).status,200);
 const before=(await db.query('SELECT revision,active_seconds,last_activity_at FROM learning_sessions WHERE id=$1',[id])).rows[0];
 execFileSync('docker',['compose','-p','lumate-studio-v061','--env-file','/private/tmp/lumate-studio-v061.env','-f','compose.yaml','-f','/private/tmp/lumate-studio-v061.override.yaml','restart','web'],{stdio:'ignore'});
 for(let i=0;i<30;i++){try{if((await api.get(base+'/health')).ok())break}catch{}await new Promise(r=>setTimeout(r,500))}
 assert.deepEqual((await db.query('SELECT revision,active_seconds,last_activity_at FROM learning_sessions WHERE id=$1',[id])).rows[0],before);
 const duplicate=await json(user,path,'POST',beat,h);assert.equal(duplicate.data.duplicate,true);assert.deepEqual((await db.query('SELECT revision,active_seconds,last_activity_at FROM learning_sessions WHERE id=$1',[id])).rows[0],before);
 assert.equal((await json(user,`/learning/sessions/${id}/complete`,'POST',{},h)).status,200);
 assert.equal((await db.query('SELECT count(*)::int n FROM outbound_integration_events WHERE studio_session_id=$1',[id])).rows[0].n,1);
 console.log('PASS V061 重启: 账号会话、学习事件、revision、有效时间和心跳幂等记录持久化；重启后完成生成唯一事件');
}finally{await api.dispose();await user.dispose();await db.end()}
