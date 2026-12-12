import test from 'node:test';
import assert from 'node:assert/strict';

process.env.INTEGRATION_MODE='lumate_integration';
process.env.INTEGRATION_REAL_APPROVED='true';
process.env.LUMATE_API_BASE_URL='https://lumate.example.test';
process.env.LUMATE_STUDIO_CLIENT_ID='lumate-test';
process.env.LUMATE_STUDIO_CLIENT_SECRET='test-secret';
process.env.INTEGRATION_WEBHOOK_SECRET='local-test-only-webhook-secret-123456';
const {registerIntegrationRoutes}=await import('../build/integration.js');

const point='33333333-3333-4333-8333-333333333333';
const chapter='66666666-6666-4666-8666-666666666666';
const body={platform:'lumate-test',courseId:'11111111-1111-4111-8111-111111111111',externalKnowledgePointId:point,
  localKnowledgePointIds:['44444444-4444-4444-8444-444444444444','55555555-5555-4555-8555-555555555555']};

function setup(){
  const routes=[],writes=[];
  const app={get:(path,...handlers)=>routes.push({method:'GET',path,handlers}),post:(path,...handlers)=>routes.push({method:'POST',path,handlers}),patch:(path,...handlers)=>routes.push({method:'PATCH',path,handlers}),delete:(path,...handlers)=>routes.push({method:'DELETE',path,handlers})};
  const client={query:async(sql,params)=>{
    if(sql.startsWith('SELECT id FROM knowledge_points'))return {rows:body.localKnowledgePointIds.map(id=>({id})),rowCount:2};
    if(sql.startsWith('INSERT INTO external_knowledge_mappings')){writes.push(params);return {rows:[{mapping_id:'mapped',local_knowledge_point_id:params[5]}],rowCount:1}}
    return {rows:[],rowCount:1};
  },release:()=>{}};
  const db={query:async()=>({rows:[{enabled:true}],rowCount:1}),connect:async()=>client};
  registerIntegrationRoutes(app,db,()=> (req,_res,next)=>{req.identity={id:'admin'};next()});
  const route=routes.find(item=>item.method==='POST'&&item.path==='/api/admin/integrations/knowledge');
  const request=payload=>new Promise((resolve,reject)=>{
    const req={body:payload,identity:{id:'admin'}},res={statusCode:200,status(code){this.statusCode=code;return this},json(value){resolve({status:this.statusCode,value});return this}};
    let index=0;const next=error=>error?reject(error):route.handlers[index++](req,res,next);next();
  });
  return {request,writes};
}

test('多选映射保存实际知识点章节，避免课程启动时失配',async()=>{
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async()=>({ok:true,text:async()=>JSON.stringify({course:{id:body.courseId},chapters:[],points:[{id:point,chapter_id:chapter}]})});
  try{
    const {request,writes}=setup();
    const result=await request(body);
    assert.equal(result.status,201);
    assert.equal(result.value.count,2);
    assert.equal(writes.length,2);
    assert.ok(writes.every(params=>params[3]===chapter));
  }finally{globalThis.fetch=originalFetch}
});

test('课程知识点不属于指定章节时拒绝保存',async()=>{
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async()=>({ok:true,text:async()=>JSON.stringify({course:{id:body.courseId},chapters:[],points:[{id:point,chapter_id:chapter}]})});
  try{
    const {request,writes}=setup();
    const result=await request({...body,chapterId:'77777777-7777-4777-8777-777777777777'});
    assert.equal(result.status,400);
    assert.equal(writes.length,0);
  }finally{globalThis.fetch=originalFetch}
});

test('Lumate 与 Studio 两侧多选按对应章节原子写入',async()=>{
  const second='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async()=>({ok:true,text:async()=>JSON.stringify({course:{id:body.courseId},chapters:[],points:[{id:point,chapter_id:chapter},{id:second,chapter_id:'77777777-7777-4777-8777-777777777777'}]})});
  try{
    const {request,writes}=setup();
    const result=await request({...body,externalKnowledgePointIds:[point,second]});
    assert.equal(result.status,201);
    assert.equal(result.value.count,4);
    assert.equal(writes.length,4);
    assert.deepEqual(writes.map(params=>params[3]),[chapter,chapter,'77777777-7777-4777-8777-777777777777','77777777-7777-4777-8777-777777777777']);
  }finally{globalThis.fetch=originalFetch}
});
test('章节没有知识点也可映射，未知章节禁止写入',async()=>{
 const originalFetch=globalThis.fetch;
 globalThis.fetch=async()=>({ok:true,text:async()=>JSON.stringify({course:{id:body.courseId},chapters:[{id:chapter,title:'第一章'}],points:[]})});
 try{
  const {request,writes}=setup();
  const result=await request({...body,mappingScope:'chapter',chapterId:chapter,externalKnowledgePointIds:[]});
  assert.equal(result.status,201);assert.equal(writes.length,2);
  assert.ok(writes.every(p=>p[3]===chapter&&p[4]===''));
  const invalid=await request({...body,mappingScope:'chapter',chapterId:'unknown'});
  assert.equal(invalid.status,400);assert.equal(writes.length,2);
 }finally{globalThis.fetch=originalFetch}
});
