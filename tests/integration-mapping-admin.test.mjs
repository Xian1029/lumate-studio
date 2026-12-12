import test from 'node:test';
import assert from 'node:assert/strict';

process.env.INTEGRATION_MODE='mock_integration';
process.env.INTEGRATION_WEBHOOK_SECRET='local-test-only-webhook-secret-123456';
const {registerIntegrationRoutes}=await import('../build/integration.js');
const id='11111111-1111-4111-8111-111111111111';

function setup(){
  const routes=[],queries=[],records=Array.from({length:27},(_,i)=>({mapping_id:i===0?id:`${String(i).padStart(8,'0')}-1111-4111-8111-111111111111`,mapping_status:'verified',updated_at:new Date(27-i).toISOString()}));
  const app={get:(path,...handlers)=>routes.push({method:'GET',path,handlers}),post:(path,...handlers)=>routes.push({method:'POST',path,handlers}),patch:(path,...handlers)=>routes.push({method:'PATCH',path,handlers}),delete:(path,...handlers)=>routes.push({method:'DELETE',path,handlers})};
  const query=async(sql,params=[])=>{
    queries.push({sql,params});
    if(sql.includes('COUNT(*)::int AS total'))return {rows:[{total:records.filter(x=>x.mapping_status!=='deleted').length}]};
    if(sql.startsWith('SELECT * FROM external_knowledge_mappings'))return {rows:records.filter(x=>x.mapping_status!=='deleted').slice(params[1],params[1]+params[0])};
    if(sql.startsWith('SELECT id,subject,label FROM knowledge_points'))return {rows:[]};
    if(sql.startsWith('UPDATE external_knowledge_mappings')){const item=records.find(x=>x.mapping_id===params[0]&&x.mapping_status!=='deleted');if(!item)return {rowCount:0,rows:[]};item.mapping_status='deleted';return {rowCount:1,rows:[{mapping_id:item.mapping_id}]}}
    return {rowCount:1,rows:[]};
  };
  const db={query,connect:async()=>({query,release(){}})};
  const need=()=> (req,res,next)=>req.identity?.id==='admin'?next():res.status(403).json({error:'没有权限'});
  registerIntegrationRoutes(app,db,need);
  const request=(method,path,{role='admin',mappingId=id,query:q={},body={}}={})=>new Promise((resolve,reject)=>{
    const route=routes.find(x=>x.method===method&&x.path===path);
    const req={identity:{id:role},params:{id:mappingId},query:q,body},res={statusCode:200,status(code){this.statusCode=code;return this},json(value){resolve({status:this.statusCode,value});return this}};
    let index=0;const next=error=>error?reject(error):route.handlers[index++](req,res,next);next();
  });
  return {request,queries,records};
}

test('管理员可分页查看映射，最后一页不会越界',async()=>{
  const {request,queries}=setup(),path='/api/admin/integrations/knowledge';
  const first=await request('GET',path,{query:{page:'1',page_size:'20'}});
  const second=await request('GET',path,{query:{page:'2',page_size:'20'}});
  assert.equal(first.value.total,27);
  assert.equal(first.value.mappings.length,20);
  assert.equal(second.value.mappings.length,7);
  assert.equal(new Set([...first.value.mappings,...second.value.mappings].map(x=>x.mapping_id)).size,27);
  assert.deepEqual(queries.filter(x=>x.sql.startsWith('SELECT * FROM external_knowledge_mappings')).map(x=>x.params),[[20,0],[20,20]]);
  assert.equal((await request('GET',path,{query:{page:'0',page_size:'20'}})).status,400);
});

test('删除映射保留审计记录，且不能再确认已删除项',async()=>{
  const {request,queries}=setup(),path='/api/admin/integrations/knowledge/'+':id';
  assert.equal((await request('DELETE',path,{role:'other'})).status,403);
  assert.equal((await request('DELETE',path,{mappingId:'bad'})).status,400);
  assert.equal((await request('DELETE',path)).status,200);
  assert.equal((await request('DELETE',path)).status,404);
  assert.equal((await request('PATCH',path,{body:{status:'verified'}})).status,404);
  assert.equal(queries.filter(x=>x.sql.startsWith('INSERT INTO audit_logs')).length,1);
  const listing=await request('GET','/api/admin/integrations/knowledge',{query:{page:'1',page_size:'20'}});
  assert.equal(listing.value.total,26);
  assert.ok(listing.value.mappings.every(x=>x.mapping_id!==id));
});
