import {test} from 'node:test';
import assert from 'node:assert/strict';
import {creditedSeconds,sessionStatus,timeConfig} from '../build/session-reliability.js';
import {readFileSync} from 'node:fs';
import Ajv from 'ajv';
test('有效时间仅认可前后可见且有服务端活动证据的有界区间',()=>{
  const now=Date.now(),base={heartbeat_visible:true,last_heartbeat_at:new Date(now-1000),last_activity_at:new Date(now-1000)};
  assert.equal(creditedSeconds(base,now,true),1);
  assert.equal(creditedSeconds(base,now,false),0);
  assert.equal(creditedSeconds({...base,heartbeat_visible:false},now,true),0);
  assert.equal(creditedSeconds({...base,last_activity_at:new Date(now-(timeConfig.idleSeconds+10)*1000)},now,true),0);
  assert.equal(creditedSeconds({...base,last_heartbeat_at:new Date(now-(timeConfig.maxIntervalSeconds+1)*1000)},now,true),0);
  assert.equal(creditedSeconds(base,now-2000,true),0);
});
test('完成、取消与过期状态不重写原始记录',()=>{
  const started_at=new Date();assert.equal(sessionStatus({started_at}),'learning');
  assert.equal(sessionStatus({started_at,completed_at:new Date()}),'completed');
  assert.equal(sessionStatus({started_at,cancelled_at:new Date()}),'cancelled');
  assert.equal(sessionStatus({started_at:new Date(Date.now()-8*86400000)}),'expired');
});
test('V061 可选字段兼容缺省学习与未知时间，恢复必须指定原会话',()=>{
 const validate=new Ajv({strict:false}).compile(JSON.parse(readFileSync(new URL('../docs/integration-v061.schema.json',import.meta.url),'utf8')));
 assert.equal(validate({}),true);
 assert.equal(validate({purpose:'resume'}),false);
 assert.equal(validate({purpose:'report',sessionId:'12345678-1234-4234-8234-123456789012'}),true);
 assert.equal(validate({learning_time:{source:'lumate_studio',session_id:'test',active_seconds:null,method:'unknown',unit:'seconds'}}),true);
 assert.equal(validate({learning_time:{source:'lumate_studio',session_id:'test',active_seconds:-1,method:'server_activity_window_v1',unit:'seconds'}}),false);
});
