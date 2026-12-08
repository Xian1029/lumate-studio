import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {request} from 'playwright';

const env=Object.fromEntries((await readFile('.env.docker.local','utf8')).split('\n').filter(x=>x.includes('=')).map(x=>x.split(/=(.*)/s).slice(0,2)));
const studio='http://127.0.0.1:4320',mock='http://127.0.0.1:4331',basic='Basic '+Buffer.from(`${env.MOCK_CLIENT_ID}:${env.MOCK_CLIENT_SECRET}`).toString('base64');
const path='/api/integrations/v1',ctx=await request.newContext();
const headers={authorization:basic,'x-integration-origin':mock};
const query=new URLSearchParams({externalCourseId:'mock-course-001',externalChapterId:'mock-chapter-001',externalKnowledgePointId:'mock-knowledge-001'});
const launch=async(subject,assetId,extra={})=>ctx.post(studio+path+'/launches',{headers,data:{externalUserId:subject,externalCourseId:'mock-course-001',externalChapterId:'mock-chapter-001',externalKnowledgePointId:'mock-knowledge-001',externalTaskId:'task-'+subject,assetId,returnTarget:mock+'/knowledge',...extra}});
const sql=(query)=>execFileSync('docker',['compose','--env-file','.env.docker.local','exec','-T','db','psql','-U','studio','-d','studio','-Atc',query],{encoding:'utf8'}).trim();
const docker=(...args)=>execFileSync('docker',['compose','--env-file','.env.docker.local','--profile','mock',...args],{stdio:'ignore'});
let mockStopped=false;
try{
  const noAuth=await ctx.get(studio+path+'/assets?'+query);assert.equal(noAuth.status(),401);
  const wrongAuth=await ctx.get(studio+path+'/assets?'+query,{headers:{authorization:'Basic '+Buffer.from(`${env.MOCK_CLIENT_ID}:wrong`).toString('base64')}});assert.equal(wrongAuth.status(),401);
  const assets=await ctx.get(studio+path+'/assets?'+query,{headers});assert.equal(assets.status(),200);
  const list=(await assets.json()).items;assert.ok(list.length>0);const asset=list.find(x=>x.type==='fraction')||list[0];
  const wrongChapter=await ctx.get(studio+path+'/assets?'+new URLSearchParams({...Object.fromEntries(query),externalChapterId:'other'}),{headers});assert.deepEqual((await wrongChapter.json()).items,[]);
  const wrongPoint=await ctx.get(studio+path+'/assets?'+new URLSearchParams({...Object.fromEntries(query),externalKnowledgePointId:'unmapped'}),{headers});assert.deepEqual((await wrongPoint.json()).items,[]);
  const invalidOrigin=await ctx.post(studio+path+'/launches',{headers:{...headers,'x-integration-origin':'https://invalid.example'},data:{externalUserId:'x'}});assert.equal(invalidOrigin.status(),400);
  const invalidReturn=await launch('x',asset.id,{returnTarget:'https://invalid.example/'});assert.equal(invalidReturn.status(),400);
  const invalidChapter=await launch('x',asset.id,{externalChapterId:'other'});assert.equal(invalidChapter.status(),403);
  const wrongVersion=await launch('x',asset.id,{assetVersion:999});assert.equal(wrongVersion.status(),409);
  const malformedEntry=await ctx.get(studio+'/integrations/v1/enter?code=%3Cscript%3E');assert.equal(malformedEntry.status(),400);
  const crossSiteCode=await launch('cross-'+randomUUID(),asset.id);assert.equal(crossSiteCode.status(),201);const crossCode=(await crossSiteCode.json()).launch_code;
  const crossExchange=await ctx.post(studio+path+'/launches/exchange',{form:{code:crossCode},headers:{origin:'https://invalid.example'},maxRedirects:0});assert.equal(crossExchange.status(),403);
  const expiredLaunch=await launch('expired-'+randomUUID(),asset.id);assert.equal(expiredLaunch.status(),201);const expiredCode=(await expiredLaunch.json()).launch_code;
  sql(`UPDATE integration_launch_codes SET expires_at=now()-interval '1 second' WHERE code_hash='${createHash('sha256').update(expiredCode).digest('hex')}'`);
  const expiredExchange=await ctx.post(studio+path+'/launches/exchange',{form:{code:expiredCode},headers:{origin:studio},maxRedirects:0});assert.equal(expiredExchange.status(),410);
  const people=[];
  for(let i=0;i<2;i++){
    const subject='isolation-'+randomUUID(),issued=await launch(subject,asset.id);assert.equal(issued.status(),201);
    const code=(await issued.json()).launch_code,user=await request.newContext({extraHTTPHeaders:{origin:studio}});
    const exchanged=await user.post(studio+path+'/launches/exchange',{form:{code},maxRedirects:0});assert.equal(exchanged.status(),303);
    const id=exchanged.headers().location.split('#session/')[1],me=await (await user.get(studio+'/api/auth/me')).json();assert.ok(me.id);people.push({id,me,user});
  }
  assert.notEqual(people[0].me.id,people[1].me.id,'不同外部主体不得自动合并');
  const otherReport=await people[1].user.get(studio+`/api/learning/sessions/${people[0].id}/report`);assert.equal(otherReport.status(),404);
  const otherContext=await people[1].user.get(studio+path+`/sessions/${people[0].id}`);assert.equal(otherContext.status(),404);
  docker('stop','mock_lumate');mockStopped=true;
  const complete=await people[0].user.post(studio+`/api/learning/sessions/${people[0].id}/complete`,{headers:{'x-csrf-token':people[0].me.csrfToken},data:{}});assert.equal(complete.status(),200);
  const incompleteState=await (await people[0].user.get(studio+path+`/sessions/${people[0].id}`)).json();assert.equal(incompleteState.local_completion_status,'submitted');
  let state='';for(let i=0;i<10;i++){state=sql(`SELECT status FROM outbound_integration_events WHERE studio_session_id='${people[0].id}'`);if(state==='failed')break;await new Promise(r=>setTimeout(r,1000))}assert.equal(state,'failed','接收端不可用时应保留事件并标记失败');
  docker('restart','web');
  docker('start','mock_lumate');mockStopped=false;
  let delivered='';for(let i=0;i<20;i++){delivered=sql(`SELECT status FROM outbound_integration_events WHERE studio_session_id='${people[0].id}'`);if(delivered==='delivered')break;await new Promise(r=>setTimeout(r,1000))}assert.equal(delivered,'delivered','重启后应恢复待投递事件');
  const attempts=Number(sql(`SELECT count(*) FROM integration_deliveries WHERE event_id=(SELECT id FROM outbound_integration_events WHERE studio_session_id='${people[0].id}')`));assert.ok(attempts>=2);
  const completeAgain=await people[0].user.post(studio+`/api/learning/sessions/${people[0].id}/complete`,{headers:{'x-csrf-token':people[0].me.csrfToken},data:{}});assert.equal(completeAgain.status(),200);
  assert.equal(sql(`SELECT count(*) FROM outbound_integration_events WHERE studio_session_id='${people[0].id}'`),'1');
  for(const payload of [{a:1,b:2,c:2,d:2,prediction:'右边更大'},{a:1,b:2,c:2,d:3,prediction:'右边更大'}]){
    const submitted=await people[1].user.post(studio+`/api/learning/sessions/${people[1].id}/events`,{headers:{'x-csrf-token':people[1].me.csrfToken},data:{eventKey:randomUUID(),type:'prediction_submitted',payload}});assert.equal(submitted.status(),202);
  }
  const completed=await people[1].user.post(studio+`/api/learning/sessions/${people[1].id}/complete`,{headers:{'x-csrf-token':people[1].me.csrfToken},data:{}});assert.equal(completed.status(),200);
  const completedState=await (await people[1].user.get(studio+path+`/sessions/${people[1].id}`)).json();assert.equal(completedState.local_completion_status,'completed');
  assert.equal(sql(`SELECT payload->>'completion_status' FROM outbound_integration_events WHERE studio_session_id='${people[1].id}'`),'completed');
  for(const p of people)await p.user.dispose();
  console.log('PASS: 客户端认证、课程章节隔离、非法来源与回跳、版本、过期码、用户隔离、失败重试及服务重启恢复');
}finally{if(mockStopped)docker('start','mock_lumate');await ctx.dispose()}
