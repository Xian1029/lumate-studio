import assert from 'node:assert/strict';import pg from 'pg';
const db=new pg.Client({connectionString:process.env.DATABASE_URL});await db.connect();const email=(await db.query("SELECT email FROM users WHERE role='student' AND active=true AND email NOT LIKE '%@integration.local' ORDER BY created_at DESC LIMIT 1")).rows[0].email;
async function call(path,{method='GET',body,cookie,csrf}={}){const r=await fetch('http://127.0.0.1:4317/api'+path,{method,headers:{'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{}),...(csrf?{'X-CSRF-Token':csrf}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]}}
const auth=await call('/auth/login',{method:'POST',body:{email,password:'test-only-password-0f2b8a41'}});assert.equal(auth.status,200);const credentials={cookie:auth.cookie,csrf:auth.data.csrfToken};
const ids={fraction:'11111111-1111-4111-8111-111111111111',lever:'22222222-2222-4222-8222-222222222222',solar:'33333333-3333-4333-8333-333333333333'};
for(const [type,assetId] of Object.entries(ids)){
  const created=await call('/learning/sessions',{method:'POST',body:{assetId},...credentials});assert.equal(created.status,201);const id=created.data.id;
  const payload=type==='fraction'?{a:2,b:3,c:3,d:5}:type==='lever'?{leftForce:2,leftArm:3,rightForce:3,rightArm:4}:{planet:'火星'};
  const ev=await call(`/learning/sessions/${id}/events`,{method:'POST',body:{eventKey:'params-1',type:type==='solar'?'option_selected':'parameter_changed',payload},...credentials});assert.equal(ev.status,202);
  const state=await call(`/learning/sessions/${id}/context`,credentials);assert.equal(state.status,200);assert.equal(state.data.scene,type);if(type==='lever')assert.equal(state.data.scene_state.right_torque,12);
  const hint=await call(`/learning/sessions/${id}/tutor/hints`,{method:'POST',body:{},...credentials});assert.equal(hint.status,200);assert.equal(hint.data.source,'preset');assert.ok(hint.data.content.length>0);
  const history=await call(`/learning/sessions/${id}/tutor/history`,credentials);assert.equal(history.data.items.length,1);
  const unauth=await call(`/learning/sessions/${id}/tutor/history`);assert.equal(unauth.status,401);
  const saved=await db.query('SELECT count(*)::int AS n FROM tutor_interventions WHERE session_id=$1',[id]);assert.equal(saved.rows[0].n,1);
}
await db.end();console.log('PASS: 三课件结构化状态、预设引导、历史、权限和持久化');
