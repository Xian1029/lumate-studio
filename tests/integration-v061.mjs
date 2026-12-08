import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {request} from 'playwright';
import {setup,db,base,sha,json,launchBody} from './support-v061.mjs';
const c=await setup(),service=await request.newContext(),users=[];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function issue(subject,extra={}){return json(service,'/integrations/v1/launches','POST',launchBody(subject,extra),c.headers)}
async function exchange(code){const ctx=await request.newContext({extraHTTPHeaders:{origin:base}});users.push(ctx);const r=await ctx.post(base+'/api/integrations/v1/launches/exchange',{form:{code},maxRedirects:0});return {ctx,r}}
try{
 const first=await issue('alice');assert.equal(first.status,201);const a=await exchange(first.data.launch_code);assert.equal(a.r.status(),303);const id=a.r.headers().location.split('#session/')[1];
 const me=(await json(a.ctx,'/auth/me')).data,writer='writer-'+randomUUID(),h={'x-csrf-token':me.csrfToken,'x-learning-writer':writer};
 let event=await json(a.ctx,`/learning/sessions/${id}/events`,'POST',{eventKey:'first-event',type:'prediction_submitted',payload:{a:1,b:2,c:2,d:2,prediction:'右边更大'},expectedRevision:0},h);assert.equal(event.status,202);
 const query='/integrations/v1/learning-sessions?externalUserId=alice&externalCourseId=course&status=learning';
 let list=await json(service,query,'GET',undefined,c.headers);assert.equal(list.data.total,1);assert.equal(list.data.items[0].session_id,id);assert.deepEqual(list.data.items[0].completed_tasks,['same_denominator']);
 assert.equal((await json(a.ctx,query+'&integrationClientId='+c.id)).status,403,'浏览器不得自报外部主体');
 const duplicate=await json(a.ctx,`/learning/sessions/${id}/events`,'POST',{eventKey:'first-event',type:'prediction_submitted',payload:{}},h);assert.equal(duplicate.data.duplicate,true);
 const conflict=await json(a.ctx,`/learning/sessions/${id}/events`,'POST',{eventKey:'other-event',type:'parameter_changed',payload:{a:3},expectedRevision:1},{...h,'x-learning-writer':'competing-writer'});assert.equal(conflict.status,409);
 assert.equal((await json(a.ctx,`/learning/sessions/${id}/events`,'POST',{eventKey:'stale-event',type:'parameter_changed',payload:{a:3},expectedRevision:0},h)).status,409);
 const beatPath=`/learning/sessions/${id}/heartbeat`,beat=(key,visible=true,extra={})=>json(a.ctx,beatPath,'POST',{heartbeatKey:key,visible,duration_seconds:999999,...extra},h);
 await beat('heartbeat-001');await sleep(1100);
 const parallel=await Promise.all([beat('heartbeat-002'),beat('heartbeat-002')]);assert.ok(parallel.some(x=>x.data.duplicate));
 let seconds=Number((await db.query('SELECT active_seconds FROM learning_sessions WHERE id=$1',[id])).rows[0].active_seconds);assert.ok(seconds>=1&&seconds<2.5);
 await beat('heartbeat-hidden',false);await sleep(1100);await beat('heartbeat-visible');let after=Number((await db.query('SELECT active_seconds FROM learning_sessions WHERE id=$1',[id])).rows[0].active_seconds);assert.equal(after,seconds);
 await sleep(3400);await beat('heartbeat-network');assert.equal(Number((await db.query('SELECT active_seconds FROM learning_sessions WHERE id=$1',[id])).rows[0].active_seconds),seconds);
 const resumed=await issue('alice',{purpose:'resume',sessionId:id,assetVersion:1});assert.equal(resumed.status,201);const second=await exchange(resumed.data.launch_code);assert.equal(second.r.status(),303);assert.equal(second.r.headers().location,'/#session/'+id);
 assert.equal((await db.query('SELECT count(*)::int n FROM learning_sessions WHERE id=$1',[id])).rows[0].n,1);
 const state=(await json(second.ctx,`/learning/sessions/${id}/context`)).data;assert.equal(state.current_parameters.a,1);assert.ok(state.task_progress.completed.includes('same_denominator'));
 const me2=(await json(second.ctx,'/auth/me')).data,h2={'x-csrf-token':me2.csrfToken,'x-learning-writer':'second-writer'};
 await sleep(3100);
 event=await json(second.ctx,`/learning/sessions/${id}/events`,'POST',{eventKey:'second-event',type:'prediction_submitted',payload:{a:1,b:2,c:2,d:3,prediction:'右边更大'},expectedRevision:1},h2);assert.equal(event.status,202);
 const completed=await json(second.ctx,`/learning/sessions/${id}/complete`,'POST',{expectedRevision:2},h2);assert.equal(completed.status,200);assert.equal(completed.data.rule.taskCompleted,true);
 const snapshot=(await db.query('SELECT active_seconds,revision FROM learning_sessions WHERE id=$1',[id])).rows[0];
 assert.equal((await json(second.ctx,beatPath,'POST',{heartbeatKey:'ended-heartbeat',visible:true},h2)).status,409);
 const reportCode=await issue('alice',{purpose:'report',sessionId:id,assetVersion:1});assert.equal(reportCode.status,201);const history=await exchange(reportCode.data.launch_code);assert.equal(history.r.headers().location,'/#report/'+id);
 const report=await json(history.ctx,`/learning/sessions/${id}/report`);assert.equal(report.status,200);assert.equal(report.data.result.rule.completedTasks.length,2);
 const hm=(await json(history.ctx,'/auth/me')).data;
 assert.equal((await json(history.ctx,beatPath,'POST',{heartbeatKey:'report-heartbeat',visible:true},{'x-csrf-token':hm.csrfToken})).status,403);
 assert.equal((await json(history.ctx,'/learning/sessions')).status,403);
 assert.equal((await exchange(reportCode.data.launch_code)).r.status(),410);
 assert.equal((await issue('mallory',{purpose:'report',sessionId:id,assetVersion:1})).status,403);
 const old=await issue('alice',{purpose:'report',sessionId:id});await db.query("UPDATE integration_launch_codes SET expires_at=now()-interval '1 second' WHERE code_hash=$1",[sha(old.data.launch_code)]);assert.equal((await exchange(old.data.launch_code)).r.status(),410);
 await db.query("UPDATE assets SET status='withdrawn' WHERE id='11111111-1111-4111-8111-111111111111'");
 try{assert.equal((await issue('alice',{purpose:'report',sessionId:id})).status,201);assert.equal((await issue('alice',{purpose:'resume',sessionId:id})).status,409)}finally{await db.query("UPDATE assets SET status='published' WHERE id='11111111-1111-4111-8111-111111111111'")}
 const payload=(await db.query('SELECT payload FROM outbound_integration_events WHERE studio_session_id=$1',[id])).rows[0].payload;
 assert.equal(payload.event_version,1);assert.ok(!('active_seconds' in payload));assert.equal(payload.evidence_summary.learning_time.source,'lumate_studio');assert.equal(payload.evidence_summary.learning_time.active_seconds,Math.floor(snapshot.active_seconds));
 assert.deepEqual((await db.query('SELECT active_seconds,revision FROM learning_sessions WHERE id=$1',[id])).rows[0],snapshot);
 const expired=await issue('bob'),eb=await exchange(expired.data.launch_code),expiredId=eb.r.headers().location.split('#session/')[1];await db.query("UPDATE learning_sessions SET started_at=now()-interval '8 days' WHERE id=$1",[expiredId]);
 assert.equal((await issue('bob',{purpose:'resume',sessionId:expiredId})).status,409);assert.equal((await issue('bob',{purpose:'report',sessionId:expiredId})).status,201);
 const revoked=await issue('alice',{purpose:'report',sessionId:id});assert.equal((await json(service,'/integrations/v1/access/revoke','POST',{externalUserId:'alice',externalCourseId:'course'},c.headers)).status,200);
 assert.equal((await exchange(revoked.data.launch_code)).r.status(),403);assert.equal((await issue('alice',{purpose:'report',sessionId:id})).status,403);
 assert.equal((await json(history.ctx,`/learning/sessions/${id}/report`)).status,403,'已有只读报告授权也应响应撤权');
 const cancelled=await issue('cancel-user'),cc=await exchange(cancelled.data.launch_code),cid=cc.r.headers().location.split('#session/')[1],cm=(await json(cc.ctx,'/auth/me')).data;
 assert.equal((await json(cc.ctx,`/learning/sessions/${cid}/cancel`,'POST',{}, {'x-csrf-token':cm.csrfToken})).status,200);
 assert.equal((await issue('cancel-user',{purpose:'resume',sessionId:cid})).status,409);
 assert.equal((await issue('cancel-user',{purpose:'report',sessionId:cid})).status,201);
 const bobId=(await json(eb.ctx,'/auth/me')).data.id;await db.query('UPDATE users SET active=false WHERE id=$1',[bobId]);assert.equal((await issue('bob',{purpose:'report',sessionId:expiredId})).status,403);
 await db.query("UPDATE external_identity_links SET link_status='revoked' WHERE provider_id=$1 AND external_subject='cancel-user'",[c.id]);assert.equal((await issue('cancel-user',{purpose:'report',sessionId:cid})).status,403);
 console.log('PASS V061: 会话查询/复用/任务恢复、对象权限、租约竞争、版本冲突、心跳并发去重、后台/断网不累计、报告只读跨浏览器、过期/下架/撤权/停用、v1 兼容');
}finally{for(const ctx of users)await ctx.dispose();await service.dispose();await db.end()}
